import {
  ArrowRight,
  Check,
  Download,
  Film,
  Loader2,
  Play,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useRef } from 'react';
import {
  COLOR_PRESETS,
  MUSIC_STYLE_META,
  type EditProject,
  type RenderResult,
} from '../types/editor';
import { formatBytes, formatTimecode } from '../utils/previewMath';

interface StoryViewProps {
  project: EditProject;
  onJumpToBeat: (time: number) => void;
}

const PHASE_LABEL: Record<string, string> = {
  hook: '01 · Hook Pembuka',
  build: '02 · Transisi & Suasana',
  climax: '03 · Klimaks Inti',
  cta: '04 · Penutup & CTA',
};

export function StoryView({ project, onJumpToBeat }: StoryViewProps) {
  return (
    <div className="flex-1 overflow-y-auto bg-[#0B0D10] px-8 py-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-6">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#F5B82E] mb-1.5">
              Peta Storytelling & Retensi Penonton
            </p>
            <h1 className="font-display text-2xl font-bold text-[#F1F3F6] tracking-tight">
              {project.title}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#9BA3B0]">{project.summary}</p>
          </div>
          <div className="text-xs font-mono tabular-nums text-[#8F96A3]">
            <span>{project.storyBeats.length} babak</span>
            <span className="mx-2">·</span>
            <span>{project.duration.toFixed(1)} dtk</span>
            <span className="mx-2">·</span>
            <span>9:16 Vertikal</span>
          </div>
        </div>

        {/* 4 Storytelling Beats */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {project.storyBeats.map((beat) => (
            <div
              key={beat.id}
              className="rounded-xl border border-white/[0.08] bg-[#13161C] p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-medium text-[#F5B82E]">
                    {PHASE_LABEL[beat.phase] || 'Babak'}
                  </span>
                  <span className="font-mono tabular-nums text-[#8F96A3]">
                    {formatTimecode(beat.startTime)} – {formatTimecode(beat.endTime)}
                  </span>
                </div>
                <h2 className="mt-2 font-display text-base font-semibold text-[#F1F3F6]">
                  {beat.title}
                </h2>
                <div className="mt-3 space-y-2.5 text-sm leading-relaxed">
                  <p className="text-[#D5DAE3]">{beat.visualNote}</p>
                  <p className="text-[#8F96A3] text-xs leading-relaxed">
                    Tujuan retensi: {beat.retentionReason}
                  </p>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-white/[0.06] flex justify-end">
                <button
                  type="button"
                  onClick={() => onJumpToBeat(beat.startTime)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F5B82E] hover:text-[#FACC15] cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>Tinjau babak di studio</span>
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Director Quality Checklist */}
        <div className="rounded-xl border border-white/[0.08] bg-[#13161C] p-6">
          <h2 className="font-display text-sm font-semibold text-[#F1F3F6] mb-4">
            Standar Kualitas & Catatan Penyuntingan
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {project.directorNotes.map((note, idx) => (
              <div key={idx} className="flex items-start gap-2.5 text-sm text-[#B8C0CC]">
                <Check className="h-4 w-4 text-[#F5B82E] shrink-0 mt-0.5" />
                <span className="leading-relaxed">{note}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

interface AiDirectorViewProps {
  project: EditProject;
  isAnalyzing: boolean;
  isUploading: boolean;
  analysisError: string | null;
  lastAnalyzedAt: string | null;
  onRunAnalysis: () => void;
  onUploadFile: (file: File) => void;
  onReturnToStudio: () => void;
}

export function AiDirectorView({
  project,
  isAnalyzing,
  isUploading,
  analysisError,
  lastAnalyzedAt,
  onRunAnalysis,
  onUploadFile,
  onReturnToStudio,
}: AiDirectorViewProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B0D10] px-8 py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="border-b border-white/[0.08] pb-6">
          <p className="text-xs font-medium text-[#F5B82E] mb-1.5">
            Analisis Multimodal Audio-Visual
          </p>
          <h1 className="font-display text-2xl font-bold text-[#F1F3F6] tracking-tight">
            Analisis AI Director
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#9BA3B0] max-w-2xl">
            Biarkan AI Director memindai video aktif atau video baru yang Anda unggah untuk
            menyusun ulang struktur Hook–Klimaks–CTA, mentranskripsikan subtitle tersinkronisasi
            beserta kata kunci kuning, serta memilih profil warna dan musik yang selaras.
          </p>
        </div>

        {/* Active Video Card + Action Controls */}
        <div className="rounded-xl border border-white/[0.08] bg-[#13161C] p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="min-w-0">
            <span className="text-xs text-[#8F96A3]">Video Sumber Aktif</span>
            <h2 className="mt-1 font-display text-base font-semibold text-[#F1F3F6] truncate">
              {project.sourceVideoName}
            </h2>
            <div className="mt-1 flex items-center gap-2 text-xs font-mono tabular-nums text-[#8F96A3]">
              <span>
                {project.nativeWidth} × {project.nativeHeight}
              </span>
              <span>·</span>
              <span>{project.nativeFps} FPS asli</span>
              <span>·</span>
              <span>{project.duration.toFixed(1)} dtk</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <input
              ref={fileRef}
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
              onClick={() => fileRef.current?.click()}
              disabled={isUploading || isAnalyzing}
              className="inline-flex items-center gap-2 rounded-lg border border-white/[0.12] bg-[#1A1E26] px-4 py-2 text-xs font-medium text-[#E5E9F0] hover:border-white/[0.24] disabled:opacity-50 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{isUploading ? 'Mengunggah…' : 'Unggah Video Baru'}</span>
            </button>

            <button
              type="button"
              onClick={onRunAnalysis}
              disabled={isAnalyzing || isUploading}
              className="inline-flex items-center gap-2 rounded-lg bg-[#F5B82E] px-4 py-2 text-xs font-semibold text-[#0B0D10] hover:bg-[#FACC15] disabled:opacity-60 cursor-pointer"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Menganalisis Video…</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Jalankan Analisis AI Director</span>
                </>
              )}
            </button>
          </div>
        </div>

        {analysisError && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
            {analysisError}
          </div>
        )}

        {/* Current Applied Configuration Summary */}
        <div className="rounded-xl border border-white/[0.08] bg-[#13161C] p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <h3 className="font-display text-sm font-semibold text-[#F1F3F6]">
              Rekomendasi Terapan Saat Ini
            </h3>
            {lastAnalyzedAt && (
              <span className="text-xs text-[#8F96A3]">
                Terakhir dianalisis: {lastAnalyzedAt}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-white/[0.06] pt-4 text-xs">
            <div>
              <span className="text-[#7F8796]">Color Grading</span>
              <p className="mt-1 font-medium text-[#E5E9F0]">
                {COLOR_PRESETS[project.color.preset].label}
              </p>
            </div>
            <div>
              <span className="text-[#7F8796]">Musik Latar</span>
              <p className="mt-1 font-medium text-[#E5E9F0]">
                {MUSIC_STYLE_META[project.audio.musicStyle].label}
              </p>
            </div>
            <div>
              <span className="text-[#7F8796]">CTA Penutup</span>
              <p className="mt-1 font-medium text-[#F5B82E]">{project.cta.text}</p>
            </div>
          </div>

          <div className="border-t border-white/[0.06] pt-4">
            <span className="block text-xs text-[#7F8796] mb-2">
              Transkrip & Sorotan Kata Kunci ({project.subtitles.cues.length} segmen)
            </span>
            <div className="space-y-1.5">
              {project.subtitles.cues.map((cue) => (
                <div
                  key={cue.id}
                  className="flex items-baseline gap-3 text-xs py-1 border-b border-white/[0.04] last:border-none"
                >
                  <span className="font-mono tabular-nums text-[#8F96A3] shrink-0">
                    {formatTimecode(cue.startTime)}–{formatTimecode(cue.endTime)}
                  </span>
                  <span className="text-[#E5E9F0]">{cue.text}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={onReturnToStudio}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F5B82E] hover:text-[#FACC15] cursor-pointer"
            >
              <span>Kembali ke Studio Edit</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ExportViewProps {
  project: EditProject;
  renders: RenderResult[];
  isRendering: boolean;
  renderError: string | null;
  onStartRender: () => void;
}

export function ExportView({
  project,
  renders,
  isRendering,
  renderError,
  onStartRender,
}: ExportViewProps) {
  const latest = renders[0] ?? null;

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B0D10] px-8 py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-6">
          <div>
            <p className="text-xs font-medium text-[#F5B82E] mb-1.5">
              Render MP4 Siap Publikasi
            </p>
            <h1 className="font-display text-2xl font-bold text-[#F1F3F6] tracking-tight">
              Hasil Ekspor 1080 × 1920 · 30 FPS
            </h1>
            <p className="mt-1.5 text-sm text-[#9BA3B0]">
              Siap diunggah langsung ke TikTok, Instagram Reels, Facebook Reels, dan YouTube Shorts.
            </p>
          </div>

          <button
            type="button"
            onClick={onStartRender}
            disabled={isRendering}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F5B82E] px-5 py-2.5 text-xs font-semibold text-[#0B0D10] hover:bg-[#FACC15] disabled:opacity-60 cursor-pointer"
          >
            {isRendering ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Sedang Merender MP4 1080p…</span>
              </>
            ) : (
              <>
                <Film className="h-4 w-4" />
                <span>{latest ? 'Render Ulang dengan Setelan Terbaru' : 'Render MP4 Sekarang'}</span>
              </>
            )}
          </button>
        </div>

        {renderError && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
            {renderError}
          </div>
        )}

        {/* Technical Export Spec Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Format & Codec', value: 'MP4 · H.264 / AAC' },
            { label: 'Resolusi & Rasio', value: '1080 × 1920 · 9:16' },
            { label: 'Frame Rate', value: '30 FPS Konstan' },
            {
              label: 'Mastering Audio',
              value: project.audio.normalizeLoudness ? '48 kHz · -14 LUFS' : '48 kHz · Stereo',
            },
          ].map((spec) => (
            <div
              key={spec.label}
              className="rounded-xl border border-white/[0.08] bg-[#13161C] px-4 py-3"
            >
              <span className="block text-[11px] text-[#7F8796]">{spec.label}</span>
              <span className="mt-1 block font-mono text-xs font-medium tabular-nums text-[#F1F3F6]">
                {spec.value}
              </span>
            </div>
          ))}
        </div>

        {/* Rendered MP4 Player or Empty/Loading State */}
        {isRendering ? (
          <div className="rounded-xl border border-white/[0.08] bg-[#13161C] p-10 flex flex-col items-center justify-center text-center">
            <Loader2 className="h-8 w-8 text-[#F5B82E] animate-spin mb-4" />
            <h2 className="font-display text-base font-semibold text-[#F1F3F6]">
              Memproses Video 1080 × 1920 (30 FPS)…
            </h2>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#8F96A3]">
              Menerapkan upscale Lanczos, gerak kamera halus, color grading hangat sinematik,
              pembersihan vokal & auto-ducking musik akustik, serta menanamkan subtitle kuning
              permanen ke berkas MP4.
            </p>
          </div>
        ) : latest ? (
          <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-6 items-start">
            {/* Final Rendered MP4 Preview */}
            <div className="mx-auto w-[280px] aspect-[9/16] overflow-hidden rounded-xl border border-white/[0.12] bg-black">
              <video
                key={latest.url}
                src={latest.url}
                controls
                playsInline
                className="h-full w-full object-cover"
              />
            </div>

            {/* Download & Verified Metadata */}
            <div className="rounded-xl border border-white/[0.08] bg-[#13161C] p-6 space-y-5">
              <div>
                <span className="text-xs font-medium text-emerald-400">
                  Render Selesai & Terverifikasi
                </span>
                <h2 className="mt-1 font-display text-lg font-semibold text-[#F1F3F6] break-all">
                  {latest.filename}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-[#8F96A3]">
                  <span>
                    {latest.width} × {latest.height}
                  </span>
                  <span>·</span>
                  <span>{latest.fps} FPS</span>
                  <span>·</span>
                  <span>{latest.duration.toFixed(2)} dtk</span>
                  <span>·</span>
                  <span>{formatBytes(latest.sizeBytes)}</span>
                </div>
              </div>

              <div className="space-y-2 border-t border-white/[0.07] pt-4 text-xs text-[#B8C0CC]">
                <div className="flex justify-between">
                  <span className="text-[#8F96A3]">Color Grading</span>
                  <span>{COLOR_PRESETS[project.color.preset].label}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8F96A3]">Musik Latar</span>
                  <span>{MUSIC_STYLE_META[project.audio.musicStyle].label}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8F96A3]">Subtitle Tertanam</span>
                  <span>
                    {project.subtitles.enabled
                      ? `${project.subtitles.cues.length} segmen · Aksen Kuning`
                      : 'Nonaktif'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8F96A3]">CTA Penutup</span>
                  <span>{project.cta.enabled ? project.cta.text : 'Nonaktif'}</span>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap gap-3">
                <a
                  href={latest.downloadUrl}
                  download={latest.filename}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#F5B82E] px-5 py-2.5 text-xs font-semibold text-[#0B0D10] hover:bg-[#FACC15] transition-colors"
                >
                  <Download className="h-4 w-4" />
                  <span>Unduh MP4 ({formatBytes(latest.sizeBytes)})</span>
                </a>
              </div>

              {renders.length > 1 && (
                <div className="border-t border-white/[0.07] pt-4">
                  <h3 className="text-xs font-medium text-[#8F96A3] mb-2">
                    Riwayat Ekspor Sesi Ini
                  </h3>
                  <div className="space-y-1.5">
                    {renders.slice(1).map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between text-xs py-1.5 border-b border-white/[0.04] last:border-none"
                      >
                        <span className="font-mono text-[#B8C0CC] truncate mr-4">
                          {item.filename}
                        </span>
                        <a
                          href={item.downloadUrl}
                          download={item.filename}
                          className="text-[#F5B82E] hover:text-[#FACC15] shrink-0"
                        >
                          Unduh ({formatBytes(item.sizeBytes)})
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-white/[0.08] bg-[#13161C] p-10 text-center">
            <Film className="mx-auto h-8 w-8 text-[#586070] mb-3" />
            <h2 className="font-display text-base font-semibold text-[#F1F3F6]">
              Belum Ada Berkas MP4 yang Dirender
            </h2>
            <p className="mt-1.5 mx-auto max-w-md text-xs leading-relaxed text-[#8F96A3]">
              Seluruh penyuntingan Director's Cut sudah siap diterapkan. Klik tombol di bawah untuk
              menghasilkan berkas MP4 1080 × 1920 @ 30 FPS yang siap diunduh dan dipublikasikan.
            </p>
            <button
              type="button"
              onClick={onStartRender}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#F5B82E] px-5 py-2.5 text-xs font-semibold text-[#0B0D10] hover:bg-[#FACC15] cursor-pointer"
            >
              <Film className="h-4 w-4" />
              <span>Render MP4 1080p Sekarang</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
