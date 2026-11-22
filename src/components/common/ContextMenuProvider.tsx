import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Copy,
  Scissors,
  ClipboardPaste,
  CheckSquare,
  Trash2,
  Download,
  Image as ImageIcon,
  Printer,
  Table2,
  FileCode2,
} from 'lucide-react';

export interface ContextMenuItem {
  id: string;
  label?: string;
  icon?: React.ElementType;
  shortcut?: string;
  danger?: boolean;
  accent?: boolean;
  disabled?: boolean;
  divider?: boolean;
  onClick?: () => void;
}

interface ContextMenuState {
  x: number;
  y: number;
  items: ContextMenuItem[];
  header?: string;
}

interface ContextMenuContextValue {
  openContextMenu: (e: React.MouseEvent, items: ContextMenuItem[], header?: string) => void;
  closeContextMenu: () => void;
}

const ContextMenuContext = createContext<ContextMenuContextValue>({
  openContextMenu: () => {},
  closeContextMenu: () => {},
});

export const useContextMenu = () => useContext(ContextMenuContext);

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function serializeSvgElement(svg: SVGSVGElement): { markup: string; width: number; height: number } {
  const rect = svg.getBoundingClientRect();
  const width = Math.max(320, Math.round(rect.width || 600));
  const height = Math.max(200, Math.round(rect.height || 320));
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  if (!clone.getAttribute('viewBox')) {
    clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
  }
  const markup = new XMLSerializer().serializeToString(clone);
  return { markup, width, height };
}

async function svgToPngBlob(svg: SVGSVGElement): Promise<Blob | null> {
  const { markup, width, height } = serializeSvgElement(svg);
  const svgBlob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);
    return await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

function printChartElement(svg: SVGSVGElement | null, canvas: HTMLCanvasElement | null, title: string) {
  let bodyHtml = '';
  if (svg) {
    bodyHtml = serializeSvgElement(svg).markup;
  } else if (canvas) {
    bodyHtml = `<img src="${canvas.toDataURL('image/png')}" style="max-width:100%;height:auto;" />`;
  }
  if (!bodyHtml) return;
  const win = window.open('', '_blank', 'width=920,height=680');
  if (!win) {
    window.print();
    return;
  }
  win.document.write(`<!doctype html>
    <html lang="fr">
      <head>
        <meta charset="utf-8" />
        <title>${title}</title>
        <style>
          @page { size: landscape; margin: 14mm; }
          body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; text-align: center; padding: 16px; }
          h2 { font-size: 16px; margin-bottom: 16px; }
          svg, img { max-width: 100%; height: auto; }
        </style>
      </head>
      <body>
        <h2>${title}</h2>
        ${bodyHtml}
      </body>
    </html>`);
  win.document.close();
  win.focus();
  setTimeout(() => {
    win.print();
    win.close();
  }, 250);
}

function insertTextIntoEditable(el: HTMLInputElement | HTMLTextAreaElement, text: string) {
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  const nextVal = el.value.slice(0, start) + text + el.value.slice(end);
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) {
    setter.call(el, nextVal);
  } else {
    el.value = nextVal;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  const caret = start + text.length;
  try {
    el.setSelectionRange(caret, caret);
  } catch {
    // certains types d'input (email, number) ne supportent pas setSelectionRange
  }
  el.focus();
}

