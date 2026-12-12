import { Download, Loader2 } from 'lucide-react';

export type WorkspaceView = 'studio' | 'story' | 'ai' | 'export';

interface TopBarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onExportMp4: () => void;
  isRendering: boolean;
}

const NAV_ITEMS: { id: WorkspaceView; label: string }[] = [
  { id: 'studio', label: 'Studio Edit' },
  { id: 'story', label: 'Alur Cerita' },
  { id: 'ai', label: 'Analisis AI' },
  { id: 'export', label: 'Hasil Ekspor' },
];

export function TopBar({
  activeView,
  onSelectView,
  onExportMp4,
  isRendering,
}: TopBarProps) {
  return (
    <header className="h-14 shrink-0 border-b border-white/[0.08] bg-[#0B0D10] px-6 flex items-center justify-between gap-8">
      {/* Zone 1: Single-element brand wordmark */}
      <button
        type="button"
        onClick={() => onSelectView('studio')}
        className="font-display text-lg font-bold tracking-tight text-[#F1F3F6] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B82E] rounded"
      >
        Karsa<span className="text-[#F5B82E]">Cut</span>
      </button>

      {/* Zone 2: 4 clean single-line text navigation links */}
      <nav aria-label="Navigasi utama" className="flex items-center gap-7">
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`relative py-4 text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-[#F5B82E] ${
                isActive ? 'text-[#F1F3F6]' : 'text-[#8F96A3] hover:text-[#D5DAE3]'
              }`}
            >
              {item.label}
              {isActive && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#F5B82E]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: 1 primary action */}
      <div className="shrink-0">
        <button
          type="button"
          onClick={onExportMp4}
          disabled={isRendering}
          className="inline-flex items-center gap-2 rounded-lg bg-[#F5B82E] px-4 py-2 text-xs font-semibold text-[#0B0D10] transition-colors duration-150 hover:bg-[#FACC15] disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0D10]"
        >
          {isRendering ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Merender MP4…</span>
            </>
          ) : (
            <>
              <Download className="h-3.5 w-3.5" />
              <span>Ekspor MP4 1080p</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}
