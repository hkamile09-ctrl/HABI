import {
  type SceneMotion,
  type TransitionStyle,
  type VideoFormat,
} from './mediaConstants';

export interface RenderableScene {
  id: string;
  title: string;
  durationSec: number;
  narration: string;
  caption: string;
  motion: SceneMotion;
  imageElement?: HTMLImageElement | null;
}

export function getCanvasDimensions(format: VideoFormat): { width: number; height: number } {
  return format === '9:16' ? { width: 720, height: 1280 } : { width: 1280, height: 720 };
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
  progress: number,
  motion: SceneMotion,
  alpha = 1
) {
  const natW = img.naturalWidth || img.width || width;
  const natH = img.naturalHeight || img.height || height;
  const imgRatio = natW / natH;
  const canvasRatio = width / height;

  let baseW = width;
  let baseH = height;
  if (imgRatio > canvasRatio) {
    baseH = height;
    baseW = height * imgRatio;
  } else {
    baseW = width;
    baseH = width / imgRatio;
  }

  let scale = 1;
  let shiftX = 0;
  const p = Math.max(0, Math.min(1, progress));
  // Smooth ease-in-out cubic blend so motion feels cinematic
  const eased = p * p * (3 - 2 * p);

  switch (motion) {
    case 'zoom-in':
      scale = 1 + 0.1 * eased;
      break;
    case 'zoom-out':
      scale = 1.1 - 0.1 * eased;
      break;
    case 'pan-left':
      scale = 1.1;
      shiftX = (0.04 - 0.08 * eased) * baseW;
      break;
    case 'pan-right':
      scale = 1.1;
      shiftX = (-0.04 + 0.08 * eased) * baseW;
      break;
  }

  const drawW = baseW * scale;
  const drawH = baseH * scale;
  const dx = (width - drawW) / 2 + shiftX;
  const dy = (height - drawH) / 2;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();
}

function drawPlaceholderScene(
  ctx: CanvasRenderingContext2D,
  scene: RenderableScene,
  index: number,
  width: number,
  height: number,
  alpha = 1
) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, '#18181b');
  gradient.addColorStop(1, '#27272a');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.font = `600 ${Math.round(width * 0.022)}px "DM Sans", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(`SCÈNE ${index + 1}`, width / 2, height * 0.44);

  ctx.fillStyle = '#ffffff';
  ctx.font = `600 ${Math.round(width * 0.036)}px "Bricolage Grotesque", system-ui, sans-serif`;
  wrapAndFillText(ctx, scene.title, width / 2, height * 0.51, width * 0.78, Math.round(width * 0.046));
  ctx.restore();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function wrapAndFillText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number
) {
  const lines = wrapLines(ctx, text, maxWidth).slice(0, 3);
  lines.forEach((line, idx) => {
    ctx.fillText(line, centerX, startY + idx * lineHeight);
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSubtitle(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number,
  height: number,
  format: VideoFormat
) {
  const clean = text.trim();
  if (!clean) return;

  const fontSize = format === '9:16' ? 30 : 28;
  const lineHeight = Math.round(fontSize * 1.32);
  const maxWidth = width * 0.82;
  const bottomOffset = format === '9:16' ? height * 0.16 : height * 0.085;

  ctx.save();
  ctx.font = `600 ${fontSize}px "DM Sans", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lines = wrapLines(ctx, clean, maxWidth).slice(0, 3);
  if (lines.length === 0) {
    ctx.restore();
    return;
  }

  let widest = 0;
  for (const line of lines) {
    widest = Math.max(widest, ctx.measureText(line).width);
  }

  const padX = 24;
  const padY = 14;
  const boxW = Math.min(width * 0.92, widest + padX * 2);
  const boxH = lines.length * lineHeight + padY * 2;
  const boxX = (width - boxW) / 2;
  const boxY = height - bottomOffset - boxH;

  ctx.fillStyle = 'rgba(13, 13, 13, 0.72)';
  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 14);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  lines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, boxY + padY + lineHeight * idx + lineHeight / 2);
  });
  ctx.restore();
}

