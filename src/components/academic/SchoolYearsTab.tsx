import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar, Users, School, Edit3, Trash2, Plus, Download, ArrowRightLeft,
  FileText, Lock, Unlock, LayoutGrid, List, CheckCircle2, RefreshCw, Layers,
  Building2, Clock, AlertTriangle, Printer, Search, Check, Sparkles, BookOpen,
  GraduationCap,
} from 'lucide-react';
import { LocalDatabaseService } from '../../services/localDatabase';
import { useSchoolConfig } from '../../hooks/useSchoolConfig';
import { usePagination } from '../../hooks/usePagination';
import { useContextMenu } from '../common/ContextMenuProvider';
import { Pagination } from '../common/Pagination';
import { CustomSelect } from '../common/CustomSelect';
import { CustomDatePicker } from '../common/CustomDatePicker';
import { RoomFormModal } from './RoomFormModal';
import {
  SchoolYearCreateMigrateModal,
  PREDEFINED_DB_CYCLES,
  type MigrationSummaryReport,
} from './SchoolYearCreateMigrateModal';
import { SchoolYearPvModal, type SchoolYearPvType } from './SchoolYearPvModal';
import { SmartReinscriptionModal } from './SmartReinscriptionModal';
import { AddOptionToYearModal, type AddOptionResultSummary } from './AddOptionToYearModal';
import { getOptionLabel } from '../../utils/options';
import { NATIONAL_EPST_OPTIONS, OPTIONS_EPST } from '../../data/referentielEPST';
import type {
  AnneeScolaireConfig,
  ClasseScolaire,
  CycleConfig,
  Eleve,
  OptionConfig,
  SalleConfig,
} from '../../types';

interface SchoolYearsTabProps {
  activeSchoolYear?: string;
}

type DetailTabKey = 'cycles_options' | 'salles' | 'calendrier' | 'cloture_migration' | 'documents_pv';

