import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, Layers, Save, Sparkles, BookOpen, Check } from 'lucide-react';
import { OptionConfig } from '../../types';
import { OPTIONS_EPST } from '../../data/referentielEPST';
import { CustomSelect, SelectOption } from '../common/CustomSelect';

interface OptionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (option: OptionConfig) => Promise<void>;
  initialData?: OptionConfig | null;
  defaultCycleCode?: OptionConfig['cycleCode'];
  schoolYearNom?: string;
}

const CYCLE_OPTIONS: SelectOption[] = [
  { value: 'HUMANITES', label: 'Humanités Générales & Techniques' },
  { value: 'SECONDAIRE_CTEB', label: 'Cycle Terminal d\'Éducation de Base (CTEB)' },
  { value: 'PRIMAIRE', label: 'Cycle Primaire' },
  { value: 'MATERNELLE', label: 'Cycle Maternelle' },
];

const PROMOTIONS_MAP: Record<OptionConfig['cycleCode'], string[]> = {
  MATERNELLE: ['1ère Maternelle (Petite)', '2ème Maternelle (Moyenne)', '3ème Maternelle (Grande)'],
  PRIMAIRE: ['1ère Primaire', '2ème Primaire', '3ème Primaire', '4ème Primaire', '5ème Primaire', '6ème Primaire'],
  SECONDAIRE_CTEB: ['7ème CTEB', '8ème CTEB'],
  HUMANITES: ['1ère Humanités', '2ème Humanités', '3ème Humanités', '4ème Humanités'],
};

