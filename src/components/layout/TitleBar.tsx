import React, { useState, useEffect } from 'react';
import { Minus, Square, Copy, X } from 'lucide-react';

interface TitleBarProps {
  isOnline: boolean;
}

export const TitleBar: React.FC<TitleBarProps> = ({ isOnline }) => {
  const [isMaximized, setIsMaximized] = useState(true);

  useEffect(() => {
    if (window.electronAPI?.isMaximized) {
      window.electronAPI.isMaximized().then(setIsMaximized).catch(() => {});
    }
  }, []);

  const handleMinimize = () => { window.electronAPI?.minimize(); };
  const handleMaximize = () => {
    if (window.electronAPI?.maximize) {
      window.electronAPI.maximize();
      setIsMaximized((prev) => !prev);
    }
  };
  const handleClose = () => { window.electronAPI?.close(); };

  const dragStyle = { WebkitAppRegion: 'drag' } as React.CSSProperties;
  const noDragStyle = { WebkitAppRegion: 'no-drag' } as React.CSSProperties;

  return (
    <div
      className="h-8 flex items-center justify-between pl-3 pr-0 select-none z-50 shrink-0 border-b transition-colors duration-150"
      style={{
        ...dragStyle,
        background: 'var(--titlebar-bg)',
        color: 'var(--titlebar-text)',
        borderColor: 'var(--titlebar-border)',
      }}
    >
      {/* ── Left: Branding + Status Pill ── */}
      <div className="flex items-center gap-2.5 min-w-0" style={noDragStyle}>
        <div className="w-4 h-4 rounded-none bg-indigo-600 flex items-center justify-center shrink-0">
          <span className="text-white text-[10px] font-bold leading-none">E</span>
        </div>

        <span className="font-semibold text-xs tracking-wider" style={{ color: 'var(--titlebar-text)' }}>
          ECOLISA
        </span>
        <span
          className="text-[10px] font-medium uppercase tracking-wider hidden sm:inline opacity-70 border-l pl-2"
          style={{ borderColor: 'var(--titlebar-border)', color: 'var(--titlebar-text)' }}
        >
          ERP Scolaire · EPST RDC
        </span>

        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${
          isOnline
            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
            : 'bg-slate-500/15 text-slate-400 border border-slate-500/30'
        }`}>
          <span className={`w-1.5 h-1.5 rounded-none ${isOnline ? 'bg-emerald-400' : 'bg-slate-400'}`} />
          {isOnline ? 'En ligne' : 'Hors-ligne'}
        </span>
      </div>

      {/* ── Center: Document Title (Drag Area) ── */}
      <div
        className="hidden md:flex items-center justify-center text-[11px] font-medium tracking-wide opacity-60 truncate px-4 pointer-events-none"
        style={dragStyle}
      >
        Ecolisa - Système de Gestion Scolaire Offline-First (RDC & Intl)
      </div>

      {/* ── Right: Native-Style Window Controls (Flush, Height 32px) ── */}
      <div className="flex items-center h-8" style={noDragStyle}>
        <button
          onClick={handleMinimize}
          className="w-11 h-8 flex items-center justify-center hover:bg-slate-500/20 active:bg-slate-500/30 transition-colors cursor-pointer"
          style={{ color: 'var(--titlebar-text)' }}
          title="Réduire"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={handleMaximize}
          className="w-11 h-8 flex items-center justify-center hover:bg-slate-500/20 active:bg-slate-500/30 transition-colors cursor-pointer"
          style={{ color: 'var(--titlebar-text)' }}
          title={isMaximized ? 'Niveau inférieur' : 'Agrandir'}
        >
          {isMaximized ? <Copy className="w-3 h-3 rotate-180" /> : <Square className="w-3 h-3" />}
        </button>
        <button
          onClick={handleClose}
          className="w-12 h-8 flex items-center justify-center hover:bg-[#e81123] hover:text-white active:bg-[#c4101f] transition-colors cursor-pointer group"
          style={{ color: 'var(--titlebar-text)' }}
          title="Fermer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
