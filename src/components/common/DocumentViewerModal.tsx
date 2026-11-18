import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Printer,
  Download,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Maximize2,
  Minimize2,
  ChevronLeft,
  ChevronRight,
  FileText,
  FileSpreadsheet,
  CheckCircle2,
  Loader2,
  SlidersHorizontal,
  Layers,
  Sparkles,
  MoveHorizontal,
  MoveVertical,
} from 'lucide-react';

export type DocumentOrientation = 'portrait' | 'landscape';
export type DocumentPaperFormat = 'a4' | 'a3' | 'letter';

export interface DocumentViewerPagination {
  current: number;
  total: number;
  label?: string;
  onPrev?: () => void;
  onNext?: () => void;
}

export interface DocumentViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: React.ReactNode;
  badge?: string;
  badgeColor?: string;
  icon?: React.ElementType;
  defaultOrientation?: DocumentOrientation;
  allowOrientationChange?: boolean;
  paperFormat?: DocumentPaperFormat;
  defaultZoomMode?: 'fit-width' | 'fit-page' | '100%';
  pagination?: DocumentViewerPagination;
  documentTitleForExport?: string;
  printMargin?: string;
  onPrint?: () => void;
  onExportPdf?: () => Promise<void> | void;
  extraActions?: React.ReactNode;
  /**
   * Contenu du document à afficher.
   * Peut être un ReactNode direct ou une fonction recevant l'orientation et le zoom.
   */
  children:
    | React.ReactNode
    | ((props: { orientation: DocumentOrientation; zoom: number; isPrinting: boolean }) => React.ReactNode);
}

/**
 * Dimensions standardisées des formats de papier (en millimètres)
 */
const PAPER_DIMENSIONS: Record<DocumentPaperFormat, { portrait: { width: string; height: string }; landscape: { width: string; height: string } }> = {
  a4: {
    portrait: { width: '210mm', height: '297mm' },
    landscape: { width: '297mm', height: '210mm' },
  },
  a3: {
    portrait: { width: '297mm', height: '420mm' },
    landscape: { width: '420mm', height: '297mm' },
  },
  letter: {
    portrait: { width: '215.9mm', height: '279.4mm' },
    landscape: { width: '279.4mm', height: '215.9mm' },
  },
};

/**
 * DocumentViewerModal
 * Visionneuse universelle et immersive de documents scolaires & administratifs EPST RDC.
 * Prise en charge A4 Portrait/Paysage, zoom dynamique, adaptation largeur/page, impression haute fidélité et export PDF.
 */
