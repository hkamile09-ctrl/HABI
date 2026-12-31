import {
  Camera,
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  buildStudioSculpture,
  type SculptureFinishId,
} from '../lib/studio3dModel';
import { createStudio3DTextures } from '../lib/studio3dTextures';

type LightingMoodId = 'atelier' | 'golden' | 'studio';
type CameraPresetId = 'hero' | 'orbit' | 'detail' | 'top';

interface LightingPreset {
  label: string;
  bg: number;
  fogDensity: number;
  keyColor: number;
  keyIntensity: number;
  keyPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  floorColor: number;
  exposure: number;
  isDark: boolean;
}

const LIGHTING_PRESETS: Record<LightingMoodId, LightingPreset> = {
  atelier: {
    label: 'Atelier',
    bg: 0xf6f4ee,
    fogDensity: 0.042,
    keyColor: 0xfff3de,
    keyIntensity: 2.35,
    keyPos: [5.5, 8.2, 5.2],
    hemiSky: 0xdce7f5,
    hemiGround: 0xd8cfc0,
    hemiIntensity: 1.05,
    rimColor: 0xffe4c9,
    rimIntensity: 0.72,
    floorColor: 0xf0ede4,
    exposure: 1.06,
    isDark: false,
  },
  golden: {
    label: 'Doré',
    bg: 0xefe3d0,
    fogDensity: 0.048,
    keyColor: 0xffc88a,
    keyIntensity: 2.75,
    keyPos: [6.8, 4.6, 3.8],
    hemiSky: 0xbad0eb,
    hemiGround: 0xb38a62,
    hemiIntensity: 0.85,
    rimColor: 0xffd19e,
    rimIntensity: 0.95,
    floorColor: 0xe6d8c3,
    exposure: 1.04,
    isDark: false,
  },
  studio: {
    label: 'Sombre',
    bg: 0x1a1917,
    fogDensity: 0.048,
    keyColor: 0xffe9cc,
    keyIntensity: 2.8,
    keyPos: [5.0, 7.6, 5.5],
    hemiSky: 0x7c8fa8,
    hemiGround: 0x2a2520,
    hemiIntensity: 0.65,
    rimColor: 0xd98a68,
    rimIntensity: 1.25,
    floorColor: 0x22201d,
    exposure: 1.12,
    isDark: true,
  },
};

const FINISH_OPTIONS: { id: SculptureFinishId; label: string; swatch: string }[] = [
  { id: 'terracotta', label: 'Terracotta', swatch: '#c96442' },
  { id: 'obsidian', label: 'Obsidienne', swatch: '#2b2d30' },
  { id: 'bronze', label: 'Bronze', swatch: '#8d6746' },
];

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { label: 'Face', pos: [0.4, 2.7, 6.2], target: [0, 1.82, 0] },
  orbit: { label: '3/4', pos: [4.8, 3.3, 4.5], target: [0, 1.85, 0] },
  detail: { label: 'Détail', pos: [1.85, 2.45, 2.6], target: [0, 2.08, 0] },
  top: { label: 'Dessus', pos: [0.1, 6.6, 2.1], target: [0, 1.85, 0] },
};

// Module-scoped scratch objects to prevent per-frame GC allocations
const _vec3 = new THREE.Vector3();
const _targetVec = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _scaleVec = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return true;
  }
}

