import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Search, Check, ChevronRight, ChevronLeft, Layers, Building2,
  BookOpen, Plus, Minus, CheckCircle2, AlertTriangle, Loader2, Sparkles,
  PenLine, ListFilter,
} from 'lucide-react';
import { LocalDatabaseService, emitDataChanged } from '../../services/localDatabase';
import { useSchoolConfig } from '../../hooks/useSchoolConfig';
import { NATIONAL_EPST_OPTIONS, getDisciplinesOfficialEPST } from '../../data/referentielEPST';
import { registerCustomOptionLabel } from '../../utils/options';
import type {
  AnneeScolaireConfig,
  ClasseScolaire,
  OptionConfig,
  SalleConfig,
} from '../../types';

interface PromotionConfigItem {
  key: string;
  label: string;        // ex: "1ère", "2ème", "3ème", "4ème"
  displayLabel: string; // ex: "1ère Humanités"
  selected: boolean;
  roomCount: number;
  roomIds: string[];    // '' => créer automatiquement une nouvelle salle
  defaultCapacity: number;
}

export interface AddOptionResultSummary {
  optionNom: string;
  optionCode: string;
  promotionsCount: number;
  classesCreated: number;
  roomsCreated: number;
  subjectsCreated: number;
}

interface AddOptionToYearModalProps {
  isOpen: boolean;
  onClose: () => void;
  year: AnneeScolaireConfig;
  existingOptions: OptionConfig[];
  existingSalles: SalleConfig[];
  existingClasses: ClasseScolaire[];
  onSaved: (summary: AddOptionResultSummary) => void;
}

const PROMOTIONS_BY_CYCLE: Record<OptionConfig['cycleCode'], { key: string; label: string; displayLabel: string; defaultSelected: boolean }[]> = {
  HUMANITES: [
    { key: '1H', label: '1ère', displayLabel: '1ère Humanités', defaultSelected: true },
    { key: '2H', label: '2ème', displayLabel: '2ème Humanités', defaultSelected: true },
    { key: '3H', label: '3ème', displayLabel: '3ème Humanités', defaultSelected: true },
    { key: '4H', label: '4ème', displayLabel: '4ème Humanités', defaultSelected: true },
    { key: '5H', label: '5ème', displayLabel: '5ème Humanités (Anc. syst.)', defaultSelected: false },
    { key: '6H', label: '6ème', displayLabel: '6ème Humanités (Anc. syst.)', defaultSelected: false },
  ],
  SECONDAIRE_CTEB: [
    { key: '7C', label: '7ème', displayLabel: '7ème CTEB', defaultSelected: true },
    { key: '8C', label: '8ème', displayLabel: '8ème CTEB', defaultSelected: true },
  ],
  PRIMAIRE: [
    { key: '1P', label: '1ère Primaire', displayLabel: '1ère Primaire', defaultSelected: true },
    { key: '2P', label: '2ème Primaire', displayLabel: '2ème Primaire', defaultSelected: true },
    { key: '3P', label: '3ème Primaire', displayLabel: '3ème Primaire', defaultSelected: true },
    { key: '4P', label: '4ème Primaire', displayLabel: '4ème Primaire', defaultSelected: true },
    { key: '5P', label: '5ème Primaire', displayLabel: '5ème Primaire', defaultSelected: true },
    { key: '6P', label: '6ème Primaire', displayLabel: '6ème Primaire', defaultSelected: true },
  ],
  MATERNELLE: [
    { key: '1M', label: 'Maternelle 1', displayLabel: '1ère Maternelle', defaultSelected: true },
    { key: '2M', label: 'Maternelle 2', displayLabel: '2ème Maternelle', defaultSelected: true },
    { key: '3M', label: 'Maternelle 3', displayLabel: '3ème Maternelle', defaultSelected: true },
  ],
};

const DIVISION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function slugifyCode(input: string): string {
  return input
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 24);
}

function buildInitialPromotions(cycleCode: OptionConfig['cycleCode']): PromotionConfigItem[] {
  const list = PROMOTIONS_BY_CYCLE[cycleCode] || PROMOTIONS_BY_CYCLE.HUMANITES;
  return list.map(p => ({
    key: p.key,
    label: p.label,
    displayLabel: p.displayLabel,
    selected: p.defaultSelected,
    roomCount: 1,
    roomIds: [''],
    defaultCapacity: 45,
  }));
}

