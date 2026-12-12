import type { CameraMotionSegment, ColorSettings, EditProject, SubtitleCue } from '../types/editor';

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Computes cosine-eased camera scale and pan at a given playback timestamp,
 * matching the server-side FFmpeg zoompan expression.
 */
export function evaluateCameraAtTime(
  time: number,
  enabled: boolean,
  intensity: number,
  segments: CameraMotionSegment[]
): { scale: number; panX: number; panY: number } {
  if (!enabled || intensity <= 0.01 || segments.length === 0) {
    return { scale: 1, panX: 0, panY: 0 };
  }

  const seg = segments.find((s) => time >= s.startTime && time <= s.endTime);
  if (!seg) {
    const last = segments[segments.length - 1];
    if (time > last.endTime) {
      return {
        scale: Math.max(1, 1 + (last.endScale - 1) * intensity),
        panX: last.panX * intensity,
        panY: last.panY * intensity,
      };
    }
    return { scale: 1, panX: 0, panY: 0 };
  }

  const dur = Math.max(0.05, seg.endTime - seg.startTime);
  const p = Math.max(0, Math.min(1, (time - seg.startTime) / dur));
  const ease = 0.5 - 0.5 * Math.cos(Math.PI * p);

  const z0 = Math.max(1, 1 + (seg.startScale - 1) * intensity);
  const z1 = Math.max(1, 1 + (seg.endScale - 1) * intensity);

  return {
    scale: z0 + (z1 - z0) * ease,
    panX: seg.panX * intensity * ease,
    panY: seg.panY * intensity * ease,
  };
}

/**
 * Generates CSS filter string approximating the FFmpeg EQ & color balance settings.
 */
export function buildPreviewCssFilter(color: ColorSettings): string {
  const brightness = 1 + color.brightness;
  const contrast = color.contrast;
  const saturate = color.saturation;
  const sepia = color.warmth > 0 ? Math.min(0.22, color.warmth / 110) : 0;
  const hueRotate = color.warmth < 0 ? Math.max(-14, color.warmth * 0.5) : 0;

  const parts = [
    `brightness(${brightness.toFixed(3)})`,
    `contrast(${contrast.toFixed(3)})`,
    `saturate(${saturate.toFixed(3)})`,
  ];
  if (sepia > 0.005) parts.push(`sepia(${sepia.toFixed(3)})`);
  if (Math.abs(hueRotate) > 0.5) parts.push(`hue-rotate(${hueRotate.toFixed(1)}deg)`);
  return parts.join(' ');
}

export function normalizeHighlightToken(word: string): string {
  return word.toLowerCase().replace(/^[^a-z0-9\u00c0-\u024f]+|[^a-z0-9\u00c0-\u024f]+$/gi, '');
}

export function isWordHighlighted(word: string, highlightWords: string[]): boolean {
  const norm = normalizeHighlightToken(word);
  const lower = word.toLowerCase();
  return highlightWords.some(
    (h) => normalizeHighlightToken(h) === norm || h.toLowerCase().trim() === lower
  );
}

export function findActiveSubtitle(cues: SubtitleCue[], time: number): SubtitleCue | null {
  return cues.find((c) => time >= c.startTime && time <= c.endTime) ?? null;
}

export function getBgmUrl(project: EditProject): string | null {
  if (project.audio.musicStyle === 'none') return null;
  const dur = Math.max(4, Math.ceil(project.duration + 1));
  return `/api/audio/bgm/${project.audio.musicStyle}?duration=${dur}`;
}

export function getSfxUrl(project: EditProject): string | null {
  if (!project.audio.sfxEnabled) return null;
  const dur = Math.max(4, Math.ceil(project.duration + 1));
  const transitionBeat = project.storyBeats.find((b) => b.phase === 'build');
  const climaxBeat = project.storyBeats.find((b) => b.phase === 'climax');
  const ctaBeat = project.storyBeats.find((b) => b.phase === 'cta');
  const params = new URLSearchParams({ duration: String(dur) });
  if (transitionBeat) params.set('transition', String(transitionBeat.startTime));
  if (climaxBeat) params.set('climax', String(climaxBeat.startTime + 1.2));
  if (ctaBeat) params.set('cta', String(ctaBeat.startTime));
  return `/api/audio/sfx?${params.toString()}`;
}