export const OptionFormModal: React.FC<OptionFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialData,
  defaultCycleCode = 'HUMANITES',
  schoolYearNom,
}) => {
  const [selectedPreset, setSelectedPreset] = useState<string>('');
  const [code, setCode] = useState('');
  const [nom, setNom] = useState('');
  const [cycleCode, setCycleCode] = useState<OptionConfig['cycleCode']>(defaultCycleCode);
  const [filiere, setFiliere] = useState('Humanités Générales');
  const [description, setDescription] = useState('');
  const [selectedPromotions, setSelectedPromotions] = useState<string[]>([]);
  const [actif, setActif] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialData) {
      setCode(initialData.code || '');
      setNom(initialData.nom || '');
      setCycleCode(initialData.cycleCode || 'HUMANITES');
      setFiliere(initialData.filiere || 'Humanités Générales');
      setDescription(initialData.description || '');
      setSelectedPromotions(initialData.promotions || PROMOTIONS_MAP[initialData.cycleCode || 'HUMANITES'] || []);
      setActif(initialData.actif !== false);
      setSelectedPreset('');
    } else {
      setCode('');
      setNom('');
      setCycleCode(defaultCycleCode);
      setFiliere('Humanités Générales');
      setDescription('');
      setSelectedPromotions(PROMOTIONS_MAP[defaultCycleCode] || []);
      setActif(true);
      setSelectedPreset('');
    }
    setError(null);
  }, [initialData, defaultCycleCode, isOpen]);

  // Options du catalogue national EPST
  const catalogSelectOptions: SelectOption[] = useMemo(() => {
    const list: SelectOption[] = [
      { value: '', label: '— Sélectionner depuis le catalogue officiel EPST RDC —' },
    ];
    OPTIONS_EPST.forEach(opt => {
      list.push({
        value: opt.code,
        label: `${opt.nom} (${opt.filiere === 'TECHNIQUES' ? 'Technique' : 'Générale'} - ${opt.code})`,
      });
    });
    return list;
  }, []);

  const handleSelectPreset = (presetCode: string) => {
    setSelectedPreset(presetCode);
    if (!presetCode) return;
    const match = OPTIONS_EPST.find(o => o.code === presetCode);
    if (match) {
      setCode(match.code);
      setNom(match.nom);
      setFiliere(match.filiere === 'TECHNIQUES' ? 'Humanités Techniques' : 'Humanités Générales');
      setDescription(match.description || '');
      setCycleCode('HUMANITES');
      setSelectedPromotions(PROMOTIONS_MAP['HUMANITES']);
    }
  };

  const handleCycleChange = (newCycle: OptionConfig['cycleCode']) => {
    setCycleCode(newCycle);
    setSelectedPromotions(PROMOTIONS_MAP[newCycle] || []);
  };

  const togglePromotion = (promo: string) => {
    setSelectedPromotions(prev =>
      prev.includes(promo) ? prev.filter(p => p !== promo) : [...prev, promo]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nom.trim()) {
      setError('Le libellé de l\'option est obligatoire.');
      return;
    }
    if (!code.trim()) {
      setError('Le code de l\'option est obligatoire.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await onSave({
        id: initialData?.id || `opt_${Date.now()}`,
        code: code.trim(),
        nom: nom.trim(),
        cycleCode,
        filiere: filiere.trim() || undefined,
        description: description.trim() || undefined,
        promotions: selectedPromotions,
        actif,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de l\'enregistrement de l\'option.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-none border overflow-hidden flex flex-col max-h-[90vh] animate-scale-in"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
          boxShadow: 'var(--shadow-2xl)',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-5 py-4 border-b flex items-center justify-between shrink-0"
          style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}
        >
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-none bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/25">
              <Layers className="w-5 h-5 stroke-[2]" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                {initialData ? 'Modifier l\'Option Scolaire' : 'Ajouter une Option / Filière'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                {schoolYearNom ? `Configuration pour l'année : ${schoolYearNom}` : 'Référentiel des options d\'enseignement'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 sidebar-scroll flex-1 text-xs">
          {error && (
            <div className="p-3 bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 rounded-none text-xs font-semibold">
              {error}
            </div>
          )}

          {/* Catalogue rapide EPST */}
          {!initialData && (
            <div className="p-3 rounded-none border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/60 dark:bg-indigo-950/40 space-y-1.5">
              <label className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Modèle prédéfini du catalogue officiel RDC EPST</span>
              </label>
              <CustomSelect
                options={catalogSelectOptions}
                value={selectedPreset}
                onChange={handleSelectPreset}
                placeholder="Choisir une option officielle..."
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Nom / Libellé */}
            <div className="space-y-1">
              <label className="font-semibold text-[11px] uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Libellé de l'Option *
              </label>
              <input
                type="text"
                required
                value={nom}
                onChange={e => setNom(e.target.value)}
                placeholder="Ex: Mathématiques-Physique, Informatique"
                className="w-full h-8.5 px-3 rounded-none border text-xs font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              />
            </div>

            {/* Code court */}
            <div className="space-y-1">
              <label className="font-semibold text-[11px] uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Code court / Sigle *
              </label>
              <input
                type="text"
                required
                value={code}
                onChange={e => setCode(e.target.value.toUpperCase())}
                placeholder="Ex: MATH_PHYS, INFO_GEST"
                className="w-full h-8.5 px-3 rounded-none border text-xs font-mono font-bold focus:outline-none focus:ring-1 focus:ring-indigo-500"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Cycle Scolaire */}
            <div className="space-y-1">
              <label className="font-semibold text-[11px] uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Cycle Scolaire d'application
              </label>
              <CustomSelect
                options={CYCLE_OPTIONS}
                value={cycleCode}
                onChange={val => handleCycleChange(val as OptionConfig['cycleCode'])}
              />
            </div>

            {/* Filière / Catégorie */}
            <div className="space-y-1">
              <label className="font-semibold text-[11px] uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Filière / Domaine
              </label>
              <input
                type="text"
                value={filiere}
                onChange={e => setFiliere(e.target.value)}
                placeholder="Ex: Humanités Générales, Technique, Pédagogie"
                className="w-full h-8.5 px-3 rounded-none border text-xs font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              />
            </div>
          </div>

          {/* Promotions / Niveaux cibles */}
          <div className="space-y-1.5 pt-1">
            <label className="font-semibold text-[11px] uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center justify-between">
              <span>Promotions / Niveaux autorisés</span>
              <span className="text-[10px] text-slate-400 font-normal">
                {selectedPromotions.length} sélectionnée(s)
              </span>
            </label>
            <div
              className="p-2.5 rounded-none border grid grid-cols-2 gap-2"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
            >
              {(PROMOTIONS_MAP[cycleCode] || []).map(promo => {
                const isChecked = selectedPromotions.includes(promo);
                return (
                  <button
                    type="button"
                    key={promo}
                    onClick={() => togglePromotion(promo)}
                    className={`flex items-center gap-2 p-2 rounded-none border text-left text-xs font-medium transition-all cursor-pointer ${
                      isChecked
                        ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-400 dark:border-indigo-600 font-semibold shadow-2xs'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-none border flex items-center justify-center shrink-0 ${
                        isChecked ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                    </div>
                    <span className="truncate">{promo}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Description */}
          <div className="space-y-1">
            <label className="font-semibold text-[11px] uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Description / Débouchés professionnels (Optionnel)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Ex: Prépare aux études supérieures en sciences, polytechnique et médecine."
              className="w-full p-2.5 rounded-none border text-xs font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            />
          </div>

          {/* Statut actif */}
          <label className="flex items-center gap-2.5 p-2.5 rounded-none border cursor-pointer hover:bg-slate-500/5 transition-colors" style={{ borderColor: 'var(--border)' }}>
            <input
              type="checkbox"
              checked={actif}
              onChange={e => setActif(e.target.checked)}
              className="w-4 h-4 cursor-pointer"
            />
            <div>
              <span className="font-semibold text-xs" style={{ color: 'var(--text-primary)' }}>
                Option Ouverte & Active pour cette Année Scolaire
              </span>
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                Permet de créer des classes et d'inscrire des élèves dans cette option pour l'année sélectionnée.
              </p>
            </div>
          </label>
        </form>

        {/* Footer */}
        <div
          className="px-5 py-3 border-t flex items-center justify-end gap-2.5 shrink-0"
          style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 h-8.5 rounded-none border border-slate-300 dark:border-slate-700 hover:bg-slate-500/10 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer transition-colors"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading}
            className="px-4 h-8.5 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-2 shadow-2xs cursor-pointer disabled:opacity-60 transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>{loading ? 'Enregistrement…' : 'Enregistrer l\'Option'}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
