import React, { useRef } from 'react';
import { Upload, Smartphone, Trash2, Check, LucideIcon } from 'lucide-react';

/* =========================================================================
   MODERN FORM INPUTS & LABELS — HUMANIZED DESIGN SYSTEM
   Élimine les designs génériques d'IA au profit de composants ERP nets,
   ergonomiques, lisibles et modernes.
   ========================================================================= */

// ── 1. Libellé de Champ Professionnel ────────────────────────────────────
interface FormLabelProps {
  label: string;
  required?: boolean;
  hint?: string;
  className?: string;
}

export const FormLabel: React.FC<FormLabelProps> = ({
  label,
  required = false,
  hint,
  className = '',
}) => (
  <div className={`flex items-center justify-between mb-1 ${className}`}>
    <label className="text-[11px] font-semibold tracking-wider uppercase flex items-center gap-1 text-[var(--text-secondary)]">
      <span>{label}</span>
      {required && <span className="text-rose-500 font-bold ml-0.5">*</span>}
    </label>
    {hint && (
      <span className="text-[10.5px] font-normal text-[var(--text-muted)]">
        {hint}
      </span>
    )}
  </div>
);

// ── 2. Champ Texte Moderne ───────────────────────────────────────────────
interface ModernInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: string;
  icon?: React.ElementType;
}

export const ModernInput: React.FC<ModernInputProps> = ({
  error,
  icon: Icon,
  className = '',
  ...props
}) => (
  <div className="relative w-full">
    {Icon && (
      <div className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
        <Icon className="w-3.5 h-3.5" />
      </div>
    )}
    <input
      className={`w-full h-8 px-2.5 ${Icon ? 'pl-8' : ''} text-xs font-normal rounded-none border transition-colors outline-none
      bg-white dark:bg-slate-900 text-[var(--text-primary)] placeholder-slate-400 dark:placeholder-slate-500
      ${error ? 'border-rose-500 focus:border-rose-600 focus:ring-1 focus:ring-rose-500' : 'border-slate-300 dark:border-slate-700 focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-1 focus:ring-indigo-500/50'}
      ${className}`}
      {...props}
    />
    {error && (
      <p className="mt-1 text-[11px] font-semibold text-rose-500">{error}</p>
    )}
  </div>
);

// ── 3. Zone de Texte Multi-lignes Moderne ────────────────────────────────
interface ModernTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: string;
}

export const ModernTextarea: React.FC<ModernTextareaProps> = ({
  error,
  className = '',
  rows = 3,
  ...props
}) => (
  <div className="w-full">
    <textarea
      rows={rows}
      className={`w-full p-2.5 text-xs font-normal rounded-none border transition-colors outline-none resize-y
      bg-white dark:bg-slate-900 text-[var(--text-primary)] placeholder-slate-400 dark:placeholder-slate-500
      ${error ? 'border-rose-500 focus:border-rose-600 focus:ring-1 focus:ring-rose-500' : 'border-slate-300 dark:border-slate-700 focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-1 focus:ring-indigo-500/50'}
      ${className}`}
      {...props}
    />
    {error && (
      <p className="mt-1 text-[11px] font-semibold text-rose-500">{error}</p>
    )}
  </div>
);

// ── 4. Interrupteur à Bascule Moderne (Toggle Switch) ───────────────────
interface ModernToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  icon?: React.ElementType;
  description?: string;
  disabled?: boolean;
}