function drawTitleOverlay(
  ctx: CanvasRenderingContext2D,
  title: string,
  width: number,
  height: number,
  localTimeSec: number
) {
  if (!title.trim() || localTimeSec > 3.6) return;
  const fadeIn = Math.min(1, localTimeSec / 0.45);
  const fadeOut = localTimeSec > 2.9 ? Math.max(0, 1 - (localTimeSec - 2.9) / 0.7) : 1;
  const alpha = fadeIn * fadeOut;

  ctx.save();
  ctx.globalAlpha = alpha;
  const grad = ctx.createLinearGradient(0, 0, 0, height * 0.42);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height * 0.42);

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(width * 0.03)}px "Bricolage Grotesque", system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(title.trim().slice(0, 68), width * 0.045, height * 0.09);
  ctx.restore();
}

export function locateSceneAtTime(
  scenes: RenderableScene[],
  timeSec: number
): { index: number; localTimeSec: number; startSec: number } {
  let cursor = 0;
  for (let i = 0; i < scenes.length; i++) {
    const dur = Math.max(1, scenes[i].durationSec);
    if (timeSec < cursor + dur || i === scenes.length - 1) {
      return {
        index: i,
        localTimeSec: Math.max(0, Math.min(dur, timeSec - cursor)),
        startSec: cursor,
      };
    }
    cursor += dur;
  }
  return { index: 0, localTimeSec: 0, startSec: 0 };
}

export function renderFrame(
  ctx: CanvasRenderingContext2D,
  scenes: RenderableScene[],
  timeSec: number,
  options: {
    format: VideoFormat;
    transition: TransitionStyle;
    transitionSec: number;
    showSubtitles: boolean;
    showTitleOverlay: boolean;
    projectTitle: string;
  }
) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#0d0d0d';
  ctx.fillRect(0, 0, width, height);

  if (scenes.length === 0) return;

  const { index, localTimeSec } = locateSceneAtTime(scenes, timeSec);
  const current = scenes[index];
  const dur = Math.max(1, current.durationSec);
  const progress = Math.min(1, localTimeSec / dur);
  const transDur =
    options.transition === 'cut' ? 0 : Math.min(options.transitionSec, dur * 0.35);

  // Subtle transition from previous scene
  if (index > 0 && transDur > 0 && localTimeSec < transDur) {
    const prev = scenes[index - 1];
    const t = localTimeSec / transDur;
    if (options.transition === 'fade') {
      if (prev.imageElement) {
        drawCoverImage(ctx, prev.imageElement, width, height, 1, prev.motion, 1);
      } else {
        drawPlaceholderScene(ctx, prev, index - 1, width, height, 1);
      }
      if (current.imageElement) {
        drawCoverImage(ctx, current.imageElement, width, height, progress, current.motion, t);
      } else {
        drawPlaceholderScene(ctx, current, index, width, height, t);
      }
    } else if (options.transition === 'dip') {
      if (t < 0.5) {
        const outAlpha = 1 - t * 2;
        if (prev.imageElement) {
          drawCoverImage(ctx, prev.imageElement, width, height, 1, prev.motion, outAlpha);
        } else {
          drawPlaceholderScene(ctx, prev, index - 1, width, height, outAlpha);
        }
      } else {
        const inAlpha = (t - 0.5) * 2;
        if (current.imageElement) {
          drawCoverImage(ctx, current.imageElement, width, height, progress, current.motion, inAlpha);
        } else {
          drawPlaceholderScene(ctx, current, index, width, height, inAlpha);
        }
      }
    }
  } else {
    if (current.imageElement) {
      drawCoverImage(ctx, current.imageElement, width, height, progress, current.motion, 1);
    } else {
      drawPlaceholderScene(ctx, current, index, width, height, 1);
    }
  }

  // Subtle bottom vignette for subtitle legibility
  if (options.showSubtitles && (current.caption || current.narration)) {
    const vig = ctx.createLinearGradient(0, height * 0.68, 0, height);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, height * 0.68, width, height * 0.32);

    drawSubtitle(
      ctx,
      current.caption || current.narration,
      width,
      height,
      options.format
    );
  }

  if (options.showTitleOverlay && index === 0) {
    drawTitleOverlay(ctx, options.projectTitle, width, height, localTimeSec);
  }
}

export async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Impossible de charger l’image de la scène.'));
    img.src = src;
  });
}
