import { useCallback, useEffect, useState } from 'react';
import { InspectorPanel, type InspectorTab } from './components/InspectorPanel';
import { PreviewStage } from './components/PreviewStage';
import { AiDirectorView, ExportView, StoryView } from './components/SecondaryViews';
import { Timeline } from './components/Timeline';
import { TopBar, type WorkspaceView } from './components/TopBar';
import {
  COLOR_PRESETS,
  createDefaultProject,
  type ColorGradePresetId,
  type EditProject,
  type MusicStyleId,
  type RenderResult,
} from './types/editor';

const STORAGE_KEY = 'karsacut_studio_project_v1';

function loadSavedProject(): EditProject {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProject();
    const parsed = JSON.parse(raw) as EditProject;
    if (!parsed || !parsed.sourceVideoUrl || !parsed.subtitles) {
      return createDefaultProject();
    }
    return parsed;
  } catch {
    return createDefaultProject();
  }
}

export default function App() {
  const [project, setProject] = useState<EditProject>(loadSavedProject);
  const [activeView, setActiveView] = useState<WorkspaceView>('studio');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('visual');
  const [selectedSubtitleId, setSelectedSubtitleId] = useState<string | null>(
    () => project.subtitles.cues[0]?.id ?? null
  );

  const [currentTime, setCurrentTime] = useState(0);
  const [seekNonce, setSeekNonce] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const [isUploading, setIsUploading] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [lastAnalyzedAt, setLastAnalyzedAt] = useState<string | null>(null);

  const [isRendering, setIsRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [renders, setRenders] = useState<RenderResult[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  // Load any previously rendered MP4s (including initial Director's Cut)
  useEffect(() => {
    fetch('/api/renders')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.renders && Array.isArray(data.renders)) {
          setRenders(data.renders as RenderResult[]);
        }
      })
      .catch(() => {});
  }, []);

  // Persist project edits locally
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // Ignore storage quota errors
    }
  }, [project]);

  // Auto-dismiss transient toast notice
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Spacebar toggles playback when not typing inside an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeView !== 'studio') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView]);

  const handleSeek = useCallback((time: number) => {
    setCurrentTime(time);
    setSeekNonce((n) => n + 1);
  }, []);

  const handleUploadFile = async (file: File) => {
    setIsUploading(true);
    setAnalysisError(null);
    setIsPlaying(false);
    try {
      const formData = new FormData();
      formData.append('video', file);
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengunggah video.');
      }

      const dur = Number(data.duration) || 10;
      const base = createDefaultProject();
      const third = Number((dur * 0.25).toFixed(2));
      const climaxEnd = Number((dur * 0.85).toFixed(2));

      setProject({
        ...base,
        id: `custom_${Date.now()}`,
        title: file.name.replace(/\.[^.]+$/, ''),
        summary:
          'Video baru telah dimuat. Jalankan Analisis AI Director untuk menyusun subtitle otomatis dan babak storytelling sesuai isi video ini.',
        sourceVideoUrl: data.sourceVideoUrl,
        sourceVideoName: data.sourceVideoName,
        duration: dur,
        nativeWidth: data.width,
        nativeHeight: data.height,
        nativeFps: data.fps,
        trim: {
          ...base.trim,
          startTime: 0,
          endTime: dur,
        },
        cameraSegments: [
          {
            id: 'cam-1',
            label: 'Hook Zoom-In',
            startTime: 0,
            endTime: third,
            startScale: 1.0,
            endScale: 1.07,
            panX: 0,
            panY: 0,
          },
          {
            id: 'cam-2',
            label: 'Push-In Inti',
            startTime: third,
            endTime: climaxEnd,
            startScale: 1.02,
            endScale: 1.1,
            panX: 0,
            panY: 0,
          },
          {
            id: 'cam-3',
            label: 'Pull-Out Penutup',
            startTime: climaxEnd,
            endTime: dur,
            startScale: 1.1,
            endScale: 1.03,
            panX: 0,
            panY: 0,
          },
        ],
        cta: {
          ...base.cta,
          startTime: Math.max(0, Number((dur - 1.8).toFixed(2))),
          endTime: dur,
        },
        subtitles: {
          ...base.subtitles,
          cues: [],
        },
      });
      handleSeek(0);
      setNotice('Video berhasil diunggah. Anda dapat langsung menjalankan Analisis AI Director.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengunggah video.';
      setAnalysisError(msg);
      setNotice(msg);
    } finally {
      setIsUploading(false);
    }
  };

  const handleRunAiAnalysis = async () => {
    setIsAnalyzing(true);
    setAnalysisError(null);
    setIsPlaying(false);
    try {
      const res = await fetch('/api/analyze-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceVideoUrl: project.sourceVideoUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menjalankan Analisis AI Director.');
      }

      const analysis = data.analysis;
      const presetId = (analysis.recommendedColorPreset || 'warm_cinematic') as ColorGradePresetId;
      const presetValues = COLOR_PRESETS[presetId]?.values ?? COLOR_PRESETS.warm_cinematic.values;

      setProject((prev) => ({
        ...prev,
        title: analysis.title || prev.title,
        summary: analysis.summary || prev.summary,
        color: {
          preset: presetId,
          ...presetValues,
        },
        audio: {
          ...prev.audio,
          musicStyle: (analysis.recommendedMusicStyle || prev.audio.musicStyle) as MusicStyleId,
        },
        cameraSegments:
          analysis.cameraSegments?.length > 0 ? analysis.cameraSegments : prev.cameraSegments,
        subtitles: {
          ...prev.subtitles,
          enabled: true,
          verticalPosition: analysis.subtitleVerticalPosition ?? prev.subtitles.verticalPosition,
          cues: analysis.subtitles?.length > 0 ? analysis.subtitles : prev.subtitles.cues,
        },
        cta: {
          ...prev.cta,
          enabled: true,
          text: analysis.ctaText || prev.cta.text,
          subtext: analysis.ctaSubtext ?? prev.cta.subtext,
          startTime: Math.max(0, Number((prev.duration - 1.8).toFixed(2))),
          endTime: prev.duration,
        },
        storyBeats: analysis.storyBeats?.length > 0 ? analysis.storyBeats : prev.storyBeats,
        directorNotes:
          analysis.directorNotes?.length > 0 ? analysis.directorNotes : prev.directorNotes,
      }));

      setLastAnalyzedAt(
        new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
      );
      setNotice('Analisis AI Director selesai dan langsung diterapkan ke studio.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Analisis AI gagal.';
      setAnalysisError(msg);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleExportMp4 = async () => {
    setIsPlaying(false);
    setActiveView('export');
    setIsRendering(true);
    setRenderError(null);
    try {
      const res = await fetch('/api/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal merender video MP4.');
      }
      setRenders((prev) => [data.render as RenderResult, ...prev]);
      setNotice('Video MP4 1080 × 1920 (30 FPS) berhasil dirender dan siap diunduh.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal merender video MP4.';
      setRenderError(msg);
    } finally {
      setIsRendering(false);
    }
  };

  const handleResetDefault = () => {
    const fresh = createDefaultProject();
    setProject(fresh);
    setSelectedSubtitleId(fresh.subtitles.cues[0]?.id ?? null);
    handleSeek(0);
    setNotice("Setelan Director's Cut telah dipulihkan.");
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#0B0D10] text-[#F1F3F6] flex flex-col">
      <TopBar
        activeView={activeView}
        onSelectView={(view) => {
          setIsPlaying(false);
          setActiveView(view);
        }}
        onExportMp4={handleExportMp4}
        isRendering={isRendering}
      />

      {/* Transient Studio Toast */}
      {notice && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 max-w-sm rounded-lg border border-[#F5B82E]/40 bg-[#171B22] px-4 py-2.5 text-xs text-[#F1F3F6] shadow-xl"
        >
          {notice}
        </div>
      )}

      {activeView === 'studio' && (
        <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
            <InspectorPanel
              project={project}
              activeTab={inspectorTab}
              selectedSubtitleId={selectedSubtitleId}
              onSelectTab={setInspectorTab}
              onChangeProject={setProject}
              onSeek={handleSeek}
              onSelectSubtitle={setSelectedSubtitleId}
              onResetDefault={handleResetDefault}
            />

            <PreviewStage
              project={project}
              currentTime={currentTime}
              isPlaying={isPlaying}
              onTimeUpdate={setCurrentTime}
              onPlayStateChange={setIsPlaying}
              onUploadFile={handleUploadFile}
              isUploading={isUploading}
              seekNonce={seekNonce}
            />
          </div>

          <Timeline
            project={project}
            currentTime={currentTime}
            selectedSubtitleId={selectedSubtitleId}
            onSeek={handleSeek}
            onSelectSubtitle={(id) => {
              setSelectedSubtitleId(id);
              setInspectorTab('subtitle');
            }}
            onSelectCameraSegment={() => setInspectorTab('visual')}
            onSelectStoryBeat={() => setInspectorTab('retensi')}
          />
        </main>
      )}

      {activeView === 'story' && (
        <StoryView
          project={project}
          onJumpToBeat={(time) => {
            setActiveView('studio');
            setInspectorTab('retensi');
            handleSeek(time);
          }}
        />
      )}

      {activeView === 'ai' && (
        <AiDirectorView
          project={project}
          isAnalyzing={isAnalyzing}
          isUploading={isUploading}
          analysisError={analysisError}
          lastAnalyzedAt={lastAnalyzedAt}
          onRunAnalysis={handleRunAiAnalysis}
          onUploadFile={handleUploadFile}
          onReturnToStudio={() => setActiveView('studio')}
        />
      )}

      {activeView === 'export' && (
        <ExportView
          project={project}
          renders={renders}
          isRendering={isRendering}
          renderError={renderError}
          onStartRender={handleExportMp4}
        />
      )}
    </div>
  );
}
