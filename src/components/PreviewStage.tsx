import {
  Eye,
  Grid2x2,
  Pause,
  Play,
  RotateCcw,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { EditProject } from '../types/editor';
import {
  buildPreviewCssFilter,
  evaluateCameraAtTime,
  findActiveSubtitle,
  formatTimecode,
  getBgmUrl,
  getSfxUrl,
  isWordHighlighted,
} from '../utils/previewMath';

interface PreviewStageProps {
  project: EditProject;
  currentTime: number;
  isPlaying: boolean;
  onTimeUpdate: (time: number) => void;
  onPlayStateChange: (playing: boolean) => void;
  onUploadFile: (file: File) => void;
  isUploading: boolean;
  seekNonce: number;
}

export function PreviewStage({
  project,
  currentTime,
  isPlaying,
  onTimeUpdate,
  onPlayStateChange,
  onUploadFile,
  isUploading,
  seekNonce,
}: PreviewStageProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const sfxRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Web Audio vocal chain refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const vocalNodesRef = useRef<{
    highpass: BiquadFilterNode;
    presence: BiquadFilterNode;
    lowMid: BiquadFilterNode;
    compressor: DynamicsCompressorNode;
    gain: GainNode;
  } | null>(null);

  const [compareOriginal, setCompareOriginal] = useState(false);
  const [showSafeZone, setShowSafeZone] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const bgmUrl = useMemo(() => getBgmUrl(project), [project.audio.musicStyle, project.duration]);
  const sfxUrl = useMemo(
    () => getSfxUrl(project),
    [project.audio.sfxEnabled, project.duration, project.storyBeats]
  );

  // Set up Web Audio vocal clarity chain once on first play
  const ensureVocalGraph = () => {
    if (vocalNodesRef.current || !videoRef.current) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(videoRef.current);

      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 85;

      const lowMid = ctx.createBiquadFilter();
      lowMid.type = 'peaking';
      lowMid.frequency.value = 240;
      lowMid.Q.value = 1.2;
      lowMid.gain.value = -1.8;

      const presence = ctx.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.value = 3100;
      presence.Q.value = 1.3;
      presence.gain.value = 3.2;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -20;
      compressor.ratio.value = 2.8;
      compressor.attack.value = 0.008;
      compressor.release.value = 0.14;

      const gain = ctx.createGain();
      gain.gain.value = 1.2;

      source
        .connect(highpass)
        .connect(lowMid)
        .connect(presence)
        .connect(compressor)
        .connect(gain)
        .connect(ctx.destination);

      audioCtxRef.current = ctx;
      vocalNodesRef.current = { highpass, presence, lowMid, compressor, gain };
    } catch {
      // Fallback gracefully to native video audio volume
    }
  };

  // Update Web Audio vocal processing parameters live
  useEffect(() => {
    const nodes = vocalNodesRef.current;
    if (!nodes) return;
    const bypass = compareOriginal;
    nodes.highpass.frequency.value = !bypass && project.audio.denoise ? 85 : 10;
    nodes.lowMid.gain.value = !bypass && project.audio.vocalClarity ? -1.8 : 0;
    nodes.presence.gain.value = !bypass && project.audio.vocalClarity ? 3.2 : 0;
    nodes.compressor.ratio.value = !bypass && project.audio.vocalClarity ? 2.8 : 1;
    nodes.gain.gain.value = isMuted
      ? 0
      : bypass
        ? 1
        : Math.min(1.8, project.audio.narratorGain);
  }, [
    compareOriginal,
    isMuted,
    project.audio.denoise,
    project.audio.vocalClarity,
    project.audio.narratorGain,
  ]);

  // Synchronize external seek requests from timeline
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (Math.abs(v.currentTime - currentTime) > 0.08) {
      v.currentTime = Math.max(project.trim.startTime, Math.min(project.trim.endTime, currentTime));
    }
    const relTime = Math.max(0, currentTime - project.trim.startTime);
    if (bgmRef.current && Math.abs(bgmRef.current.currentTime - relTime) > 0.12) {
      bgmRef.current.currentTime = relTime;
    }
    if (sfxRef.current && Math.abs(sfxRef.current.currentTime - relTime) > 0.12) {
      sfxRef.current.currentTime = relTime;
    }
  }, [seekNonce]);

  // Play / Pause synchronization across Video, BGM, and SFX
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;

    if (isPlaying) {
      ensureVocalGraph();
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      if (v.currentTime < project.trim.startTime || v.currentTime >= project.trim.endTime - 0.05) {
        v.currentTime = project.trim.startTime;
      }
      const rel = Math.max(0, v.currentTime - project.trim.startTime);
      v.play().catch(() => onPlayStateChange(false));

      if (bgmRef.current && bgmUrl) {
        bgmRef.current.currentTime = rel;
        bgmRef.current.play().catch(() => {});
      }
      if (sfxRef.current && sfxUrl) {
        sfxRef.current.currentTime = rel;
        sfxRef.current.play().catch(() => {});
      }
    } else {
      v.pause();
      bgmRef.current?.pause();
      sfxRef.current?.pause();
    }
  }, [isPlaying, bgmUrl, sfxUrl, project.trim.startTime, project.trim.endTime]);

  // High-frequency animation loop while playing for silky smooth camera zoom & subtitle sync
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;

    const tick = () => {
      const v = videoRef.current;
      if (v) {
        if (v.currentTime >= project.trim.endTime) {
          v.currentTime = project.trim.startTime;
          if (bgmRef.current) bgmRef.current.currentTime = 0;
          if (sfxRef.current) sfxRef.current.currentTime = 0;
        }
        onTimeUpdate(v.currentTime);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, project.trim.startTime, project.trim.endTime, onTimeUpdate]);

  // Live BGM ducking & volume sync
  const activeCue = useMemo(
    () => findActiveSubtitle(project.subtitles.cues, currentTime),
    [project.subtitles.cues, currentTime]
  );

  useEffect(() => {
    const bgm = bgmRef.current;
    if (bgm) {
      const duckFactor =
        project.audio.autoDucking && activeCue ? 0.55 : 1.0;
      bgm.volume =
        isMuted || compareOriginal || project.audio.musicStyle === 'none'
          ? 0
          : Math.max(0, Math.min(1, project.audio.musicVolume * duckFactor));
    }
    const sfx = sfxRef.current;
    if (sfx) {
      sfx.volume =
        isMuted || compareOriginal || !project.audio.sfxEnabled
          ? 0
          : Math.max(0, Math.min(1, project.audio.sfxVolume));
    }
    if (videoRef.current && !vocalNodesRef.current) {
      videoRef.current.muted = isMuted;
      videoRef.current.volume = compareOriginal
        ? 0.9
        : Math.min(1, project.audio.narratorGain * 0.8);
    }
  }, [
    isMuted,
    compareOriginal,
    activeCue,
    project.audio.autoDucking,
    project.audio.musicStyle,
    project.audio.musicVolume,
    project.audio.sfxEnabled,
    project.audio.sfxVolume,
    project.audio.narratorGain,
  ]);

  const camera = useMemo(
    () =>
      compareOriginal
        ? { scale: 1, panX: 0, panY: 0 }
        : evaluateCameraAtTime(
            currentTime,
            project.cameraEnabled,
            project.cameraIntensity,
            project.cameraSegments
          ),
    [
      compareOriginal,
      currentTime,
      project.cameraEnabled,
      project.cameraIntensity,
      project.cameraSegments,
    ]
  );

  const cssFilter = useMemo(
    () => (compareOriginal ? 'none' : buildPreviewCssFilter(project.color)),
    [compareOriginal, project.color]
  );

  const showCtaNow =
    !compareOriginal &&
    project.cta.enabled &&
    currentTime >= project.cta.startTime &&
    currentTime <= project.cta.endTime;

  const activeBeat = useMemo(
    () =>
      project.storyBeats.find(
        (b) => currentTime >= b.startTime && currentTime <= b.endTime
      ),
    [project.storyBeats, currentTime]
  );

  const effectiveDuration = Math.max(0.5, project.trim.endTime - project.trim.startTime);

  const handleRestart = () => {
    const v = videoRef.current;
    if (v) v.currentTime = project.trim.startTime;
    if (bgmRef.current) bgmRef.current.currentTime = 0;
    if (sfxRef.current) sfxRef.current.currentTime = 0;
    onTimeUpdate(project.trim.startTime);
  };

  return (
    <section className="flex-1 min-w-0 flex flex-col items-center justify-between bg-[#0B0D10] px-6 py-4 overflow-hidden">
      {/* Stage Top Info Strip (Clean unboxed metadata + upload action) */}
      <div className="w-full max-w-[680px] flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-sm font-semibold text-[#F1F3F6] truncate">
            {project.title}
          </h1>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-[#8F96A3] font-mono tabular-nums">
            <span>9:16</span>
            <span aria-hidden="true">·</span>
            <span>1080 × 1920</span>
            <span aria-hidden="true">·</span>
            <span>30 FPS</span>
            <span aria-hidden="true">·</span>
            <span>{effectiveDuration.toFixed(1)} dtk</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#13161C] px-3 py-1.5 text-xs font-medium text-[#D5DAE3] transition-colors duration-150 hover:border-white/[0.2] hover:text-white disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5 text-[#8F96A3]" />
            <span>{isUploading ? 'Mengunggah…' : 'Ganti Video'}</span>
          </button>
        </div>
      </div>

      {/* Central 9:16 Vertical Monitor Frame */}
      <div className="relative my-3 flex-1 min-h-0 w-full flex items-center justify-center">
        <div
          className="relative h-full max-h-[540px] aspect-[9/16] overflow-hidden rounded-xl border border-white/[0.12] bg-black shadow-2xl"
          style={{ containerType: 'inline-size' }}
        >
          {/* Scaled & Graded Source Video */}
          <video
            ref={videoRef}
            src={project.sourceVideoUrl}
            playsInline
            preload="auto"
            onClick={() => onPlayStateChange(!isPlaying)}
            onEnded={() => {
              onPlayStateChange(false);
            }}
            className="h-full w-full object-cover cursor-pointer will-change-transform"
            style={{
              filter: cssFilter,
              transform: `scale(${camera.scale.toFixed(4)}) translate(${(camera.panX * 100).toFixed(2)}%, ${(camera.panY * 100).toFixed(2)}%)`,
              transition: isPlaying ? 'none' : 'transform 160ms ease-out',
            }}
          />

          {/* Subtle Warm Cinematic Highlight Glaze */}
          {!compareOriginal && project.color.warmth > 0 && (
            <div
              className="pointer-events-none absolute inset-0 mix-blend-soft-light"
              style={{
                background:
                  'linear-gradient(180deg, rgba(255,214,142,0.22) 0%, rgba(255,196,112,0.08) 55%, rgba(28,20,12,0.18) 100%)',
                opacity: Math.min(1, project.color.warmth / 16),
              }}
            />
          )}

          {/* Subtle Cinematic Vignette */}
          {!compareOriginal && project.color.vignette > 0.01 && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(ellipse at center, transparent 54%, rgba(8, 10, 14, ${(project.color.vignette * 1.15).toFixed(2)}) 100%)`,
              }}
            />
          )}

          {/* Live Synced Subtitle Overlay (White + Yellow Keyword Highlight) */}
          {!compareOriginal && project.subtitles.enabled && activeCue && (
            <div
              key={activeCue.id}
              className="pointer-events-none absolute inset-x-[8%] z-10 flex justify-center text-center"
              style={{
                top: `${project.subtitles.verticalPosition}%`,
                transform: 'translateY(-50%)',
              }}
            >
              <p
                className="font-display font-extrabold leading-[1.22] tracking-tight text-white"
                style={{
                  fontSize: `${Math.max(12, Math.round((project.subtitles.fontSize / 1080) * 100 * 10) / 10)}cqw`,
                  textShadow: project.subtitles.showShadow
                    ? '0 2px 10px rgba(0,0,0,0.82), 0 0 3px rgba(0,0,0,0.95), 1px 1px 0 rgba(12,14,18,0.95), -1px -1px 0 rgba(12,14,18,0.95)'
                    : '0 1px 3px rgba(0,0,0,0.9)',
                }}
              >
                {activeCue.text.split(/\s+/).map((word, idx) => {
                  const highlighted = isWordHighlighted(word, activeCue.highlightWords);
                  return (
                    <span
                      key={`${activeCue.id}-${idx}`}
                      style={{
                        color: highlighted ? project.subtitles.accentColor : '#FFFFFF',
                      }}
                    >
                      {word}
                      {idx < activeCue.text.split(/\s+/).length - 1 ? ' ' : ''}
                    </span>
                  );
                })}
              </p>
            </div>
          )}

          {/* Closing CTA Overlay (Subtle & Non-Pushy in Safe Lower Zone) */}
          {showCtaNow && project.cta.text.trim() && (
            <div
              className="pointer-events-none absolute inset-x-[9%] z-10 flex flex-col items-center text-center"
              style={{ top: '81.5%', transform: 'translateY(-50%)' }}
            >
              <div className="rounded-lg bg-[#0B0D10]/75 px-3 py-1.5 backdrop-blur-sm border border-white/[0.12]">
                <p
                  className="font-display font-bold leading-snug"
                  style={{
                    color: project.subtitles.accentColor,
                    fontSize: '3.7cqw',
                  }}
                >
                  {project.cta.text}
                </p>
                {project.cta.subtext.trim() && (
                  <p
                    className="mt-0.5 text-[#E5E9F0] leading-snug"
                    style={{ fontSize: '2.7cqw' }}
                  >
                    {project.cta.subtext}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* TikTok / Reels / Shorts Safe Zone Overlay */}
          {showSafeZone && (
            <div className="pointer-events-none absolute inset-0 z-20">
              {/* Top UI Margin */}
              <div className="absolute inset-x-0 top-0 h-[10%] border-b border-dashed border-[#F5B82E]/50 bg-[#0B0D10]/25 flex items-end justify-center pb-1">
                <span className="text-[9px] font-mono text-[#F5B82E]">Area Atas Platform</span>
              </div>
              {/* Right Action Buttons Column (Like, Comment, Save, Share) */}
              <div className="absolute right-0 top-[46%] bottom-[16%] w-[16%] border-l border-y border-dashed border-[#F5B82E]/50 bg-[#0B0D10]/25 flex items-center justify-center">
                <span className="text-[8px] font-mono text-[#F5B82E] -rotate-90 whitespace-nowrap">
                  Tombol Reels
                </span>
              </div>
              {/* Bottom Caption & Audio Bar */}
              <div className="absolute inset-x-0 bottom-0 h-[16%] border-t border-dashed border-[#F5B82E]/50 bg-[#0B0D10]/30 flex items-start justify-center pt-1">
                <span className="text-[9px] font-mono text-[#F5B82E]">
                  Zona Caption & Audio
                </span>
              </div>
            </div>
          )}

          {/* Subtle Mode Indicator only when comparing original */}
          {compareOriginal && (
            <div className="pointer-events-none absolute top-3 left-3 z-20 rounded bg-[#0B0D10]/80 px-2 py-1 text-[11px] font-medium text-[#D5DAE3] border border-white/15">
              Video Asli (Tanpa Edit)
            </div>
          )}
        </div>

        {/* Hidden Synced Studio Audio Elements */}
        {bgmUrl && <audio ref={bgmRef} src={bgmUrl} preload="auto" loop />}
        {sfxUrl && <audio ref={sfxRef} src={sfxUrl} preload="auto" />}
      </div>

      {/* Stage Transport Controls */}
      <div className="w-full max-w-[680px] flex items-center justify-between gap-4 border-t border-white/[0.08] pt-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onPlayStateChange(!isPlaying)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#F5B82E] text-[#0B0D10] transition-colors duration-150 hover:bg-[#FACC15] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]"
            aria-label={isPlaying ? 'Jeda pratinjau' : 'Putar pratinjau'}
          >
            {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={handleRestart}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-[#13161C] text-[#B8C0CC] transition-colors duration-150 hover:text-white hover:border-white/[0.18] cursor-pointer"
            aria-label="Putar ulang dari awal"
            title="Putar ulang dari awal"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsMuted((m) => !m)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-[#13161C] text-[#B8C0CC] transition-colors duration-150 hover:text-white hover:border-white/[0.18] cursor-pointer"
            aria-label={isMuted ? 'Nyalakan suara' : 'Bisukan suara'}
            title={isMuted ? 'Nyalakan suara' : 'Bisukan suara'}
          >
            {isMuted ? <VolumeX className="h-4 w-4 text-[#EF4444]" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <div className="ml-2 font-mono text-xs tabular-nums text-[#D5DAE3]">
            <span>{formatTimecode(currentTime)}</span>
            <span className="mx-1.5 text-[#586070]">/</span>
            <span className="text-[#8F96A3]">{formatTimecode(project.duration)}</span>
          </div>
        </div>

        {/* Active Beat Context */}
        <div className="hidden sm:block text-xs text-[#8F96A3] truncate max-w-[190px]">
          {activeBeat ? activeBeat.title : 'Siap diputar'}
        </div>

        {/* Compare & Safe Zone Toggles */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCompareOriginal((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              compareOriginal
                ? 'border-[#F5B82E]/60 bg-[#F5B82E]/15 text-[#FDE68A]'
                : 'border-white/[0.08] bg-[#13161C] text-[#B8C0CC] hover:text-white'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{compareOriginal ? 'Lihat Hasil Edit' : 'Bandingkan Asli'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSafeZone((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              showSafeZone
                ? 'border-[#F5B82E]/60 bg-[#F5B82E]/15 text-[#FDE68A]'
                : 'border-white/[0.08] bg-[#13161C] text-[#B8C0CC] hover:text-white'
            }`}
          >
            <Grid2x2 className="h-3.5 w-3.5" />
            <span>Area Aman</span>
          </button>
        </div>
      </div>
    </section>
  );
}
