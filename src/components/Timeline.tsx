import type { MouseEvent } from 'react';
import { useRef } from 'react';
import { MUSIC_STYLE_META, type EditProject } from '../types/editor';
import { formatTimecode } from '../utils/previewMath';

interface TimelineProps {
  project: EditProject;
  currentTime: number;
  selectedSubtitleId: string | null;
  onSeek: (time: number) => void;
  onSelectSubtitle: (id: string) => void;
  onSelectCameraSegment: (id: string) => void;
  onSelectStoryBeat: (id: string) => void;
}

const PHASE_STYLES: Record<string, string> = {
  hook: 'bg-[#F5B82E]/20 border-[#F5B82E]/45 text-[#FDE68A]',
  build: 'bg-sky-500/15 border-sky-400/35 text-sky-200',
  climax: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200',
  cta: 'bg-amber-500/15 border-amber-400/40 text-amber-200',
};

export function Timeline({
  project,
  currentTime,
  selectedSubtitleId,
  onSeek,
  onSelectSubtitle,
  onSelectCameraSegment,
  onSelectStoryBeat,
}: TimelineProps) {
  const trackAreaRef = useRef<HTMLDivElement | null>(null);
  const duration = Math.max(1, project.duration);
  const playheadPct = Math.max(0, Math.min(100, (currentTime / duration) * 100));

  const ticks = [];
  const step = duration <= 12 ? 1 : duration <= 30 ? 2 : 5;
  for (let t = 0; t <= duration + 0.001; t += step) {
    ticks.push(Math.min(duration, Number(t.toFixed(1))));
  }

  const seekFromPointer = (e: MouseEvent<HTMLDivElement>) => {
    const el = trackAreaRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(Number((ratio * duration).toFixed(2)));
  };

  return (
    <section
      aria-label="Timeline penyuntingan"
      className="h-[196px] shrink-0 border-t border-white/[0.08] bg-[#101318] flex flex-col select-none"
    >
      {/* Timeline Ruler Row */}
      <div className="h-8 border-b border-white/[0.06] flex items-center">
        <div className="w-32 shrink-0 px-4 text-[11px] font-mono tabular-nums text-[#8F96A3] border-r border-white/[0.06] h-full flex items-center">
          {formatTimecode(currentTime)}
        </div>
        <div
          ref={trackAreaRef}
          onClick={seekFromPointer}
          className="relative flex-1 h-full cursor-pointer overflow-hidden"
        >
          {ticks.map((t) => {
            const pct = (t / duration) * 100;
            return (
              <div
                key={t}
                className="absolute top-0 bottom-0 flex flex-col justify-between"
                style={{ left: `${pct}%` }}
              >
                <span className="pl-1 pt-1 text-[10px] font-mono tabular-nums text-[#6B7280]">
                  {t}s
                </span>
                <span className="h-1.5 w-px bg-white/[0.16]" />
              </div>
            );
          })}
          {/* Playhead Cap */}
          <div
            className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#F5B82E] z-20"
            style={{ left: `${playheadPct}%` }}
          >
            <div className=" -ml-[4px] h-2.5 w-2.5 rounded-b-sm bg-[#F5B82E]" />
          </div>
        </div>
      </div>

      {/* 4 Multi-Track Lanes */}
      <div className="flex-1 flex flex-col divide-y divide-white/[0.05] overflow-hidden">
        {/* Track 1: Video & Camera Motion */}
        <div className="flex-1 flex items-center">
          <div className="w-32 shrink-0 px-4 text-xs text-[#9BA3B0] border-r border-white/[0.06] h-full flex items-center">
            Kamera
          </div>
          <div
            onClick={seekFromPointer}
            className="relative flex-1 h-full px-0.5 py-1.5 cursor-pointer"
          >
            {project.cameraSegments.map((seg) => {
              const left = (seg.startTime / duration) * 100;
              const width = Math.max(2, ((seg.endTime - seg.startTime) / duration) * 100);
              return (
                <button
                  key={seg.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSeek(seg.startTime);
                    onSelectCameraSegment(seg.id);
                  }}
                  style={{ left: `${left}%`, width: `${width}%` }}
                  className={`absolute top-1 bottom-1 rounded border px-2 text-left text-[11px] font-medium truncate transition-colors cursor-pointer ${
                    project.cameraEnabled
                      ? 'border-white/[0.14] bg-[#1B202A] text-[#E5E9F0] hover:border-[#F5B82E]/50'
                      : 'border-white/[0.06] bg-[#14171E] text-[#6B7280]'
                  }`}
                >
                  {seg.label} ({seg.startScale.toFixed(2)}×→{seg.endScale.toFixed(2)}×)
                </button>
              );
            })}
            <div
              className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#F5B82E] z-10"
              style={{ left: `${playheadPct}%` }}
            />
          </div>
        </div>

        {/* Track 2: Storytelling Beats */}
        <div className="flex-1 flex items-center">
          <div className="w-32 shrink-0 px-4 text-xs text-[#9BA3B0] border-r border-white/[0.06] h-full flex items-center">
            Babak Cerita
          </div>
          <div
            onClick={seekFromPointer}
            className="relative flex-1 h-full px-0.5 py-1.5 cursor-pointer"
          >
            {project.storyBeats.map((beat) => {
              const left = (beat.startTime / duration) * 100;
              const width = Math.max(2, ((beat.endTime - beat.startTime) / duration) * 100);
              return (
                <button
                  key={beat.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSeek(beat.startTime);
                    onSelectStoryBeat(beat.id);
                  }}
                  style={{ left: `${left}%`, width: `${width}%` }}
                  className={`absolute top-1 bottom-1 rounded border px-2 text-left text-[11px] font-medium truncate cursor-pointer ${
                    PHASE_STYLES[beat.phase] || 'bg-white/10 border-white/20 text-white'
                  }`}
                >
                  {beat.title}
                </button>
              );
            })}
            <div
              className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#F5B82E] z-10"
              style={{ left: `${playheadPct}%` }}
            />
          </div>
        </div>

        {/* Track 3: Synced Subtitles */}
        <div className="flex-1 flex items-center">
          <div className="w-32 shrink-0 px-4 text-xs text-[#9BA3B0] border-r border-white/[0.06] h-full flex items-center">
            Subtitle
          </div>
          <div
            onClick={seekFromPointer}
            className="relative flex-1 h-full px-0.5 py-1.5 cursor-pointer"
          >
            {project.subtitles.cues.map((cue) => {
              const left = (cue.startTime / duration) * 100;
              const width = Math.max(2, ((cue.endTime - cue.startTime) / duration) * 100);
              const selected = selectedSubtitleId === cue.id;
              return (
                <button
                  key={cue.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSeek(cue.startTime + 0.05);
                    onSelectSubtitle(cue.id);
                  }}
                  style={{ left: `${left}%`, width: `${width}%` }}
                  className={`absolute top-1 bottom-1 rounded border px-2 text-left text-[11px] truncate transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#F5B82E] bg-[#F5B82E]/20 text-white'
                      : project.subtitles.enabled
                        ? 'border-white/[0.12] bg-[#181C24] text-[#D5DAE3] hover:border-white/[0.28]'
                        : 'border-white/[0.05] bg-[#13161C] text-[#586070]'
                  }`}
                >
                  {cue.text}
                </button>
              );
            })}
            <div
              className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#F5B82E] z-10"
              style={{ left: `${playheadPct}%` }}
            />
          </div>
        </div>

        {/* Track 4: Mastered Audio + Reflective Acoustic BGM + SFX */}
        <div className="flex-1 flex items-center">
          <div className="w-32 shrink-0 px-4 text-xs text-[#9BA3B0] border-r border-white/[0.06] h-full flex items-center">
            Audio & Musik
          </div>
          <div
            onClick={seekFromPointer}
            className="relative flex-1 h-full px-0.5 py-1.5 cursor-pointer"
          >
            <div
              style={{
                left: `${(project.trim.startTime / duration) * 100}%`,
                width: `${Math.max(4, ((project.trim.endTime - project.trim.startTime) / duration) * 100)}%`,
              }}
              className="absolute top-1 bottom-1 rounded border border-white/[0.1] bg-[#161B22] px-2.5 flex items-center justify-between text-[11px] text-[#9BA3B0] overflow-hidden"
            >
              <span className="truncate">
                Vokal {project.audio.denoise ? 'Jernih' : 'Asli'} ·{' '}
                {MUSIC_STYLE_META[project.audio.musicStyle].label}
                {project.audio.sfxEnabled ? ' · SFX Aktif' : ''}
              </span>
              <span className="font-mono text-[10px] tabular-nums text-[#6B7280] shrink-0 ml-2">
                {project.audio.normalizeLoudness ? '-14 LUFS' : 'Manual'}
              </span>
            </div>
            <div
              className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#F5B82E] z-10"
              style={{ left: `${playheadPct}%` }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