export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  badge = 'Document Officiel',
  badgeColor,
  icon: Icon = FileText,
  defaultOrientation = 'portrait',
  allowOrientationChange = true,
  paperFormat = 'a4',
  defaultZoomMode = 'fit-width',
  pagination,
  documentTitleForExport,
  printMargin = '4mm',
  onPrint,
  onExportPdf,
  extraActions,
  children,
}) => {
  const [orientation, setOrientation] = useState<DocumentOrientation>(defaultOrientation);
  const [zoom, setZoom] = useState<number>(1);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);

  const canvasRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  // Synchronisation avec l'orientation par défaut quand elle change
  useEffect(() => {
    setOrientation(defaultOrientation);
  }, [defaultOrientation]);

  // Détection du thème sombre
  const isDarkMode = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

  // Dimensions actuelles de la feuille
  const dimensions = PAPER_DIMENSIONS[paperFormat][orientation];

  // Gestion du zoom
  const handleZoomIn = useCallback(() => {
    setZoom((prev) => Math.min(2.5, +(prev + 0.1).toFixed(2)));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoom((prev) => Math.max(0.4, +(prev - 0.1).toFixed(2)));
  }, []);

  const handleZoomReset = useCallback(() => {
    setZoom(1);
  }, []);

  // Ajustement automatique à la largeur du conteneur (Fit Width)
  const handleFitWidth = useCallback(() => {
    if (!canvasRef.current || !sheetRef.current) return;
    const canvasWidth = canvasRef.current.clientWidth - 24; // marge minimale
    const sheetWidth = sheetRef.current.offsetWidth || (orientation === 'landscape' ? 1122 : 794);
    if (canvasWidth > 0 && sheetWidth > 0) {
      const calculated = Math.min(1.8, Math.max(0.4, +(canvasWidth / sheetWidth).toFixed(2)));
      setZoom(calculated);
    }
  }, [orientation]);

  // Ajustement automatique à la page entière (Fit Page / Height)
  const handleFitPage = useCallback(() => {
    if (!canvasRef.current || !sheetRef.current) return;
    const canvasHeight = canvasRef.current.clientHeight - 24;
    const sheetHeight = sheetRef.current.offsetHeight || (orientation === 'landscape' ? 794 : 1122);
    if (canvasHeight > 0 && sheetHeight > 0) {
      const calculated = Math.min(1.5, Math.max(0.4, +(canvasHeight / sheetHeight).toFixed(2)));
      setZoom(calculated);
    }
  }, [orientation]);

  // Mode par défaut (Largeur par défaut) au montage et lors du redimensionnement
  useEffect(() => {
    if (isOpen) {
      if (defaultZoomMode === 'fit-width') {
        const timer = setTimeout(() => {
          handleFitWidth();
        }, 80);
        return () => clearTimeout(timer);
      } else if (defaultZoomMode === 'fit-page') {
        const timer = setTimeout(() => {
          handleFitPage();
        }, 80);
        return () => clearTimeout(timer);
      } else {
        setZoom(1);
      }
    }
  }, [isOpen, defaultZoomMode, handleFitWidth, handleFitPage, orientation]);

  useEffect(() => {
    if (!isOpen) return;
    const handleResize = () => {
      if (defaultZoomMode === 'fit-width') {
        handleFitWidth();
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isOpen, defaultZoomMode, handleFitWidth]);

  // Bascule Portrait <-> Paysage
  const toggleOrientation = useCallback(() => {
    if (!allowOrientationChange) return;
    setOrientation((prev) => (prev === 'portrait' ? 'landscape' : 'portrait'));
  }, [allowOrientationChange]);

  // Impression native optimisée
  const handlePrint = useCallback(() => {
    if (onPrint) {
      onPrint();
      return;
    }

    if (!sheetRef.current) return;
    setIsPrinting(true);

    const printWin = window.open('', '_blank', 'width=1100,height=900');
    if (printWin) {
      const titleClean = documentTitleForExport || title;
      printWin.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${titleClean}</title>
  <style>
    @page {
      size: ${paperFormat.toUpperCase()} ${orientation};
      margin: ${printMargin};
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff !important;
      color: #0f172a !important;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }
    table {
      border-collapse: collapse !important;
      width: 100% !important;
    }
    .no-print {
      display: none !important;
    }
  </style>
</head>
<body>
  ${sheetRef.current.innerHTML}
</body>
</html>`);
      printWin.document.close();
      printWin.focus();
      setTimeout(() => {
        printWin.print();
        printWin.close();
        setIsPrinting(false);
      }, 350);
      return;
    }

    // Si popup bloqué, fallback sur impression fenêtre
    window.print();
    setIsPrinting(false);
  }, [onPrint, documentTitleForExport, title, paperFormat, orientation, printMargin]);

  // Export PDF vectoriel via html2pdf
  const handleExportPdf = useCallback(async () => {
    if (onExportPdf) {
      await onExportPdf();
      return;
    }

    if (!sheetRef.current) return;
    setIsExporting(true);

    try {
      const mod = await import('html2pdf.js');
      const html2pdf = (mod as any).default || mod;
      const cleanTitle = (documentTitleForExport || title).replace(/[^a-zA-Z0-9_\u00C0-\u017F-]/g, '_');

      const opt = {
        margin: [3, 3, 3, 3],
        filename: `${cleanTitle}_${orientation.toUpperCase()}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, letterRendering: true, logging: false },
        jsPDF: { unit: 'mm', format: paperFormat, orientation },
      };

      await html2pdf().set(opt).from(sheetRef.current).save();
    } catch (err) {
      console.error('[DocumentViewerModal] Erreur export PDF:', err);
      // Fallback sur impression en cas d'erreur de rendu PDF
      handlePrint();
    } finally {
      setIsExporting(false);
    }
  }, [onExportPdf, documentTitleForExport, title, orientation, paperFormat, handlePrint]);

  // Raccourcis clavier (Echap, Ctrl+P, Alt+Flèches, +/-)
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Escape -> Fermer
      if (e.key === 'Escape') {
        onClose();
        return;
      }

      // Ctrl+P ou Cmd+P -> Imprimer
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        handlePrint();
        return;
      }

      // Alt + Gauche -> Précédent
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        pagination?.onPrev?.();
        return;
      }

      // Alt + Droite -> Suivant
      if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        pagination?.onNext?.();
        return;
      }

      // Zoom + / - avec Ctrl
      if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '=')) {
        e.preventDefault();
        handleZoomIn();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === '-' || e.key === '_')) {
        e.preventDefault();
        handleZoomOut();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault();
        handleZoomReset();
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, handlePrint, pagination, handleZoomIn, handleZoomOut, handleZoomReset]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className={`fixed inset-0 z-[99999] flex items-center justify-center p-2 sm:p-3 print:p-0 select-none ${
        isDarkMode ? 'dark' : 'light'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="document-viewer-title"
    >
      {/* ── STYLES D'IMPRESSION RIGIDES SCOPÉS ── */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @media print {
              @page {
                size: ${paperFormat.toUpperCase()} ${orientation};
                margin: ${printMargin};
              }
              body {
                background: #ffffff !important;
                color: #000000 !important;
                margin: 0 !important;
                padding: 0 !important;
              }
              .no-print,
              .document-viewer-toolbar,
              .document-viewer-backdrop {
                display: none !important;
              }
              .document-viewer-modal {
                border: none !important;
                box-shadow: none !important;
                width: 100% !important;
                max-width: none !important;
                height: auto !important;
                background: transparent !important;
                padding: 0 !important;
                margin: 0 !important;
              }
              .document-viewer-canvas {
                background: transparent !important;
                padding: 0 !important;
                margin: 0 !important;
                overflow: visible !important;
              }
              .document-viewer-sheet {
                box-shadow: none !important;
                border: none !important;
                transform: none !important;
                margin: 0 !important;
                width: 100% !important;
                min-height: auto !important;
                max-width: none !important;
                padding: 0 !important;
              }
            }
          `,
        }}
      />

      {/* ── ARRIÈRE-PLAN AVEC FLOU MODERNE ── */}
      <div
        className="document-viewer-backdrop absolute inset-0 bg-slate-950/80 backdrop-blur-[2px] transition-opacity animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* ── FENÊTRE PRINCIPALE DU VISIONNEUR ── */}
      <div
        className={`document-viewer-modal relative z-10 flex flex-col rounded-none border shadow-2xl overflow-hidden transition-all duration-200 ${
          isFullscreen
            ? 'w-full h-full'
            : 'w-[98vw] max-w-[1720px] h-[96vh]'
        }`}
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border)',
          color: 'var(--text-primary)',
        }}
      >
        {/* ── BARRE DE CONTRÔLE SUPÉRIEURE (NON IMPRIMÉE) ── */}
        <header
          className="no-print document-viewer-toolbar flex flex-col border-b shrink-0"
          style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
        >
          {/* Ligne 1 : Titre, Badges & Actions Primaires (PDF, Imprimer, Fullscreen, Fermer) */}
          <div className="flex items-center justify-between px-3 sm:px-4 py-2 border-b" style={{ borderColor: 'var(--border)' }}>
            {/* Gauche : Identité & Métadonnées Document */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-7 h-7 rounded-none flex items-center justify-center shrink-0 shadow-xs border"
                style={{
                  background: 'var(--accent)',
                  color: 'var(--accent-contrast, #ffffff)',
                  borderColor: 'transparent',
                }}
              >
                <Icon className="w-3.5 h-3.5 text-white" />
              </div>

              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <h2
                  id="document-viewer-title"
                  className="text-xs sm:text-sm font-black uppercase tracking-wider truncate"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {title}
                </h2>

                {badge && (
                  <span
                    className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-none border shrink-0"
                    style={{
                      background: badgeColor ? `${badgeColor}15` : 'var(--accent-light, rgba(79, 70, 229, 0.1))',
                      borderColor: badgeColor ? `${badgeColor}40` : 'var(--accent, #4f46e5)',
                      color: badgeColor || 'var(--accent, #4f46e5)',
                    }}
                  >
                    {badge}
                  </span>
                )}

                <span className="hidden md:inline-flex text-[10px] font-mono px-1.5 py-0.5 rounded-none border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {paperFormat.toUpperCase()} · {orientation === 'portrait' ? 'Portrait (210×297 mm)' : 'Paysage (297×210 mm)'}
                </span>
              </div>
            </div>

            {/* Droite : Actions Majeures (PDF, Imprimer, Plein Écran, Fermer) */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Bouton Exporter PDF */}
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={isExporting}
                className="px-3 h-7 rounded-none bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                title="Télécharger le document en haute définition PDF"
              >
                {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{isExporting ? 'Export...' : 'PDF'}</span>
              </button>

              {/* Bouton Imprimer */}
              <button
                type="button"
                onClick={handlePrint}
                disabled={isPrinting}
                className="px-3 h-7 rounded-none bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                title="Lancer l'impression directe (Ctrl + P)"
              >
                {isPrinting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">Imprimer</span>
              </button>

              {/* Bascule Plein Écran */}
              <button
                type="button"
                onClick={() => setIsFullscreen((prev) => !prev)}
                className="p-1.5 h-7 w-7 rounded-none border flex items-center justify-center text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-500/10 transition-colors cursor-pointer"
                style={{ borderColor: 'var(--border)' }}
                title={isFullscreen ? 'Quitter le mode plein écran' : 'Plein écran'}
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>

              {/* Bouton Fermer */}
              <button
                type="button"
                onClick={onClose}
                className="p-1 h-7 w-7 rounded-none border flex items-center justify-center hover:bg-rose-500/10 hover:border-rose-500/40 hover:text-rose-600 transition-colors cursor-pointer ml-1 text-slate-400 hover:text-rose-600"
                style={{ borderColor: 'var(--border)' }}
                title="Fermer la visionneuse (Échap)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Ligne 2 : Sous-titre à gauche & Contrôles Document (Gabarit, Ruban, Pagination, Zoom) à droite */}
          <div className="flex items-center justify-between px-3 sm:px-4 py-1.5 bg-slate-50/70 dark:bg-slate-900/50 gap-2 flex-wrap text-xs">
            {subtitle ? (
              <div className="text-[11px] text-slate-600 dark:text-slate-300 font-semibold truncate flex items-center gap-1.5 min-w-0">
                {subtitle}
              </div>
            ) : <div />}

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {/* Slot d'actions personnalisées (ex: Sélecteur de gabarit, Ruban brouillon) */}
              {extraActions && (
                <div className="flex items-center gap-1.5 border-r pr-2" style={{ borderColor: 'var(--border)' }}>
                  {extraActions}
                </div>
              )}

              {/* Pagination multi-pages / multi-élèves */}
              {pagination && pagination.total > 1 && (
                <div
                  className="flex items-center border rounded-none overflow-hidden h-7"
                  style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
                >
                  <button
                    type="button"
                    onClick={pagination.onPrev}
                    disabled={pagination.current <= 1}
                    className="px-2 h-full flex items-center justify-center hover:bg-slate-500/10 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                    title="Précédent (Alt + ←)"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span
                    className="text-[11px] font-mono font-bold px-2 text-slate-700 dark:text-slate-300 border-x min-w-[64px] text-center"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    {pagination.label || `${pagination.current} / ${pagination.total}`}
                  </span>
                  <button
                    type="button"
                    onClick={pagination.onNext}
                    disabled={pagination.current >= pagination.total}
                    className="px-2 h-full flex items-center justify-center hover:bg-slate-500/10 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                    title="Suivant (Alt + →)"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Commutateur Orientation Portrait / Paysage */}
              {allowOrientationChange && (
                <div
                  className="flex items-center border rounded-none overflow-hidden h-7"
                  style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
                >
                  <button
                    type="button"
                    onClick={() => setOrientation('portrait')}
                    className={`px-2 h-full flex items-center gap-1 text-[11px] font-bold transition-all cursor-pointer ${
                      orientation === 'portrait'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-500/10'
                    }`}
                    title="Format Portrait (Vertical)"
                  >
                    <MoveVertical className="w-3 h-3" />
                    <span className="hidden sm:inline">Portrait</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrientation('landscape')}
                    className={`px-2 h-full flex items-center gap-1 text-[11px] font-bold transition-all cursor-pointer ${
                      orientation === 'landscape'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-500/10'
                    }`}
                    title="Format Paysage (Horizontal)"
                  >
                    <MoveHorizontal className="w-3 h-3" />
                    <span className="hidden sm:inline">Paysage</span>
                  </button>
                </div>
              )}

              {/* Contrôles de zoom */}
              <div
                className="flex items-center border rounded-none overflow-hidden h-7"
                style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
              >
                <button
                  type="button"
                  onClick={handleZoomOut}
                  className="px-2 h-full flex items-center justify-center hover:bg-slate-500/10 cursor-pointer text-slate-700 dark:text-slate-300"
                  title="Zoom arrière (Ctrl + -)"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={handleZoomReset}
                  className="text-[11px] font-mono font-bold px-2 text-center w-12 hover:bg-slate-500/10 cursor-pointer border-x text-slate-700 dark:text-slate-300"
                  style={{ borderColor: 'var(--border)' }}
                  title="Réinitialiser à 100% (Ctrl + 0)"
                >
                  {Math.round(zoom * 100)}%
                </button>

                <button
                  type="button"
                  onClick={handleZoomIn}
                  className="px-2 h-full flex items-center justify-center hover:bg-slate-500/10 cursor-pointer text-slate-700 dark:text-slate-300"
                  title="Zoom avant (Ctrl + +)"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={handleFitWidth}
                  className="hidden lg:flex items-center px-2 h-full text-[10px] font-bold border-l hover:bg-slate-500/10 text-slate-600 dark:text-slate-400 cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                  title="Ajuster à la largeur de l'écran"
                >
                  Largeur
                </button>

                <button
                  type="button"
                  onClick={handleFitPage}
                  className="hidden lg:flex items-center px-2 h-full text-[10px] font-bold border-l hover:bg-slate-500/10 text-slate-600 dark:text-slate-400 cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                  title="Ajuster à la hauteur de la page"
                >
                  Page
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* ── PLAN DE TRAVAIL / DESK CANVAS DU DOCUMENT ── */}
        <main
          ref={canvasRef}
          className="document-viewer-canvas flex-1 overflow-auto p-2 sm:p-4 flex justify-center items-start transition-colors relative"
          style={{
            background: isDarkMode ? '#090d16' : '#e2e8f0',
            backgroundImage: isDarkMode
              ? 'radial-gradient(#1e293b 1px, transparent 1px)'
              : 'radial-gradient(#cbd5e1 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        >
          {/* Conteneur d'échelle et feuille de papier A4 / A3 / Letter */}
          <div
            className="transition-transform duration-100 ease-out flex justify-center origin-top"
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: 'top center',
              marginBottom: `${Math.max(40, (zoom - 1) * 300)}px`,
            }}
          >
            <div
              ref={sheetRef}
              className="document-viewer-sheet bg-white text-slate-900 shadow-2xl relative transition-all"
              style={{
                width: dimensions.width,
                minHeight: dimensions.height,
                boxShadow: isDarkMode
                  ? '0 25px 50px -12px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(255, 255, 255, 0.05)'
                  : '0 20px 40px -15px rgba(0, 0, 0, 0.25), 0 0 0 1px rgba(0, 0, 0, 0.06)',
                fontFamily: "'Segoe UI', -apple-system, BlinkMacSystemFont, Tahoma, Geneva, Verdana, sans-serif",
                color: '#0f172a',
              }}
            >
              {/* Contenu dynamique injecté */}
              {typeof children === 'function'
                ? children({ orientation, zoom, isPrinting })
                : children}
            </div>
          </div>
        </main>

        {/* ── BARRE DE PIED DISCRÈTE (INFOS DE FORMAT & STATUS) ── */}
        <footer
          className="no-print hidden sm:flex items-center justify-between px-4 py-1.5 border-t text-[11px] shrink-0 font-medium"
          style={{
            background: 'var(--bg-sunken)',
            borderColor: 'var(--border)',
            color: 'var(--text-secondary)',
          }}
        >
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-none bg-emerald-500 inline-block" />
              Document vectoriel prêt à imprimer
            </span>
            <span>·</span>
            <span>Échelle : <strong>{Math.round(zoom * 100)}%</strong></span>
            <span>·</span>
            <span>Orientation active : <strong className="capitalize">{orientation}</strong></span>
          </div>

          <div className="flex items-center gap-4 text-slate-500 dark:text-slate-400 text-[10.5px]">
            <span>Raccourcis : <kbd className="px-1 py-0.5 border text-[9.5px] rounded-none bg-slate-100 dark:bg-slate-800 font-mono">Ctrl+P</kbd> Imprimer</span>
            <span><kbd className="px-1 py-0.5 border text-[9.5px] rounded-none bg-slate-100 dark:bg-slate-800 font-mono">Ctrl+0</kbd> Zoom 100%</span>
            <span><kbd className="px-1 py-0.5 border text-[9.5px] rounded-none bg-slate-100 dark:bg-slate-800 font-mono">Échap</kbd> Fermer</span>
          </div>
        </footer>
      </div>
    </div>,
    document.body
  );
};
