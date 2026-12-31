import * as THREE from 'three';

export interface ProceduralTextureSet {
  stoneColor: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  brushedBump: THREE.CanvasTexture;
  terracottaBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createStudio3DTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Warm travertine stone albedo (SRGB)
  const stoneCanvas = document.createElement('canvas');
  stoneCanvas.width = 512;
  stoneCanvas.height = 512;
  const sCtx = stoneCanvas.getContext('2d')!;
  const randStone = seededRandom(4217);

  sCtx.fillStyle = '#e7e2d7';
  sCtx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.045) * 6 + Math.cos(y * 0.13) * 3;
    const tone = Math.round(224 + wave + (randStone() - 0.5) * 14);
    const r = Math.min(255, Math.max(185, tone + 4));
    const g = Math.min(255, Math.max(180, tone - 2));
    const b = Math.min(255, Math.max(168, tone - 13));
    sCtx.fillStyle = `rgb(${r},${g},${b})`;
    sCtx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 650; i++) {
    const x = randStone() * 512;
    const y = randStone() * 512;
    const w = 4 + randStone() * 28;
    const h = 1 + randStone() * 3;
    sCtx.fillStyle =
      randStone() > 0.5 ? 'rgba(130, 120, 102, 0.09)' : 'rgba(255, 252, 245, 0.16)';
    sCtx.fillRect(x, y, w, h);
  }
  const stoneColor = configureTexture(stoneCanvas, true, 2, 1, maxAnisotropy);

  // 2. Travertine bump map (linear)
  const stoneBumpCanvas = document.createElement('canvas');
  stoneBumpCanvas.width = 512;
  stoneBumpCanvas.height = 512;
  const sbCtx = stoneBumpCanvas.getContext('2d')!;
  const randSB = seededRandom(8819);
  sbCtx.fillStyle = '#808080';
  sbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) {
    const x = randSB() * 512;
    const y = randSB() * 512;
    const w = 3 + randSB() * 22;
    const h = 1 + randSB() * 2.5;
    const v = Math.round(90 + randSB() * 80);
    sbCtx.fillStyle = `rgb(${v},${v},${v})`;
    sbCtx.fillRect(x, y, w, h);
  }
  const stoneBump = configureTexture(stoneBumpCanvas, false, 2, 1, maxAnisotropy);

  // 3. Brushed metal directional bump map (linear)
  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = 512;
  metalCanvas.height = 256;
  const mCtx = metalCanvas.getContext('2d')!;
  const randM = seededRandom(3103);
  mCtx.fillStyle = '#808080';
  mCtx.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y++) {
    const v = Math.round(112 + (randM() - 0.5) * 44);
    mCtx.fillStyle = `rgb(${v},${v},${v})`;
    mCtx.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 240; i++) {
    const x = randM() * 512;
    const y = randM() * 256;
    const len = 30 + randM() * 140;
    const v = randM() > 0.5 ? 168 : 88;
    mCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    mCtx.fillRect(x, y, len, 1);
  }
  const brushedBump = configureTexture(metalCanvas, false, 2, 2, maxAnisotropy);

  // 4. Fine ceramic / terracotta grain bump map (linear)
  const clayCanvas = document.createElement('canvas');
  clayCanvas.width = 256;
  clayCanvas.height = 256;
  const cCtx = clayCanvas.getContext('2d')!;
  const randC = seededRandom(5521);
  cCtx.fillStyle = '#808080';
  cCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const x = randC() * 256;
    const y = randC() * 256;
    const r = 0.6 + randC() * 1.6;
    const v = Math.round(92 + randC() * 72);
    cCtx.fillStyle = `rgba(${v},${v},${v},0.55)`;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();
  }
  const terracottaBump = configureTexture(clayCanvas, false, 2, 2, maxAnisotropy);

  // 5. Soft radial contact shadow (transparent alpha texture)
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 512;
  shadowCanvas.height = 512;
  const shCtx = shadowCanvas.getContext('2d')!;
  const grad = shCtx.createRadialGradient(256, 256, 20, 256, 256, 250);
  grad.addColorStop(0.0, 'rgba(20, 18, 15, 0.55)');
  grad.addColorStop(0.32, 'rgba(20, 18, 15, 0.28)');
  grad.addColorStop(0.68, 'rgba(20, 18, 15, 0.08)');
  grad.addColorStop(1.0, 'rgba(20, 18, 15, 0.0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 512, 512);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  return {
    stoneColor,
    stoneBump,
    brushedBump,
    terracottaBump,
    contactShadow,
    dispose: () => {
      stoneColor.dispose();
      stoneBump.dispose();
      brushedBump.dispose();
      terracottaBump.dispose();
      contactShadow.dispose();
    },
  };
}
