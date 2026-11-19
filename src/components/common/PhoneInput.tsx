import React, { useMemo } from 'react';

interface PhoneInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  required?: boolean;
  disabled?: boolean;
  /** Couleur d'anneau au focus (ex: 'focus:ring-indigo-500' ou 'focus:ring-rose-500') */
  focusRingClass?: string;
  id?: string;
}

// Indicatif pays par défaut — RDC (+243)
const COUNTRY_CODE = '+243';

/**
 * Champ téléphone avec indicatif pays (+243) pré-fixé et non modifiable.
 * L'utilisateur saisit uniquement le numéro local (sans l'indicatif).
 * La valeur stockée/retournée inclut toujours le préfixe "+243 ".
 */
export const PhoneInput: React.FC<PhoneInputProps> = ({
  value,
  onChange,
  placeholder = '81 000 0000',
  className = '',
  style,
  required,
  disabled,
  focusRingClass = 'focus:ring-indigo-500',
  id,
}) => {
  // Extraire la partie locale (sans l'indicatif) pour l'affichage
  const localPart = useMemo(() => {
    if (!value) return '';
    let v = value.trim();
    // Retirer tous les préfixes possibles : +243, 00243, 243, ou 0 initial
    if (v.startsWith('+243')) v = v.slice(4);
    else if (v.startsWith('00243')) v = v.slice(5);
    else if (v.startsWith('243') && v.length > 6) v = v.slice(3);
    else if (v.startsWith('0')) v = v.slice(1);
    return v.trim();
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Ne garder que les chiffres et espaces
    const raw = e.target.value.replace(/[^0-9 ]/g, '');
    if (raw.trim() === '') {
      onChange('');
      return;
    }
    onChange(`${COUNTRY_CODE} ${raw.trim()}`);
  };

  return (
    <div
      className={`phone-input-wrapper h-10 min-h-[40px] flex items-stretch rounded-none transition-colors ${className}`}
      style={{
        background: 'var(--input-bg)',
        borderTop: 'none',
        borderLeft: 'none',
        borderRight: 'none',
        borderBottom: '1.5px solid var(--input-border-bottom)',
        color: 'var(--text-primary)',
        ...style,
      }}
    >
      <span
        className="flex items-center px-3 text-xs font-semibold border-r select-none shrink-0"
        style={{
          borderColor: 'var(--border)',
          color: 'var(--text-secondary)',
          background: 'rgba(148, 163, 184, 0.10)',
        }}
      >
        {COUNTRY_CODE}
      </span>
      <input
        id={id}
        type="tel"
        inputMode="tel"
        value={localPart}
        onChange={handleChange}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        className="phone-input-inner flex-1 min-w-0 px-3 py-2 bg-transparent text-[13px] font-normal outline-none"
        style={{ color: 'var(--text-primary)' }}
      />
    </div>
  );
};