export const SchoolYearsTab: React.FC<SchoolYearsTabProps> = ({ activeSchoolYear }) => {
  const { config } = useSchoolConfig();
  const { openContextMenu } = useContextMenu();

  const [years, setYears] = useState<AnneeScolaireConfig[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<DetailTabKey>('cycles_options');
  const [yearsViewMode, setYearsViewMode] = useState<'grid' | 'list'>('grid');
  const [roomsViewMode, setRoomsViewMode] = useState<'grid' | 'list'>('grid');

  // Données associées à l'année sélectionnée
  const [allSalles, setAllSalles] = useState<SalleConfig[]>([]);
  const [yearClasses, setYearClasses] = useState<ClasseScolaire[]>([]);
  const [yearStudents, setYearStudents] = useState<Eleve[]>([]);
  const [financialSummary, setFinancialSummary] = useState({
    totalFacture: 0,
    totalEncaisse: 0,
    tauxRecouvrement: 0,
    currency: 'CDF',
  });

  // Feedback banner
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const notify = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback(prev => (prev?.text === text ? null : prev));
    }, 5500);
  }, []);

  // Modales principales
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingYear, setEditingYear] = useState<AnneeScolaireConfig | null>(null);
  const [modalDefaultSourceId, setModalDefaultSourceId] = useState<string | undefined>(undefined);
  const [deleteConfirmYear, setDeleteConfirmYear] = useState<AnneeScolaireConfig | null>(null);
  const [pvModalType, setPvModalType] = useState<SchoolYearPvType | null>(null);
  const [showReinscriptionModal, setShowReinscriptionModal] = useState(false);
  const [showAddOptionWizard, setShowAddOptionWizard] = useState(false);

  // Salles
  const [showRoomModal, setShowRoomModal] = useState(false);
  const [editingRoom, setEditingRoom] = useState<SalleConfig | null>(null);
  const [roomCycleFilter, setRoomCycleFilter] = useState<string>('ALL');

  // Ajout / Édition de cycles depuis le référentiel DB
  const [showCyclePicker, setShowCyclePicker] = useState(false);
  const [editingCycleId, setEditingCycleId] = useState<string | null>(null);
  const [editingCycleNom, setEditingCycleNom] = useState('');

  // Ajout / Édition d'options
  const [optionFormOpen, setOptionFormOpen] = useState(false);
  const [editingOption, setEditingOption] = useState<OptionConfig | null>(null);
  const [optionCode, setOptionCode] = useState('');
  const [optionNom, setOptionNom] = useState('');
  const [optionCycleCode, setOptionCycleCode] = useState<OptionConfig['cycleCode']>('HUMANITES');
  const [optionCatalogSearch, setOptionCatalogSearch] = useState('');

  // Calendrier : ajout d'une période
  const [periodFormOpen, setPeriodFormOpen] = useState(false);
  const [newPeriodNom, setNewPeriodNom] = useState('');
  const [newPeriodDebut, setNewPeriodDebut] = useState('');
  const [newPeriodFin, setNewPeriodFin] = useState('');
  const [newPeriodType, setNewPeriodType] = useState<'PERIOD' | 'EXAM'>('PERIOD');

  // Clôture & Migration entre années existantes
  const [migrationTargetYearId, setMigrationTargetYearId] = useState<string>('');
  const [migCycles, setMigCycles] = useState(true);
  const [migOptions, setMigOptions] = useState(true);
  const [migClasses, setMigClasses] = useState(true);
  const [migSalles, setMigSalles] = useState(true);
  const [migFees, setMigFees] = useState(true);
  const [migStudents, setMigStudents] = useState(false);
  const [migratingBusy, setMigratingBusy] = useState(false);
  const [closingBusy, setClosingBusy] = useState(false);

  const loadYearsFromDb = useCallback(async () => {
    setLoading(true);
    try {
      let data = await LocalDatabaseService.getSchoolYears();
      if (!Array.isArray(data) || data.length === 0) {
        const defaultNom = activeSchoolYear || (config as any)?.activeSchoolYear || '2025–2026';
        const defaultYear: AnneeScolaireConfig = {
          id: `sy_${Date.now()}`,
          nom: defaultNom,
          statut: 'EN_COURS',
          debut: '2025-09-01',
          fin: '2026-07-02',
          nombreElevesTotal: 0,
          fraisInscription: 15,
          fraisConnexion: 5,
          fraisReinscription: 10,
          fraisCarte: 5,
          fraisAnnexes: [],
          cycles: PREDEFINED_DB_CYCLES.map((c, idx) => ({
            id: `cyc_${idx + 1}`,
            code: c.code,
            nom: c.nom,
            actif: true,
            classesCount: 0,
            sallesCount: 0,
          })),
          options: [
            { id: 'opt_1', code: 'MATH_PHY', nom: 'Mathématiques-Physique', cycleCode: 'HUMANITES' },
            { id: 'opt_2', code: 'BIO_CHIM', nom: 'Biologie-Chimie', cycleCode: 'HUMANITES' },
            { id: 'opt_3', code: 'COMM_GEST', nom: 'Commerce & Gestion', cycleCode: 'HUMANITES' },
            { id: 'opt_4', code: 'PEDA_GEN', nom: 'Pédagogie Générale', cycleCode: 'HUMANITES' },
          ],
          salles: [],
          semestres: [
            { id: 'sem_1', nom: 'Premier Semestre', statut: 'EN_COURS', fin: '2026-01-31' },
            { id: 'sem_2', nom: 'Deuxième Semestre', statut: 'A_VENIR', fin: '2026-07-02' },
          ],
          periodes: [
            { id: 'per_1', nom: 'Première Période', debut: '2025-09-01', fin: '2025-11-15', type: 'PERIOD' },
            { id: 'per_2', nom: 'Deuxième Période', debut: '2025-11-16', fin: '2026-01-20', type: 'PERIOD' },
            { id: 'ex_1', nom: 'Examens 1er Semestre', debut: '2026-01-21', fin: '2026-01-31', type: 'EXAM' },
            { id: 'per_3', nom: 'Troisième Période', debut: '2026-02-01', fin: '2026-04-15', type: 'PERIOD' },
            { id: 'per_4', nom: 'Quatrième Période', debut: '2026-04-16', fin: '2026-06-15', type: 'PERIOD' },
            { id: 'ex_2', nom: 'Examens 2e Semestre', debut: '2026-06-16', fin: '2026-07-02', type: 'EXAM' },
          ],
        };
        await LocalDatabaseService.addSchoolYear(defaultYear);
        data = [defaultYear];
      }
      const safeData = Array.isArray(data) ? data : [];
      setYears(safeData);
      setSelectedYearId(prev =>
        safeData.some(y => y?.id === prev)
          ? prev
          : (safeData.find(y => y?.statut === 'EN_COURS')?.id || safeData[0]?.id || '')
      );
    } catch (err) {
      console.error('Erreur chargement années scolaires :', err);
      setYears([]);
    } finally {
      setLoading(false);
    }
  }, [activeSchoolYear, config]);

  useEffect(() => {
    loadYearsFromDb();
  }, [loadYearsFromDb]);

  useEffect(() => {
    if (activeSchoolYear && years.length > 0) {
      const match = years.find(y => y?.nom === activeSchoolYear || y?.id === activeSchoolYear);
      if (match) setSelectedYearId(match.id);
    }
  }, [activeSchoolYear, years]);

  const selectedYear = useMemo(() => {
    if (!Array.isArray(years) || years.length === 0) return null;
    return years.find(y => y?.id === selectedYearId) || years[0] || null;
  }, [years, selectedYearId]);

  // Charger les données liées à l'année sélectionnée
  const loadSelectedYearDetails = useCallback(async (year: AnneeScolaireConfig | null) => {
    if (!year) {
      setYearClasses([]);
      setYearStudents([]);
      setAllSalles([]);
      return;
    }
    try {
      const [salles, classes, allEleves, invoices] = await Promise.all([
        LocalDatabaseService.getSalles().catch(() => [] as SalleConfig[]),
        LocalDatabaseService.getClasses(year.id).catch(() => [] as ClasseScolaire[]),
        LocalDatabaseService.getEleves().catch(() => [] as Eleve[]),
        LocalDatabaseService.getInvoices(year.id).catch(() => []),
      ]);
      setAllSalles(Array.isArray(salles) ? salles : []);
      setYearClasses(Array.isArray(classes) ? classes : []);
      const safeEleves = Array.isArray(allEleves) ? allEleves : [];
      const filteredEleves = safeEleves.filter(
        e => e?.schoolYearId === year.id || (e as any)?.anneeScolaireId === year.id || !e?.schoolYearId
      );
      setYearStudents(filteredEleves);

      const safeInv = Array.isArray(invoices) ? invoices : [];
      const totalFacture = safeInv.reduce((acc, inv) => acc + (Number(inv?.montantTotal) || 0), 0);
      const totalEncaisse = safeInv.reduce((acc, inv) => acc + (Number(inv?.montantPaye) || 0), 0);
      const tauxRecouvrement = totalFacture > 0 ? Math.min(100, (totalEncaisse / totalFacture) * 100) : 0;
      setFinancialSummary({
        totalFacture,
        totalEncaisse,
        tauxRecouvrement,
        currency: (config as any)?.displayCurrency || (config as any)?.currency || 'Fc',
      });
    } catch {
      setYearClasses([]);
      setYearStudents([]);
    }
  }, [config]);

  useEffect(() => {
    loadSelectedYearDetails(selectedYear);
  }, [selectedYear, loadSelectedYearDetails]);

  // Salles fusionnées (année + répertoire global)
  const displaySalles = useMemo<SalleConfig[]>(() => {
    const yearSalles = Array.isArray(selectedYear?.salles) ? selectedYear.salles : [];
    const validAll = Array.isArray(allSalles) ? allSalles : [];
    const seen = new Map<string, SalleConfig>();
    [...yearSalles, ...validAll].filter(Boolean).forEach((s, idx) => {
      const key = s?.id || s?.codeSalle || `room_${idx}`;
      if (!seen.has(key)) seen.set(key, s);
    });
    return Array.from(seen.values());
  }, [selectedYear, allSalles]);

  const filteredSalles = useMemo(() => {
    if (roomCycleFilter === 'ALL') return displaySalles;
    return displaySalles.filter(s => s?.cycleCode === roomCycleFilter);
  }, [displaySalles, roomCycleFilter]);

  const totalRoomCapacity = useMemo(
    () => displaySalles.reduce((acc, s) => acc + (Number(s?.capacite) || 0), 0),
    [displaySalles]
  );

  // Options fusionnées (sécurisées avec fallback id)
  const displayOptions = useMemo<OptionConfig[]>(() => {
    const fromYear = Array.isArray(selectedYear?.options) ? selectedYear.options : [];
    const fromClasses = (Array.isArray(yearClasses) ? yearClasses : [])
      .filter(Boolean)
      .flatMap(cls => {
        const codes = Array.from(
          new Set([cls.optionCode, ...(Array.isArray(cls.options) ? cls.options : [])].filter(Boolean) as string[])
        );
        return codes.map(code => ({
          id: `cls-opt-${cls.id}-${code}`,
          code,
          nom: getOptionLabel(code) || code,
          cycleCode: (cls.cycleCode || cls.cycleId || 'HUMANITES') as OptionConfig['cycleCode'],
        }));
      });
    const fromSchool = (Array.isArray(config?.selectedOptions) ? config.selectedOptions : [])
      .filter(Boolean)
      .map(code => {
        const national = Array.isArray(NATIONAL_EPST_OPTIONS)
          ? NATIONAL_EPST_OPTIONS.find(o => o.code === code)
          : undefined;
        return {
          id: `sch-opt-${code}`,
          code,
          nom: national?.label || getOptionLabel(code) || code,
          cycleCode: 'HUMANITES' as OptionConfig['cycleCode'],
        };
      });

    const seen = new Map<string, OptionConfig>();
    [...fromYear, ...fromClasses, ...fromSchool].filter(Boolean).forEach((o, idx) => {
      if (o?.code && !seen.has(o.code)) {
        seen.set(o.code, {
          ...o,
          id: o.id || `opt_${o.code}_${idx}`,
          nom: o.nom || getOptionLabel(o.code) || o.code,
          cycleCode: o.cycleCode || 'HUMANITES',
        });
      }
    });
    return Array.from(seen.values()).sort((a, b) => (a?.nom || '').localeCompare(b?.nom || ''));
  }, [selectedYear, yearClasses, config?.selectedOptions]);

  // Catalogue complet des cycles préexistants en base (référentiel + autres années)
  const dbCyclesCatalog = useMemo(() => {
    const map = new Map<CycleConfig['code'], { code: CycleConfig['code']; nom: string; codeCite: string; description: string }>();
    PREDEFINED_DB_CYCLES.forEach(c => map.set(c.code, c));
    years.forEach(y => {
      (Array.isArray(y?.cycles) ? y.cycles : []).forEach(c => {
        if (c?.code && !map.has(c.code)) {
          map.set(c.code, {
            code: c.code,
            nom: c.nom || c.code,
            codeCite: 'BD',
            description: `Cycle existant dans l'année ${y.nom}.`,
          });
        }
      });
    });
    return Array.from(map.values());
  }, [years]);

  const selectedYearCycles = useMemo<CycleConfig[]>(
    () => (Array.isArray(selectedYear?.cycles) ? selectedYear.cycles : []),
    [selectedYear]
  );

  const otherYears = useMemo(
    () => years.filter(y => y.id !== selectedYear?.id),
    [years, selectedYear]
  );

  useEffect(() => {
    if (otherYears.length > 0 && !otherYears.some(y => y.id === migrationTargetYearId)) {
      const preferred = otherYears.find(y => y.statut === 'PLANIFIEE') || otherYears[0];
      setMigrationTargetYearId(preferred?.id || '');
    } else if (otherYears.length === 0) {
      setMigrationTargetYearId('');
    }
  }, [otherYears, migrationTargetYearId]);

  const { paginated: paginatedSalles, ...sallesPagination } = usePagination(filteredSalles, { defaultPageSize: 6 });

  // ── Actions Années Scolaires ────────────────────────────────────────────────
  const handleActivateYear = async (year: AnneeScolaireConfig) => {
    try {
      for (const y of years) {
        const nextStatut = y.id === year.id ? 'EN_COURS' : (y.statut === 'EN_COURS' ? 'CLOTUREE' : y.statut);
        if (y.statut !== nextStatut) {
          await LocalDatabaseService.updateSchoolYear(y.id, { statut: nextStatut });
        }
      }
      await loadYearsFromDb();
      setSelectedYearId(year.id);
      notify('success', `L'année scolaire ${year.nom} est maintenant l'année active.`);
    } catch {
      notify('error', "Impossible d'activer cette année scolaire.");
    }
  };

  const handleToggleCloseYear = async (year: AnneeScolaireConfig, openPvAfter = false) => {
    setClosingBusy(true);
    try {
      const isClosing = year.statut !== 'CLOTUREE';
      const nextStatut = isClosing ? 'CLOTUREE' : 'EN_COURS';
      const nextSemestres = isClosing
        ? (Array.isArray(year.semestres) ? year.semestres : []).map(s => ({ ...s, statut: 'CLOTURE' }))
        : year.semestres;

      await LocalDatabaseService.updateSchoolYear(year.id, {
        statut: nextStatut,
        semestres: nextSemestres,
      });

      try {
        const curUser = LocalDatabaseService.getCurrentUser();
        await LocalDatabaseService.addAuditEntry({
          userId: curUser?.id,
          userNom: curUser?.nom || 'Direction',
          userRole: curUser?.role,
          action: 'MODIFICATION',
          module: 'ACADEMIQUE',
          entite: isClosing ? 'Clôture Année Scolaire' : 'Réouverture Année Scolaire',
          entiteId: year.id,
          details: { annee: year.nom, nouveauStatut: nextStatut },
        });
      } catch {
        // non bloquant
      }

      await loadYearsFromDb();
      notify(
        'success',
        isClosing
          ? `Année scolaire ${year.nom} clôturée officiellement. Le PV de clôture est prêt.`
          : `Année scolaire ${year.nom} réouverte avec succès.`
      );
      if (isClosing && openPvAfter) {
        setPvModalType('PV_CLOTURE');
      }
    } catch {
      notify('error', "Erreur lors du changement de statut de l'année scolaire.");
    } finally {
      setClosingBusy(false);
    }
  };

  const handleDeleteYear = async (year: AnneeScolaireConfig) => {
    try {
      await LocalDatabaseService.deleteSchoolYear(year.id);
      setDeleteConfirmYear(null);
      await loadYearsFromDb();
      notify('info', `L'année scolaire ${year.nom} a été supprimée.`);
    } catch {
      notify('error', "Erreur lors de la suppression de l'année scolaire.");
    }
  };

  // ── Actions Cycles (ajout ultérieur depuis la BD préexistante) ──────────────
  const handleAddCycleFromDb = async (code: CycleConfig['code'], nom: string) => {
    if (!selectedYear) return;
    if (selectedYearCycles.some(c => c.code === code)) {
      notify('info', `Le cycle « ${nom} » est déjà présent dans ${selectedYear.nom}.`);
      return;
    }
    const nextCycles: CycleConfig[] = [
      ...selectedYearCycles,
      {
        id: `cyc_${code.toLowerCase()}_${Date.now()}`,
        code,
        nom,
        actif: true,
        classesCount: 0,
        sallesCount: 0,
      },
    ];
    await LocalDatabaseService.updateSchoolYear(selectedYear.id, { cycles: nextCycles });
    await loadYearsFromDb();
    notify('success', `Cycle « ${nom} » ajouté à l'année ${selectedYear.nom}.`);
  };

  const handleToggleCycleActive = async (cycle: CycleConfig) => {
    if (!selectedYear) return;
    const nextCycles = selectedYearCycles.map(c =>
      c.id === cycle.id ? { ...c, actif: !c.actif } : c
    );
    await LocalDatabaseService.updateSchoolYear(selectedYear.id, { cycles: nextCycles });
    await loadYearsFromDb();
  };

  const handleSaveCycleRename = async (cycleId: string) => {
    if (!selectedYear || !editingCycleNom.trim()) return;
    const nextCycles = selectedYearCycles.map(c =>
      c.id === cycleId ? { ...c, nom: editingCycleNom.trim() } : c
    );
    await LocalDatabaseService.updateSchoolYear(selectedYear.id, { cycles: nextCycles });
    setEditingCycleId(null);
    setEditingCycleNom('');
    await loadYearsFromDb();
    notify('success', 'Nom du cycle mis à jour.');
  };

  const handleRemoveCycle = async (cycleId: string) => {
    if (!selectedYear) return;
    const nextCycles = selectedYearCycles.filter(c => c.id !== cycleId);
    await LocalDatabaseService.updateSchoolYear(selectedYear.id, { cycles: nextCycles });
    await loadYearsFromDb();
    notify('info', 'Cycle retiré de cette année scolaire.');
  };

  // ── Actions Options ─────────────────────────────────────────────────────────
  const resetOptionForm = () => {
    setOptionFormOpen(false);
    setEditingOption(null);
    setOptionCode('');
    setOptionNom('');
    setOptionCycleCode('HUMANITES');
    setOptionCatalogSearch('');
  };

  const openOptionForm = (o?: OptionConfig) => {
    if (o) {
      setEditingOption(o);
      setOptionCode(o.code || '');
      setOptionNom(o.nom || '');
      setOptionCycleCode(o.cycleCode || 'HUMANITES');
    } else {
      setEditingOption(null);
      setOptionCode('');
      setOptionNom('');
      setOptionCycleCode('HUMANITES');
    }
    setOptionFormOpen(true);
  };

  const handleSaveOption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedYear || !optionCode.trim() || !optionNom.trim()) return;
    const current = Array.isArray(selectedYear.options) ? selectedYear.options : [];
    const normalizedCode = optionCode.trim().toUpperCase();
    let updated: OptionConfig[];
    if (editingOption) {
      updated = current.map(o =>
        (o.id === editingOption.id || o.code === editingOption.code)
          ? { ...o, id: o.id || `opt_${Date.now()}`, code: normalizedCode, nom: optionNom.trim(), cycleCode: optionCycleCode }
          : o
      );
    } else {
      if (current.some(o => o.code?.toUpperCase() === normalizedCode)) {
        notify('info', `L'option ${normalizedCode} existe déjà dans cette année.`);
        return;
      }
      updated = [
        ...current,
        { id: `opt_${Date.now()}`, code: normalizedCode, nom: optionNom.trim(), cycleCode: optionCycleCode },
      ];
    }
    await LocalDatabaseService.updateSchoolYear(selectedYear.id, { options: updated });
    await loadYearsFromDb();
    resetOptionForm();
    notify('success', editingOption ? 'Option mise à jour.' : 'Option ajoutée à l’année scolaire.');
  };

  const handleQuickAddCatalogOption = async (code: string, nom: string) => {
    if (!selectedYear) return;
    const current = Array.isArray(selectedYear.options) ? selectedYear.options : [];
    if (current.some(o => o.code === code)) {
      notify('info', `L'option « ${nom} » est déjà enregistrée.`);
      return;
    }
    const updated: OptionConfig[] = [
      ...current,
      { id: `opt_${Date.now()}_${code}`, code, nom, cycleCode: 'HUMANITES' },
    ];
    await LocalDatabaseService.updateSchoolYear(selectedYear.id, { options: updated });
    await loadYearsFromDb();
    notify('success', `Option « ${nom} » ajoutée.`);
  };

  const handleDeleteOption = async (opt: OptionConfig) => {
    if (!selectedYear) return;
    const updated = (Array.isArray(selectedYear.options) ? selectedYear.options : []).filter(
      o => o.id !== opt.id && o.code !== opt.code
    );
    await LocalDatabaseService.updateSchoolYear(selectedYear.id, { options: updated });
    await loadYearsFromDb();
    notify('info', `Option « ${opt.nom} » retirée.`);
  };

  // ── Actions Salles ──────────────────────────────────────────────────────────
  const handleSaveRoom = async (roomData: Partial<SalleConfig>) => {
    if (!selectedYear) return;
    const base = roomData as SalleConfig;
    if (editingRoom) {
      await LocalDatabaseService.updateSalle(editingRoom.id, { ...base, id: editingRoom.id });
      const updatedYearSalles = (selectedYear.salles || []).map(s =>
        s.id === editingRoom.id ? { ...s, ...base, id: editingRoom.id } : s
      );
      await LocalDatabaseService.updateSchoolYear(selectedYear.id, { salles: updatedYearSalles });
    } else {
      const newRoom: SalleConfig = {
        ...base,
        id: `room_${Date.now()}`,
        codeSalle: base.codeSalle || `SAL-${displaySalles.length + 1}`,
        nomSalle: base.nomSalle || 'Nouvelle Salle',
        capacite: base.capacite || 45,
        cycleCode: base.cycleCode || 'HUMANITES',
      };
      await LocalDatabaseService.addSalle(newRoom);
      await LocalDatabaseService.updateSchoolYear(selectedYear.id, {
        salles: [...(selectedYear.salles || []), newRoom],
      });
    }
    await loadYearsFromDb();
    await loadSelectedYearDetails(selectedYear);
    setShowRoomModal(false);
    setEditingRoom(null);
    notify('success', editingRoom ? 'Salle mise à jour.' : 'Nouvelle salle physique ajoutée.');
  };

  const handleDeleteRoom = async (roomId: string) => {
    if (!selectedYear) return;
    await LocalDatabaseService.deleteSalle(roomId);
    const updatedYearSalles = (selectedYear.salles || []).filter(s => s.id !== roomId);
    await LocalDatabaseService.updateSchoolYear(selectedYear.id, { salles: updatedYearSalles });
    await loadYearsFromDb();
    await loadSelectedYearDetails(selectedYear);
    notify('info', 'Salle physique supprimée.');
  };

  // ── Actions Calendrier (Semestres & Périodes) ───────────────────────────────
  const handleCycleSemestreStatus = async (semId: string) => {
    if (!selectedYear) return;
    const order = ['A_VENIR', 'EN_COURS', 'CLOTURE'];
    const nextSemestres = (selectedYear.semestres || []).map(s => {
      if (s.id !== semId) return s;
      const next = order[(order.indexOf(s.statut) + 1) % order.length];
      return { ...s, statut: next };
    });
    await LocalDatabaseService.updateSchoolYear(selectedYear.id, { semestres: nextSemestres });
    await loadYearsFromDb();
  };

  const handleAddPeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedYear || !newPeriodNom.trim() || !newPeriodDebut || !newPeriodFin) return;
    const nextPeriodes = [
      ...(Array.isArray(selectedYear.periodes) ? selectedYear.periodes : []),
      {
        id: `per_${Date.now()}`,
        nom: newPeriodNom.trim(),
        debut: newPeriodDebut,
        fin: newPeriodFin,
        type: newPeriodType,
      },
    ];
    await LocalDatabaseService.updateSchoolYear(selectedYear.id, { periodes: nextPeriodes });
    setNewPeriodNom('');
    setNewPeriodDebut('');
    setNewPeriodFin('');
    setPeriodFormOpen(false);
    await loadYearsFromDb();
    notify('success', 'Période ajoutée au calendrier officiel.');
  };

  const handleDeletePeriod = async (perId: string) => {
    if (!selectedYear) return;
    const nextPeriodes = (selectedYear.periodes || []).filter(p => p.id !== perId);
    await LocalDatabaseService.updateSchoolYear(selectedYear.id, { periodes: nextPeriodes });
    await loadYearsFromDb();
  };

  // ── Migration directe vers une année cible existante ────────────────────────
  const handleRunDirectMigration = async () => {
    if (!selectedYear || !migrationTargetYearId) return;
    const targetYear = years.find(y => y.id === migrationTargetYearId);
    if (!targetYear) return;

    setMigratingBusy(true);
    try {
      const updates: Partial<AnneeScolaireConfig> = {};

      if (migCycles) {
        const existingCodes = new Set((targetYear.cycles || []).map(c => c.code));
        const toAdd = selectedYearCycles
          .filter(c => !existingCodes.has(c.code))
          .map((c, i) => ({ ...c, id: `cyc_mig_${Date.now()}_${i}` }));
        updates.cycles = [...(targetYear.cycles || []), ...toAdd];
      }

      if (migOptions) {
        const existingOptCodes = new Set((targetYear.options || []).map(o => o.code));
        const toAdd = displayOptions
          .filter(o => !existingOptCodes.has(o.code))
          .map((o, i) => ({ ...o, id: `opt_mig_${Date.now()}_${i}` }));
        updates.options = [...(targetYear.options || []), ...toAdd];
      }

      if (migSalles) {
        const existingSalleCodes = new Set((targetYear.salles || []).map(s => s.codeSalle));
        const toAdd = displaySalles.filter(s => !existingSalleCodes.has(s.codeSalle));
        updates.salles = [...(targetYear.salles || []), ...toAdd];
      }

      if (migFees) {
        updates.fraisInscription = selectedYear.fraisInscription;
        updates.fraisConnexion = selectedYear.fraisConnexion;
        updates.fraisReinscription = selectedYear.fraisReinscription;
        updates.fraisCarte = selectedYear.fraisCarte;
        if (Array.isArray(selectedYear.fraisAnnexes) && selectedYear.fraisAnnexes.length > 0) {
          updates.fraisAnnexes = selectedYear.fraisAnnexes.map((fa, i) => ({
            ...fa,
            id: `fa_mig_${Date.now()}_${i}`,
          }));
        }
      }

      if (Object.keys(updates).length > 0) {
        await LocalDatabaseService.updateSchoolYear(targetYear.id, updates);
      }

      let classesCopied = 0;
      if (migClasses) {
        const targetClasses = await LocalDatabaseService.getClasses(targetYear.id).catch(() => []);
        const existingNames = new Set((targetClasses || []).map(c => (c.nom || '').toLowerCase().trim()));
        for (let i = 0; i < yearClasses.length; i++) {
          const cls = yearClasses[i];
          if (!existingNames.has((cls.nom || '').toLowerCase().trim())) {
            await LocalDatabaseService.addClass({
              ...cls,
              id: `cls_mig_${Date.now()}_${i}`,
              schoolYearId: targetYear.id,
            });
            classesCopied++;
          }
        }
      }

      let feesCopied = 0;
      if (migFees) {
        const [srcFees, dstFees] = await Promise.all([
          LocalDatabaseService.getFeeTypes(selectedYear.id).catch(() => []),
          LocalDatabaseService.getFeeTypes(targetYear.id).catch(() => []),
        ]);
        const dstNames = new Set((dstFees || []).map(f => (f.nom || '').toLowerCase().trim()));
        for (let i = 0; i < (srcFees || []).length; i++) {
          const ft = srcFees[i];
          if (!dstNames.has((ft.nom || '').toLowerCase().trim())) {
            await LocalDatabaseService.addFeeType({
              ...ft,
              id: `ft_mig_${Date.now()}_${i}`,
              schoolYearId: targetYear.id,
            });
            feesCopied++;
          }
        }
      }

      let studentsMigrated = 0;
      if (migStudents) {
        for (const el of yearStudents) {
          if (el?.id && el.statut !== 'TRANSFERE' && el.statut !== 'FINALISTE') {
            await LocalDatabaseService.updateEleve(el.id, {
              schoolYearId: targetYear.id,
            });
            studentsMigrated++;
          }
        }
      }

      try {
        const curUser = LocalDatabaseService.getCurrentUser();
        await LocalDatabaseService.addAuditEntry({
          userId: curUser?.id,
          userNom: curUser?.nom || 'Direction',
          userRole: curUser?.role,
          action: 'MODIFICATION',
          module: 'ACADEMIQUE',
          entite: 'Migration Année Scolaire',
          entiteId: targetYear.id,
          details: {
            source: selectedYear.nom,
            cible: targetYear.nom,
            classesCopied,
            feesCopied,
            studentsMigrated,
          },
        });
      } catch {
        // non bloquant
      }

      await loadYearsFromDb();
      notify(
        'success',
        `Migration vers ${targetYear.nom} terminée : ${classesCopied} classe(s), ${feesCopied} type(s) de frais${migStudents ? `, ${studentsMigrated} élève(s)` : ''}.`
      );
    } catch (err: any) {
      notify('error', err?.message || 'Erreur lors de la migration.');
    } finally {
      setMigratingBusy(false);
    }
  };

  const filteredCatalogOptions = useMemo(() => {
    const q = optionCatalogSearch.trim().toLowerCase();
    const existingCodes = new Set(displayOptions.map(o => o.code));
    return OPTIONS_EPST.filter(o => {
      if (existingCodes.has(o.code)) return false;
      if (!q) return true;
      return o.nom.toLowerCase().includes(q) || o.code.toLowerCase().includes(q) || o.filiere.toLowerCase().includes(q);
    }).slice(0, 12);
  }, [optionCatalogSearch, displayOptions]);

  const statusBadge = (statut: AnneeScolaireConfig['statut']) => {
    if (statut === 'EN_COURS') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 rounded-full">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> En cours
        </span>
      );
    }
    if (statut === 'CLOTUREE') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-500/30 rounded-full">
          <Lock className="w-2.5 h-2.5" /> Clôturée
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 rounded-full">
        <Clock className="w-2.5 h-2.5" /> Planifiée
      </span>
    );
  };

  return (
    <div className="space-y-5 animate-fade-in pb-10">
      {/* ── EN-TÊTE PRINCIPAL ── */}
      <div
        className="p-5 md3-card flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        style={{ borderColor: 'var(--border-strong, var(--border))' }}
      >
        <div className="flex items-center gap-3.5">
          <div
            className="w-11 h-11 flex items-center justify-center border shrink-0"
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
            <h1 className="text-lg font-black tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Années Scolaires, Cycles & Clôture EPST
            </h1>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Créez et migrez vos années scolaires, ajoutez des cycles préexistants, pilotez le calendrier et générez vos PV officiels.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => loadYearsFromDb()}
            className="btn-secondary"
            title="Actualiser depuis SQLite"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>

          {selectedYear && (
            <>
              <button
                type="button"
                onClick={() => setShowReinscriptionModal(true)}
                className="btn-secondary"
                title="Réinscrire les élèves avec vérification pédagogique et dettes"
              >
                <GraduationCap className="w-3.5 h-3.5" style={{ color: 'var(--brand-600, #4f46e5)' }} />
                <span>Réinscription Élèves</span>
              </button>
              <button
                type="button"
                onClick={() => setPvModalType('PV_CLOTURE')}
                className="btn-secondary"
              >
                <FileText className="w-3.5 h-3.5" style={{ color: 'var(--brand-600, #4f46e5)' }} />
                <span>PV de Clôture</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setEditingYear(null);
              setModalDefaultSourceId(selectedYear?.id);
              setShowCreateModal(true);
            }}
            className="btn-primary"
          >
            <Plus className="w-4 h-4" />
            <span>Nouvelle Année Scolaire</span>
          </button>
        </div>
      </div>

      {/* ── NOTIFICATION FEEDBACK ── */}
      {feedback && (
        <div
          className={`p-3.5 border text-xs font-bold flex items-center justify-between gap-3 animate-fade-in ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : feedback.type === 'error'
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
              : 'bg-sky-500/10 border-sky-500/30 text-sky-700 dark:text-sky-300'
          }`}
          style={{ borderRadius: 'var(--radius-md, 8px)' }}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'error' ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="text-[11px] underline opacity-80 hover:opacity-100">
            Fermer
          </button>
        </div>
      )}

      {/* ── SÉLECTEUR DES ANNÉES SCOLAIRES (GRILLE OU LISTE + CLIC DROIT) ── */}
      <div className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2 px-0.5">
          <div className="flex items-center gap-2.5">
            <span className="text-[11px] font-black uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
              Répertoire des Années Scolaires
            </span>
            <span
              className="text-[10.5px] font-black px-2 py-0.5 rounded-full"
              style={{
                background: 'color-mix(in srgb, var(--brand-600, #4f46e5) 12%, transparent)',
                color: 'var(--brand-600, #4f46e5)',
              }}
            >
              {years.length}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[11px] hidden sm:inline" style={{ color: 'var(--text-muted)' }}>
              Clic droit pour actions rapides
            </span>
            <div className="md3-segmented-btn">
              <button
                type="button"
                onClick={() => setYearsViewMode('grid')}
                className={yearsViewMode === 'grid' ? 'active' : ''}
                title="Affichage en cartes"
              >
                <span className="inline-flex items-center gap-1.5">
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Cartes</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => setYearsViewMode('list')}
                className={yearsViewMode === 'list' ? 'active' : ''}
                title="Affichage en liste"
              >
                <span className="inline-flex items-center gap-1.5">
                  <List className="w-3.5 h-3.5" />
                  <span>Liste</span>
                </span>
              </button>
            </div>
          </div>
        </div>

        {yearsViewMode === 'grid' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {years.map(yr => {
              const isSelected = yr.id === selectedYear?.id;
              const cycCount = Array.isArray(yr.cycles) ? yr.cycles.length : 0;
              const optCount = Array.isArray(yr.options) ? yr.options.length : 0;
              const statusAccent =
                yr.statut === 'EN_COURS' ? '#10b981' : yr.statut === 'PLANIFIEE' ? '#f59e0b' : '#64748b';
              return (
                <div
                  key={yr.id}
                  onClick={() => setSelectedYearId(yr.id)}
                  onContextMenu={e => {
                    setSelectedYearId(yr.id);
                    openContextMenu(
                      e,
                      [
                        ...(yr.statut !== 'EN_COURS'
                          ? [{ id: 'activate', label: 'Définir comme année active', icon: CheckCircle2, accent: true, onClick: () => handleActivateYear(yr) }]
                          : []),
                        { id: 'edit', label: "Modifier l'année scolaire", icon: Edit3, onClick: () => { setEditingYear(yr); setShowCreateModal(true); } },
                        {
                          id: 'migrate-new',
                          label: 'Créer une nouvelle année depuis celle-ci',
                          icon: ArrowRightLeft,
                          onClick: () => {
                            setEditingYear(null);
                            setModalDefaultSourceId(yr.id);
                            setShowCreateModal(true);
                          },
                        },
                        { id: 'pv', label: 'Générer le PV de Clôture', icon: FileText, onClick: () => { setSelectedYearId(yr.id); setPvModalType('PV_CLOTURE'); } },
                        { id: 'div', divider: true },
                        {
                          id: 'close-toggle',
                          label: yr.statut === 'CLOTUREE' ? "Réouvrir l'année" : "Clôturer l'année",
                          icon: yr.statut === 'CLOTUREE' ? Unlock : Lock,
                          onClick: () => handleToggleCloseYear(yr, true),
                        },
                        { id: 'delete', label: "Supprimer l'année", icon: Trash2, danger: true, onClick: () => setDeleteConfirmYear(yr) },
                      ],
                      `Année ${yr.nom}`
                    );
                  }}
                  className="p-4 md3-card cursor-pointer transition-all flex flex-col justify-between gap-3 relative overflow-hidden"
                  style={{
                    borderColor: isSelected ? 'var(--brand-600, #4f46e5)' : 'var(--border-strong, var(--border))',
                    borderLeftWidth: '4px',
                    borderLeftColor: isSelected ? 'var(--brand-600, #4f46e5)' : statusAccent,
                    background: isSelected
                      ? 'color-mix(in srgb, var(--brand-600, #4f46e5) 5%, var(--bg-surface))'
                      : 'var(--bg-surface)',
                    boxShadow: isSelected
                      ? '0 4px 14px -4px color-mix(in srgb, var(--brand-600, #4f46e5) 28%, transparent)'
                      : undefined,
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-black tracking-tight" style={{ color: 'var(--text-primary)' }}>
                          {yr.nom}
                        </h3>
                        {statusBadge(yr.statut)}
                      </div>
                      <p className="text-[11px] font-mono mt-1" style={{ color: 'var(--text-muted)' }}>
                        {yr.debut} → {yr.fin}
                      </p>
                    </div>

                    <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => { setEditingYear(yr); setShowCreateModal(true); }}
                        className="btn-secondary !p-1.5"
                        title="Modifier"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingYear(null);
                          setModalDefaultSourceId(yr.id);
                          setShowCreateModal(true);
                        }}
                        className="btn-secondary !p-1.5"
                        title="Migrer vers une nouvelle année"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5 text-emerald-600" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmYear(yr)}
                        className="btn-secondary !p-1.5 text-rose-500"
                        title="Supprimer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2.5 border-t text-[11px]" style={{ borderColor: 'var(--border)' }}>
                    <div className="flex items-center gap-2.5 font-semibold" style={{ color: 'var(--text-muted)' }}>
                      <span>{cycCount} cycle(s)</span>
                      <span>·</span>
                      <span>{optCount} option(s)</span>
                    </div>
                    <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                      {yr.statut !== 'EN_COURS' && (
                        <button
                          type="button"
                          onClick={() => handleActivateYear(yr)}
                          className="text-[10.5px] font-black text-emerald-600 hover:underline cursor-pointer"
                        >
                          Activer
                        </button>
                      )}
                      {yr.statut === 'EN_COURS' && (
                        <button
                          type="button"
                          onClick={() => handleToggleCloseYear(yr, true)}
                          className="text-[10.5px] font-black text-amber-600 hover:underline cursor-pointer"
                        >
                          Clôturer
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div
            className="md3-card overflow-hidden"
            style={{ borderColor: 'var(--border-strong, var(--border))' }}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr
                    className="border-b text-[10.5px] font-black uppercase tracking-wider"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                  >
                    <th className="py-2.5 px-4">Année Scolaire</th>
                    <th className="py-2.5 px-4">Période Officielle</th>
                    <th className="py-2.5 px-4">Statut</th>
                    <th className="py-2.5 px-4 text-center">Cycles</th>
                    <th className="py-2.5 px-4 text-center">Options</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {years.map(yr => {
                    const isSelected = yr.id === selectedYear?.id;
                    return (
                      <tr
                        key={yr.id}
                        onClick={() => setSelectedYearId(yr.id)}
                        onContextMenu={e => {
                          setSelectedYearId(yr.id);
                          openContextMenu(
                            e,
                            [
                              ...(yr.statut !== 'EN_COURS'
                                ? [{ id: 'activate', label: 'Définir comme année active', icon: CheckCircle2, accent: true, onClick: () => handleActivateYear(yr) }]
                                : []),
                              { id: 'edit', label: "Modifier l'année scolaire", icon: Edit3, onClick: () => { setEditingYear(yr); setShowCreateModal(true); } },
                              {
                                id: 'migrate-new',
                                label: 'Créer une nouvelle année depuis celle-ci',
                                icon: ArrowRightLeft,
                                onClick: () => { setEditingYear(null); setModalDefaultSourceId(yr.id); setShowCreateModal(true); },
                              },
                              { id: 'pv', label: 'Générer le PV de Clôture', icon: FileText, onClick: () => { setSelectedYearId(yr.id); setPvModalType('PV_CLOTURE'); } },
                              { id: 'div', divider: true },
                              { id: 'delete', label: "Supprimer l'année", icon: Trash2, danger: true, onClick: () => setDeleteConfirmYear(yr) },
                            ],
                            `Année ${yr.nom}`
                          );
                        }}
                        className="cursor-pointer transition-colors hover:bg-slate-500/5"
                        style={{
                          background: isSelected
                            ? 'color-mix(in srgb, var(--brand-600, #4f46e5) 8%, transparent)'
                            : undefined,
                        }}
                      >
                        <td className="py-2.5 px-4 font-black" style={{ color: isSelected ? 'var(--brand-600, #4f46e5)' : 'var(--text-primary)' }}>
                          {yr.nom}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {yr.debut} → {yr.fin}
                        </td>
                        <td className="py-2.5 px-4">{statusBadge(yr.statut)}</td>
                        <td className="py-2.5 px-4 text-center font-bold">{(yr.cycles || []).length}</td>
                        <td className="py-2.5 px-4 text-center font-bold">{(yr.options || []).length}</td>
                        <td className="py-2.5 px-4 text-right" onClick={e => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1.5">
                            {yr.statut !== 'EN_COURS' && (
                              <button type="button" onClick={() => handleActivateYear(yr)} className="btn-secondary !py-1 !px-2 text-[11px] text-emerald-600">
                                Activer
                              </button>
                            )}
                            <button type="button" onClick={() => { setEditingYear(yr); setShowCreateModal(true); }} className="btn-secondary !p-1.5" title="Modifier">
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => { setEditingYear(null); setModalDefaultSourceId(yr.id); setShowCreateModal(true); }}
                              className="btn-secondary !p-1.5"
                              title="Migrer vers une nouvelle année"
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5 text-emerald-600" />
                            </button>
                            <button type="button" onClick={() => setDeleteConfirmYear(yr)} className="btn-secondary !p-1.5 text-rose-500" title="Supprimer">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ── KPIs DE L'ANNÉE SÉLECTIONNÉE ── */}
      {selectedYear && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              label: `Effectifs (${selectedYear.nom})`,
              value: yearStudents.length.toLocaleString('fr-FR'),
              unit: 'élèves',
              sub: `${yearClasses.length} classe(s) configurée(s)`,
              color: 'var(--brand-600, #4f46e5)',
              icon: Users,
            },
            {
              label: 'Cycles & Options EPST',
              value: String(selectedYearCycles.length),
              unit: 'cycles',
              sub: `${displayOptions.length} option(s) & filière(s)`,
              color: '#10b981',
              icon: Layers,
            },
            {
              label: "Capacité d'Accueil",
              value: totalRoomCapacity.toLocaleString('fr-FR'),
              unit: 'places',
              sub: `${displaySalles.length} salle(s) physique(s)`,
              color: '#0284c7',
              icon: Building2,
            },
            {
              label: 'Recouvrement Financier',
              value: `${financialSummary.tauxRecouvrement.toFixed(1)} %`,
              unit: '',
              sub: `${financialSummary.totalEncaisse.toLocaleString('fr-FR')} / ${financialSummary.totalFacture.toLocaleString('fr-FR')} ${financialSummary.currency}`,
              color: '#d97706',
              icon: School,
            },
          ].map(kpi => {
            const KpiIcon = kpi.icon;
            return (
              <div
                key={kpi.label}
                className="p-4 md3-card flex items-start justify-between gap-2"
                style={{ borderColor: 'var(--border-strong, var(--border))' }}
              >
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-wider truncate" style={{ color: 'var(--text-muted)' }}>
                    {kpi.label}
                  </p>
                  <p className="text-xl font-black mt-1" style={{ color: kpi.color }}>
                    {kpi.value}{' '}
                    {kpi.unit && (
                      <span className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                        {kpi.unit}
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                    {kpi.sub}
                  </p>
                </div>
                <div
                  className="w-9 h-9 flex items-center justify-center shrink-0 border"
                  style={{
                    borderRadius: 'var(--radius-md, 8px)',
                    background: `color-mix(in srgb, ${kpi.color} 11%, transparent)`,
                    borderColor: `color-mix(in srgb, ${kpi.color} 24%, transparent)`,
                    color: kpi.color,
                  }}
                >
                  <KpiIcon className="w-4 h-4" />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── ESPACE DE PILOTAGE DE L'ANNÉE SÉLECTIONNÉE (BARRE DE SOUS-ONGLETS PRO) ── */}
      {selectedYear && (
        <div className="space-y-4">
          <div
            className="md3-card overflow-hidden"
            style={{ borderColor: 'var(--border-strong, var(--border))' }}
          >
            <div
              className="px-4 py-2.5 border-b flex items-center justify-between flex-wrap gap-2"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
            >
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                  Pilotage — Année {selectedYear.nom}
                </span>
                {statusBadge(selectedYear.statut)}
              </div>
              <span className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
                {selectedYear.debut} → {selectedYear.fin}
              </span>
            </div>

            <div className="flex items-center overflow-x-auto" style={{ background: 'var(--bg-surface)' }}>
              {[
                { id: 'cycles_options' as const, label: 'Cycles & Options', count: selectedYearCycles.length, icon: Layers },
                { id: 'salles' as const, label: 'Salles Physiques', count: displaySalles.length, icon: Building2 },
                { id: 'calendrier' as const, label: 'Calendrier & Périodes', count: (selectedYear.periodes || []).length, icon: Clock },
                { id: 'cloture_migration' as const, label: 'Clôture & Migration', icon: ArrowRightLeft },
                { id: 'documents_pv' as const, label: 'Documents & PV', count: 4, icon: FileText },
              ].map(t => {
                const Icon = t.icon;
                const isActive = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    data-no-radius="true"
                    onClick={() => setActiveTab(t.id)}
                    className="flex items-center gap-2 px-4 py-3 text-xs font-bold whitespace-nowrap transition-all cursor-pointer border-b-[2.5px] shrink-0"
                    style={{
                      borderBottomColor: isActive ? 'var(--brand-600, #4f46e5)' : 'transparent',
                      color: isActive ? 'var(--brand-600, #4f46e5)' : 'var(--text-secondary)',
                      background: isActive
                        ? 'color-mix(in srgb, var(--brand-600, #4f46e5) 7%, transparent)'
                        : 'transparent',
                    }}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.label}</span>
                    {typeof t.count === 'number' && (
                      <span
                        className="text-[10px] font-black px-1.5 py-0.5 rounded-full"
                        style={{
                          background: isActive
                            ? 'color-mix(in srgb, var(--brand-600, #4f46e5) 16%, transparent)'
                            : 'var(--bg-sunken)',
                          color: isActive ? 'var(--brand-600, #4f46e5)' : 'var(--text-muted)',
                        }}
                      >
                        {t.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ── ONGLET 1 : CYCLES & OPTIONS EPST ── */}
          {activeTab === 'cycles_options' && (
            <div className="space-y-4 animate-fade-in">
              {/* Cycles Scolaires */}
              <div className="p-5 md3-card space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                      Cycles Organisés ({selectedYearCycles.length})
                    </h3>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      Ajoutez des cycles à tout moment depuis le référentiel préexistant de la base de données.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCyclePicker(v => !v)}
                    className="btn-primary"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showCyclePicker ? 'Fermer le catalogue' : 'Ajouter un Cycle (Base de données)'}</span>
                  </button>
                </div>

                {/* Panneau sélecteur des cycles préexistants en BD */}
                {showCyclePicker && (
                  <div
                    className="p-4 border space-y-3 animate-fade-in"
                    style={{
                      background: 'var(--bg-sunken)',
                      borderColor: 'var(--border)',
                      borderRadius: 'var(--radius-md, 8px)',
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4" style={{ color: 'var(--brand-600, #4f46e5)' }} />
                      <span className="text-xs font-black" style={{ color: 'var(--text-primary)' }}>
                        Sélectionnez un cycle préexistant de la base de données à ajouter :
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {dbCyclesCatalog.map(item => {
                        const alreadyAdded = selectedYearCycles.some(c => c.code === item.code);
                        return (
                          <div
                            key={item.code}
                            className="p-3 border flex items-center justify-between gap-3"
                            style={{
                              background: 'var(--bg-surface)',
                              borderColor: alreadyAdded ? 'rgba(16,185,129,0.4)' : 'var(--border)',
                              borderRadius: 'var(--radius-md, 8px)',
                            }}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-black truncate" style={{ color: 'var(--text-primary)' }}>
                                  {item.nom}
                                </span>
                                <span className="text-[9.5px] font-mono px-1.5 py-0.5 bg-slate-500/10 rounded">
                                  {item.codeCite}
                                </span>
                              </div>
                              <p className="text-[10.5px] mt-0.5 line-clamp-1" style={{ color: 'var(--text-muted)' }}>
                                {item.description}
                              </p>
                            </div>
                            {alreadyAdded ? (
                              <span className="inline-flex items-center gap-1 text-[10.5px] font-black text-emerald-600 shrink-0">
                                <Check className="w-3.5 h-3.5" /> Actif
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleAddCycleFromDb(item.code, item.nom)}
                                className="btn-primary !py-1.5 !px-3 shrink-0"
                              >
                                <Plus className="w-3.5 h-3.5" /> Ajouter
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {selectedYearCycles.length === 0 ? (
                  <div className="p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    Aucun cycle activé pour cette année. Cliquez sur « Ajouter un Cycle (Base de données) » ci-dessus.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {selectedYearCycles.map((cyc, idx) => (
                      <div
                        key={cyc.id || cyc.code || idx}
                        className="p-3.5 border space-y-2.5 flex flex-col justify-between"
                        style={{
                          background: 'var(--bg-sunken)',
                          borderColor: cyc.actif !== false ? 'var(--border)' : 'rgba(148,163,184,0.35)',
                          opacity: cyc.actif !== false ? 1 : 0.65,
                          borderRadius: 'var(--radius-md, 8px)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="text-[10px] font-black px-2 py-0.5 border rounded"
                            style={{
                              background: 'color-mix(in srgb, var(--brand-600, #4f46e5) 11%, transparent)',
                              color: 'var(--brand-600, #4f46e5)',
                              borderColor: 'color-mix(in srgb, var(--brand-600, #4f46e5) 24%, transparent)',
                            }}
                          >
                            {cyc.code}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCycleId(cyc.id);
                                setEditingCycleNom(cyc.nom);
                              }}
                              className="p-1 hover:bg-slate-500/15 rounded"
                              title="Renommer"
                            >
                              <Edit3 className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveCycle(cyc.id)}
                              className="p-1 text-rose-500 hover:bg-rose-500/15 rounded"
                              title="Retirer ce cycle"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {editingCycleId === cyc.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editingCycleNom}
                              onChange={e => setEditingCycleNom(e.target.value)}
                              className="input !py-1 !px-2 text-xs flex-1"
                              autoFocus
                            />
                            <button type="button" onClick={() => handleSaveCycleRename(cyc.id)} className="btn-primary !py-1 !px-2">
                              OK
                            </button>
                          </div>
                        ) : (
                          <p className="text-xs font-black" style={{ color: 'var(--text-primary)' }}>
                            {cyc.nom}
                          </p>
                        )}

                        <div className="flex items-center justify-between pt-2 border-t text-[10.5px]" style={{ borderColor: 'var(--border)' }}>
                          <span style={{ color: 'var(--text-muted)' }}>
                            {cyc.actif !== false ? 'Ouvert' : 'Suspendu'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleCycleActive(cyc)}
                            className="font-bold text-indigo-600 hover:underline cursor-pointer"
                          >
                            {cyc.actif !== false ? 'Suspendre' : 'Réactiver'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Options & Filières EPST */}
              <div className="p-5 md3-card space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                      Options & Filières Organisées ({displayOptions.length})
                    </h3>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      Sélectionnez depuis le référentiel national EPST ou ajoutez une filière spécifique.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddOptionWizard(true)}
                    className="btn-primary"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Ajouter une Option (Guidé)</span>
                  </button>
                </div>

                {optionFormOpen && (
                  <div
                    className="p-4 border space-y-4 animate-fade-in"
                    style={{
                      background: 'var(--bg-sunken)',
                      borderColor: 'var(--border)',
                      borderRadius: 'var(--radius-md, 8px)',
                    }}
                  >
                    {!editingOption && (
                      <div className="space-y-2">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                          <input
                            type="text"
                            value={optionCatalogSearch}
                            onChange={e => setOptionCatalogSearch(e.target.value)}
                            placeholder="Ajout rapide depuis le catalogue officiel EPST (ex : Biologie, Comptabilité, Électricité...)"
                            className="input w-full"
                            style={{ paddingLeft: '34px' }}
                          />
                        </div>
                        {filteredCatalogOptions.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {filteredCatalogOptions.map(cat => (
                              <button
                                key={cat.code}
                                type="button"
                                onClick={() => handleQuickAddCatalogOption(cat.code, cat.nom)}
                                className="btn-secondary !py-1 !px-2.5 !text-[11px]"
                              >
                                <Plus className="w-3 h-3 text-emerald-600" />
                                <span>{cat.nom}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <form onSubmit={handleSaveOption} className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                      <p className="text-[11px] font-black uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                        {editingOption ? "Modifier l'option" : 'Ou créer une option personnalisée'}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>Code *</label>
                          <input
                            type="text"
                            value={optionCode}
                            onChange={e => setOptionCode(e.target.value)}
                            placeholder="ex : MATH_PHY"
                            className="input w-full uppercase font-mono"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>Intitulé *</label>
                          <input
                            type="text"
                            value={optionNom}
                            onChange={e => setOptionNom(e.target.value)}
                            placeholder="ex : Mathématiques-Physique"
                            className="input w-full"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>Cycle</label>
                          <CustomSelect
                            variant="boxed"
                            size="sm"
                            options={[
                              { value: 'MATERNELLE', label: 'Maternelle' },
                              { value: 'PRIMAIRE', label: 'Primaire' },
                              { value: 'SECONDAIRE_CTEB', label: 'Secondaire CTEB' },
                              { value: 'HUMANITES', label: 'Humanités' },
                            ]}
                            value={optionCycleCode}
                            onChange={v => setOptionCycleCode(v as OptionConfig['cycleCode'])}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button type="submit" className="btn-primary">
                          {editingOption ? 'Mettre à jour' : 'Enregistrer'}
                        </button>
                        <button type="button" onClick={resetOptionForm} className="btn-secondary">
                          Annuler
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                <div className="overflow-x-auto border" style={{ borderColor: 'var(--border)', borderRadius: 'var(--radius-md, 8px)' }}>
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b text-[10.5px] font-black uppercase tracking-wider" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                        <th className="py-2.5 px-3.5">Option / Filière</th>
                        <th className="py-2.5 px-3.5">Code</th>
                        <th className="py-2.5 px-3.5">Cycle</th>
                        <th className="py-2.5 px-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                      {displayOptions.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                            Aucune option enregistrée pour cette année scolaire.
                          </td>
                        </tr>
                      ) : (
                        displayOptions.map((opt, idx) => (
                          <tr key={opt?.id || opt?.code || idx} className="hover:bg-slate-500/5 transition-colors">
                            <td className="py-2.5 px-3.5 font-bold" style={{ color: 'var(--text-primary)' }}>
                              {opt?.nom || opt?.code || '—'}
                            </td>
                            <td className="py-2.5 px-3.5 font-mono font-bold" style={{ color: 'var(--brand-600, #4f46e5)' }}>
                              {opt?.code || '—'}
                            </td>
                            <td className="py-2.5 px-3.5">
                              <span className="text-[10px] font-bold px-2 py-0.5 bg-slate-500/10 rounded">
                                {opt?.cycleCode || 'HUMANITES'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3.5 text-right">
                              {String(opt?.id || '').startsWith('opt_') ? (
                                <div className="inline-flex items-center gap-1">
                                  <button type="button" onClick={() => openOptionForm(opt)} className="p-1 hover:bg-slate-500/15 rounded" title="Modifier">
                                    <Edit3 className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
                                  </button>
                                  <button type="button" onClick={() => handleDeleteOption(opt)} className="p-1 text-rose-500 hover:bg-rose-500/15 rounded" title="Supprimer">
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[10.5px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                                  Liée aux classes
                                </span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── ONGLET 2 : SALLES PHYSIQUES ── */}
          {activeTab === 'salles' && (
            <div className="p-5 md3-card space-y-4 animate-fade-in">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                    Salles Physiques d'Études ({filteredSalles.length} / {displaySalles.length})
                  </h3>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    Capacité totale enregistrée : <strong>{totalRoomCapacity} places</strong>.
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="md3-segmented-btn">
                    <button
                      type="button"
                      onClick={() => setRoomsViewMode('grid')}
                      className={roomsViewMode === 'grid' ? 'active' : ''}
                      title="Vue Cartes"
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRoomsViewMode('list')}
                      className={roomsViewMode === 'list' ? 'active' : ''}
                      title="Vue Liste"
                    >
                      <List className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="w-44">
                    <CustomSelect
                      variant="boxed"
                      size="sm"
                      options={[
                        { value: 'ALL', label: 'Tous les cycles' },
                        { value: 'MATERNELLE', label: 'Maternelle' },
                        { value: 'PRIMAIRE', label: 'Primaire' },
                        { value: 'SECONDAIRE_CTEB', label: 'Secondaire CTEB' },
                        { value: 'HUMANITES', label: 'Humanités' },
                      ]}
                      value={roomCycleFilter}
                      onChange={setRoomCycleFilter}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => { setEditingRoom(null); setShowRoomModal(true); }}
                    className="btn-primary"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nouvelle Salle</span>
                  </button>
                </div>
              </div>

              {paginatedSalles.length === 0 ? (
                <div className="p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  Aucune salle physique enregistrée pour ce filtre.
                </div>
              ) : roomsViewMode === 'grid' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {paginatedSalles.map((sal, idx) => (
                    <div
                      key={sal.id || sal.codeSalle || idx}
                      className="p-3.5 border space-y-2"
                      style={{
                        background: 'var(--bg-sunken)',
                        borderColor: 'var(--border-strong, var(--border))',
                        borderRadius: 'var(--radius-md, 8px)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-black" style={{ color: 'var(--brand-600, #4f46e5)' }}>
                          {sal.codeSalle}
                        </span>
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] font-bold px-2 py-0.5 bg-slate-500/10 rounded">
                            {sal.cycleCode}
                          </span>
                          <button
                            type="button"
                            onClick={() => { setEditingRoom(sal); setShowRoomModal(true); }}
                            className="p-1 hover:bg-slate-500/15 rounded"
                            title="Modifier"
                          >
                            <Edit3 className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRoom(sal.id)}
                            className="p-1 text-rose-500 hover:bg-rose-500/15 rounded"
                            title="Supprimer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs font-black" style={{ color: 'var(--text-primary)' }}>{sal.nomSalle}</p>
                      <div className="flex items-center justify-between text-[11px] pt-2 border-t" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                        <span>Capacité d'accueil</span>
                        <span className="font-black" style={{ color: 'var(--brand-600, #4f46e5)' }}>{sal.capacite} places</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="overflow-x-auto border" style={{ borderColor: 'var(--border)', borderRadius: 'var(--radius-md, 8px)' }}>
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b text-[10.5px] font-black uppercase tracking-wider" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                        <th className="py-2.5 px-3.5">Code</th>
                        <th className="py-2.5 px-3.5">Désignation</th>
                        <th className="py-2.5 px-3.5">Cycle</th>
                        <th className="py-2.5 px-3.5 text-right">Capacité</th>
                        <th className="py-2.5 px-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                      {paginatedSalles.map((sal, idx) => (
                        <tr key={sal.id || sal.codeSalle || idx} className="hover:bg-slate-500/5">
                          <td className="py-2.5 px-3.5 font-mono font-black" style={{ color: 'var(--brand-600, #4f46e5)' }}>{sal.codeSalle}</td>
                          <td className="py-2.5 px-3.5 font-bold" style={{ color: 'var(--text-primary)' }}>{sal.nomSalle}</td>
                          <td className="py-2.5 px-3.5">
                            <span className="text-[10px] font-bold px-2 py-0.5 bg-slate-500/10 rounded">{sal.cycleCode}</span>
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-black" style={{ color: 'var(--brand-600, #4f46e5)' }}>{sal.capacite} places</td>
                          <td className="py-2.5 px-3.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button type="button" onClick={() => { setEditingRoom(sal); setShowRoomModal(true); }} className="p-1 hover:bg-slate-500/15 rounded" title="Modifier">
                                <Edit3 className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
                              </button>
                              <button type="button" onClick={() => handleDeleteRoom(sal.id)} className="p-1 text-rose-500 hover:bg-rose-500/15 rounded" title="Supprimer">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {filteredSalles.length > sallesPagination.pageSize && (
                <Pagination
                  currentPage={sallesPagination.page}
                  totalPages={sallesPagination.totalPages}
                  total={sallesPagination.total}
                  pageSize={sallesPagination.pageSize}
                  start={sallesPagination.start}
                  end={sallesPagination.end}
                  onPageChange={sallesPagination.setPage}
                  onPageSizeChange={sallesPagination.setPageSize}
                />
              )}
            </div>
          )}

          {/* ── ONGLET 3 : CALENDRIER, SEMESTRES & PÉRIODES ── */}
          {activeTab === 'calendrier' && (
            <div className="space-y-4 animate-fade-in">
              <div className="p-5 md3-card space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                  Semestres de l'Année {selectedYear.nom}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(Array.isArray(selectedYear.semestres) ? selectedYear.semestres : []).map((sem, idx) => (
                    <div
                      key={sem.id || idx}
                      className="p-4 border flex items-center justify-between gap-3"
                      style={{
                        background: 'var(--bg-sunken)',
                        borderColor: 'var(--border)',
                        borderRadius: 'var(--radius-md, 8px)',
                      }}
                    >
                      <div>
                        <p className="text-xs font-black" style={{ color: 'var(--text-primary)' }}>{sem.nom}</p>
                        <p className="text-[11px] font-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          Clôture prévue : {sem.fin}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCycleSemestreStatus(sem.id)}
                        className="btn-secondary !py-1.5 !px-3"
                        title="Cliquer pour changer le statut"
                      >
                        <span className="text-[11px] font-black">{sem.statut}</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-5 md3-card space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                      Périodes d'Évaluation & Sessions d'Examens ({(selectedYear.periodes || []).length})
                    </h3>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      Calendrier pédagogique officiel utilisé pour les bulletins et les examens.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPeriodFormOpen(v => !v)}
                    className="btn-primary"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Ajouter une Période / Session</span>
                  </button>
                </div>

                {periodFormOpen && (
                  <form
                    onSubmit={handleAddPeriod}
                    className="p-4 border space-y-3"
                    style={{
                      background: 'var(--bg-sunken)',
                      borderColor: 'var(--border)',
                      borderRadius: 'var(--radius-md, 8px)',
                    }}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>Intitulé *</label>
                        <input
                          type="text"
                          value={newPeriodNom}
                          onChange={e => setNewPeriodNom(e.target.value)}
                          placeholder="ex : Session de Rattrapage"
                          className="input w-full"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>Type</label>
                        <CustomSelect
                          variant="boxed"
                          size="sm"
                          options={[
                            { value: 'PERIOD', label: 'Période de cours' },
                            { value: 'EXAM', label: "Session d'examens" },
                          ]}
                          value={newPeriodType}
                          onChange={v => setNewPeriodType(v as 'PERIOD' | 'EXAM')}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>Début *</label>
                        <CustomDatePicker value={newPeriodDebut} onChange={setNewPeriodDebut} placeholder="Début" />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>Fin *</label>
                        <CustomDatePicker value={newPeriodFin} onChange={setNewPeriodFin} placeholder="Fin" />
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button type="submit" className="btn-primary">Enregistrer</button>
                      <button type="button" onClick={() => setPeriodFormOpen(false)} className="btn-secondary">Annuler</button>
                    </div>
                  </form>
                )}

                <div className="overflow-x-auto border" style={{ borderColor: 'var(--border)', borderRadius: 'var(--radius-md, 8px)' }}>
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b text-[10.5px] font-black uppercase tracking-wider" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                        <th className="py-2.5 px-3.5">Période / Session</th>
                        <th className="py-2.5 px-3.5">Type</th>
                        <th className="py-2.5 px-3.5">Début</th>
                        <th className="py-2.5 px-3.5">Fin</th>
                        <th className="py-2.5 px-3.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                      {(selectedYear.periodes || []).map((p, idx) => (
                        <tr key={p.id || idx} className="hover:bg-slate-500/5">
                          <td className="py-2.5 px-3.5 font-bold" style={{ color: 'var(--text-primary)' }}>{p.nom}</td>
                          <td className="py-2.5 px-3.5">
                            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                              p.type === 'EXAM'
                                ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                                : 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400'
                            }`}>
                              {p.type === 'EXAM' ? 'Examens' : 'Période'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3.5 font-mono">{p.debut}</td>
                          <td className="py-2.5 px-3.5 font-mono">{p.fin}</td>
                          <td className="py-2.5 px-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeletePeriod(p.id)}
                              className="p-1 text-rose-500 hover:bg-rose-500/15 rounded"
                              title="Supprimer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── ONGLET 4 : CLÔTURE & MIGRATION ── */}
          {activeTab === 'cloture_migration' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 animate-fade-in">
              {/* Carte 1 : Clôture Officielle de l'Année */}
              <div className="p-5 md3-card space-y-4 flex flex-col justify-between">
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <div
                      className="p-2.5 bg-amber-500/12 text-amber-600 dark:text-amber-400 border border-amber-500/25 shrink-0"
                      style={{ borderRadius: 'var(--radius-md, 8px)' }}
                    >
                      {selectedYear.statut === 'CLOTUREE' ? <Unlock className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                    </div>
                    <div>
                      <h3 className="text-sm font-black" style={{ color: 'var(--text-primary)' }}>
                        Clôture Officielle — Année {selectedYear.nom}
                      </h3>
                      <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        Verrouille les semestres, fige l'exercice en archives et génère le Procès-Verbal Officiel de Clôture.
                      </p>
                    </div>
                  </div>

                  {/* Checklist pré-clôture */}
                  <div className="space-y-2">
                    {[
                      { label: 'Effectifs enregistrés', value: `${yearStudents.length} élève(s)`, ok: yearStudents.length > 0 },
                      { label: 'Structure pédagogique', value: `${selectedYearCycles.length} cycle(s) · ${yearClasses.length} classe(s)`, ok: selectedYearCycles.length > 0 },
                      { label: 'Recouvrement financier', value: `${financialSummary.tauxRecouvrement.toFixed(1)} %`, ok: financialSummary.tauxRecouvrement >= 50 || financialSummary.totalFacture === 0 },
                      { label: 'Statut actuel', value: selectedYear.statut, ok: selectedYear.statut === 'CLOTUREE' },
                    ].map(row => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between px-3 py-2 border text-xs"
                        style={{
                          background: 'var(--bg-sunken)',
                          borderColor: 'var(--border)',
                          borderRadius: 'var(--radius-md, 8px)',
                        }}
                      >
                        <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>{row.label}</span>
                        <span className="font-black" style={{ color: row.ok ? '#10b981' : 'var(--text-primary)' }}>{row.value}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
                  <button
                    type="button"
                    onClick={() => handleToggleCloseYear(selectedYear, true)}
                    disabled={closingBusy}
                    className={selectedYear.statut === 'CLOTUREE' ? 'btn-secondary' : 'btn-primary'}
                  >
                    {selectedYear.statut === 'CLOTUREE' ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    <span>
                      {selectedYear.statut === 'CLOTUREE' ? "Réouvrir l'Année" : 'Clôturer & Générer le PV'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPvModalType('PV_CLOTURE')}
                    className="btn-secondary"
                  >
                    <FileText className="w-3.5 h-3.5" style={{ color: 'var(--brand-600, #4f46e5)' }} />
                    <span>Aperçu PV de Clôture</span>
                  </button>
                </div>
              </div>

              {/* Carte 2 : Migration de Configuration & Élèves */}
              <div className="p-5 md3-card space-y-4 flex flex-col justify-between">
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <div
                      className="p-2.5 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 shrink-0"
                      style={{ borderRadius: 'var(--radius-md, 8px)' }}
                    >
                      <ArrowRightLeft className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black" style={{ color: 'var(--text-primary)' }}>
                        Migrer la Configuration depuis {selectedYear.nom}
                      </h3>
                      <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        Transférez cycles, options, classes, salles, tarifs et élèves vers une année existante ou nouvelle.
                      </p>
                    </div>
                  </div>

                  {otherYears.length === 0 ? (
                    <div
                      className="p-4 border text-xs space-y-2.5"
                      style={{
                        background: 'var(--bg-sunken)',
                        borderColor: 'var(--border)',
                        borderRadius: 'var(--radius-md, 8px)',
                      }}
                    >
                      <p style={{ color: 'var(--text-secondary)' }}>
                        Aucune autre année scolaire n'existe encore comme destination. Créez la prochaine année scolaire dans la pop-up dédiée avec migration automatique.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingYear(null);
                          setModalDefaultSourceId(selectedYear.id);
                          setShowCreateModal(true);
                        }}
                        className="btn-success"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Créer & Migrer vers la nouvelle année</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-[10.5px] font-bold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>
                          Année scolaire de destination
                        </label>
                        <CustomSelect
                          variant="boxed"
                          size="sm"
                          options={otherYears.map(y => ({ value: y.id, label: `${y.nom} (${y.statut})` }))}
                          value={migrationTargetYearId}
                          onChange={setMigrationTargetYearId}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { key: 'c', label: `Cycles (${selectedYearCycles.length})`, checked: migCycles, set: setMigCycles },
                          { key: 'o', label: `Options (${displayOptions.length})`, checked: migOptions, set: setMigOptions },
                          { key: 'cl', label: `Classes (${yearClasses.length})`, checked: migClasses, set: setMigClasses },
                          { key: 's', label: `Salles (${displaySalles.length})`, checked: migSalles, set: setMigSalles },
                          { key: 'f', label: 'Grilles & types de frais', checked: migFees, set: setMigFees },
                          { key: 'e', label: `Reconduire élèves (${yearStudents.length})`, checked: migStudents, set: setMigStudents },
                        ].map(opt => (
                          <label
                            key={opt.key}
                            className="flex items-center gap-2 px-2.5 py-2 border text-xs font-semibold cursor-pointer"
                            style={{
                              background: opt.checked ? 'color-mix(in srgb, var(--brand-600, #4f46e5) 8%, transparent)' : 'var(--bg-sunken)',
                              borderColor: opt.checked ? 'var(--brand-600, #4f46e5)' : 'var(--border)',
                              borderRadius: 'var(--radius-md, 8px)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={opt.checked}
                              onChange={e => opt.set(e.target.checked)}
                              style={{ accentColor: 'var(--brand-600, #4f46e5)' }}
                            />
                            <span className="truncate">{opt.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {otherYears.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
                    <button
                      type="button"
                      onClick={handleRunDirectMigration}
                      disabled={migratingBusy || !migrationTargetYearId}
                      className="btn-success"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      <span>{migratingBusy ? 'Migration en cours...' : 'Lancer la Migration'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowReinscriptionModal(true)}
                      className="btn-primary"
                    >
                      <GraduationCap className="w-3.5 h-3.5" />
                      <span>Réinscription Intelligente</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingYear(null);
                        setModalDefaultSourceId(selectedYear.id);
                        setShowCreateModal(true);
                      }}
                      className="btn-secondary"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Ou créer une nouvelle année</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── ONGLET 5 : DOCUMENTS & PV OFFICIELS ── */}
          {activeTab === 'documents_pv' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 animate-fade-in">
              {[
                {
                  type: 'PV_CLOTURE' as SchoolYearPvType,
                  title: "Procès-Verbal Officiel de Clôture d'Année Scolaire",
                  code: `PV-CLOT-${selectedYear.nom}`,
                  desc: "Bilan complet de fin d'année : effectifs, cycles, options, classes, taux de recouvrement et signatures de direction.",
                  badge: 'Clôture',
                },
                {
                  type: 'PV_OUVERTURE' as SchoolYearPvType,
                  title: "Procès-Verbal d'Ouverture & Structuration EPST",
                  code: `PV-OUV-${selectedYear.nom}`,
                  desc: "Décision officielle d'ouverture de l'année scolaire arrêtant les cycles, options agréées et capacités d'accueil.",
                  badge: 'Ouverture',
                },
                {
                  type: 'CALENDRIER_EPST' as SchoolYearPvType,
                  title: 'Calendrier Officiel des Semestres & Périodes',
                  code: `CAL-EPST-${selectedYear.nom}`,
                  desc: 'Planning complet des deux semestres, quatre périodes de cours et sessions officielles d’examens.',
                  badge: 'Calendrier',
                },
                {
                  type: 'TABLEAU_SALLES' as SchoolYearPvType,
                  title: 'Tableau Récapitulatif des Locaux Physiques',
                  code: `LOC-EPST-${selectedYear.nom}`,
                  desc: 'Inventaire complet des salles d’études, affectation par cycle et capacité totale de l’établissement.',
                  badge: 'Infrastructure',
                },
              ].map(doc => (
                <div
                  key={doc.type}
                  className="p-4 md3-card flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="font-mono text-[10px] font-black px-2 py-0.5 border rounded"
                        style={{
                          background: 'color-mix(in srgb, var(--brand-600, #4f46e5) 11%, transparent)',
                          color: 'var(--brand-600, #4f46e5)',
                          borderColor: 'color-mix(in srgb, var(--brand-600, #4f46e5) 24%, transparent)',
                        }}
                      >
                        {doc.code}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                        {doc.badge}
                      </span>
                    </div>
                    <h4 className="text-xs font-black" style={{ color: 'var(--text-primary)' }}>{doc.title}</h4>
                    <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>{doc.desc}</p>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                    <button
                      type="button"
                      onClick={() => setPvModalType(doc.type)}
                      className="btn-primary flex-1 justify-center"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Aperçu, Imprimer & Export PDF</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── MODALE DE CONFIRMATION DE SUPPRESSION ── */}
      {deleteConfirmYear && (
        <div
          className="fixed inset-0 z-[10020] bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={e => { if (e.target === e.currentTarget) setDeleteConfirmYear(null); }}
        >
          <div
            className="w-full max-w-md p-5 border shadow-2xl space-y-4"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border)',
              borderRadius: 'var(--radius-lg, 12px)',
            }}
          >
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-rose-500/12 text-rose-600 rounded-lg shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black" style={{ color: 'var(--text-primary)' }}>
                  Supprimer l'année scolaire {deleteConfirmYear.nom} ?
                </h3>
                <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                  Cette action supprimera l'année scolaire ainsi que ses classes, inscriptions et factures rattachées. Cette opération est irréversible.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={() => setDeleteConfirmYear(null)} className="btn-secondary">
                Annuler
              </button>
              <button type="button" onClick={() => handleDeleteYear(deleteConfirmYear)} className="btn-danger">
                <Trash2 className="w-3.5 h-3.5" />
                <span>Confirmer la suppression</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── POP-UP CRÉATION / ÉDITION / MIGRATION D'ANNÉE SCOLAIRE ── */}
      <SchoolYearCreateMigrateModal
        isOpen={showCreateModal}
        onClose={() => { setShowCreateModal(false); setEditingYear(null); }}
        existingYears={years}
        editingYear={editingYear}
        defaultSourceYearId={modalDefaultSourceId}
        onSaved={async (savedYear: AnneeScolaireConfig, report?: MigrationSummaryReport) => {
          await loadYearsFromDb();
          setSelectedYearId(savedYear.id);
          if (report) {
            notify(
              'success',
              `Année ${savedYear.nom} créée (${report.cyclesCount} cycles, ${report.optionsCount} options, ${report.classesCopied} classes et ${report.feesCopied} frais migrés).`
            );
          } else {
            notify('success', `Année scolaire ${savedYear.nom} mise à jour avec succès.`);
          }
        }}
      />

      {/* ── MODALE SALLE PHYSIQUE ── */}
      {showRoomModal && (
        <RoomFormModal
          isOpen={showRoomModal}
          onClose={() => { setShowRoomModal(false); setEditingRoom(null); }}
          onSave={handleSaveRoom}
          initialData={editingRoom}
        />
      )}

      {/* ── MODALE APERÇU & EXPORT PDF DES PV OFFICIELS ── */}
      {selectedYear && pvModalType && (
        <SchoolYearPvModal
          isOpen={Boolean(pvModalType)}
          docType={pvModalType}
          onClose={() => setPvModalType(null)}
          year={selectedYear}
          schoolName={(config as any)?.schoolName || (config as any)?.nomEtablissement || 'ÉTABLISSEMENT SCOLAIRE'}
          schoolProvince={(config as any)?.province || (config as any)?.ville}
          schoolAddress={(config as any)?.adresse}
          studentsCount={yearStudents.length}
          classes={yearClasses}
          options={displayOptions}
          salles={displaySalles}
          financialSummary={financialSummary}
        />
      )}

      {/* ── ASSISTANT GUIDÉ AJOUT D'OPTION (OPTION → PROMOTIONS → SALLES) ── */}
      {selectedYear && (
        <AddOptionToYearModal
          isOpen={showAddOptionWizard}
          onClose={() => setShowAddOptionWizard(false)}
          year={selectedYear}
          existingOptions={displayOptions}
          existingSalles={displaySalles}
          existingClasses={yearClasses}
          onSaved={async (summary: AddOptionResultSummary) => {
            await loadYearsFromDb();
            await loadSelectedYearDetails(selectedYear);
            notify(
              'success',
              `Option « ${summary.optionNom} » enregistrée : ${summary.promotionsCount} promotion(s), ${summary.classesCreated} classe(s), ${summary.roomsCreated} salle(s) et ${summary.subjectsCreated} cours EPST généré(s).`
            );
          }}
        />
      )}

      {/* ── FENÊTRE DE RÉINSCRIPTION INTELLIGENTE DES ÉLÈVES ── */}
      <SmartReinscriptionModal
        isOpen={showReinscriptionModal}
        onClose={() => setShowReinscriptionModal(false)}
        defaultSourceYearId={selectedYear?.id}
        defaultTargetYearId={migrationTargetYearId || undefined}
        onCompleted={async summary => {
          await loadYearsFromDb();
          await loadSelectedYearDetails(selectedYear);
          notify(
            'success',
            `Réinscription terminée vers ${summary.targetYearName} : ${summary.reinscribedCount} élève(s) réinscrit(s)${
              summary.carriedDebtsCount > 0 ? ` et ${summary.carriedDebtsCount} facture(s) d'arriérés reportée(s)` : ''
            }.`
          );
        }}
      />
    </div>
  );
};
