import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Calendar, Layers, ArrowRightLeft, Check, School, Building2,
  CreditCard, BookOpen, CheckCircle2, AlertTriangle, Loader2, Sparkles,
} from 'lucide-react';
import { LocalDatabaseService } from '../../services/localDatabase';
import { CustomSelect } from '../common/CustomSelect';
import { CustomDatePicker } from '../common/CustomDatePicker';
import { NumberInput } from '../common/NumberInput';
import type {
  AnneeScolaireConfig,
  CycleConfig,
  OptionConfig,
  SalleConfig,
  StatutAnnéeScolaire,
} from '../../types';

export interface PredefinedCycleCatalogItem {
  code: CycleConfig['code'];
  nom: string;
  codeCite: string;
  description: string;
}

export const PREDEFINED_DB_CYCLES: PredefinedCycleCatalogItem[] = [
  {
    code: 'MATERNELLE',
    nom: 'Préscolaire (Maternelle)',
    codeCite: 'CITE 020',
    description: '1re, 2e et 3e Maternelle — Éveil et pré-apprentissage.',
  },
  {
    code: 'PRIMAIRE',
    nom: 'Enseignement Primaire',
    codeCite: 'CITE 100',
    description: 'De la 1re à la 6e année Primaire — Cycle de base EPST.',
  },
  {
    code: 'SECONDAIRE_CTEB',
    nom: 'Tronc Commun (7e & 8e CTEB)',
    codeCite: 'CITE 244',
    description: 'Cycle Terminal de l’Éducation de Base (7e et 8e années).',
  },
  {
    code: 'HUMANITES',
    nom: 'Humanités (Générales, Techniques & Pro)',
    codeCite: 'CITE 344 / 354',
    description: '1re à 4e Humanités — Filières scientifiques, littéraires, pédagogiques et techniques.',
  },
];

function shiftIsoDateByYears(iso: string | undefined, deltaYears: number, fallback: string): string {
  if (!iso || typeof iso !== 'string') return fallback;
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return fallback;
  const nextYear = parseInt(m[1], 10) + deltaYears;
  return `${nextYear}-${m[2]}-${m[3]}`;
}

function suggestNextSchoolYear(existingYears: AnneeScolaireConfig[]) {
  const now = new Date();
  let startYear = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  const parsed = existingYears
    .map(y => {
      const m = String(y?.nom || '').match(/(\d{4})/);
      return m ? parseInt(m[1], 10) : null;
    })
    .filter((n): n is number => n !== null);
  if (parsed.length > 0) {
    startYear = Math.max(...parsed) + 1;
  }
  return {
    nom: `${startYear}–${startYear + 1}`,
    debut: `${startYear}-09-01`,
    fin: `${startYear + 1}-07-02`,
    startYear,
  };
}

function buildDefaultSemestres(startYear: number) {
  return [
    { id: `sem_1_${Date.now()}`, nom: 'Premier Semestre', statut: 'EN_COURS', fin: `${startYear + 1}-01-31` },
    { id: `sem_2_${Date.now() + 1}`, nom: 'Deuxième Semestre', statut: 'A_VENIR', fin: `${startYear + 1}-07-02` },
  ];
}

function buildDefaultPeriodes(startYear: number) {
  return [
    { id: `per_1_${Date.now()}`, nom: 'Première Période', debut: `${startYear}-09-01`, fin: `${startYear}-11-15`, type: 'PERIOD' as const },
    { id: `per_2_${Date.now() + 1}`, nom: 'Deuxième Période', debut: `${startYear}-11-16`, fin: `${startYear + 1}-01-20`, type: 'PERIOD' as const },
    { id: `ex_1_${Date.now() + 2}`, nom: 'Examens 1er Semestre', debut: `${startYear + 1}-01-21`, fin: `${startYear + 1}-01-31`, type: 'EXAM' as const },
    { id: `per_3_${Date.now() + 3}`, nom: 'Troisième Période', debut: `${startYear + 1}-02-01`, fin: `${startYear + 1}-04-15`, type: 'PERIOD' as const },
    { id: `per_4_${Date.now() + 4}`, nom: 'Quatrième Période', debut: `${startYear + 1}-04-16`, fin: `${startYear + 1}-06-15`, type: 'PERIOD' as const },
    { id: `ex_2_${Date.now() + 5}`, nom: 'Examens 2e Semestre', debut: `${startYear + 1}-06-16`, fin: `${startYear + 1}-07-02`, type: 'EXAM' as const },
  ];
}

