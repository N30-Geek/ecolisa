import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Copy,
  Scissors,
  ClipboardPaste,
  CheckSquare,
  Trash2,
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
