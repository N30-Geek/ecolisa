import React, { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, Search, X } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  icon?: React.ElementType;
  description?: string;
  badge?: string;
  badgeColor?: string;
  group?: string;        // Nom du groupe (ex: "CYCLE PRIMAIRE", "HUMANITÉS · SCIENCES")
  groupOrder?: number;   // Priorité de tri du groupe (1, 2, 3...)
  order?: number;        // Priorité de tri de l'option dans son groupe
  disabled?: boolean;
}

export interface CustomSelectProps {
  options: SelectOption[];
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  icon?: React.ElementType;
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
  disabled?: boolean;
  searchable?: boolean;
  creatable?: boolean;
  createLabel?: (term: string) => string;
  clearable?: boolean;
  onClear?: () => void;
  groupBy?: (opt: SelectOption) => string | undefined;
  groupOrder?: string[] | ((a: string, b: string) => number);
  sortBy?: 'none' | 'alphabetical' | 'natural' | 'order';
  size?: 'sm' | 'md' | 'lg';
  minMenuWidth?: number;
  maxMenuHeight?: number;
  variant?: 'underline' | 'boxed';
}

/**
 * Normalisation de chaîne pour recherche insensible aux accents et à la casse
 */
function cleanString(str: string): string {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Tri naturel pour libellés contenant des chiffres (ex: 1ère, 2ème, ..., 10ème)
 */
function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
  options,
  value,
  onChange,
  placeholder = 'Sélectionner...',
  searchPlaceholder = 'Rechercher...',
  icon: Icon,
  className = '',
  buttonClassName = '',
  menuClassName = '',
  disabled = false,
  searchable,
  creatable,
  createLabel = (term: string) => `Créer « ${term} »`,
  clearable = false,
  onClear,
  groupBy,
  groupOrder,
  sortBy = 'order',
  size = 'md',
  minMenuWidth,
  maxMenuHeight = 280,
  variant = 'underline',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0, width: 0, openUp: false });

  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Recherche automatique activée si plus de 5 options ou demandée explicitement
  const isSearchable = searchable ?? options.length > 5;

  // Option actuellement sélectionnée
  const selectedOption = useMemo(() => {
    return options.find((opt) => opt.value === value)
      || (value ? { value, label: value } : undefined);
  }, [options, value]);

  // Filtrage multi-mots insensible aux accents
  const filteredOptions = useMemo(() => {
    const rawTokens = cleanString(searchTerm).split(/\s+/).filter(Boolean);

    let base = options;
    if (rawTokens.length > 0) {
      base = options.filter((opt) => {
        const cLabel = cleanString(opt.label);
        const cDesc = cleanString(opt.description || '');
        const cBadge = cleanString(opt.badge || '');
        const cGroup = cleanString(opt.group || (groupBy ? groupBy(opt) || '' : ''));

        // Chaque token doit être présent dans le label, la description, le badge ou le groupe
        return rawTokens.every(token =>
          cLabel.includes(token) ||
          cDesc.includes(token) ||
          cBadge.includes(token) ||
          cGroup.includes(token)
        );
      });
    }

    if (creatable && searchTerm.trim() !== '') {
      const exists = options.some(opt =>
        cleanString(opt.value) === cleanString(searchTerm) ||
        cleanString(opt.label) === cleanString(searchTerm)
      );
      if (!exists) {
        base = [...base, { value: searchTerm.trim(), label: createLabel(searchTerm.trim()), group: 'Nouveau' }];
      }
    }

    return base;
  }, [options, searchTerm, creatable, createLabel, groupBy]);

  // Regroupement et tri intelligent des options filtrées
  const groupedSections = useMemo(() => {
    // 1. Déterminer si un regroupement est actif
    const hasGroups = filteredOptions.some(opt => !!(opt.group || (groupBy && groupBy(opt))));

    if (!hasGroups) {
      // Pas de groupes -> tri simple
      let sorted = [...filteredOptions];
      if (sortBy === 'alphabetical') {
        sorted.sort((a, b) => a.label.localeCompare(b.label, 'fr'));
      } else if (sortBy === 'natural') {
        sorted.sort((a, b) => naturalCompare(a.label, b.label));
      } else if (sortBy === 'order') {
        sorted.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      }
      return [{ groupName: '', groupOrder: 0, options: sorted }];
    }

    // 2. Partitionner par groupe
    const map = new Map<string, { groupName: string; groupOrder: number; options: SelectOption[] }>();

    for (const opt of filteredOptions) {
      const gName = opt.group || (groupBy ? groupBy(opt) : undefined) || '';
      const defaultOrder = gName === '' ? -1 : 99;
      const gOrder = opt.groupOrder !== undefined ? opt.groupOrder : (Array.isArray(groupOrder) ? groupOrder.indexOf(gName) : defaultOrder);

      if (!map.has(gName)) {
        map.set(gName, {
          groupName: gName,
          groupOrder: gOrder,
          options: [],
        });
      }
      map.get(gName)!.options.push(opt);
    }

    // 3. Trier les options à l'intérieur de chaque groupe
    map.forEach(group => {
      if (sortBy === 'alphabetical') {
        group.options.sort((a, b) => a.label.localeCompare(b.label, 'fr'));
      } else if (sortBy === 'natural') {
        group.options.sort((a, b) => naturalCompare(a.label, b.label));
      } else if (sortBy === 'order') {
        group.options.sort((a, b) => {
          if (a.order !== undefined && b.order !== undefined) {
            return a.order - b.order;
          }
          return naturalCompare(a.label, b.label);
        });
      }
    });

    // 4. Trier les groupes selon l'ordre choisi (les options sans groupe restant toujours au tout début)
    const sections = Array.from(map.values());
    sections.sort((a, b) => {
      if (a.groupName === '' && b.groupName !== '') return -1;
      if (b.groupName === '' && a.groupName !== '') return 1;

      if (typeof groupOrder === 'function') {
        return groupOrder(a.groupName, b.groupName);
      }
      if (Array.isArray(groupOrder)) {
        const idxA = groupOrder.indexOf(a.groupName);
        const idxB = groupOrder.indexOf(b.groupName);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
      }
      if (a.groupOrder !== b.groupOrder) {
        return a.groupOrder - b.groupOrder;
      }
      return a.groupName.localeCompare(b.groupName, 'fr');
    });

    return sections;
  }, [filteredOptions, groupBy, groupOrder, sortBy]);

  // Liste plate des options actuellement sélectionnables pour la navigation clavier
  const flatSelectableOptions = useMemo(() => {
    const list: SelectOption[] = [];
    groupedSections.forEach(sec => {
      sec.options.forEach(opt => {
        if (!opt.disabled) list.push(opt);
      });
    });
    return list;
  }, [groupedSections]);

  // Calcul dynamique de la position du popover
  const computePosition = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const spaceBelow = window.innerHeight - rect.bottom;
    const estHeight = Math.min(filteredOptions.length * 36 + (isSearchable ? 48 : 0) + 40, maxMenuHeight);
    const openUp = spaceBelow < estHeight && rect.top > spaceBelow;

    // Calcul de la largeur et positionnement horizontal sûr
    const desiredWidth = Math.max(rect.width, minMenuWidth || 260);
    let left = rect.left;
    if (left + desiredWidth > window.innerWidth - 10) {
      left = Math.max(8, window.innerWidth - desiredWidth - 10);
    }

    setMenuPos({
      top: openUp ? rect.top - 4 : rect.bottom + 4,
      left,
      width: desiredWidth,
      openUp,
    });
  }, [filteredOptions.length, isSearchable, maxMenuHeight, minMenuWidth]);

  useLayoutEffect(() => {
    if (isOpen) {
      computePosition();
      setHighlightedIndex(-1);
    }
  }, [isOpen, computePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const handleReflow = () => computePosition();
    window.addEventListener('resize', handleReflow);
    window.addEventListener('scroll', handleReflow, true);
    return () => {
      window.removeEventListener('resize', handleReflow);
      window.removeEventListener('scroll', handleReflow, true);
    };
  }, [isOpen, computePosition]);

  // Fermeture lors d'un clic extérieur
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        containerRef.current && !containerRef.current.contains(target) &&
        menuRef.current && !menuRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Focus immédiat sur le champ de recherche à l'ouverture
  useEffect(() => {
    if (isOpen && isSearchable) {
      const t = setTimeout(() => {
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }, 30);
      return () => clearTimeout(t);
    }
  }, [isOpen, isSearchable]);

  // Gestion du clavier (Flèches, Entrée, Échap)
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex(prev => {
        const next = prev < flatSelectableOptions.length - 1 ? prev + 1 : 0;
        return next;
      });
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex(prev => {
        const next = prev > 0 ? prev - 1 : flatSelectableOptions.length - 1;
        return next;
      });
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightedIndex >= 0 && flatSelectableOptions[highlightedIndex]) {
        const chosen = flatSelectableOptions[highlightedIndex];
        onChange(chosen.value);
        setIsOpen(false);
        setSearchTerm('');
      } else if (flatSelectableOptions.length === 1) {
        onChange(flatSelectableOptions[0].value);
        setIsOpen(false);
        setSearchTerm('');
      }
    }
  };

  // Sélection d'une valeur
  const handleSelect = (optVal: string) => {
    onChange(optVal);
    setIsOpen(false);
    setSearchTerm('');
  };

  // Dimensions selon prop `size` et `variant` (Design Surface Remplie & Hauteur Confortable)
  const isBoxed = variant === 'boxed';
  const sizeStyles = {
    sm: isBoxed ? 'h-9 min-h-[36px] text-xs px-3 py-1.5 rounded-xl shadow-xs' : 'h-9 min-h-[36px] text-xs px-3 py-1.5',
    md: isBoxed ? 'h-11 min-h-[44px] text-xs sm:text-sm px-3.5 py-2 rounded-xl shadow-xs' : 'h-10 min-h-[40px] text-[13px] px-3 py-2',
    lg: isBoxed ? 'h-12 min-h-[48px] text-sm px-4 py-2.5 rounded-2xl shadow-xs' : 'h-11 min-h-[44px] text-[13.5px] px-3.5 py-2.5',
  }[size];

  // Rendu du menu popover
  const menuJSX = isOpen ? createPortal(
    (
      <div
        ref={menuRef}
        onKeyDown={handleKeyDown}
        className={`fixed rounded-2xl border z-[200000] p-0 animate-scale-in popover-menu shadow-2xl flex flex-col overflow-hidden ${menuClassName}`}
        style={{
          top: menuPos.openUp ? undefined : menuPos.top,
          bottom: menuPos.openUp ? window.innerHeight - menuPos.top : undefined,
          left: menuPos.left,
          width: menuPos.width,
          background: 'var(--bg-surface)',
          borderColor: 'var(--border-strong, var(--border))',
          boxShadow: 'var(--shadow-xl)',
        }}
      >
        {/* CHAMP DE RECHERCHE FLUIDE AVEC COMPTEUR & EFFACEMENT */}
        {isSearchable && (
          <div
            className="p-2 border-b shrink-0 flex items-center gap-2"
            style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
          >
            <div className="relative flex-1 flex items-center">
              <Search className="w-3.5 h-3.5 absolute left-3 text-slate-400 shrink-0 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full pl-9 pr-7 h-8 text-xs rounded-xl border focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium transition-colors"
                style={{
                  background: 'var(--bg-surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-primary)',
                }}
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => { setSearchTerm(''); searchInputRef.current?.focus(); }}
                  className="absolute right-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-0.5"
                  title="Effacer la recherche"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Compteur d'items trouvés */}
            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 px-1.5 whitespace-nowrap shrink-0">
              {filteredOptions.length}
            </span>
          </div>
        )}

        {/* LISTE DÉROULANTE REGROUPÉE ET DENSE */}
        <div
          ref={listRef}
          className="overflow-y-auto sidebar-scroll divide-y divide-slate-100 dark:divide-slate-800/60 p-1"
          style={{ maxHeight: `${maxMenuHeight}px` }}
        >
          {filteredOptions.length === 0 ? (
            <div className="p-4 text-center space-y-1">
              <p className="text-xs text-slate-400 font-medium">Aucun résultat trouvé</p>
              {searchTerm && (
                <p className="text-[10.5px] text-slate-500">
                  Aucun élément ne correspond à « {searchTerm} »
                </p>
              )}
            </div>
          ) : (
            groupedSections.map((sec) => (
              <div key={sec.groupName || '__default__'} className="space-y-0.5 py-0.5 first:pt-0 last:pb-0">
                {/* EN-TÊTE DE GROUPE ÉLÉGANT & STICKY */}
                {sec.groupName && (
                  <div
                    className="sticky top-0 z-10 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider flex items-center justify-between border-y shadow-2xs select-none rounded-md"
                    style={{
                      background: 'var(--bg-sunken)',
                      borderColor: 'var(--border)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <span className="truncate">{sec.groupName}</span>
                    <span className="text-[9.5px] px-1.5 py-0.2 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-bold shrink-0">
                      {sec.options.length}
                    </span>
                  </div>
                )}

                {/* ITEMS DU GROUPE */}
                <div className="space-y-1 px-0.5">
                  {sec.options.map((opt) => {
                    const isSelected = opt.value === value;
                    const flatIdx = flatSelectableOptions.findIndex(o => o.value === opt.value);
                    const isHighlighted = flatIdx === highlightedIndex;
                    const OptIcon = opt.icon;

                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={opt.disabled}
                        onClick={() => handleSelect(opt.value)}
                        className={`w-full min-h-[34px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors text-left cursor-pointer ${
                          opt.disabled
                            ? 'opacity-40 cursor-not-allowed'
                            : isSelected
                            ? 'bg-emerald-600 text-white font-bold shadow-xs'
                            : isHighlighted
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100'
                            : 'hover:bg-[var(--bg-sunken)]'
                        }`}
                        style={{
                          color: isSelected ? '#ffffff' : 'var(--text-primary)',
                        }}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {OptIcon && (
                            <OptIcon
                              className={`w-4 h-4 shrink-0 ${
                                isSelected ? 'text-white' : 'text-emerald-500'
                              }`}
                            />
                          )}
                          <div className="min-w-0">
                            <p className="truncate leading-snug font-semibold">{opt.label}</p>
                            {opt.description && (
                              <p className={`text-[10.5px] truncate ${
                                isSelected ? 'text-emerald-100' : 'text-slate-400'
                              }`}>
                                {opt.description}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 ml-1">
                          {opt.badge && (
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border shrink-0 ${
                              isSelected
                                ? 'bg-emerald-700/60 text-white border-white/30'
                                : opt.badgeColor || 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                            }`}>
                              {opt.badge}
                            </span>
                          )}
                          {isSelected && <Check className="w-4 h-4 text-white shrink-0" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    ),
    document.body
  ) : null;

  return (
    <div
      className={`relative text-left inline-block w-full ${className}`}
      ref={containerRef}
      onKeyDown={handleKeyDown}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setIsOpen(!isOpen);
          setSearchTerm('');
        }}
        className={`w-full flex items-center justify-between gap-2 font-normal transition-colors cursor-pointer select-none focus:outline-none ${sizeStyles} ${
          isBoxed ? 'rounded-xl' : 'rounded-none'
        } ${
          disabled ? 'opacity-50 cursor-not-allowed' : ''
        } ${buttonClassName}`}
        style={
          isBoxed
            ? {
                background: 'var(--bg-surface)',
                border: isOpen
                  ? '2px solid var(--brand-500, #10b981)'
                  : '1px solid var(--border)',
                color: selectedOption ? 'var(--text-primary)' : 'var(--input-placeholder, #94a3b8)',
              }
            : {
                background: isOpen ? 'var(--input-bg-focus)' : 'var(--input-bg)',
                borderTop: 'none',
                borderLeft: 'none',
                borderRight: 'none',
                borderBottom: isOpen
                  ? '2px solid var(--input-border-focus, var(--brand-500, #4f46e5))'
                  : '1.5px solid var(--input-border-bottom)',
                color: selectedOption ? 'var(--text-primary)' : 'var(--input-placeholder, #94a3b8)',
              }
        }
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {selectedOption?.icon ? (
            <selectedOption.icon className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
          ) : Icon ? (
            <Icon className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
          ) : null}
          <span className="truncate text-left">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0 ml-1">
          {/* Bouton d'effacement optionnel */}
          {clearable && value && !disabled && (
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                if (onClear) onClear();
                else onChange('');
              }}
              className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              title="Effacer la sélection"
            >
              <X className="w-3 h-3" />
            </span>
          )}

          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-indigo-500' : ''
            }`}
          />
        </div>
      </button>

      {menuJSX}
    </div>
  );
};
