import * as THREE from 'three';
import type { ProceduralTextureSet } from './studio3dTextures';

export type SculptureFinishId = 'terracotta' | 'obsidian' | 'bronze';

interface FinishPalette {
  plinth: number;
  plinthRoughness: number;
  metal: number;
  metalRoughness: number;
  metalness: number;
  trim: number;
  trimRoughness: number;
  accent: number;
  accentRoughness: number;
  accentMetalness: number;
  core: number;
  coreAttenuation: number;
  satelliteBase: number;
}

export const SCULPTURE_FINISHES: Record<SculptureFinishId, FinishPalette> = {
  terracotta: {
    plinth: 0xe6e0d4,
    plinthRoughness: 0.88,
    metal: 0xc8a464,
    metalRoughness: 0.24,
    metalness: 0.94,
    trim: 0x2c2925,
    trimRoughness: 0.34,
    accent: 0xc96442,
    accentRoughness: 0.56,
    accentMetalness: 0.08,
    core: 0xf7e4d2,
    coreAttenuation: 0xc96442,
    satelliteBase: 0xd4a373,
  },
  obsidian: {
    plinth: 0xd8d5ce,
    plinthRoughness: 0.86,
    metal: 0xbec3ca,
    metalRoughness: 0.22,
    metalness: 0.95,
    trim: 0x1e2024,
    trimRoughness: 0.28,
    accent: 0x262629,
    accentRoughness: 0.52,
    accentMetalness: 0.25,
    core: 0xdae6f5,
    coreAttenuation: 0x3b4d63,
    satelliteBase: 0x9aa4b2,
  },
  bronze: {
    plinth: 0xcfc7b8,
    plinthRoughness: 0.9,
    metal: 0x8d6746,
    metalRoughness: 0.26,
    metalness: 0.93,
    trim: 0x3e2d20,
    trimRoughness: 0.36,
    accent: 0x5c756b,
    accentRoughness: 0.58,
    accentMetalness: 0.14,
    core: 0xe6f2ec,
    coreAttenuation: 0x3b6e5c,
    satelliteBase: 0xc59a6c,
  },
};

export interface StudioSculptureRig {
  root: THREE.Group;
  outerRingGroup: THREE.Group;
  innerRingGroup: THREE.Group;
  sunburstGroup: THREE.Group;
  coreMesh: THREE.Mesh;
  arcsGroup: THREE.Group;
  satellites: THREE.InstancedMesh;
  satellitePhases: Float32Array;
  satelliteRadii: Float32Array;
  satelliteTilts: Float32Array;
  satelliteScales: Float32Array;
  explodeLayers: Array<{ obj: THREE.Object3D; baseY: number; deltaY: number }>;
  applyFinish: (finish: SculptureFinishId) => void;
  dispose: () => void;
}

function createPetalGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.045, 0);
  shape.bezierCurveTo(-0.068, 0.28, -0.052, 0.58, 0, 0.78);
  shape.bezierCurveTo(0.052, 0.58, 0.068, 0.28, 0.045, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.014,
    bevelSegments: 4,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.0225);
  geo.computeVertexNormals();
  return geo;
}

function createPedestalGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.52, 0.0),
    new THREE.Vector2(1.52, 0.07),
    new THREE.Vector2(1.44, 0.14),
    new THREE.Vector2(1.32, 0.15),
    new THREE.Vector2(1.24, 0.24),
    new THREE.Vector2(1.18, 0.38),
    new THREE.Vector2(1.06, 0.44),
    new THREE.Vector2(0.0, 0.44),
  ];
  const geo = new THREE.LatheGeometry(pts, 64);
  geo.computeVertexNormals();
  return geo;
}

function createColumnGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.28, 0.0),
    new THREE.Vector2(0.25, 0.08),
    new THREE.Vector2(0.11, 0.16),
    new THREE.Vector2(0.09, 0.86),
    new THREE.Vector2(0.16, 0.94),
    new THREE.Vector2(0.09, 1.02),
    new THREE.Vector2(0.0, 1.02),
  ];
  const geo = new THREE.LatheGeometry(pts, 40);
  geo.computeVertexNormals();
  return geo;
}

function createBezelRingGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(1.02, 0.0),
    new THREE.Vector2(1.26, 0.0),
    new THREE.Vector2(1.29, 0.03),
    new THREE.Vector2(1.22, 0.08),
    new THREE.Vector2(1.04, 0.08),
    new THREE.Vector2(1.0, 0.04),
    new THREE.Vector2(1.02, 0.0),
  ];
  const geo = new THREE.LatheGeometry(pts, 64);
  geo.computeVertexNormals();
  return geo;
}

function createMeridianArcGeometry(): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.38, -0.58, 0),
    new THREE.Vector3(-1.52, 0.05, 0.18),
    new THREE.Vector3(-1.26, 0.78, 0.0),
    new THREE.Vector3(-0.74, 1.24, -0.14),
  ]);
  return new THREE.TubeGeometry(curve, 36, 0.032, 16, false);
}

export function buildStudioSculpture(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): StudioSculptureRig {
  const root = new THREE.Group();
  root.name = 'CrescendoAstrolabeSculpture';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Materials with calibrated PBR roughness/metalness contrast (>= 0.25 delta between adjacent parts)
  const plinthMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: SCULPTURE_FINISHES.terracotta.plinth,
      map: textures.stoneColor,
      bumpMap: textures.stoneBump,
      bumpScale: 0.016,
      roughness: SCULPTURE_FINISHES.terracotta.plinthRoughness,
      metalness: 0.04,
    })
  );

  const metalMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: SCULPTURE_FINISHES.terracotta.metal,
      bumpMap: textures.brushedBump,
      bumpScale: 0.008,
      roughness: SCULPTURE_FINISHES.terracotta.metalRoughness,
      metalness: SCULPTURE_FINISHES.terracotta.metalness,
      clearcoat: 0.18,
      clearcoatRoughness: 0.25,
    })
  );

  const trimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: SCULPTURE_FINISHES.terracotta.trim,
      bumpMap: textures.brushedBump,
      bumpScale: 0.006,
      roughness: SCULPTURE_FINISHES.terracotta.trimRoughness,
      metalness: 0.88,
    })
  );

  const accentMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: SCULPTURE_FINISHES.terracotta.accent,
      bumpMap: textures.terracottaBump,
      bumpScale: 0.014,
      roughness: SCULPTURE_FINISHES.terracotta.accentRoughness,
      metalness: SCULPTURE_FINISHES.terracotta.accentMetalness,
      clearcoat: 0.12,
      clearcoatRoughness: 0.65,
    })
  );

  const coreMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: SCULPTURE_FINISHES.terracotta.core,
      roughness: 0.08,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      ior: 1.56,
      thickness: 1.2,
      attenuationColor: new THREE.Color(SCULPTURE_FINISHES.terracotta.coreAttenuation),
      attenuationDistance: 1.4,
      transmission: isSoftwareGl ? 0 : 0.86,
      transparent: isSoftwareGl,
      opacity: isSoftwareGl ? 0.72 : 1.0,
    })
  );

  const satelliteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.86,
    })
  );

  // 1. Stone pedestal (flush with y = 0)
  const plinthMesh = new THREE.Mesh(trackGeo(createPedestalGeometry()), plinthMat);
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  root.add(plinthMesh);

  // 2. Machined brass base bezel ring
  const bezelGroup = new THREE.Group();
  bezelGroup.position.y = 0.43;
  const bezelMesh = new THREE.Mesh(trackGeo(createBezelRingGeometry()), metalMat);
  bezelMesh.castShadow = true;
  bezelMesh.receiveShadow = true;
  bezelGroup.add(bezelMesh);
  root.add(bezelGroup);

  // 3. Central turned bronze column
  const columnGroup = new THREE.Group();
  columnGroup.position.y = 0.44;
  const columnMesh = new THREE.Mesh(trackGeo(createColumnGeometry()), trimMat);
  columnMesh.castShadow = true;
  columnMesh.receiveShadow = true;
  columnGroup.add(columnMesh);
  root.add(columnGroup);

  // 4. Lower bearing collar
  const collarGeo = trackGeo(new THREE.TorusGeometry(0.18, 0.032, 18, 48));
  const collarMesh = new THREE.Mesh(collarGeo, metalMat);
  collarMesh.rotation.x = Math.PI / 2;
  collarMesh.position.y = 1.15;
  collarMesh.castShadow = true;
  columnGroup.add(collarMesh);

  // Center pivot for the kinetic upper assembly
  const kineticCenterY = 2.08;

  // 5. Outer meridian orbital ring + machined cardinal pins
  const outerRingGroup = new THREE.Group();
  outerRingGroup.position.y = kineticCenterY;
  const outerRingMesh = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.36, 0.052, 24, 96)),
    metalMat
  );
  outerRingMesh.castShadow = true;
  outerRingMesh.receiveShadow = true;
  outerRingGroup.add(outerRingMesh);

  const outerGrooveMesh = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.36, 0.022, 12, 96)),
    trimMat
  );
  outerGrooveMesh.scale.set(1.032, 1.032, 1.0);
  outerRingGroup.add(outerGrooveMesh);

  const pinGeo = trackGeo(new THREE.CylinderGeometry(0.044, 0.044, 0.22, 20));
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const pin = new THREE.Mesh(pinGeo, trimMat);
    pin.position.set(Math.cos(angle) * 1.36, Math.sin(angle) * 1.36, 0);
    pin.rotation.z = angle + Math.PI / 2;
    pin.castShadow = true;
    outerRingGroup.add(pin);
  }
  root.add(outerRingGroup);

  // 6. Sculpted curved meridian counterweight arcs
  const arcsGroup = new THREE.Group();
  arcsGroup.position.y = kineticCenterY;
  const arcGeo = trackGeo(createMeridianArcGeometry());
  const arcLeft = new THREE.Mesh(arcGeo, trimMat);
  arcLeft.castShadow = true;
  arcsGroup.add(arcLeft);

  const arcRight = new THREE.Mesh(arcGeo, trimMat);
  arcRight.rotation.y = Math.PI;
  arcRight.castShadow = true;
  arcsGroup.add(arcRight);
  root.add(arcsGroup);

  // 7. Inner tilted gimbal ring
  const innerRingGroup = new THREE.Group();
  innerRingGroup.position.y = kineticCenterY;
  const innerRingMesh = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.04, 0.036, 20, 84)),
    accentMat
  );
  innerRingMesh.rotation.x = Math.PI * 0.34;
  innerRingMesh.castShadow = true;
  innerRingGroup.add(innerRingMesh);

  const fineRingMesh = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.92, 0.016, 14, 72)),
    metalMat
  );
  fineRingMesh.rotation.y = Math.PI * 0.25;
  innerRingGroup.add(fineRingMesh);
  root.add(innerRingGroup);

  // 8. Claude-inspired 12-petal sculptural sunburst crown (beveled ExtrudeGeometry)
  const sunburstGroup = new THREE.Group();
  sunburstGroup.position.y = kineticCenterY;
  const petalGeo = trackGeo(createPetalGeometry());
  const petalCount = 12;
  for (let i = 0; i < petalCount; i++) {
    const angle = (i / petalCount) * Math.PI * 2;
    const petal = new THREE.Mesh(petalGeo, i % 3 === 0 ? metalMat : accentMat);
    const scaleY = i % 2 === 0 ? 1.0 : 0.78;
    petal.scale.set(1, scaleY, 1);
    petal.rotation.z = angle;
    petal.rotation.x = (i % 2 === 0 ? 1 : -1) * 0.06;
    petal.position.set(-Math.sin(angle) * 0.14, Math.cos(angle) * 0.14, 0);
    petal.castShadow = true;
    petal.receiveShadow = true;
    sunburstGroup.add(petal);
  }

  // Central machined hub cap clamping the sunburst petals
  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.31, 0.14, 36));
  const hubMesh = new THREE.Mesh(hubGeo, trimMat);
  hubMesh.rotation.x = Math.PI / 2;
  hubMesh.castShadow = true;
  sunburstGroup.add(hubMesh);
  root.add(sunburstGroup);

  // 9. Inner optical glass/ceramic core sphere (multi-part inner seed + outer shell)
  const coreMesh = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.24, 4)), coreMat);
  coreMesh.position.y = kineticCenterY;
  coreMesh.renderOrder = 2;
  root.add(coreMesh);

  const seedMesh = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.095, 1)), metalMat);
  coreMesh.add(seedMesh);

  // 10. InstancedMesh orbital satellites (32 nodes with scale & color variation)
  const satCount = 32;
  const satGeo = trackGeo(new THREE.SphereGeometry(0.036, 12, 12));
  const satellites = new THREE.InstancedMesh(satGeo, satelliteMat, satCount);
  satellites.position.y = kineticCenterY;
  satellites.castShadow = false;
  satellites.receiveShadow = false;

  const satellitePhases = new Float32Array(satCount);
  const satelliteRadii = new Float32Array(satCount);
  const satelliteTilts = new Float32Array(satCount);
  const satelliteScales = new Float32Array(satCount);
  const dummy = new THREE.Object3D();
  const baseColor = new THREE.Color(SCULPTURE_FINISHES.terracotta.satelliteBase);
  const tint = new THREE.Color();

  for (let i = 0; i < satCount; i++) {
    const t = i / satCount;
    satellitePhases[i] = t * Math.PI * 2;
    satelliteRadii[i] = 1.62 + ((i * 37) % 10) * 0.042;
    satelliteTilts[i] = Math.sin(i * 1.9) * 0.58;
    const sc = 0.85 + ((i * 19) % 10) * 0.035;
    satelliteScales[i] = sc;

    dummy.position.set(
      Math.cos(satellitePhases[i]) * satelliteRadii[i],
      Math.sin(satellitePhases[i] * 2) * 0.4,
      Math.sin(satellitePhases[i]) * satelliteRadii[i]
    );
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    satellites.setMatrixAt(i, dummy.matrix);

    tint.copy(baseColor).offsetHSL(0, ((i % 5) - 2) * 0.03, ((i % 7) - 3) * 0.04);
    satellites.setColorAt(i, tint);
  }
  satellites.instanceMatrix.needsUpdate = true;
  if (satellites.instanceColor) satellites.instanceColor.needsUpdate = true;
  satellites.computeBoundingSphere();
  satellites.frustumCulled = false;
  root.add(satellites);

  const explodeLayers = [
    { obj: bezelGroup, baseY: bezelGroup.position.y, deltaY: 0.25 },
    { obj: columnGroup, baseY: columnGroup.position.y, deltaY: 0.45 },
    { obj: outerRingGroup, baseY: outerRingGroup.position.y, deltaY: 0.92 },
    { obj: arcsGroup, baseY: arcsGroup.position.y, deltaY: 1.15 },
    { obj: innerRingGroup, baseY: innerRingGroup.position.y, deltaY: 1.48 },
    { obj: sunburstGroup, baseY: sunburstGroup.position.y, deltaY: 1.85 },
    { obj: coreMesh, baseY: coreMesh.position.y, deltaY: 2.28 },
    { obj: satellites, baseY: satellites.position.y, deltaY: 1.35 },
  ];

  const applyFinish = (finishId: SculptureFinishId) => {
    const p = SCULPTURE_FINISHES[finishId];
    plinthMat.color.setHex(p.plinth);
    plinthMat.roughness = p.plinthRoughness;
    metalMat.color.setHex(p.metal);
    metalMat.roughness = p.metalRoughness;
    metalMat.metalness = p.metalness;
    trimMat.color.setHex(p.trim);
    trimMat.roughness = p.trimRoughness;
    accentMat.color.setHex(p.accent);
    accentMat.roughness = p.accentRoughness;
    accentMat.metalness = p.accentMetalness;
    coreMat.color.setHex(p.core);
    coreMat.attenuationColor.setHex(p.coreAttenuation);

    baseColor.setHex(p.satelliteBase);
    for (let i = 0; i < satCount; i++) {
      tint.copy(baseColor).offsetHSL(0, ((i % 5) - 2) * 0.03, ((i % 7) - 3) * 0.04);
      satellites.setColorAt(i, tint);
    }
    if (satellites.instanceColor) satellites.instanceColor.needsUpdate = true;
  };

  return {
    root,
    outerRingGroup,
    innerRingGroup,
    sunburstGroup,
    coreMesh,
    arcsGroup,
    satellites,
    satellitePhases,
    satelliteRadii,
    satelliteTilts,
    satelliteScales,
    explodeLayers,
    applyFinish,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
