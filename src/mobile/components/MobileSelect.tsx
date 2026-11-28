import React, { useState, useMemo, useEffect } from 'react';
import { ChevronDown, Check, Search, X } from 'lucide-react';

export interface MobileSelectOption {
  value: string;
  label: string;
  subtitle?: string;
  badge?: string;
  group?: string;
}

interface MobileSelectProps {
  label?: string;
  value: string;
  options: MobileSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchable?: boolean;
  compact?: boolean;
  icon?: React.ReactNode;
}

export const MobileSelect: React.FC<MobileSelectProps> = ({
  label,
  value,
  options,
  onChange,
  placeholder = 'Sélectionner...',
  searchable,
  compact = true,
  icon,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selected = useMemo(
    () => options.find((o) => o.value === value) || null,
    [options, value]
  );

  const showSearch = searchable ?? options.length > 6;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.subtitle && o.subtitle.toLowerCase().includes(q)) ||
        (o.badge && o.badge.toLowerCase().includes(q)) ||
        (o.group && o.group.toLowerCase().includes(q))
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  return (
    <div className="w-full min-w-0">
      {label && (
        <span
          className="block text-[10px] font-semibold uppercase tracking-wider mb-1"
          style={{ color: 'var(--text-muted)' }}
        >
          {label}
        </span>
      )}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`w-full flex items-center justify-between gap-2 rounded-lg border text-left transition-all active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-indigo-500/35 ${
          compact ? 'px-2.5 py-2 text-xs' : 'px-3 py-2.5 text-sm'
        }`}
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border)',
          boxShadow: '0 1px 2px rgba(15,23,42,0.04)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {icon && <span className="text-indigo-600 dark:text-indigo-400 shrink-0">{icon}</span>}
          <div className="min-w-0 flex-1">
            <p className="font-semibold truncate leading-tight" style={{ color: 'var(--text-primary)' }}>
              {selected ? selected.label : placeholder}
            </p>
            {selected?.subtitle && !compact && (
              <p className="text-[10px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {selected.subtitle}
              </p>
            )}
          </div>
          {selected?.badge && (
            <span className="px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-[10px] font-bold tabular-nums shrink-0">
              {selected.badge}
            </span>
          )}
        </div>
        <ChevronDown className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="eco-sheet w-full sm:max-w-md max-h-[78vh] rounded-t-2xl sm:rounded-xl flex flex-col overflow-hidden safe-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-4 py-3 border-b flex items-center justify-between gap-2"
              style={{ borderColor: 'var(--border)' }}
            >
              <h4
                className="text-[11px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--text-secondary)' }}
              >
                {label || placeholder}
              </h4>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg transition hover:bg-slate-500/10"
                style={{ color: 'var(--text-muted)' }}
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {showSearch && (
              <div className="px-3 py-2 border-b" style={{ borderColor: 'var(--border)' }}>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Rechercher..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    style={{
                      backgroundColor: 'var(--bg-sunken)',
                      borderColor: 'var(--border)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              </div>
            )}

            <div className="overflow-y-auto p-1.5 space-y-0.5">
              {filtered.length === 0 ? (
                <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  Aucun élément trouvé.
                </p>
              ) : (
                filtered.map((opt, idx) => {
                  const prevGroup = idx > 0 ? filtered[idx - 1].group : undefined;
                  const showGroupHeader = opt.group && opt.group !== prevGroup;
                  const isActive = opt.value === value;
                  return (
                    <React.Fragment key={opt.value}>
                      {showGroupHeader && (
                        <div
                          className="px-2.5 pt-2 pb-1 text-[9px] font-bold uppercase tracking-wider"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {opt.group}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onChange(opt.value);
                          setOpen(false);
                        }}
                        className={`w-full px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-left transition ${
                          isActive
                            ? 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-300'
                            : 'hover:bg-slate-500/8'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p
                            className="text-xs font-semibold truncate"
                            style={!isActive ? { color: 'var(--text-primary)' } : undefined}
                          >
                            {opt.label}
                          </p>
                          {opt.subtitle && (
                            <p className="text-[10px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                              {opt.subtitle}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {opt.badge && (
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums"
                              style={{ backgroundColor: 'var(--bg-sunken)', color: 'var(--text-secondary)' }}
                            >
                              {opt.badge}
                            </span>
                          )}
                          {isActive && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
                        </div>
                      </button>
                    </React.Fragment>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
