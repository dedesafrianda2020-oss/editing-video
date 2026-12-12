import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  COLOR_PRESETS,
  MUSIC_STYLE_META,
  type ColorGradePresetId,
  type EditProject,
  type MusicStyleId,
  type SubtitleAnimationId,
} from '../types/editor';
import { isWordHighlighted, normalizeHighlightToken } from '../utils/previewMath';

export type InspectorTab = 'visual' | 'audio' | 'subtitle' | 'retensi';

interface InspectorPanelProps {
  project: EditProject;
  activeTab: InspectorTab;
  selectedSubtitleId: string | null;
  onSelectTab: (tab: InspectorTab) => void;
  onChangeProject: (updater: (prev: EditProject) => EditProject) => void;
  onSeek: (time: number) => void;
  onSelectSubtitle: (id: string | null) => void;
  onResetDefault: () => void;
}

const TABS: { id: InspectorTab; label: string }[] = [
  { id: 'visual', label: 'Visual' },
  { id: 'audio', label: 'Audio' },
  { id: 'subtitle', label: 'Subtitle' },
  { id: 'retensi', label: 'Retensi' },
];

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex items-start justify-between gap-3 py-2 cursor-pointer">
      <div className="min-w-0">
        <span className="block text-xs font-medium text-[#E5E9F0]">{label}</span>
        {description && (
          <span className="mt-0.5 block text-[11px] leading-relaxed text-[#7F8796]">
            {description}
          </span>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150 cursor-pointer ${
          checked ? 'bg-[#F5B82E]' : 'bg-white/[0.14]'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-[#0B0D10] transition-transform duration-150 ${
            checked ? 'translate-x-4.5' : 'translate-x-0.5'
          }`}
        />
      </button>
    </label>
  );
}

function SliderRow({
  label,
  valueText,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (next: number) => void;
}) {
  return (
    <div className="py-1.5">
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className="text-[#B8C0CC]">{label}</span>
        <span className="font-mono text-[11px] tabular-nums text-[#8F96A3]">{valueText}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-slider w-full"
      />
    </div>
  );
}

export function InspectorPanel({
  project,
  activeTab,
  selectedSubtitleId,
  onSelectTab,
  onChangeProject,
  onSeek,
  onSelectSubtitle,
  onResetDefault,
}: InspectorPanelProps) {
  const applyColorPreset = (presetId: ColorGradePresetId) => {
    const preset = COLOR_PRESETS[presetId];
    onChangeProject((prev) => ({
      ...prev,
      color: {
        preset: presetId,
        ...preset.values,
      },
    }));
  };

  const toggleHighlightWord = (cueId: string, word: string) => {
    onChangeProject((prev) => ({
      ...prev,
      subtitles: {
        ...prev.subtitles,
        cues: prev.subtitles.cues.map((cue) => {
          if (cue.id !== cueId) return cue;
          const norm = normalizeHighlightToken(word);
          const already = isWordHighlighted(word, cue.highlightWords);
          return {
            ...cue,
            highlightWords: already
              ? cue.highlightWords.filter(
                  (w) => normalizeHighlightToken(w) !== norm && w.toLowerCase() !== word.toLowerCase()
                )
              : [...cue.highlightWords, word],
          };
        }),
      },
    }));
  };

  const addSubtitleCue = () => {
    const lastEnd =
      project.subtitles.cues.length > 0
        ? project.subtitles.cues[project.subtitles.cues.length - 1].endTime
        : 0;
    const startTime = Math.min(Math.max(0, project.duration - 1.2), Number(lastEnd.toFixed(2)));
    const endTime = Math.min(project.duration, Number((startTime + 1.2).toFixed(2)));
    const newId = `sub-${Date.now()}`;
    onChangeProject((prev) => ({
      ...prev,
      subtitles: {
        ...prev.subtitles,
        cues: [
          ...prev.subtitles.cues,
          {
            id: newId,
            startTime,
            endTime,
            text: 'Teks subtitle baru',
            highlightWords: ['baru'],
          },
        ],
      },
    }));
    onSelectSubtitle(newId);
    onSeek(startTime);
  };

  return (
    <aside className="w-full lg:w-[368px] shrink-0 border-r border-white/[0.08] bg-[#13161C] flex flex-col overflow-hidden">
      {/* Segmented Control Tabs */}
      <div className="p-3 border-b border-white/[0.08]">
        <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#0B0D10] p-1 border border-white/[0.06]">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`rounded-md py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#1D222C] text-[#F5B82E]'
                    : 'text-[#8F96A3] hover:text-[#E5E9F0]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Inspector Content */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-6">
        {activeTab === 'visual' && (
          <>
            {/* Color Grading Presets */}
            <div>
              <h2 className="font-display text-xs font-semibold text-[#F1F3F6] mb-2.5">
                Color Grading Sinematik
              </h2>
              <div className="grid grid-cols-1 gap-1.5">
                {(Object.keys(COLOR_PRESETS) as ColorGradePresetId[]).map((presetId) => {
                  const item = COLOR_PRESETS[presetId];
                  const selected = project.color.preset === presetId;
                  return (
                    <button
                      key={presetId}
                      type="button"
                      onClick={() => applyColorPreset(presetId)}
                      className={`w-full rounded-lg border px-3 py-2.5 text-left transition-colors duration-150 cursor-pointer ${
                        selected
                          ? 'border-[#F5B82E]/70 bg-[#F5B82E]/[0.08]'
                          : 'border-white/[0.07] bg-[#171B22] hover:border-white/[0.16]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-semibold ${
                            selected ? 'text-[#FDE68A]' : 'text-[#E5E9F0]'
                          }`}
                        >
                          {item.label}
                        </span>
                        {selected && (
                          <span className="text-[10px] font-medium text-[#F5B82E]">Aktif</span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-[#8F96A3]">
                        {item.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Fine Color Controls */}
            <div className="border-t border-white/[0.07] pt-4">
              <h3 className="font-display text-xs font-semibold text-[#F1F3F6] mb-2">
                Penyesuaian Halus
              </h3>
              <SliderRow
                label="Kehangatan Warna"
                valueText={`${project.color.warmth > 0 ? '+' : ''}${project.color.warmth}`}
                min={-20}
                max={24}
                step={1}
                value={project.color.warmth}
                onChange={(v) =>
                  onChangeProject((p) => ({ ...p, color: { ...p.color, warmth: v } }))
                }
              />
              <SliderRow
                label="Kontras"
                valueText={`${Math.round(project.color.contrast * 100)}%`}
                min={0.88}
                max={1.24}
                step={0.01}
                value={project.color.contrast}
                onChange={(v) =>
                  onChangeProject((p) => ({ ...p, color: { ...p.color, contrast: v } }))
                }
              />
              <SliderRow
                label="Saturasi"
                valueText={`${Math.round(project.color.saturation * 100)}%`}
                min={0.78}
                max={1.32}
                step={0.01}
                value={project.color.saturation}
                onChange={(v) =>
                  onChangeProject((p) => ({ ...p, color: { ...p.color, saturation: v } }))
                }
              />
              <SliderRow
                label="Ketajaman Detail"
                valueText={project.color.sharpen.toFixed(2)}
                min={0}
                max={1.2}
                step={0.05}
                value={project.color.sharpen}
                onChange={(v) =>
                  onChangeProject((p) => ({ ...p, color: { ...p.color, sharpen: v } }))
                }
              />
              <SliderRow
                label="Vignette Sinematik"
                valueText={`${Math.round(project.color.vignette * 100)}%`}
                min={0}
                max={0.45}
                step={0.02}
                value={project.color.vignette}
                onChange={(v) =>
                  onChangeProject((p) => ({ ...p, color: { ...p.color, vignette: v } }))
                }
              />
            </div>

            {/* Camera Motion */}
            <div className="border-t border-white/[0.07] pt-4">
              <h3 className="font-display text-xs font-semibold text-[#F1F3F6] mb-1">
                Gerak Kamera Dinamis
              </h3>
              <ToggleRow
                label="Zoom-In & Pull-Out Halus"
                description="Menjaga dinamika visual di setiap pergantian babak tanpa mendistorsi objek asli."
                checked={project.cameraEnabled}
                onChange={(v) => onChangeProject((p) => ({ ...p, cameraEnabled: v }))}
              />
              {project.cameraEnabled && (
                <>
                  <SliderRow
                    label="Intensitas Gerak"
                    valueText={`${Math.round(project.cameraIntensity * 100)}%`}
                    min={0.2}
                    max={1.4}
                    step={0.05}
                    value={project.cameraIntensity}
                    onChange={(v) => onChangeProject((p) => ({ ...p, cameraIntensity: v }))}
                  />
                  <div className="mt-2 space-y-1.5">
                    {project.cameraSegments.map((seg) => (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => onSeek(seg.startTime)}
                        className="w-full rounded-md border border-white/[0.07] bg-[#171B22] px-2.5 py-2 text-left hover:border-white/[0.18] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#E5E9F0]">{seg.label}</span>
                          <span className="font-mono text-[11px] tabular-nums text-[#8F96A3]">
                            {seg.startTime.toFixed(1)}s–{seg.endTime.toFixed(1)}s
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[#F5B82E]/90">
                          Skala {seg.startScale.toFixed(2)}× → {seg.endScale.toFixed(2)}×
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Trim Range */}
            <div className="border-t border-white/[0.07] pt-4">
              <h3 className="font-display text-xs font-semibold text-[#F1F3F6] mb-2">
                Pemangkasan Awal & Akhir
              </h3>
              <SliderRow
                label="Mulai Video"
                valueText={`${project.trim.startTime.toFixed(1)} dtk`}
                min={0}
                max={Math.max(0, project.trim.endTime - 1)}
                step={0.1}
                value={project.trim.startTime}
                onChange={(v) => {
                  onChangeProject((p) => ({
                    ...p,
                    trim: { ...p.trim, startTime: v },
                  }));
                  onSeek(v);
                }}
              />
              <SliderRow
                label="Akhir Video"
                valueText={`${project.trim.endTime.toFixed(1)} dtk`}
                min={Math.min(project.duration, project.trim.startTime + 1)}
                max={project.duration}
                step={0.1}
                value={project.trim.endTime}
                onChange={(v) =>
                  onChangeProject((p) => ({
                    ...p,
                    trim: { ...p.trim, endTime: v },
                  }))
                }
              />
            </div>
          </>
        )}

        {activeTab === 'audio' && (
          <>
            {/* Vocal Mastering */}
            <div>
              <h2 className="font-display text-xs font-semibold text-[#F1F3F6] mb-1">
                Kejernihan Suara Narator
              </h2>
              <ToggleRow
                label="Bersihkan Noise Latar"
                description="Filter high-pass 85 Hz dan peredam desis FFT."
                checked={project.audio.denoise}
                onChange={(v) =>
                  onChangeProject((p) => ({ ...p, audio: { ...p.audio, denoise: v } }))
                }
              />
              <ToggleRow
                label="Tingkatkan Kejernihan Vokal"
                description="Penegasan pita suara 3,1 kHz dan kompresor lembut agar narasi menonjol."
                checked={project.audio.vocalClarity}
                onChange={(v) =>
                  onChangeProject((p) => ({ ...p, audio: { ...p.audio, vocalClarity: v } }))
                }
              />
              <ToggleRow
                label="Normalisasi Anti-Pecah (-14 LUFS)"
                description="Menjaga volume seimbang sesuai standar TikTok & Reels tanpa distorsi."
                checked={project.audio.normalizeLoudness}
                onChange={(v) =>
                  onChangeProject((p) => ({
                    ...p,
                    audio: { ...p.audio, normalizeLoudness: v },
                  }))
                }
              />
              <SliderRow
                label="Dominasi Volume Narator"
                valueText={`${Math.round(project.audio.narratorGain * 100)}%`}
                min={0.6}
                max={1.8}
                step={0.05}
                value={project.audio.narratorGain}
                onChange={(v) =>
                  onChangeProject((p) => ({ ...p, audio: { ...p.audio, narratorGain: v } }))
                }
              />
            </div>

            {/* Background Music */}
            <div className="border-t border-white/[0.07] pt-4">
              <h3 className="font-display text-xs font-semibold text-[#F1F3F6] mb-2.5">
                Musik Latar Studio
              </h3>
              <div className="space-y-1.5">
                {(Object.keys(MUSIC_STYLE_META) as MusicStyleId[]).map((styleId) => {
                  const meta = MUSIC_STYLE_META[styleId];
                  const active = project.audio.musicStyle === styleId;
                  return (
                    <button
                      key={styleId}
                      type="button"
                      onClick={() =>
                        onChangeProject((p) => ({
                          ...p,
                          audio: { ...p.audio, musicStyle: styleId },
                        }))
                      }
                      className={`w-full rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#F5B82E]/70 bg-[#F5B82E]/[0.08]'
                          : 'border-white/[0.07] bg-[#171B22] hover:border-white/[0.16]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-semibold ${
                            active ? 'text-[#FDE68A]' : 'text-[#E5E9F0]'
                          }`}
                        >
                          {meta.label}
                        </span>
                        <span className="font-mono text-[10px] text-[#7F8796]">{meta.bpm}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-[#8F96A3]">
                        {meta.description}
                      </p>
                    </button>
                  );
                })}
              </div>

              {project.audio.musicStyle !== 'none' && (
                <div className="mt-3 space-y-1">
                  <SliderRow
                    label="Volume Musik Latar"
                    valueText={`${Math.round(project.audio.musicVolume * 100)}%`}
                    min={0.05}
                    max={0.45}
                    step={0.01}
                    value={project.audio.musicVolume}
                    onChange={(v) =>
                      onChangeProject((p) => ({ ...p, audio: { ...p.audio, musicVolume: v } }))
                    }
                  />
                  <ToggleRow
                    label="Auto-Ducking Musik"
                    description="Menurunkan musik otomatis saat narator berbicara agar suara selalu jernih."
                    checked={project.audio.autoDucking}
                    onChange={(v) =>
                      onChangeProject((p) => ({ ...p, audio: { ...p.audio, autoDucking: v } }))
                    }
                  />
                </div>
              )}
            </div>

            {/* Subtle SFX */}
            <div className="border-t border-white/[0.07] pt-4">
              <h3 className="font-display text-xs font-semibold text-[#F1F3F6] mb-1">
                Efek Suara Penguat Momen
              </h3>
              <ToggleRow
                label="Aksen SFX Halus"
                description="Kilau lembut di transisi sajadah, swell di klimaks doa, dan nada lembut di CTA."
                checked={project.audio.sfxEnabled}
                onChange={(v) =>
                  onChangeProject((p) => ({ ...p, audio: { ...p.audio, sfxEnabled: v } }))
                }
              />
              {project.audio.sfxEnabled && (
                <SliderRow
                  label="Volume Efek Suara"
                  valueText={`${Math.round(project.audio.sfxVolume * 100)}%`}
                  min={0.05}
                  max={0.55}
                  step={0.02}
                  value={project.audio.sfxVolume}
                  onChange={(v) =>
                    onChangeProject((p) => ({ ...p, audio: { ...p.audio, sfxVolume: v } }))
                  }
                />
              )}
            </div>
          </>
        )}

        {activeTab === 'subtitle' && (
          <>
            {/* Subtitle Global Styling */}
            <div>
              <h2 className="font-display text-xs font-semibold text-[#F1F3F6] mb-1">
                Pengaturan Subtitle & Teks
              </h2>
              <ToggleRow
                label="Tampilkan Subtitle Tersinkronisasi"
                description="Font modern tebal, putih dengan aksen kuning pada kata kunci emosional."
                checked={project.subtitles.enabled}
                onChange={(v) =>
                  onChangeProject((p) => ({
                    ...p,
                    subtitles: { ...p.subtitles, enabled: v },
                  }))
                }
              />

              {project.subtitles.enabled && (
                <div className="mt-2 space-y-2">
                  <SliderRow
                    label="Ukuran Huruf (1080p)"
                    valueText={`${project.subtitles.fontSize} px`}
                    min={42}
                    max={70}
                    step={2}
                    value={project.subtitles.fontSize}
                    onChange={(v) =>
                      onChangeProject((p) => ({
                        ...p,
                        subtitles: { ...p.subtitles, fontSize: v },
                      }))
                    }
                  />
                  <SliderRow
                    label="Posisi Vertikal Aman"
                    valueText={`${project.subtitles.verticalPosition}%`}
                    min={24}
                    max={80}
                    step={1}
                    value={project.subtitles.verticalPosition}
                    onChange={(v) =>
                      onChangeProject((p) => ({
                        ...p,
                        subtitles: { ...p.subtitles, verticalPosition: v },
                      }))
                    }
                  />

                  <div className="pt-1">
                    <span className="block text-xs text-[#B8C0CC] mb-1.5">Animasi Masuk</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'fade_up', label: 'Naik Halus' },
                          { id: 'soft_pop', label: 'Pop Lembut' },
                          { id: 'clean_fade', label: 'Fade Bersih' },
                        ] as { id: SubtitleAnimationId; label: string }[]
                      ).map((anim) => (
                        <button
                          key={anim.id}
                          type="button"
                          onClick={() =>
                            onChangeProject((p) => ({
                              ...p,
                              subtitles: { ...p.subtitles, animation: anim.id },
                            }))
                          }
                          className={`rounded-md border py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                            project.subtitles.animation === anim.id
                              ? 'border-[#F5B82E]/70 bg-[#F5B82E]/15 text-[#FDE68A]'
                              : 'border-white/[0.08] bg-[#171B22] text-[#9BA3B0] hover:text-white'
                          }`}
                        >
                          {anim.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Interactive Subtitle Cue List */}
            <div className="border-t border-white/[0.07] pt-4">
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="font-display text-xs font-semibold text-[#F1F3F6]">
                  Daftar Baris Subtitle
                </h3>
                <button
                  type="button"
                  onClick={addSubtitleCue}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#F5B82E] hover:text-[#FACC15] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah</span>
                </button>
              </div>
              <p className="mb-3 text-[11px] text-[#7F8796]">
                Klik kata di bawah setiap baris untuk menyalakan atau mematikan sorotan warna kuning.
              </p>

              <div className="space-y-2.5">
                {project.subtitles.cues.map((cue) => {
                  const isSel = selectedSubtitleId === cue.id;
                  const words = cue.text.trim().split(/\s+/).filter(Boolean);
                  return (
                    <div
                      key={cue.id}
                      onClick={() => {
                        onSelectSubtitle(cue.id);
                        onSeek(cue.startTime + 0.05);
                      }}
                      className={`rounded-lg border p-2.5 transition-colors cursor-pointer ${
                        isSel
                          ? 'border-[#F5B82E]/70 bg-[#1B1F28]'
                          : 'border-white/[0.08] bg-[#171B22] hover:border-white/[0.16]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
                          <input
                            type="number"
                            step={0.1}
                            min={0}
                            max={project.duration}
                            value={cue.startTime}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              const val = Math.max(0, Math.min(cue.endTime - 0.1, Number(e.target.value) || 0));
                              onChangeProject((p) => ({
                                ...p,
                                subtitles: {
                                  ...p.subtitles,
                                  cues: p.subtitles.cues.map((c) =>
                                    c.id === cue.id ? { ...c, startTime: val } : c
                                  ),
                                },
                              }));
                            }}
                            className="w-14 rounded bg-[#0B0D10] border border-white/[0.1] px-1.5 py-0.5 text-[#E5E9F0]"
                          />
                          <span className="text-[#586070]">–</span>
                          <input
                            type="number"
                            step={0.1}
                            min={0}
                            max={project.duration}
                            value={cue.endTime}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              const val = Math.max(cue.startTime + 0.1, Math.min(project.duration, Number(e.target.value) || 0));
                              onChangeProject((p) => ({
                                ...p,
                                subtitles: {
                                  ...p.subtitles,
                                  cues: p.subtitles.cues.map((c) =>
                                    c.id === cue.id ? { ...c, endTime: val } : c
                                  ),
                                },
                              }));
                            }}
                            className="w-14 rounded bg-[#0B0D10] border border-white/[0.1] px-1.5 py-0.5 text-[#E5E9F0]"
                          />
                          <span className="text-[#6B7280]">dtk</span>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onChangeProject((p) => ({
                              ...p,
                              subtitles: {
                                ...p.subtitles,
                                cues: p.subtitles.cues.filter((c) => c.id !== cue.id),
                              },
                            }));
                          }}
                          className="text-[#6B7280] hover:text-[#EF4444] p-1 cursor-pointer"
                          aria-label="Hapus baris subtitle"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <input
                        type="text"
                        value={cue.text}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const val = e.target.value;
                          onChangeProject((p) => ({
                            ...p,
                            subtitles: {
                              ...p.subtitles,
                              cues: p.subtitles.cues.map((c) =>
                                c.id === cue.id ? { ...c, text: val } : c
                              ),
                            },
                          }));
                        }}
                        className="w-full rounded bg-[#0B0D10] border border-white/[0.1] px-2.5 py-1.5 text-xs text-white focus:border-[#F5B82E] focus:outline-none"
                      />

                      {/* Clickable word toggles for yellow accent */}
                      {words.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {words.map((word, idx) => {
                            const active = isWordHighlighted(word, cue.highlightWords);
                            return (
                              <button
                                key={`${cue.id}-w-${idx}`}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleHighlightWord(cue.id, word);
                                }}
                                className={`rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[#FACC15]/20 text-[#FACC15] border border-[#FACC15]/50'
                                    : 'bg-white/[0.04] text-[#9BA3B0] border border-transparent hover:text-white'
                                }`}
                              >
                                {word}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Closing CTA Settings */}
            <div className="border-t border-white/[0.07] pt-4">
              <h3 className="font-display text-xs font-semibold text-[#F1F3F6] mb-1">
                CTA Penutup
              </h3>
              <ToggleRow
                label="Tampilkan CTA Halus di Akhir"
                description="Ditempatkan di zona aman bawah agar tidak menutupi karakter."
                checked={project.cta.enabled}
                onChange={(v) =>
                  onChangeProject((p) => ({ ...p, cta: { ...p.cta, enabled: v } }))
                }
              />
              {project.cta.enabled && (
                <div className="mt-2 space-y-2.5">
                  <div>
                    <label className="block text-[11px] text-[#8F96A3] mb-1">
                      Pesan Utama CTA
                    </label>
                    <input
                      type="text"
                      value={project.cta.text}
                      onChange={(e) =>
                        onChangeProject((p) => ({
                          ...p,
                          cta: { ...p.cta, text: e.target.value },
                        }))
                      }
                      className="w-full rounded-md bg-[#0B0D10] border border-white/[0.1] px-2.5 py-1.5 text-xs text-white focus:border-[#F5B82E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#8F96A3] mb-1">
                      Keterangan Tambahan
                    </label>
                    <input
                      type="text"
                      value={project.cta.subtext}
                      onChange={(e) =>
                        onChangeProject((p) => ({
                          ...p,
                          cta: { ...p.cta, subtext: e.target.value },
                        }))
                      }
                      className="w-full rounded-md bg-[#0B0D10] border border-white/[0.1] px-2.5 py-1.5 text-xs text-white focus:border-[#F5B82E] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'retensi' && (
          <>
            <div>
              <h2 className="font-display text-xs font-semibold text-[#F1F3F6] mb-1.5">
                Strategi Retensi & Storytelling
              </h2>
              <p className="text-xs leading-relaxed text-[#9BA3B0]">{project.summary}</p>
            </div>

            <div className="space-y-2.5 border-t border-white/[0.07] pt-4">
              {project.storyBeats.map((beat, idx) => (
                <button
                  key={beat.id}
                  type="button"
                  onClick={() => onSeek(beat.startTime)}
                  className="w-full rounded-lg border border-white/[0.08] bg-[#171B22] p-3 text-left hover:border-[#F5B82E]/50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xs font-semibold text-[#F1F3F6]">
                      0{idx + 1}. {beat.title}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#F5B82E]">
                      {beat.startTime.toFixed(1)}s–{beat.endTime.toFixed(1)}s
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#B8C0CC]">
                    {beat.visualNote}
                  </p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#8F96A3]">
                    Retensi: {beat.retentionReason}
                  </p>
                </button>
              ))}
            </div>

            {project.directorNotes.length > 0 && (
              <div className="border-t border-white/[0.07] pt-4">
                <h3 className="font-display text-xs font-semibold text-[#F1F3F6] mb-2">
                  Catatan Editor Senior
                </h3>
                <ul className="space-y-2">
                  {project.directorNotes.map((note, idx) => (
                    <li
                      key={idx}
                      className="text-xs leading-relaxed text-[#9BA3B0] pl-3 relative before:content-[''] before:absolute before:left-0 before:top-2 before:h-1 before:w-1 before:rounded-full before:bg-[#F5B82E]"
                    >
                      {note}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="border-t border-white/[0.07] pt-4">
              <button
                type="button"
                onClick={onResetDefault}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/[0.1] bg-[#171B22] px-3 py-2 text-xs font-medium text-[#D5DAE3] hover:border-white/[0.2] hover:text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Pulihkan Setelan Director's Cut</span>
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