export const ContextMenuProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [menu, setMenu] = useState<ContextMenuState | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });
  const menuRef = useRef<HTMLDivElement>(null);

  const closeContextMenu = useCallback(() => setMenu(null), []);

  const openContextMenu = useCallback((e: React.MouseEvent, items: ContextMenuItem[], header?: string) => {
    e.preventDefault();
    e.stopPropagation();
    const cleaned = items.filter(Boolean);
    if (cleaned.length === 0) return;
    setMenu({ x: e.clientX, y: e.clientY, items: cleaned, header });
    setPos({ left: e.clientX, top: e.clientY });
  }, []);

  // Recalcule la position pour éviter tout débordement hors de l'écran
  useLayoutEffect(() => {
    if (!menu || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = menu.x;
    let top = menu.y;
    if (left + rect.width > vw - 8) left = Math.max(8, vw - rect.width - 8);
    if (top + rect.height > vh - 8) top = Math.max(8, vh - rect.height - 8);
    setPos({ left, top });
  }, [menu]);

  // Fermeture sur clic extérieur, touche Échap ou défilement
  useEffect(() => {
    if (!menu) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenu(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(null);
    };
    const handleScroll = () => setMenu(null);
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleScroll);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleScroll);
    };
  }, [menu]);

  // Menu contextuel global intelligent (champs texte, chat, sélection de texte, espace de travail)
  useEffect(() => {
    const handleGlobalContextMenu = (e: MouseEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const editable = target.closest('input, textarea') as HTMLInputElement | HTMLTextAreaElement | null;
      if (editable && !['checkbox', 'radio', 'range', 'color', 'file', 'button', 'submit'].includes(editable.type)) {
        e.preventDefault();
        const isReadOnly = editable.readOnly || editable.disabled;
        const start = editable.selectionStart ?? 0;
        const end = editable.selectionEnd ?? 0;
        const selected = editable.value.slice(start, end);
        const hasSelection = selected.length > 0;
        const hasValue = editable.value.length > 0;

        const items: ContextMenuItem[] = [
          {
            id: 'cut',
            label: 'Couper',
            icon: Scissors,
            shortcut: 'Ctrl+X',
            disabled: isReadOnly || !hasSelection,
            onClick: async () => {
              try { await navigator.clipboard.writeText(selected); } catch {}
              insertTextIntoEditable(editable, '');
            },
          },
          {
            id: 'copy',
            label: 'Copier',
            icon: Copy,
            shortcut: 'Ctrl+C',
            disabled: !hasSelection,
            onClick: async () => {
              try { await navigator.clipboard.writeText(selected); } catch {}
            },
          },
          {
            id: 'paste',
            label: 'Coller',
            icon: ClipboardPaste,
            shortcut: 'Ctrl+V',
            disabled: isReadOnly,
            onClick: async () => {
              try {
                const clip = await navigator.clipboard.readText();
                if (clip !== undefined) insertTextIntoEditable(editable, clip);
              } catch {
                editable.focus();
                document.execCommand('paste');
              }
            },
          },
          { id: 'div-1', divider: true },
          {
            id: 'select-all',
            label: 'Tout sélectionner',
            icon: CheckSquare,
            shortcut: 'Ctrl+A',
            disabled: !hasValue,
            onClick: () => {
              editable.focus();
              editable.select();
            },
          },
          {
            id: 'clear',
            label: 'Effacer le champ',
            icon: Trash2,
            danger: true,
            disabled: isReadOnly || !hasValue,
            onClick: () => {
              editable.focus();
              editable.select();
              insertTextIntoEditable(editable, '');
            },
          },
        ];

        setMenu({ x: e.clientX, y: e.clientY, items, header: 'Édition du texte' });
        setPos({ left: e.clientX, top: e.clientY });
        return;
      }

      // 2. Zones éditables riches (contenteditable, éditeurs de messages/chat)
      const contentEditable = target.closest('[contenteditable="true"]') as HTMLElement | null;
      if (contentEditable) {
        e.preventDefault();
        const selText = window.getSelection()?.toString() || '';
        const hasSel = selText.length > 0;
        const items: ContextMenuItem[] = [
          {
            id: 'ce-cut',
            label: 'Couper',
            icon: Scissors,
            shortcut: 'Ctrl+X',
            disabled: !hasSel,
            onClick: async () => {
              try { await navigator.clipboard.writeText(selText); } catch {}
              document.execCommand('delete');
            },
          },
          {
            id: 'ce-copy',
            label: 'Copier',
            icon: Copy,
            shortcut: 'Ctrl+C',
            disabled: !hasSel,
            onClick: async () => {
              try { await navigator.clipboard.writeText(selText); } catch {}
            },
          },
          {
            id: 'ce-paste',
            label: 'Coller',
            icon: ClipboardPaste,
            shortcut: 'Ctrl+V',
            onClick: async () => {
              contentEditable.focus();
              try {
                const clip = await navigator.clipboard.readText();
                if (clip) document.execCommand('insertText', false, clip);
              } catch {
                document.execCommand('paste');
              }
            },
          },
        ];
        setMenu({ x: e.clientX, y: e.clientY, items, header: 'Édition du texte' });
        setPos({ left: e.clientX, top: e.clientY });
        return;
      }

      // 3. Texte explicitement sélectionné par l'utilisateur
      const selectionText = window.getSelection()?.toString().trim() || '';
      if (selectionText.length > 0) {
        e.preventDefault();
        const items: ContextMenuItem[] = [
          {
            id: 'copy-selection',
            label: 'Copier la sélection',
            icon: Copy,
            shortcut: 'Ctrl+C',
            accent: true,
            onClick: async () => {
              try { await navigator.clipboard.writeText(selectionText); } catch {}
            },
          },
        ];
        setMenu({ x: e.clientX, y: e.clientY, items, header: 'Sélection' });
        setPos({ left: e.clientX, top: e.clientY });
        return;
      }

      // 4. Graphiques (Recharts .recharts-wrapper ou <canvas>)
      const rechartsWrapper = target.closest('.recharts-wrapper') as HTMLElement | null;
      const chartCanvas = target.closest('canvas') as HTMLCanvasElement | null;
      const chartSvg = rechartsWrapper?.querySelector('svg.recharts-surface') as SVGSVGElement | null
        || (rechartsWrapper?.querySelector('svg') as SVGSVGElement | null);
      if (chartSvg || chartCanvas) {
        e.preventDefault();
        const cardContainer = (rechartsWrapper || chartCanvas)?.closest('.md3-card, .glass-card, section, div');
        const headingText = cardContainer?.querySelector('h1, h2, h3, h4')?.textContent?.trim() || 'Graphique Ecolisa';
        const safeSlug = headingText.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'graphique';
        const dateStamp = new Date().toISOString().slice(0, 10);

        const items: ContextMenuItem[] = [
          {
            id: 'chart-png',
            label: 'Télécharger en image (PNG)',
            icon: Download,
            accent: true,
            onClick: async () => {
              try {
                if (chartSvg) {
                  const blob = await svgToPngBlob(chartSvg);
                  if (blob) downloadBlob(blob, `${safeSlug}_${dateStamp}.png`);
                } else if (chartCanvas) {
                  chartCanvas.toBlob(blob => {
                    if (blob) downloadBlob(blob, `${safeSlug}_${dateStamp}.png`);
                  }, 'image/png');
                }
              } catch {}
            },
          },
          ...(chartSvg
            ? [
                {
                  id: 'chart-svg',
                  label: 'Télécharger en vectoriel (SVG)',
                  icon: FileCode2,
                  onClick: () => {
                    const { markup } = serializeSvgElement(chartSvg);
                    downloadBlob(new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }), `${safeSlug}_${dateStamp}.svg`);
                  },
                },
              ]
            : []),
          {
            id: 'chart-copy-img',
            label: "Copier l'image",
            icon: ImageIcon,
            onClick: async () => {
              try {
                let blob: Blob | null = null;
                if (chartSvg) {
                  blob = await svgToPngBlob(chartSvg);
                } else if (chartCanvas) {
                  blob = await new Promise<Blob | null>(res => chartCanvas.toBlob(res, 'image/png'));
                }
                if (blob && typeof ClipboardItem !== 'undefined') {
                  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                }
              } catch {}
            },
          },
          { id: 'div-chart', divider: true },
          {
            id: 'chart-print',
            label: 'Imprimer le graphique',
            icon: Printer,
            shortcut: 'Ctrl+P',
            onClick: () => printChartElement(chartSvg, chartCanvas, headingText),
          },
        ];

        setMenu({ x: e.clientX, y: e.clientY, items, header: headingText.slice(0, 32) });
        setPos({ left: e.clientX, top: e.clientY });
        return;
      }

      // 5. Images / Photos (photos élèves, logos, justificatifs)
      const imgEl = target.closest('img') as HTMLImageElement | null;
      if (imgEl && imgEl.src) {
        e.preventDefault();
        const imgTitle = imgEl.alt?.trim() || 'Image';
        const safeName = imgTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'image';
        const items: ContextMenuItem[] = [
          {
            id: 'img-download',
            label: "Télécharger l'image",
            icon: Download,
            accent: true,
            onClick: () => {
              const a = document.createElement('a');
              a.href = imgEl.src;
              a.download = `${safeName}.png`;
              a.click();
            },
          },
          ...(!imgEl.src.startsWith('data:')
            ? [
                {
                  id: 'img-copy-url',
                  label: "Copier le lien de l'image",
                  icon: Copy,
                  onClick: async () => {
                    try { await navigator.clipboard.writeText(imgEl.src); } catch {}
                  },
                },
              ]
            : []),
        ];
        setMenu({ x: e.clientX, y: e.clientY, items, header: imgTitle.slice(0, 30) });
        setPos({ left: e.clientX, top: e.clientY });
        return;
      }

      // 6. Cellules de tableaux de données (Copier cellule / Copier ligne Excel)
      const cellEl = target.closest('td, th') as HTMLTableCellElement | null;
      if (cellEl) {
        const cellText = (cellEl.innerText || cellEl.textContent || '').replace(/\s+/g, ' ').trim();
        const rowEl = cellEl.closest('tr');
        const rowCells = rowEl
          ? Array.from(rowEl.querySelectorAll('td, th'))
              .map(c => (c.textContent || '').replace(/\s+/g, ' ').trim())
              .filter(Boolean)
          : [];
        if (cellText.length > 0 || rowCells.length > 0) {
          e.preventDefault();
          const items: ContextMenuItem[] = [
            ...(cellText.length > 0
              ? [
                  {
                    id: 'table-copy-cell',
                    label: 'Copier la valeur de la cellule',
                    icon: Copy,
                    accent: true,
                    onClick: async () => {
                      try { await navigator.clipboard.writeText(cellText); } catch {}
                    },
                  },
                ]
              : []),
            ...(rowCells.length > 1
              ? [
                  {
                    id: 'table-copy-row',
                    label: 'Copier toute la ligne (Excel)',
                    icon: Table2,
                    onClick: async () => {
                      try { await navigator.clipboard.writeText(rowCells.join('\t')); } catch {}
                    },
                  },
                ]
              : []),
          ];
          setMenu({ x: e.clientX, y: e.clientY, items, header: 'Données du tableau' });
          setPos({ left: e.clientX, top: e.clientY });
          return;
        }
      }

      // Partout ailleurs (zones vides, marges, en-têtes non contextuels) :
      // ne pas afficher de menu générique inutile, et bloquer le menu natif navigateur.
      e.preventDefault();
      setMenu(null);
    };

    window.addEventListener('contextmenu', handleGlobalContextMenu);
    return () => window.removeEventListener('contextmenu', handleGlobalContextMenu);
  }, []);

  return (
    <ContextMenuContext.Provider value={{ openContextMenu, closeContextMenu }}>
      {children}
      {menu && createPortal(
        <div
          ref={menuRef}
          role="menu"
          className="fixed z-[300000] min-w-[220px] max-w-[300px] py-1.5 border animate-scale-in popover-menu select-none"
          style={{
            left: pos.left,
            top: pos.top,
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-strong, var(--border))',
            boxShadow: 'var(--elevation-4)',
            borderRadius: 'var(--radius-lg, 8px)',
          }}
        >
          {menu.header && (
            <div
              className="px-3 py-1.5 mb-1 border-b text-[10px] font-black uppercase tracking-wider truncate"
              style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
            >
              {menu.header}
            </div>
          )}
          <div className="px-1 space-y-0.5">
            {menu.items.map((item) => {
              if (item.divider) {
                return (
                  <div
                    key={item.id}
                    className="my-1 border-t"
                    style={{ borderColor: 'var(--border)' }}
                  />
                );
              }
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    if (item.disabled) return;
                    setMenu(null);
                    item.onClick?.();
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-2.5 py-1.5 text-xs font-semibold text-left transition-colors ${
                    item.disabled
                      ? 'opacity-40 cursor-not-allowed'
                      : item.danger
                      ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer'
                      : item.accent
                      ? 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer'
                      : 'hover:bg-slate-500/10 cursor-pointer'
                  }`}
                  style={{
                    color: item.danger || item.accent ? undefined : 'var(--text-primary)',
                    borderRadius: 'var(--radius-sm, 4px)',
                  }}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {Icon && (
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          item.danger
                            ? 'text-rose-500'
                            : item.accent
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      />
                    )}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.shortcut && (
                    <span className="text-[10px] font-mono font-medium shrink-0" style={{ color: 'var(--text-muted)' }}>
                      {item.shortcut}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>,
        document.body
      )}
    </ContextMenuContext.Provider>
  );
};
