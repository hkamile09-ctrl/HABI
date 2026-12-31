export type AspectRatioOption = '16:9' | '9:16' | '1:1' | '4:3' | '3:4' | '21:9';
export type VideoFormat = '16:9' | '9:16';
export type VisualStyleId =
  | 'photorealistic'
  | 'documentary'
  | 'editorial'
  | 'product'
  | 'illustration';
export type ImageQuality = 'ultra' | 'standard';
export type ImageResolution = '1K' | '2K';
export type TtsVoiceId = 'Charon' | 'Kore' | 'Puck' | 'Fenrir' | 'Zephyr';
export type NarrationToneId = 'educatif' | 'documentaire' | 'dynamique' | 'professionnel';
export type SceneMotion = 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right';
export type TransitionStyle = 'fade' | 'cut' | 'dip';

export const VISUAL_STYLES: { id: VisualStyleId; label: string; hint: string }[] = [
  { id: 'photorealistic', label: 'Photoréaliste cinéma', hint: 'Rendu 35mm, lumière naturelle' },
  { id: 'documentary', label: 'Documentaire', hint: 'Authentique, immersif, terrain' },
  { id: 'editorial', label: 'Éditorial studio', hint: 'Propre, magazine, doux' },
  { id: 'product', label: 'Studio produit', hint: 'Net, minimaliste, contraste' },
  { id: 'illustration', label: 'Illustration explicative', hint: 'Moderne, lisible, pédagogique' },
];

export const VOICE_OPTIONS: { id: TtsVoiceId; label: string; description: string }[] = [
  { id: 'Charon', label: 'Charon', description: 'Posée, documentaire' },
  { id: 'Kore', label: 'Kore', description: 'Claire, pédagogique' },
  { id: 'Puck', label: 'Puck', description: 'Vive, naturelle' },
  { id: 'Fenrir', label: 'Fenrir', description: 'Profonde, narrative' },
  { id: 'Zephyr', label: 'Zephyr', description: 'Douce, fluide' },
];

export const NARRATION_TONES: { id: NarrationToneId; label: string }[] = [
  { id: 'educatif', label: 'Pédagogique' },
  { id: 'documentaire', label: 'Documentaire' },
  { id: 'dynamique', label: 'Dynamique' },
  { id: 'professionnel', label: 'Professionnel' },
];

export const DURATION_PRESETS: { sec: number; label: string }[] = [
  { sec: 30, label: '30 s' },
  { sec: 60, label: '1 min' },
  { sec: 120, label: '2 min' },
  { sec: 180, label: '3 min' },
  { sec: 300, label: '5 min max' },
];

export const MOTION_OPTIONS: { id: SceneMotion; label: string }[] = [
  { id: 'zoom-in', label: 'Zoom avant' },
  { id: 'zoom-out', label: 'Zoom arrière' },
  { id: 'pan-left', label: 'Travelling gauche' },
  { id: 'pan-right', label: 'Travelling droite' },
];

export function formatTimecode(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatSrtTime(totalSec: number): string {
  const safeMs = Math.max(0, Math.round(totalSec * 1000));
  const hours = Math.floor(safeMs / 3_600_000);
  const mins = Math.floor((safeMs % 3_600_000) / 60_000);
  const secs = Math.floor((safeMs % 60_000) / 1000);
  const ms = safeMs % 1000;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function buildSrtContent(
  scenes: { caption: string; narration: string; durationSec: number }[]
): string {
  let cursor = 0;
  return scenes
    .map((scene, idx) => {
      const start = cursor;
      const end = cursor + Math.max(1, scene.durationSec);
      cursor = end;
      const text = (scene.caption || scene.narration).trim();
      return `${idx + 1}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${text}`;
    })
    .join('\n\n');
}

export function getSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
}