export const AddOptionToYearModal: React.FC<AddOptionToYearModalProps> = ({
  isOpen,
  onClose,
  year,
  existingOptions,
  existingSalles,
  existingClasses,
  onSaved,
}) => {
  const { config } = useSchoolConfig();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Étape 1 : Choix de l'option (Catalogue national EPST identique à l'onboarding ou Saisie manuelle)
  const [inputMode, setInputMode] = useState<'CATALOG' | 'MANUAL'>('CATALOG');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [selectedCode, setSelectedCode] = useState('');
  const [selectedNom, setSelectedNom] = useState('');
  const [cycleCode, setCycleCode] = useState<OptionConfig['cycleCode']>('HUMANITES');

  // Étape 2 & 3 : Promotions + Nombre & Choix des salles physiques
  const [promotions, setPromotions] = useState<PromotionConfigItem[]>(() => buildInitialPromotions('HUMANITES'));
  const [customPromoLabel, setCustomPromoLabel] = useState('');
  const [autoSeedSubjects, setAutoSeedSubjects] = useState<boolean>(true);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Reset à l'ouverture
  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setInputMode('CATALOG');
    setCatalogSearch('');
    setCategoryFilter('ALL');
    setSelectedCode('');
    setSelectedNom('');
    setCycleCode('HUMANITES');
    setPromotions(buildInitialPromotions('HUMANITES'));
    setCustomPromoLabel('');
    setErrorMsg(null);
  }, [isOpen]);

  // Recalcule les promotions par défaut quand le cycle change (en étape 1)
  const handleCycleChange = (nextCycle: OptionConfig['cycleCode']) => {
    setCycleCode(nextCycle);
    setPromotions(buildInitialPromotions(nextCycle));
  };

  const existingCodesSet = useMemo(
    () => new Set(existingOptions.map(o => (o?.code || '').toUpperCase())),
    [existingOptions]
  );

  const onboardingCodesSet = useMemo(() => {
    const arr = Array.isArray((config as any)?.selectedOptions) ? ((config as any).selectedOptions as string[]) : [];
    return new Set(arr.map(c => String(c || '').toUpperCase()));
  }, [config]);

  // Catalogue unifié identique à l'onboarding : NATIONAL_EPST_OPTIONS (53+ options) + options sur-mesure de school_config
  const fullCatalog = useMemo(() => {
    const list = NATIONAL_EPST_OPTIONS.map(o => ({
      code: o.code,
      nom: o.label,
      cite: o.cite,
      category: o.category,
      fromOnboarding: onboardingCodesSet.has(o.code.toUpperCase()),
    }));
    const seen = new Set(list.map(o => o.code.toUpperCase()));

    const customLabels = (config as any)?.customOptionLabels;
    if (customLabels && typeof customLabels === 'object') {
      Object.entries(customLabels).forEach(([code, label]) => {
        const up = code.toUpperCase();
        if (!seen.has(up) && typeof label === 'string' && label.trim()) {
          seen.add(up);
          list.unshift({
            code: up,
            nom: label.trim(),
            cite: 'Perso',
            category: 'Sur-mesure',
            fromOnboarding: onboardingCodesSet.has(up),
          });
        }
      });
    }

    // Place les options sélectionnées lors de l'onboarding en tête pour accès immédiat
    return list.sort((a, b) => Number(b.fromOnboarding) - Number(a.fromOnboarding));
  }, [config, onboardingCodesSet]);

  const categoriesList = useMemo(() => {
    const cats = Array.from(new Set(fullCatalog.map(o => o.category)));
    return [
      { id: 'ALL', label: `Toutes (${fullCatalog.length})` },
      ...(onboardingCodesSet.size > 0 ? [{ id: 'ONBOARDING', label: `Onboarding (${onboardingCodesSet.size})` }] : []),
      ...cats.map(c => ({ id: c, label: c })),
    ];
  }, [fullCatalog, onboardingCodesSet]);

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return fullCatalog.filter(o => {
      if (categoryFilter === 'ONBOARDING' && !o.fromOnboarding) return false;
      if (categoryFilter !== 'ALL' && categoryFilter !== 'ONBOARDING' && o.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        o.nom.toLowerCase().includes(q) ||
        o.code.toLowerCase().includes(q) ||
        o.category.toLowerCase().includes(q)
      );
    });
  }, [fullCatalog, catalogSearch, categoryFilter]);

  const selectedPromotions = useMemo(
    () => promotions.filter(p => p.selected),
    [promotions]
  );

  const totalPlannedClasses = useMemo(
    () => selectedPromotions.reduce((acc, p) => acc + Math.max(1, p.roomCount), 0),
    [selectedPromotions]
  );

  const togglePromotion = (key: string) => {
    setPromotions(prev => prev.map(p => (p.key === key ? { ...p, selected: !p.selected } : p)));
  };

  const setAllPromotions = (checked: boolean) => {
    setPromotions(prev => prev.map(p => ({ ...p, selected: checked })));
  };

  const handleAddCustomPromotion = () => {
    const clean = customPromoLabel.trim();
    if (!clean) return;
    const key = `CUSTOM_${Date.now()}`;
    setPromotions(prev => [
      ...prev,
      {
        key,
        label: clean,
        displayLabel: clean,
        selected: true,
        roomCount: 1,
        roomIds: [''],
        defaultCapacity: 45,
      },
    ]);
    setCustomPromoLabel('');
  };

  const updatePromotionRoomCount = (key: string, nextCount: number) => {
    const clamped = Math.max(1, Math.min(6, nextCount));
    setPromotions(prev =>
      prev.map(p => {
        if (p.key !== key) return p;
        const nextRoomIds = [...p.roomIds];
        while (nextRoomIds.length < clamped) nextRoomIds.push('');
        return { ...p, roomCount: clamped, roomIds: nextRoomIds.slice(0, clamped) };
      })
    );
  };

  const updatePromotionRoomChoice = (key: string, slotIdx: number, salleId: string) => {
    setPromotions(prev =>
      prev.map(p => {
        if (p.key !== key) return p;
        const nextRoomIds = [...p.roomIds];
        nextRoomIds[slotIdx] = salleId;
        return { ...p, roomIds: nextRoomIds };
      })
    );
  };

  const updatePromotionCapacity = (key: string, cap: number) => {
    const clamped = Math.max(10, Math.min(120, cap || 45));
    setPromotions(prev => prev.map(p => (p.key === key ? { ...p, defaultCapacity: clamped } : p)));
  };

  const canGoStep2 = selectedNom.trim().length > 0 && selectedCode.trim().length > 0;
  const canGoStep3 = selectedPromotions.length > 0;

  const handleNext = () => {
    setErrorMsg(null);
    if (step === 1) {
      if (!canGoStep2) {
        setErrorMsg("Veuillez sélectionner une option dans la liste ou saisir son intitulé et son code.");
        return;
      }
      setStep(2);
    } else if (step === 2) {
      if (!canGoStep3) {
        setErrorMsg('Veuillez sélectionner au moins une promotion concernée.');
        return;
      }
      setStep(3);
    }
  };

  const handleSubmit = async () => {
    setErrorMsg(null);
    if (!canGoStep2 || !canGoStep3) {
      setErrorMsg("Veuillez compléter les étapes précédentes avant d'enregistrer.");
      return;
    }

    setSaving(true);
    try {
      const normalizedCode = slugifyCode(selectedCode) || selectedCode.trim().toUpperCase();
      const trimmedNom = selectedNom.trim();

      // 1. Enregistrer l'option dans year.options (sans doublon)
      const currentOptions = Array.isArray(year.options) ? year.options : [];
      const alreadyHasOpt = currentOptions.some(o => (o?.code || '').toUpperCase() === normalizedCode);
      const updatedOptions: OptionConfig[] = alreadyHasOpt
        ? currentOptions
        : [
            ...currentOptions,
            {
              id: `opt_${Date.now()}_${normalizedCode}`,
              code: normalizedCode,
              nom: trimmedNom,
              cycleCode,
            },
          ];

      // 2. Créer les nouvelles salles physiques auto-demandées + les classes/promotions
      const existingClassNames = new Set(existingClasses.map(c => (c.nom || '').toLowerCase().trim()));
      const salleById = new Map<string, SalleConfig>();
      existingSalles.forEach(s => { if (s?.id) salleById.set(s.id, s); });

      const newRoomsToAppend: SalleConfig[] = [];
      const createdClassIds: string[] = [];
      let roomsCreated = 0;
      let classesCreated = 0;

      for (let pIdx = 0; pIdx < selectedPromotions.length; pIdx++) {
        const promo = selectedPromotions[pIdx];
        const count = Math.max(1, promo.roomCount);

        for (let rIdx = 0; rIdx < count; rIdx++) {
          const divSuffix = count > 1 ? ` ${DIVISION_LETTERS[rIdx] || rIdx + 1}` : '';
          const className =
            cycleCode === 'HUMANITES'
              ? `${promo.label} ${trimmedNom}${divSuffix}`
              : `${promo.label} — ${trimmedNom}${divSuffix}`;

          const chosenSalleId = promo.roomIds[rIdx] || '';
          let salleObj = chosenSalleId ? salleById.get(chosenSalleId) : undefined;

          if (!salleObj) {
            const roomCode = `SAL-${normalizedCode.slice(0, 6)}-${promo.key}${divSuffix.trim()}`;
            const newRoom: SalleConfig = {
              id: `room_${Date.now()}_${pIdx}_${rIdx}`,
              codeSalle: roomCode,
              nomSalle: `Salle ${className}`,
              capacite: promo.defaultCapacity || 45,
              cycleCode,
              statut: 'OCCUPEE',
            };
            await LocalDatabaseService.addSalle(newRoom);
            salleById.set(newRoom.id, newRoom);
            newRoomsToAppend.push(newRoom);
            salleObj = newRoom;
            roomsCreated++;
          }

          if (!existingClassNames.has(className.toLowerCase().trim())) {
            const newClass: ClasseScolaire = {
              id: `cls_${Date.now()}_${pIdx}_${rIdx}_${Math.floor(Math.random() * 1000)}`,
              schoolYearId: year.id,
              cycleId: cycleCode,
              cycleCode,
              nom: className,
              salle: salleObj.nomSalle || salleObj.codeSalle,
              salleCode: salleObj.codeSalle,
              optionCode: normalizedCode,
              nombreEleves: 0,
              capacite: salleObj.capacite || promo.defaultCapacity || 45,
              professeurTitulaire: 'À assigner',
              salles: [salleObj.id],
              options: [normalizedCode],
            };
            await LocalDatabaseService.addClass(newClass);
            existingClassNames.add(className.toLowerCase().trim());
            createdClassIds.push(newClass.id);
            classesCreated++;
          }
        }
      }

      // 3. Mettre à jour l'année scolaire (options + nouvelles salles)
      const currentSalles = Array.isArray(year.salles) ? year.salles : [];
      await LocalDatabaseService.updateSchoolYear(year.id, {
        options: updatedOptions,
        salles: [...currentSalles, ...newRoomsToAppend],
      });

      // 3b. Propager l'option globalement (school_config.selectedOptions + registre des libellés)
      // pour visibilité immédiate dans Inscriptions, Cotation, Bulletins, Horaires & Documents
      registerCustomOptionLabel(normalizedCode, trimmedNom);
      try {
        const existingCfg = await LocalDatabaseService.getConfig('school_config');
        const cfgObj = existingCfg && typeof existingCfg === 'object' ? { ...existingCfg } : {};
        const prevSelected: string[] = Array.isArray(cfgObj.selectedOptions) ? cfgObj.selectedOptions : [];
        if (!prevSelected.includes(normalizedCode)) {
          cfgObj.selectedOptions = [...prevSelected, normalizedCode];
        }
        const prevCustom: Record<string, string> =
          cfgObj.customOptionLabels && typeof cfgObj.customOptionLabels === 'object'
            ? { ...cfgObj.customOptionLabels }
            : {};
        prevCustom[normalizedCode] = trimmedNom;
        cfgObj.customOptionLabels = prevCustom;
        await LocalDatabaseService.setConfig('school_config', cfgObj);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('ecolisa:config:change'));
        }
      } catch {
        // non bloquant
      }

      // 3c. Génération automatique des cours officiels EPST pour cette option dans Gestion des Matières
      let subjectsCreated = 0;
      if (autoSeedSubjects) {
        try {
          const existingSubjects = await LocalDatabaseService.getSubjects().catch(() => []);
          const existingKeys = new Set(
            (existingSubjects || []).map(
              s => `${(s.optionCode || '').toUpperCase()}|${(s.cycleCode || '').toUpperCase()}|${(s.nom || '').toLowerCase().trim()}`
            )
          );
          const officialDisciplines = getDisciplinesOfficialEPST(cycleCode, normalizedCode);
          for (let i = 0; i < officialDisciplines.length; i++) {
            const disc = officialDisciplines[i];
            const key = `${normalizedCode.toUpperCase()}|${cycleCode.toUpperCase()}|${(disc.nom || '').toLowerCase().trim()}`;
            if (existingKeys.has(key)) continue;
            await LocalDatabaseService.addSubject({
              ...disc,
              id: `sub_${normalizedCode.toLowerCase()}_${Date.now()}_${i}`,
              cycleCode,
              optionCode: normalizedCode,
              classeIds: createdClassIds,
              volumeHoraire: disc.volumeHoraire || (disc.coefficient ? disc.coefficient * 2 : 2),
            });
            existingKeys.add(key);
            subjectsCreated++;
          }
        } catch {
          // non bloquant
        }
      }

      // 4. Journal d'audit
      try {
        const curUser = LocalDatabaseService.getCurrentUser();
        await LocalDatabaseService.addAuditEntry({
          userId: curUser?.id,
          userNom: curUser?.nom || 'Direction',
          userRole: curUser?.role,
          action: 'CREATION',
          module: 'ACADEMIQUE',
          entite: 'Option & Promotions / Salles',
          entiteId: year.id,
          details: {
            annee: year.nom,
            option: trimmedNom,
            code: normalizedCode,
            promotions: selectedPromotions.map(p => `${p.label} (${p.roomCount} salle(s))`),
            classesCreated,
            roomsCreated,
            subjectsCreated,
          },
        });
      } catch {
        // non bloquant
      }

      emitDataChanged('schoolYears');
      emitDataChanged('classes');
      emitDataChanged('subjects');

      onSaved({
        optionNom: trimmedNom,
        optionCode: normalizedCode,
        promotionsCount: selectedPromotions.length,
        classesCreated,
        roomsCreated,
        subjectsCreated,
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || "Erreur lors de l'enregistrement de l'option et de ses promotions.");
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[10055] bg-slate-950/70 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-fade-in"
      onClick={e => { if (e.target === e.currentTarget && !saving) onClose(); }}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] flex flex-col border shadow-2xl overflow-hidden animate-scale-in"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border-strong, var(--border))',
          borderRadius: 'var(--radius-lg, 12px)',
        }}
      >
        {/* ── HEADER ── */}
        <div
          className="flex items-center justify-between gap-3 px-5 py-3.5 border-b shrink-0"
          style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 flex items-center justify-center border shrink-0"
              style={{
                borderRadius: 'var(--radius-md, 8px)',
                background: 'color-mix(in srgb, var(--brand-600, #4f46e5) 12%, transparent)',
                color: 'var(--brand-600, #4f46e5)',
                borderColor: 'color-mix(in srgb, var(--brand-600, #4f46e5) 28%, transparent)',
              }}
            >
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-black tracking-tight" style={{ color: 'var(--text-primary)' }}>
                Configurer une Option — Année {year.nom}
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Parcours guidé : 1. Choix de l'option → 2. Promotions concernées → 3. Nombre & salles physiques
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={saving} className="btn-secondary !p-2" title="Fermer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ── STEPPER 3 ÉTAPES ── */}
        <div
          className="px-5 py-3 border-b grid grid-cols-3 gap-2 shrink-0"
          style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
        >
          {[
            { num: 1 as const, title: "Choix de l'Option", sub: selectedNom || 'Catalogue ou manuel', icon: BookOpen },
            { num: 2 as const, title: 'Promotions Concernées', sub: `${selectedPromotions.length} promotion(s)`, icon: Layers },
            { num: 3 as const, title: 'Salles Physiques', sub: `${totalPlannedClasses} salle(s) / classe(s)`, icon: Building2 },
          ].map(s => {
            const Icon = s.icon;
            const isCurrent = step === s.num;
            const isDone = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => {
                  if (s.num === 1) setStep(1);
                  else if (s.num === 2 && canGoStep2) setStep(2);
                  else if (s.num === 3 && canGoStep2 && canGoStep3) setStep(3);
                }}
                className="flex items-center gap-2.5 px-3 py-2 border text-left transition-all cursor-pointer"
                style={{
                  borderRadius: 'var(--radius-md, 8px)',
                  borderColor: isCurrent
                    ? 'var(--brand-600, #4f46e5)'
                    : isDone
                    ? 'rgba(16,185,129,0.45)'
                    : 'var(--border)',
                  background: isCurrent
                    ? 'color-mix(in srgb, var(--brand-600, #4f46e5) 9%, transparent)'
                    : isDone
                    ? 'rgba(16,185,129,0.06)'
                    : 'var(--bg-sunken)',
                }}
              >
                <div
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-black shrink-0"
                  style={{
                    background: isDone
                      ? '#10b981'
                      : isCurrent
                      ? 'var(--brand-600, #4f46e5)'
                      : 'var(--border-strong, #cbd5e1)',
                    color: isDone || isCurrent ? '#ffffff' : 'var(--text-primary)',
                  }}
                >
                  {isDone ? <Check className="w-3.5 h-3.5" /> : s.num}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <Icon className="w-3 h-3 shrink-0" style={{ color: isCurrent ? 'var(--brand-600, #4f46e5)' : 'var(--text-muted)' }} />
                    <span className="text-[11px] font-black truncate" style={{ color: 'var(--text-primary)' }}>
                      {s.title}
                    </span>
                  </div>
                  <p className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {s.sub}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* ── CONTENU DE L'ÉTAPE ACTIVE ── */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div
              className="p-3 border border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2"
              style={{ borderRadius: 'var(--radius-md, 8px)' }}
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* ══ ÉTAPE 1 : CHOIX DE L'OPTION ══ */}
          {step === 1 && (
            <div className="space-y-4 animate-fade-in">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="md3-segmented-btn">
                  <button
                    type="button"
                    onClick={() => setInputMode('CATALOG')}
                    className={inputMode === 'CATALOG' ? 'active' : ''}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <ListFilter className="w-3.5 h-3.5" />
                      <span>Catalogue National EPST ({fullCatalog.length})</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputMode('MANUAL')}
                    className={inputMode === 'MANUAL' ? 'active' : ''}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <PenLine className="w-3.5 h-3.5" />
                      <span>Saisie Manuelle</span>
                    </span>
                  </button>
                </div>

                {selectedNom && (
                  <span
                    className="inline-flex items-center gap-1.5 text-xs font-black px-3 py-1 rounded-full border"
                    style={{
                      background: 'color-mix(in srgb, var(--brand-600, #4f46e5) 10%, transparent)',
                      color: 'var(--brand-600, #4f46e5)',
                      borderColor: 'color-mix(in srgb, var(--brand-600, #4f46e5) 28%, transparent)',
                    }}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{selectedNom} ({selectedCode})</span>
                  </span>
                )}
              </div>

              {inputMode === 'CATALOG' ? (
                <div className="space-y-3">
                  <div className="space-y-2">
                    <div className="relative w-full">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                      <input
                        type="text"
                        value={catalogSearch}
                        onChange={e => setCatalogSearch(e.target.value)}
                        placeholder="Rechercher parmi les 50+ options EPST (ex : Math-Physique, Biologie, Pédagogie, Commerciale, Santé, Électricité...)"
                        className="input w-full"
                        style={{ paddingLeft: '34px' }}
                        autoFocus
                      />
                    </div>
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      {categoriesList.map(cat => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setCategoryFilter(cat.id)}
                          className={`whitespace-nowrap shrink-0 ${
                            categoryFilter === cat.id ? 'btn-primary !py-1 !px-2.5 text-[11px]' : 'btn-secondary !py-1 !px-2.5 text-[11px]'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                    {filteredCatalog.map(opt => {
                      const isChosen = selectedCode === opt.code;
                      const alreadyInYear = existingCodesSet.has(opt.code.toUpperCase());
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={() => {
                            setSelectedCode(opt.code);
                            setSelectedNom(opt.nom);
                            handleCycleChange('HUMANITES');
                          }}
                          className="p-3 border text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5"
                          style={{
                            borderRadius: 'var(--radius-md, 8px)',
                            borderColor: isChosen ? 'var(--brand-600, #4f46e5)' : 'var(--border)',
                            background: isChosen
                              ? 'color-mix(in srgb, var(--brand-600, #4f46e5) 9%, transparent)'
                              : 'var(--bg-sunken)',
                          }}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-black leading-snug" style={{ color: 'var(--text-primary)' }}>
                              {opt.nom}
                            </span>
                            {isChosen && (
                              <span
                                className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-white"
                                style={{ background: 'var(--brand-600, #4f46e5)' }}
                              >
                                <Check className="w-3 h-3" />
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-1.5 flex-wrap">
                            <span className="font-mono text-[10px] font-bold" style={{ color: 'var(--brand-600, #4f46e5)' }}>
                              {opt.code}
                            </span>
                            <div className="flex items-center gap-1">
                              {opt.fromOnboarding && (
                                <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                  Onboarding
                                </span>
                              )}
                              <span className="text-[9.5px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-500/10" style={{ color: 'var(--text-muted)' }}>
                                {alreadyInYear ? 'Déjà ajoutée' : opt.category}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div
                  className="p-4 border space-y-4"
                  style={{
                    background: 'var(--bg-sunken)',
                    borderColor: 'var(--border)',
                    borderRadius: 'var(--radius-md, 8px)',
                  }}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[10.5px] font-black uppercase mb-1" style={{ color: 'var(--text-muted)' }}>
                        Intitulé de l'option *
                      </label>
                      <input
                        type="text"
                        value={selectedNom}
                        onChange={e => {
                          const v = e.target.value;
                          setSelectedNom(v);
                          if (!selectedCode || selectedCode === slugifyCode(selectedNom)) {
                            setSelectedCode(slugifyCode(v));
                          }
                        }}
                        placeholder="ex : Informatique de Gestion, Agronomie, Nutrition..."
                        className="input w-full font-bold"
                        autoFocus
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-black uppercase mb-1" style={{ color: 'var(--text-muted)' }}>
                        Code court *
                      </label>
                      <input
                        type="text"
                        value={selectedCode}
                        onChange={e => setSelectedCode(e.target.value.toUpperCase())}
                        placeholder="ex : INFO_GEST"
                        className="input w-full font-mono uppercase font-bold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10.5px] font-black uppercase mb-1.5" style={{ color: 'var(--text-muted)' }}>
                      Cycle scolaire rattaché
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        [
                          { code: 'HUMANITES', label: 'Humanités' },
                          { code: 'SECONDAIRE_CTEB', label: 'Secondaire CTEB' },
                          { code: 'PRIMAIRE', label: 'Primaire' },
                          { code: 'MATERNELLE', label: 'Maternelle' },
                        ] as const
                      ).map(c => (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() => handleCycleChange(c.code)}
                          className={cycleCode === c.code ? 'btn-primary justify-center' : 'btn-secondary justify-center'}
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ══ ÉTAPE 2 : CHOIX DES PROMOTIONS CONCERNÉES ══ */}
          {step === 2 && (
            <div className="space-y-4 animate-fade-in">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                    Sélectionnez les promotions concernées pour « {selectedNom} »
                  </h3>
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    Cochez uniquement les niveaux organisés cette année scolaire.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => setAllPromotions(true)} className="btn-secondary !py-1 !px-2.5 text-[11px]">
                    Tout cocher
                  </button>
                  <button type="button" onClick={() => setAllPromotions(false)} className="btn-secondary !py-1 !px-2.5 text-[11px]">
                    Tout décocher
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {promotions.map(promo => (
                  <button
                    key={promo.key}
                    type="button"
                    onClick={() => togglePromotion(promo.key)}
                    className="p-3.5 border text-left transition-all flex items-center gap-3 cursor-pointer"
                    style={{
                      borderRadius: 'var(--radius-md, 8px)',
                      borderColor: promo.selected ? 'var(--brand-600, #4f46e5)' : 'var(--border)',
                      background: promo.selected
                        ? 'color-mix(in srgb, var(--brand-600, #4f46e5) 8%, transparent)'
                        : 'var(--bg-sunken)',
                    }}
                  >
                    <div
                      className="w-5 h-5 flex items-center justify-center border shrink-0 transition-colors"
                      style={{
                        borderRadius: '4px',
                        background: promo.selected ? 'var(--brand-600, #4f46e5)' : 'transparent',
                        borderColor: promo.selected ? 'var(--brand-600, #4f46e5)' : 'var(--border-strong, #94a3b8)',
                        color: promo.selected ? '#ffffff' : 'transparent',
                      }}
                    >
                      {promo.selected && <Check className="w-3.5 h-3.5" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-black truncate" style={{ color: 'var(--text-primary)' }}>
                        {promo.displayLabel}
                      </p>
                      <p className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                        → {promo.label} {selectedNom}
                      </p>
                    </div>
                  </button>
                ))}
              </div>

              {/* Ajout rapide d'une promotion personnalisée */}
              <div
                className="p-3 border flex items-center gap-2 flex-wrap"
                style={{
                  background: 'var(--bg-sunken)',
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--radius-md, 8px)',
                }}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--brand-600, #4f46e5)' }} />
                <input
                  type="text"
                  value={customPromoLabel}
                  onChange={e => setCustomPromoLabel(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddCustomPromotion(); } }}
                  placeholder="Ajouter un autre niveau/promotion personnalisé (ex : Classe Préparatoire)..."
                  className="input flex-1 min-w-[200px]"
                />
                <button type="button" onClick={handleAddCustomPromotion} className="btn-secondary">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ajouter</span>
                </button>
              </div>
            </div>
          )}

          {/* ══ ÉTAPE 3 : NOMBRE & CHOIX DES SALLES PHYSIQUES PAR PROMOTION ══ */}
          {step === 3 && (
            <div className="space-y-4 animate-fade-in">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                  Nombre & Choix des Salles Physiques par Promotion
                </h3>
                <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Définissez combien de salles (divisions A, B, C...) ouvrir pour chaque promotion et attribuez un local existant ou créez-le automatiquement.
                </p>
              </div>

              <div className="space-y-3">
                {selectedPromotions.map(promo => (
                  <div
                    key={promo.key}
                    className="p-4 border space-y-3"
                    style={{
                      background: 'var(--bg-sunken)',
                      borderColor: 'var(--border-strong, var(--border))',
                      borderRadius: 'var(--radius-md, 8px)',
                    }}
                  >
                    <div className="flex items-center justify-between flex-wrap gap-3">
                      <div className="flex items-center gap-2">
                        <span
                          className="text-[10.5px] font-black px-2 py-0.5 rounded"
                          style={{
                            background: 'color-mix(in srgb, var(--brand-600, #4f46e5) 12%, transparent)',
                            color: 'var(--brand-600, #4f46e5)',
                          }}
                        >
                          {promo.displayLabel}
                        </span>
                        <span className="text-xs font-black" style={{ color: 'var(--text-primary)' }}>
                          {promo.label} {selectedNom}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 flex-wrap">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                            Nombre de salles :
                          </span>
                          <button
                            type="button"
                            onClick={() => updatePromotionRoomCount(promo.key, promo.roomCount - 1)}
                            disabled={promo.roomCount <= 1}
                            className="btn-secondary !p-1"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-7 text-center text-xs font-black" style={{ color: 'var(--text-primary)' }}>
                            {promo.roomCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => updatePromotionRoomCount(promo.key, promo.roomCount + 1)}
                            disabled={promo.roomCount >= 6}
                            className="btn-secondary !p-1"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                            Capacité :
                          </span>
                          <input
                            type="number"
                            min={10}
                            max={120}
                            value={promo.defaultCapacity}
                            onChange={e => updatePromotionCapacity(promo.key, parseInt(e.target.value, 10))}
                            className="input !py-1 !px-2 w-16 text-xs font-bold text-center"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {Array.from({ length: promo.roomCount }).map((_, slotIdx) => {
                        const divLabel = promo.roomCount > 1 ? `Division ${DIVISION_LETTERS[slotIdx] || slotIdx + 1}` : 'Salle principale';
                        const previewClass = `${promo.label} ${selectedNom}${promo.roomCount > 1 ? ` ${DIVISION_LETTERS[slotIdx] || slotIdx + 1}` : ''}`;
                        return (
                          <div
                            key={slotIdx}
                            className="p-2.5 border space-y-1.5"
                            style={{
                              background: 'var(--bg-surface)',
                              borderColor: 'var(--border)',
                              borderRadius: 'var(--radius-sm, 6px)',
                            }}
                          >
                            <div className="flex items-center justify-between text-[10.5px]">
                              <span className="font-black" style={{ color: 'var(--text-primary)' }}>{divLabel}</span>
                              <span className="font-mono" style={{ color: 'var(--text-muted)' }}>{previewClass}</span>
                            </div>
                            <select
                              value={promo.roomIds[slotIdx] || ''}
                              onChange={e => updatePromotionRoomChoice(promo.key, slotIdx, e.target.value)}
                              className="input w-full !py-1.5 text-xs font-semibold"
                            >
                              <option value="">+ Créer automatiquement une nouvelle salle ({promo.defaultCapacity} pl.)</option>
                              {existingSalles.map(s => (
                                <option key={s.id} value={s.id}>
                                  {s.codeSalle} — {s.nomSalle} ({s.capacite} places)
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Option génération automatique des cours EPST */}
              <label
                className="flex items-start gap-3 p-3.5 border cursor-pointer transition-all"
                style={{
                  borderRadius: 'var(--radius-md, 8px)',
                  borderColor: autoSeedSubjects ? 'var(--brand-600, #4f46e5)' : 'var(--border)',
                  background: autoSeedSubjects
                    ? 'color-mix(in srgb, var(--brand-600, #4f46e5) 7%, transparent)'
                    : 'var(--bg-sunken)',
                }}
              >
                <input
                  type="checkbox"
                  checked={autoSeedSubjects}
                  onChange={e => setAutoSeedSubjects(e.target.checked)}
                  className="mt-0.5 w-4 h-4 shrink-0"
                  style={{ accentColor: 'var(--brand-600, #4f46e5)' }}
                />
                <div className="min-w-0">
                  <p className="text-xs font-black" style={{ color: 'var(--text-primary)' }}>
                    Générer automatiquement les cours officiels EPST pour cette option
                  </p>
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    Ajoute immédiatement les matières correspondantes dans la Gestion des Matières et les associe aux promotions créées.
                  </p>
                </div>
              </label>
            </div>
          )}
        </div>

        {/* ── FOOTER NAVIGATION ── */}
        <div
          className="flex items-center justify-between gap-3 px-5 py-3.5 border-t shrink-0 flex-wrap"
          style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}
        >
          <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            {step === 1 && "Étape 1/3 — Choisissez ou saisissez l'option"}
            {step === 2 && `Étape 2/3 — ${selectedPromotions.length} promotion(s) cochée(s)`}
            {step === 3 && `Étape 3/3 — ${totalPlannedClasses} classe(s) / salle(s) prêtes à être générées`}
          </div>

          <div className="flex items-center gap-2">
            {step > 1 ? (
              <button type="button" onClick={() => setStep((step - 1) as 1 | 2)} disabled={saving} className="btn-secondary">
                <ChevronLeft className="w-4 h-4" />
                <span>Précédent</span>
              </button>
            ) : (
              <button type="button" onClick={onClose} disabled={saving} className="btn-secondary">
                Annuler
              </button>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={handleNext}
                disabled={(step === 1 && !canGoStep2) || (step === 2 && !canGoStep3)}
                className="btn-primary"
              >
                <span>Suivant</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={saving}
                className="btn-primary"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Création en cours...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Enregistrer l'Option & Créer ({totalPlannedClasses})</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