export function Studio3DScene() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [finish, setFinish] = useState<SculptureFinishId>('terracotta');
  const [lighting, setLighting] = useState<LightingMoodId>('atelier');
  const [explode, setExplode] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [activeCamera, setActiveCamera] = useState<CameraPresetId>('hero');
  const [dockOpen, setDockOpen] = useState(true);
  const [webglError, setWebglError] = useState(false);

  // Refs synced to the imperative WebGL loop so UI state never tears down the canvas
  const finishRef = useRef<SculptureFinishId>(finish);
  const lightingRef = useRef<LightingMoodId>(lighting);
  const explodeRef = useRef(explode);
  const playingRef = useRef(playing);
  const applyFinishFnRef = useRef<((id: SculptureFinishId) => void) | null>(null);
  const applyLightingFnRef = useRef<((id: LightingMoodId) => void) | null>(null);
  const flyToPresetRef = useRef<((id: CameraPresetId) => void) | null>(null);
  const capturePngRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    finishRef.current = finish;
    applyFinishFnRef.current?.(finish);
  }, [finish]);

  useEffect(() => {
    lightingRef.current = lighting;
    applyLightingFnRef.current?.(lighting);
  }, [lighting]);

  useEffect(() => {
    explodeRef.current = explode;
  }, [explode]);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  // Keyboard shortcut H to toggle Cinema/Zen mode dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'h' || e.key === 'H') {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = LIGHTING_PRESETS[lightingRef.current].exposure;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initialW = container.clientWidth || window.innerWidth;
    const initialH = container.clientHeight || window.innerHeight;
    renderer.setSize(initialW, initialH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const onContextRestored = () => {
      setWebglError(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const initialMood = LIGHTING_PRESETS[lightingRef.current];
    scene.background = new THREE.Color(initialMood.bg);
    const fog = new THREE.FogExp2(initialMood.bg, initialMood.fogDensity);
    scene.fog = fog;

    // Procedural RoomEnvironment reflections on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(40, initialW / initialH, 0.1, 100);
    const heroPreset = CAMERA_PRESETS.hero;
    camera.position.set(...heroPreset.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...heroPreset.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 2.0;
    controls.maxDistance = 14.0;
    controls.update();

    // Lighting rig (warm directional key + cool hemisphere fill + rim highlight)
    const keyLight = new THREE.DirectionalLight(initialMood.keyColor, initialMood.keyIntensity);
    keyLight.position.set(...initialMood.keyPos);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 24;
    const frustum = 4.8;
    keyLight.shadow.camera.left = -frustum;
    keyLight.shadow.camera.right = frustum;
    keyLight.shadow.camera.top = frustum;
    keyLight.shadow.camera.bottom = -frustum;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(
      initialMood.hemiSky,
      initialMood.hemiGround,
      initialMood.hemiIntensity
    );
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(initialMood.rimColor, initialMood.rimIntensity);
    rimLight.position.set(-5.2, 4.4, -5.0);
    scene.add(rimLight);

    // Procedural textures & matte studio floor plane
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const textures = createStudio3DTextures(maxAnisotropy);

    const floorGeo = new THREE.CircleGeometry(28, 72);
    const floorMat = new THREE.MeshStandardMaterial({
      color: initialMood.floorColor,
      roughness: 0.94,
      metalness: 0.02,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // Soft radial contact shadow plane directly beneath the pedestal (offset to avoid Z-fighting)
    const shadowGeo = new THREE.PlaneGeometry(4.6, 4.6);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.004;
    scene.add(shadowPlane);

    // Build composite hero sculpture
    const sculpture = buildStudioSculpture(textures, isSoftwareGl);
    sculpture.applyFinish(finishRef.current);
    scene.add(sculpture.root);

    // Pre-warm shaders once on real GPUs
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Smooth camera preset transition state (canceled on user drag)
    let transitionActive = false;
    const camGoalPos = new THREE.Vector3(...heroPreset.pos);
    const camGoalTarget = new THREE.Vector3(...heroPreset.target);
    let currentExplode = explodeRef.current;

    const onControlStart = () => {
      transitionActive = false;
    };
    controls.addEventListener('start', onControlStart);

    applyFinishFnRef.current = (nextFinish) => {
      sculpture.applyFinish(nextFinish);
    };

    applyLightingFnRef.current = (nextMoodId) => {
      const m = LIGHTING_PRESETS[nextMoodId];
      (scene.background as THREE.Color).setHex(m.bg);
      fog.color.setHex(m.bg);
      fog.density = m.fogDensity;
      keyLight.color.setHex(m.keyColor);
      keyLight.intensity = m.keyIntensity;
      keyLight.position.set(...m.keyPos);
      hemiLight.color.setHex(m.hemiSky);
      hemiLight.groundColor.setHex(m.hemiGround);
      hemiLight.intensity = m.hemiIntensity;
      rimLight.color.setHex(m.rimColor);
      rimLight.intensity = m.rimIntensity;
      floorMat.color.setHex(m.floorColor);
      renderer.toneMappingExposure = m.exposure;
      shadowMat.opacity = m.isDark ? 0.78 : 0.62;
    };

    flyToPresetRef.current = (presetId) => {
      const p = CAMERA_PRESETS[presetId];
      camGoalPos.set(...p.pos);
      camGoalTarget.set(...p.target);
      transitionActive = true;
    };

    capturePngRef.current = () => {
      renderer.render(scene, camera);
      const dataUrl = renderer.domElement.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.setAttribute('download', 'crescendo-scene-3d.png');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    };

    // Resize observer scoped to the container
    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation loop (paced with fenceSync afterDraw on software WebGL)
    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();
    let simTime = 0;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (playingRef.current && !prefersReduced) {
        simTime += dt;
      }

      // Smooth exploded assembly via frame-rate independent exponential damping
      const targetExplode = explodeRef.current / 100;
      currentExplode = THREE.MathUtils.damp(currentExplode, targetExplode, 6.5, dt);
      for (let i = 0; i < sculpture.explodeLayers.length; i++) {
        const layer = sculpture.explodeLayers[i];
        layer.obj.position.y = layer.baseY + layer.deltaY * currentExplode;
      }

      // Kinetic rotations driven by elapsed simulation time
      sculpture.outerRingGroup.rotation.y = simTime * 0.24;
      sculpture.arcsGroup.rotation.y = -simTime * 0.14;
      sculpture.innerRingGroup.rotation.y = -simTime * 0.42;
      sculpture.innerRingGroup.rotation.z = simTime * 0.22;
      sculpture.sunburstGroup.rotation.z = simTime * 0.18;
      sculpture.sunburstGroup.rotation.y = Math.sin(simTime * 0.35) * 0.26;
      sculpture.coreMesh.rotation.y = simTime * 0.6;
      sculpture.coreMesh.rotation.x = simTime * 0.32;

      // Update InstancedMesh orbital satellites without allocations
      const satCount = sculpture.satellitePhases.length;
      for (let i = 0; i < satCount; i++) {
        const angle = sculpture.satellitePhases[i] + simTime * (0.28 + (i % 4) * 0.06);
        const radius = sculpture.satelliteRadii[i] * (1 + currentExplode * 0.42);
        const tilt = sculpture.satelliteTilts[i];
        _vec3.set(
          Math.cos(angle) * radius,
          Math.sin(angle * 2 + i) * 0.42 + Math.sin(angle) * tilt * 0.4,
          Math.sin(angle) * radius
        );
        _scaleVec.setScalar(sculpture.satelliteScales[i]);
        _mat4.compose(_vec3, _quat, _scaleVec);
        sculpture.satellites.setMatrixAt(i, _mat4);
      }
      sculpture.satellites.instanceMatrix.needsUpdate = true;

      // Smooth damped camera preset transitions
      if (transitionActive) {
        const k = 1 - Math.exp(-5.5 * dt);
        camera.position.lerp(camGoalPos, k);
        controls.target.lerp(camGoalTarget, k);
        _targetVec.copy(camera.position).sub(camGoalPos);
        if (_targetVec.lengthSq() < 0.0004) {
          camera.position.copy(camGoalPos);
          controls.target.copy(camGoalTarget);
          transitionActive = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      applyFinishFnRef.current = null;
      applyLightingFnRef.current = null;
      flyToPresetRef.current = null;
      capturePngRef.current = null;
      sculpture.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      textures.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const isDark = LIGHTING_PRESETS[lighting].isDark;
  const dockBg = isDark
    ? 'bg-[rgba(26,25,23,0.94)] border-[#3a3732] text-[#faf9f5]'
    : 'bg-[rgba(255,255,255,0.96)] border-[#e2ded2] text-[#141413]';
  const mutedText = isDark ? 'text-[#a8a296]' : 'text-[#78756c]';
  const chipIdle = isDark
    ? 'text-[#d4cfc4] hover:bg-[#2c2a26]'
    : 'text-[#5c5a53] hover:bg-[#f0eee6] hover:text-[#141413]';
  const chipActive = isDark
    ? 'bg-[#c96442] text-white'
    : 'bg-[#141413] text-[#faf9f5]';

  if (webglError) {
    return (
      <div className="flex h-[calc(100dvh-52px)] items-center justify-center bg-[var(--app-bg)] p-6">
        <div className="max-w-md rounded-2xl border border-[var(--border-subtle)] bg-white p-6 text-center">
          <h2 className="font-display text-xl font-medium text-[var(--text-primary)]">
            Aperçu 3D indisponible
          </h2>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Votre navigateur ne permet pas d’initialiser WebGL pour le moment. Rechargez la page ou activez l’accélération matérielle.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[calc(100dvh-52px)] w-full overflow-hidden bg-[var(--app-bg)]">
      {/* Isolated WebGL mount container outside sibling React overlays */}
      <div ref={mountRef} className="h-full w-full" aria-label="Scène 3D interactive Crescendo" />

      {/* Minimal semantic title anchor (top-left of canvas, solid/readable, no clutter) */}
      <div className="pointer-events-none absolute left-4 top-4 z-10 max-w-xs">
        <div
          className={`inline-block rounded-xl border px-3.5 py-2 ${
            isDark
              ? 'border-[#3a3732] bg-[rgba(26,25,23,0.88)] text-[#faf9f5]'
              : 'border-[#e6e3d8] bg-[rgba(250,249,245,0.9)] text-[#141413]'
          }`}
        >
          <p className="font-display text-sm font-medium leading-tight">
            Astrolabe cinétique
          </p>
          <p className={`mt-0.5 text-[11px] ${mutedText}`}>
            Glisser pour pivoter · Molette pour zoomer
          </p>
        </div>
      </div>

      {/* Collapsible bottom control dock (solid rgba, NO backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center px-3">
        <button
          type="button"
          onClick={() => setDockOpen((prev) => !prev)}
          aria-expanded={dockOpen}
          className={`pointer-events-auto mb-1.5 flex cursor-pointer items-center gap-1.5 rounded-t-lg rounded-b-sm border px-3 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${dockBg}`}
        >
          {dockOpen ? (
            <>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Masquer les contrôles</span>
            </>
          ) : (
            <>
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Afficher les contrôles</span>
            </>
          )}
        </button>

        {dockOpen && (
          <div
            className={`pointer-events-auto flex max-w-[min(920px,94vw)] flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl border px-4 py-2.5 shadow-lg ${dockBg}`}
          >
            {/* Material finish */}
            <div className="flex items-center gap-1.5">
              <span className={`text-[11px] font-medium ${mutedText}`}>Finition</span>
              <div className="flex items-center gap-1">
                {FINISH_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFinish(opt.id)}
                    title={opt.label}
                    aria-label={opt.label}
                    aria-pressed={finish === opt.id}
                    className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border transition-transform whitespace-nowrap shrink-0 ${
                      finish === opt.id
                        ? 'scale-110 border-[#c96442] ring-1 ring-[#c96442]'
                        : 'border-black/20 hover:scale-105'
                    }`}
                    style={{ backgroundColor: opt.swatch }}
                  />
                ))}
              </div>
            </div>

            <span className={`hidden h-4 w-px sm:inline-block ${isDark ? 'bg-[#3a3732]' : 'bg-[#e6e3d8]'}`} aria-hidden="true" />

            {/* Lighting mood */}
            <div className="flex items-center gap-1">
              {(Object.keys(LIGHTING_PRESETS) as LightingMoodId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setLighting(id)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    lighting === id ? chipActive : chipIdle
                  }`}
                >
                  {LIGHTING_PRESETS[id].label}
                </button>
              ))}
            </div>

            <span className={`hidden h-4 w-px sm:inline-block ${isDark ? 'bg-[#3a3732]' : 'bg-[#e6e3d8]'}`} aria-hidden="true" />

            {/* Exploded assembly slider */}
            <label className="flex items-center gap-2 text-[11px] font-medium whitespace-nowrap shrink-0">
              <span className={mutedText}>Éclaté</span>
              <input
                type="range"
                min={0}
                max={100}
                value={explode}
                onChange={(e) => setExplode(Number(e.target.value))}
                className="h-1.5 w-20 cursor-pointer accent-[#c96442]"
              />
              <span className="font-mono-num w-8 text-right">{explode}%</span>
            </label>

            <span className={`hidden h-4 w-px md:inline-block ${isDark ? 'bg-[#3a3732]' : 'bg-[#e6e3d8]'}`} aria-hidden="true" />

            {/* Camera presets */}
            <div className="flex items-center gap-1">
              {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveCamera(id);
                    flyToPresetRef.current?.(id);
                  }}
                  className={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    activeCamera === id ? chipActive : chipIdle
                  }`}
                >
                  {CAMERA_PRESETS[id].label}
                </button>
              ))}
            </div>

            <span className={`hidden h-4 w-px md:inline-block ${isDark ? 'bg-[#3a3732]' : 'bg-[#e6e3d8]'}`} aria-hidden="true" />

            {/* Playback & snapshot */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPlaying((prev) => !prev)}
                aria-label={playing ? 'Mettre en pause' : 'Relancer'}
                title={playing ? 'Pause' : 'Lecture'}
                className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg transition-colors whitespace-nowrap shrink-0 ${chipIdle}`}
              >
                {playing ? (
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setExplode(0);
                  setActiveCamera('hero');
                  flyToPresetRef.current?.('hero');
                }}
                aria-label="Réinitialiser la vue"
                title="Réinitialiser"
                className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg transition-colors whitespace-nowrap shrink-0 ${chipIdle}`}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => capturePngRef.current?.()}
                aria-label="Capturer en PNG"
                title="Capture PNG"
                className={`flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${chipIdle}`}
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>PNG</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