export interface MigrationSummaryReport {
  classesCopied: number;
  feesCopied: number;
  cyclesCount: number;
  optionsCount: number;
  sallesCount: number;
}

interface SchoolYearCreateMigrateModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingYears: AnneeScolaireConfig[];
  editingYear?: AnneeScolaireConfig | null;
  defaultSourceYearId?: string;
  onSaved: (savedYear: AnneeScolaireConfig, migrationReport?: MigrationSummaryReport) => void;
}

export const SchoolYearCreateMigrateModal: React.FC<SchoolYearCreateMigrateModalProps> = ({
  isOpen,
  onClose,
  existingYears,
  editingYear,
  defaultSourceYearId,
  onSaved,
}) => {
  const isEditMode = Boolean(editingYear);
  const suggestion = useMemo(() => suggestNextSchoolYear(existingYears), [existingYears]);

  const [nom, setNom] = useState(suggestion.nom);
  const [debut, setDebut] = useState(suggestion.debut);
  const [fin, setFin] = useState(suggestion.fin);
  const [statut, setStatut] = useState<StatutAnnéeScolaire>(existingYears.length === 0 ? 'EN_COURS' : 'PLANIFIEE');
  const [objectifEleves, setObjectifEleves] = useState<number>(0);
  const [activateImmediately, setActivateImmediately] = useState<boolean>(existingYears.length === 0);

  // Migration depuis une année précédente
  const [sourceYearId, setSourceYearId] = useState<string>('');
  const [migrateCycles, setMigrateCycles] = useState(true);
  const [migrateOptions, setMigrateOptions] = useState(true);
  const [migrateClasses, setMigrateClasses] = useState(true);
  const [migrateSalles, setMigrateSalles] = useState(true);
  const [migrateFees, setMigrateFees] = useState(true);
  const [migrateCalendar, setMigrateCalendar] = useState(true);

  // Cycles sélectionnés (depuis le référentiel DB préexistant)
  const [selectedCycleCodes, setSelectedCycleCodes] = useState<CycleConfig['code'][]>([
    'MATERNELLE',
    'PRIMAIRE',
    'SECONDAIRE_CTEB',
    'HUMANITES',
  ]);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Catalogue fusionné des cycles préexistants (référentiel EPST + cycles trouvés dans les autres années)
  const availableCyclesCatalog = useMemo(() => {
    const map = new Map<CycleConfig['code'], PredefinedCycleCatalogItem>();
    PREDEFINED_DB_CYCLES.forEach(c => map.set(c.code, c));
    existingYears.forEach(y => {
      (Array.isArray(y?.cycles) ? y.cycles : []).forEach(c => {
        if (c?.code && !map.has(c.code)) {
          map.set(c.code, {
            code: c.code,
            nom: c.nom || c.code,
            codeCite: 'EPST',
            description: 'Cycle déjà enregistré dans la base de données.',
          });
        }
      });
    });
    return Array.from(map.values());
  }, [existingYears]);

  const sourceYear = useMemo(
    () => existingYears.find(y => y.id === sourceYearId) || null,
    [existingYears, sourceYearId]
  );

  // Initialisation à l'ouverture
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (editingYear) {
      setNom(editingYear.nom || suggestion.nom);
      setDebut(editingYear.debut || suggestion.debut);
      setFin(editingYear.fin || suggestion.fin);
      setStatut(editingYear.statut || 'PLANIFIEE');
      setObjectifEleves(editingYear.nombreElevesTotal || 0);
      setActivateImmediately(editingYear.statut === 'EN_COURS');
      setSourceYearId('');
      const codes = (Array.isArray(editingYear.cycles) ? editingYear.cycles : [])
        .map(c => c?.code)
        .filter(Boolean) as CycleConfig['code'][];
      setSelectedCycleCodes(codes.length > 0 ? Array.from(new Set(codes)) : ['MATERNELLE', 'PRIMAIRE', 'SECONDAIRE_CTEB', 'HUMANITES']);
    } else {
      setNom(suggestion.nom);
      setDebut(suggestion.debut);
      setFin(suggestion.fin);
      setStatut(existingYears.length === 0 ? 'EN_COURS' : 'PLANIFIEE');
      setObjectifEleves(0);
      setActivateImmediately(existingYears.length === 0);

      const defaultSrc = defaultSourceYearId
        || existingYears.find(y => y.statut === 'EN_COURS')?.id
        || existingYears[0]?.id
        || '';
      setSourceYearId(defaultSrc);
      setMigrateCycles(true);
      setMigrateOptions(true);
      setMigrateClasses(true);
      setMigrateSalles(true);
      setMigrateFees(true);
      setMigrateCalendar(true);

      const src = existingYears.find(y => y.id === defaultSrc);
      if (src && Array.isArray(src.cycles) && src.cycles.length > 0) {
        setSelectedCycleCodes(Array.from(new Set(src.cycles.map(c => c.code).filter(Boolean))));
      } else {
        setSelectedCycleCodes(['MATERNELLE', 'PRIMAIRE', 'SECONDAIRE_CTEB', 'HUMANITES']);
      }
    }
  }, [isOpen, editingYear, defaultSourceYearId, existingYears, suggestion]);

  // Quand on change l'année source à migrer, synchroniser la pré-sélection des cycles
  useEffect(() => {
    if (isEditMode || !sourceYear || !migrateCycles) return;
    if (Array.isArray(sourceYear.cycles) && sourceYear.cycles.length > 0) {
      setSelectedCycleCodes(Array.from(new Set(sourceYear.cycles.map(c => c.code).filter(Boolean))));
    }
  }, [sourceYear, migrateCycles, isEditMode]);

  const toggleCycleCode = (code: CycleConfig['code']) => {
    setSelectedCycleCodes(prev =>
      prev.includes(code) ? prev.filter(c => c !== code) : [...prev, code]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedNom = nom.trim();
    if (!trimmedNom) {
      setErrorMsg("Veuillez saisir le libellé de l'année scolaire (ex : 2026–2027).");
      return;
    }
    if (!debut || !fin) {
      setErrorMsg('Veuillez renseigner les dates de début et de fin.');
      return;
    }
    if (debut >= fin) {
      setErrorMsg('La date de fin doit être postérieure à la date de début.');
      return;
    }
    const duplicate = existingYears.find(
      y => y.nom.trim().toLowerCase() === trimmedNom.toLowerCase() && y.id !== editingYear?.id
    );
    if (duplicate) {
      setErrorMsg(`Une année scolaire nommée « ${trimmedNom} » existe déjà.`);
      return;
    }

    setSaving(true);
    try {
      const startYearNum = parseInt((debut.match(/^(\d{4})/) || [])[1] || String(suggestion.startYear), 10);
      const effectiveStatut: StatutAnnéeScolaire = activateImmediately ? 'EN_COURS' : statut;

      const builtCycles: CycleConfig[] = selectedCycleCodes.map((code, idx) => {
        const existingCycle =
          editingYear?.cycles?.find(c => c.code === code) ||
          sourceYear?.cycles?.find(c => c.code === code);
        const ref = availableCyclesCatalog.find(c => c.code === code);
        return {
          id: existingCycle?.id || `cyc_${code.toLowerCase()}_${Date.now()}_${idx}`,
          code,
          nom: existingCycle?.nom || ref?.nom || code,
          actif: true,
          classesCount: existingCycle?.classesCount || 0,
          sallesCount: existingCycle?.sallesCount || 0,
        };
      });

      if (isEditMode && editingYear) {
        if (activateImmediately && editingYear.statut !== 'EN_COURS') {
          for (const y of existingYears) {
            if (y.id !== editingYear.id && y.statut === 'EN_COURS') {
              await LocalDatabaseService.updateSchoolYear(y.id, { statut: 'CLOTUREE' });
            }
          }
        }
        const updates: Partial<AnneeScolaireConfig> = {
          nom: trimmedNom,
          debut,
          fin,
          statut: effectiveStatut,
          nombreElevesTotal: objectifEleves,
          cycles: builtCycles,
        };
        const updated = await LocalDatabaseService.updateSchoolYear(editingYear.id, updates);
        const resultYear = { ...editingYear, ...updates, ...(updated || {}) } as AnneeScolaireConfig;

        try {
          const curUser = LocalDatabaseService.getCurrentUser();
          await LocalDatabaseService.addAuditEntry({
            userId: curUser?.id,
            userNom: curUser?.nom || 'Direction',
            userRole: curUser?.role,
            action: 'MODIFICATION',
            module: 'ACADEMIQUE',
            entite: 'Année Scolaire',
            entiteId: resultYear.id,
            details: { nom: resultYear.nom, statut: resultYear.statut, cycles: builtCycles.map(c => c.code) },
          });
        } catch {
          // audit non bloquant
        }

        onSaved(resultYear);
        onClose();
        return;
      }

      // ── MODE CRÉATION (+ MIGRATION OPTIONNELLE) ──
      const newYearId = `sy_${Date.now()}`;

      // 1. Options migrées
      const migratedOptions: OptionConfig[] = sourceYear && migrateOptions
        ? (Array.isArray(sourceYear.options) ? sourceYear.options : []).map((o, idx) => ({
            ...o,
            id: `opt_${Date.now()}_${idx}`,
          }))
        : [];

      // 2. Salles migrées
      const migratedSalles: SalleConfig[] = sourceYear && migrateSalles
        ? (Array.isArray(sourceYear.salles) ? sourceYear.salles : []).map((s, idx) => ({
            ...s,
            id: s.id || `room_${Date.now()}_${idx}`,
          }))
        : [];

      // 3. Semestres & Périodes (décalés de +1 an si migrés)
      const migratedSemestres = sourceYear && migrateCalendar && Array.isArray(sourceYear.semestres) && sourceYear.semestres.length > 0
        ? sourceYear.semestres.map((s, idx) => ({
            id: `sem_${Date.now()}_${idx}`,
            nom: s.nom,
            statut: idx === 0 ? 'EN_COURS' : 'A_VENIR',
            fin: shiftIsoDateByYears(s.fin, 1, fin),
          }))
        : buildDefaultSemestres(startYearNum);

      const migratedPeriodes = sourceYear && migrateCalendar && Array.isArray(sourceYear.periodes) && sourceYear.periodes.length > 0
        ? sourceYear.periodes.map((p, idx) => ({
            id: `per_${Date.now()}_${idx}`,
            nom: p.nom,
            debut: shiftIsoDateByYears(p.debut, 1, debut),
            fin: shiftIsoDateByYears(p.fin, 1, fin),
            type: p.type || 'PERIOD',
          }))
        : buildDefaultPeriodes(startYearNum);

      // Désactiver les autres années en cours si on active immédiatement
      if (activateImmediately) {
        for (const y of existingYears) {
          if (y.statut === 'EN_COURS') {
            await LocalDatabaseService.updateSchoolYear(y.id, { statut: 'CLOTUREE' });
          }
        }
      }

      const newYear: AnneeScolaireConfig = {
        id: newYearId,
        nom: trimmedNom,
        statut: effectiveStatut,
        debut,
        fin,
        nombreElevesTotal: objectifEleves,
        fraisInscription: sourceYear && migrateFees ? (sourceYear.fraisInscription ?? 15) : 15,
        fraisConnexion: sourceYear && migrateFees ? (sourceYear.fraisConnexion ?? 5) : 5,
        fraisReinscription: sourceYear && migrateFees ? (sourceYear.fraisReinscription ?? 10) : 10,
        fraisCarte: sourceYear && migrateFees ? (sourceYear.fraisCarte ?? 5) : 5,
        fraisAnnexes: sourceYear && migrateFees && Array.isArray(sourceYear.fraisAnnexes)
          ? sourceYear.fraisAnnexes.map((fa, idx) => ({ ...fa, id: `fa_${Date.now()}_${idx}` }))
          : [],
        cycles: builtCycles,
        options: migratedOptions,
        salles: migratedSalles,
        semestres: migratedSemestres,
        periodes: migratedPeriodes,
      };

      await LocalDatabaseService.addSchoolYear(newYear);

      // 4. Migration réelle des classes SQLite
      let classesCopied = 0;
      if (sourceYear && migrateClasses) {
        try {
          const srcClasses = await LocalDatabaseService.getClasses(sourceYear.id);
          const safeSrcClasses = Array.isArray(srcClasses) ? srcClasses : [];
          for (let i = 0; i < safeSrcClasses.length; i++) {
            const cls = safeSrcClasses[i];
            await LocalDatabaseService.addClass({
              ...cls,
              id: `cls_${Date.now()}_${i}`,
              schoolYearId: newYearId,
            });
            classesCopied++;
          }
        } catch {
          // continue sans bloquer
        }
      }

      // 5. Migration réelle des types de frais SQLite
      let feesCopied = 0;
      if (sourceYear && migrateFees) {
        try {
          const srcFees = await LocalDatabaseService.getFeeTypes(sourceYear.id);
          const safeSrcFees = Array.isArray(srcFees) ? srcFees : [];
          for (let i = 0; i < safeSrcFees.length; i++) {
            const ft = safeSrcFees[i];
            await LocalDatabaseService.addFeeType({
              ...ft,
              id: `ft_${Date.now()}_${i}`,
              schoolYearId: newYearId,
            });
            feesCopied++;
          }
        } catch {
          // continue sans bloquer
        }
      }

      // 6. Trace d'audit
      try {
        const curUser = LocalDatabaseService.getCurrentUser();
        await LocalDatabaseService.addAuditEntry({
          userId: curUser?.id,
          userNom: curUser?.nom || 'Direction',
          userRole: curUser?.role,
          action: 'CREATION',
          module: 'ACADEMIQUE',
          entite: 'Année Scolaire',
          entiteId: newYearId,
          details: {
            nom: newYear.nom,
            statut: newYear.statut,
            migratedFrom: sourceYear?.nom || null,
            cyclesCount: builtCycles.length,
            optionsCount: migratedOptions.length,
            classesCopied,
            feesCopied,
          },
        });
      } catch {
        // non bloquant
      }

      onSaved(newYear, {
        classesCopied,
        feesCopied,
        cyclesCount: builtCycles.length,
        optionsCount: migratedOptions.length,
        sallesCount: migratedSalles.length,
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || "Erreur lors de l'enregistrement de l'année scolaire.");
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  const sourceYearOptions = [
    { value: '', label: 'Aucune — Démarrer une configuration vierge' },
    ...existingYears.map(y => ({
      value: y.id,
      label: `Migrer depuis ${y.nom} (${y.statut === 'EN_COURS' ? 'En cours' : y.statut === 'CLOTUREE' ? 'Clôturée' : 'Planifiée'})`,
    })),
  ];

  const statusOptions = [
    { value: 'PLANIFIEE', label: 'Planifiée (Préparation)' },
    { value: 'EN_COURS', label: 'En cours (Année active)' },
    { value: 'CLOTUREE', label: 'Clôturée (Archives)' },
  ];

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-fade-in"
      onClick={e => { if (e.target === e.currentTarget && !saving) onClose(); }}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] flex flex-col border shadow-2xl overflow-hidden animate-scale-in"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border)',
          borderRadius: 'var(--radius-lg, 12px)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-4 border-b shrink-0"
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
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-black tracking-tight" style={{ color: 'var(--text-primary)' }}>
                {isEditMode ? `Modifier l'Année Scolaire — ${editingYear?.nom}` : 'Créer & Configurer une Nouvelle Année Scolaire'}
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {isEditMode
                  ? 'Ajustez les dates officielles, le statut ou les cycles activés.'
                  : 'Définissez le calendrier, migrez la configuration passée et sélectionnez vos cycles EPST.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="btn-secondary !p-2"
            title="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {errorMsg && (
            <div
              className="p-3 border border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2"
              style={{ borderRadius: 'var(--radius-md, 8px)' }}
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Bloc 1 : Identité & Calendrier */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--brand-600, #4f46e5)' }} />
              <h3 className="text-[11px] font-black uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                1. Identité & Calendrier Officiel
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[10.5px] font-bold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>
                  Libellé de l'année *
                </label>
                <input
                  type="text"
                  value={nom}
                  onChange={e => setNom(e.target.value)}
                  placeholder="ex : 2026–2027"
                  className="input w-full font-bold"
                  required
                />
              </div>

              <div>
                <label className="block text-[10.5px] font-bold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>
                  Date de rentrée *
                </label>
                <CustomDatePicker value={debut} onChange={setDebut} placeholder="Début" />
              </div>

              <div>
                <label className="block text-[10.5px] font-bold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>
                  Date de clôture *
                </label>
                <CustomDatePicker value={fin} onChange={setFin} placeholder="Fin" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-[10.5px] font-bold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>
                  Statut initial
                </label>
                <CustomSelect
                  variant="boxed"
                  size="sm"
                  options={statusOptions}
                  value={activateImmediately ? 'EN_COURS' : statut}
                  onChange={val => {
                    const next = val as StatutAnnéeScolaire;
                    setStatut(next);
                    setActivateImmediately(next === 'EN_COURS');
                  }}
                />
              </div>

              <div>
                <label className="block text-[10.5px] font-bold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>
                  Capacité / Objectif élèves
                </label>
                <NumberInput
                  value={objectifEleves}
                  onChange={v => setObjectifEleves(Math.max(0, Number(v) || 0))}
                  min={0}
                  step={10}
                />
              </div>

              <label
                className="flex items-center gap-2.5 p-2.5 border cursor-pointer select-none transition-colors"
                style={{
                  borderColor: activateImmediately ? '#10b981' : 'var(--border)',
                  background: activateImmediately ? 'rgba(16,185,129,0.08)' : 'var(--bg-sunken)',
                  borderRadius: 'var(--radius-md, 8px)',
                }}
              >
                <input
                  type="checkbox"
                  checked={activateImmediately}
                  onChange={e => {
                    setActivateImmediately(e.target.checked);
                    if (e.target.checked) setStatut('EN_COURS');
                  }}
                  className="accent-emerald-600 w-4 h-4"
                />
                <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  Activer immédiatement
                </span>
              </label>
            </div>
          </div>

          {/* Bloc 2 : Migration de configuration (Mode Création uniquement) */}
          {!isEditMode && existingYears.length > 0 && (
            <div
              className="p-4 border space-y-3"
              style={{
                borderColor: 'var(--border)',
                background: 'var(--bg-sunken)',
                borderRadius: 'var(--radius-md, 8px)',
              }}
            >
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <ArrowRightLeft className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-[11px] font-black uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                    2. Migrer la Configuration d'une Année Précédente
                  </h3>
                </div>
                {sourceYear && (
                  <span className="text-[10.5px] font-bold px-2 py-0.5 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 rounded-full">
                    Source : {sourceYear.nom}
                  </span>
                )}
              </div>

              <CustomSelect
                variant="boxed"
                size="sm"
                options={sourceYearOptions}
                value={sourceYearId}
                onChange={setSourceYearId}
              />

              {sourceYear && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                  {[
                    { key: 'cycles', label: 'Cycles scolaires', desc: `${(sourceYear.cycles || []).length} cycle(s)`, checked: migrateCycles, toggle: setMigrateCycles, icon: Layers },
                    { key: 'options', label: 'Options & filières', desc: `${(sourceYear.options || []).length} option(s)`, checked: migrateOptions, toggle: setMigrateOptions, icon: BookOpen },
                    { key: 'classes', label: 'Classes & divisions', desc: 'Dupliquées à effectif 0', checked: migrateClasses, toggle: setMigrateClasses, icon: School },
                    { key: 'salles', label: 'Salles physiques', desc: `${(sourceYear.salles || []).length} local(aux)`, checked: migrateSalles, toggle: setMigrateSalles, icon: Building2 },
                    { key: 'fees', label: 'Grilles & types de frais', desc: 'Tarifs & frais annexes', checked: migrateFees, toggle: setMigrateFees, icon: CreditCard },
                    { key: 'calendar', label: 'Semestres & périodes', desc: 'Dates décalées (+1 an)', checked: migrateCalendar, toggle: setMigrateCalendar, icon: Calendar },
                  ].map(item => {
                    const Icon = item.icon;
                    return (
                      <label
                        key={item.key}
                        className="flex items-start gap-2.5 p-2.5 border cursor-pointer transition-all"
                        style={{
                          borderColor: item.checked ? 'var(--brand-600, #4f46e5)' : 'var(--border)',
                          background: item.checked ? 'color-mix(in srgb, var(--brand-600, #4f46e5) 8%, transparent)' : 'var(--bg-surface)',
                          borderRadius: 'var(--radius-md, 8px)',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={item.checked}
                          onChange={e => item.toggle(e.target.checked)}
                          className="mt-0.5 w-3.5 h-3.5 shrink-0"
                          style={{ accentColor: 'var(--brand-600, #4f46e5)' }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--brand-600, #4f46e5)' }} />
                            <span className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                              {item.label}
                            </span>
                          </div>
                          <p className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            {item.desc}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Bloc 3 : Cycles EPST préexistants de la base */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-3.5 h-3.5" style={{ color: 'var(--brand-600, #4f46e5)' }} />
                <h3 className="text-[11px] font-black uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  {isEditMode ? '2' : '3'}. Cycles Activés (Référentiel Base de Données)
                </h3>
              </div>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Vous pourrez ajouter ou retirer d'autres cycles à tout moment plus tard.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {availableCyclesCatalog.map(cyc => {
                const active = selectedCycleCodes.includes(cyc.code);
                return (
                  <button
                    key={cyc.code}
                    type="button"
                    onClick={() => toggleCycleCode(cyc.code)}
                    className="text-left p-3 border transition-all flex items-start gap-3 cursor-pointer"
                    style={{
                      borderColor: active ? 'var(--brand-600, #4f46e5)' : 'var(--border)',
                      background: active ? 'color-mix(in srgb, var(--brand-600, #4f46e5) 8%, transparent)' : 'var(--bg-sunken)',
                      borderRadius: 'var(--radius-md, 8px)',
                    }}
                  >
                    <div
                      className="w-5 h-5 mt-0.5 flex items-center justify-center border shrink-0 transition-colors"
                      style={{
                        borderRadius: '4px',
                        background: active ? 'var(--brand-600, #4f46e5)' : 'transparent',
                        borderColor: active ? 'var(--brand-600, #4f46e5)' : 'var(--border-strong, #94a3b8)',
                        color: active ? '#ffffff' : 'transparent',
                      }}
                    >
                      {active && <Check className="w-3.5 h-3.5" />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-black" style={{ color: 'var(--text-primary)' }}>
                          {cyc.nom}
                        </span>
                        <span className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 bg-slate-500/10 text-slate-600 dark:text-slate-300 rounded">
                          {cyc.codeCite}
                        </span>
                      </div>
                      <p className="text-[10.5px] mt-0.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
                        {cyc.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </form>

        {/* Footer */}
        <div
          className="flex items-center justify-between gap-3 px-5 py-3.5 border-t shrink-0"
          style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}
        >
          <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            {selectedCycleCodes.length} cycle(s) sélectionné(s)
            {!isEditMode && sourceYear ? ` · Migration depuis ${sourceYear.nom}` : ''}
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} disabled={saving} className="btn-secondary">
              Annuler
            </button>
            <button
              type="button"
              onClick={handleSubmit as any}
              disabled={saving}
              className="btn-primary"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Enregistrement...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isEditMode ? 'Enregistrer les modifications' : "Créer l'Année Scolaire"}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