export const ModernToggle: React.FC<ModernToggleProps> = ({
  checked,
  onChange,
  label,
  icon: Icon,
  description,
  disabled = false,
}) => (
  <div
    className={`flex items-center justify-between w-full py-1.5 px-1 cursor-pointer select-none transition-colors ${
      disabled ? 'opacity-50 cursor-not-allowed' : 'hover:bg-slate-500/5'
    }`}
    onClick={() => !disabled && onChange(!checked)}
  >
    <div className="flex items-center gap-2">
      {Icon && <Icon className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />}
      <div className="flex flex-col">
        <span className="text-xs font-medium text-[var(--text-secondary)]">
          {label}
        </span>
        {description && (
          <span className="text-[10.5px] text-[var(--text-muted)]">
            {description}
          </span>
        )}
      </div>
    </div>
    <div
      className={`w-9 h-5 rounded-none p-0.5 transition-colors relative flex items-center border shrink-0 ${
        checked
          ? 'bg-indigo-600 border-indigo-700'
          : 'bg-slate-200 dark:bg-slate-700 border-slate-300 dark:border-slate-600'
      }`}
    >
      <div
        className={`w-4 h-4 bg-white shadow-2xs rounded-none transition-transform duration-200 ease-out flex items-center justify-center ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      >
        {checked && <Check className="w-2.5 h-2.5 text-indigo-600" />}
      </div>
    </div>
  </div>
);

// ── 5. Sélecteur par Cartes Segmentées (Ex: Catégorie d'équipement) ───────
export interface SegmentedItem {
  id: string;
  label: string;
  icon: React.ElementType;
}

interface SegmentedCardsProps {
  items: SegmentedItem[];
  selectedId: string;
  onSelect: (id: string) => void;
  className?: string;
}

export const SegmentedCards: React.FC<SegmentedCardsProps> = ({
  items,
  selectedId,
  onSelect,
  className = '',
}) => (
  <div className={`flex flex-wrap gap-1.5 ${className}`}>
    {items.map((item) => {
      const isSelected = item.id === selectedId;
      const Icon = item.icon;
      return (
        <button
          key={item.id}
          type="button"
          onClick={() => onSelect(item.id)}
          className={`h-8 px-2.5 flex items-center gap-1.5 rounded-none border text-xs font-medium transition-colors cursor-pointer outline-none ${
            isSelected
              ? 'border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 shadow-2xs ring-1 ring-indigo-500/30'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[var(--text-secondary)] hover:border-slate-400 dark:hover:border-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700/50'
          }`}
        >
          <Icon className={`w-3.5 h-3.5 ${isSelected ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'}`} />
          <span>{item.label}</span>
        </button>
      );
    })}
  </div>
);

// ── 6. Zone de Dépôt Photo/Document (Double Option Disque + Téléphone) ──
interface PhotoUploadZoneProps {
  title: string;
  imageUri?: string | null;
  onImageChange: (uri: string | null) => void;
  onCameraClick?: () => void;
}

export const PhotoUploadZone: React.FC<PhotoUploadZoneProps> = ({
  title,
  imageUri,
  onImageChange,
  onCameraClick,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          onImageChange(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/40 p-3.5 rounded-none flex flex-col items-center justify-between min-h-[145px]">
      <div className="w-full text-center pb-2">
        <span className="text-xs font-bold text-[var(--text-primary)]">
          {title}
        </span>
      </div>

      {imageUri ? (
        <div className="relative w-full my-2 flex items-center justify-center group">
          <img
            src={imageUri}
            alt={title}
            className="h-20 w-auto max-w-full object-contain border border-[var(--border)]"
          />
          <button
            type="button"
            onClick={() => onImageChange(null)}
            className="absolute top-1 right-1 p-1 bg-rose-600 text-white rounded-none hover:bg-rose-700 transition-colors shadow-xs cursor-pointer"
            title="Supprimer la photo"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 w-full my-2">
          {/* Option Disque */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-col items-center justify-center py-2.5 px-2 rounded-none border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 hover:border-teal-500 hover:text-teal-600 dark:hover:text-teal-400 text-[var(--text-secondary)] transition-all cursor-pointer group"
          >
            <Upload className="w-4 h-4 mb-1 text-slate-400 group-hover:text-teal-500 transition-colors" />
            <span className="text-xs font-semibold">Disque</span>
          </button>

          {/* Option Téléphone */}
          <button
            type="button"
            onClick={onCameraClick || (() => fileInputRef.current?.click())}
            className="flex flex-col items-center justify-center py-2.5 px-2 rounded-none border border-dashed border-teal-400/80 bg-teal-50/40 dark:bg-teal-950/20 hover:border-teal-500 hover:bg-teal-50 dark:hover:bg-teal-900/30 text-teal-700 dark:text-teal-300 transition-all cursor-pointer group"
          >
            <Smartphone className="w-4 h-4 mb-1 text-teal-600 dark:text-teal-400 transition-colors" />
            <span className="text-xs font-semibold">Téléphone</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFile}
          />
        </div>
      )}

      <div className="w-full text-center">
        <span className="text-[11px] font-medium text-[var(--text-muted)]">
          {imageUri ? 'Photo jointe avec succès' : 'Format JPG, PNG (max 5 Mo)'}
        </span>
      </div>
    </div>
  );
};
