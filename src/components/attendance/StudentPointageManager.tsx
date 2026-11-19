import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Users2,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  CalendarCheck,
  X,
  Search,
  Clock,
  FileText,
  Download,
  ListChecks,
  LayoutGrid,
  Check,
  UserCheck,
  UserX,
} from 'lucide-react';
import { LocalDatabaseService, UserSession } from '../../services/localDatabase';
import { Eleve, ClasseScolaire, Presence, SessionPointage, StatutPresence, MembrePersonnel } from '../../types';
import { formatClassSelectOptions } from '../../utils/academicContext';
import { CustomSelect, SelectOption } from '../common/CustomSelect';
import { CustomDatePicker } from '../common/CustomDatePicker';

const uuid = () => (window as any).crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const SESSION_OPTIONS: SelectOption[] = [
  { value: 'JOURNEE', label: 'Journée complète' },
  { value: 'MATIN', label: 'Vacation Avant-Midi (Matin)' },
  { value: 'APRES_MIDI', label: 'Vacation Après-Midi' },
];

const STATUS_CYCLE: (StatutPresence | null)[] = [null, 'PRESENT', 'ABSENT', 'RETARD', 'JUSTIFIE'];

const toISODate = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const shiftISODate = (iso: string, deltaDays: number): string => {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return toISODate(dt);
};

interface StudentPointageManagerProps {
  activeSchoolYear?: string;
  activeSchoolYearId?: string;
  currentUser?: UserSession | null;
}

export const StudentPointageManager: React.FC<StudentPointageManagerProps> = ({
  activeSchoolYearId,
  currentUser,
}) => {
  const todayISO = useMemo(() => toISODate(new Date()), []);
  const [viewMode, setViewMode] = useState<'journalier' | 'mensuel'>('journalier');
  const [selectedDate, setSelectedDate] = useState<string>(todayISO);
  const [monthDate, setMonthDate] = useState<Date>(new Date());
  const [selectedClasseId, setSelectedClasseId] = useState<string>('');
  const [session, setSession] = useState<SessionPointage>('JOURNEE');

  const [students, setStudents] = useState<Eleve[]>([]);
  const [classes, setClasses] = useState<ClasseScolaire[]>([]);
  const [presences, setPresences] = useState<Presence[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [yearId, setYearId] = useState<string>(activeSchoolYearId || '');
  const [allowedClassIds, setAllowedClassIds] = useState<Set<string> | null>(null);

  // Filtres pour l'appel journalier rapide
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNMARKED' | StatutPresence>('ALL');

  // Modal de justification / motif
  const [justificationModal, setJustificationModal] = useState<{
    eleveId: string;
    date: string;
    targetStatus: StatutPresence;
    heureArrivee?: string;
  } | null>(null);
  const [justificationText, setJustificationText] = useState('');
  const [arrivalTimeText, setArrivalTimeText] = useState('07:45');

  const pointePar = useMemo(() => currentUser?.nom || currentUser?.email || 'Système', [currentUser]);

  const isRestrictedUser = useMemo(() => {
    return currentUser?.role === 'TITULAIRE' || currentUser?.role === 'ENSEIGNANT';
  }, [currentUser]);

  // Synchroniser le mois affiché lorsque selectedDate change de mois
  useEffect(() => {
    if (!selectedDate) return;
    const [y, m] = selectedDate.split('-').map(Number);
    if (y && m && (monthDate.getFullYear() !== y || monthDate.getMonth() !== m - 1)) {
      setMonthDate(new Date(y, m - 1, 1));
    }
  }, [selectedDate]);

  useEffect(() => {
    const load = async () => {
      const [cls, yrs, staffList] = await Promise.all([
        LocalDatabaseService.getClasses(),
        LocalDatabaseService.getSchoolYears(),
        LocalDatabaseService.getStaff().catch(() => []),
      ]);
      const allClasses = cls || [];
      setClasses(allClasses);
      const active = yrs.find((y) => y.statut === 'EN_COURS') || yrs[0];
      if (active) setYearId(active.id);

      if (currentUser?.role === 'TITULAIRE' || currentUser?.role === 'ENSEIGNANT') {
        const fullName = currentUser.nom?.toLowerCase().trim() || '';
        const match = (staffList || []).find(
          (s: MembrePersonnel) =>
            s.id === currentUser.id ||
            `usr_${s.id}` === currentUser.id ||
            (s.email && s.email.toLowerCase() === currentUser.email?.toLowerCase()) ||
            (fullName && `${(s.prenom || '').toLowerCase()} ${(s.nom || '').toLowerCase()}`.trim() === fullName)
        );
        if (match) {
          const allowedIds = new Set<string>();
          const classByName = new Map<string, ClasseScolaire>();
          allClasses.forEach((c) => {
            if (c.id) classByName.set(c.id.toLowerCase().trim(), c);
            if (c.nom) classByName.set(c.nom.toLowerCase().trim(), c);
          });

          const resolveClass = (value: string) => {
            if (!value) return undefined;
            const v = value.trim().toLowerCase();
            return (
              classByName.get(v) ||
              allClasses.find((c) => c.nom.toLowerCase().trim() === v || c.id.toLowerCase().trim() === v)
            );
          };

          [match.classeTitulaireId, ...(match.classesTitularisees || []), ...(match.classesAssignees || [])]
            .filter((v): v is string => !!v)
            .forEach((v) => {
              const found = resolveClass(v);
              if (found) allowedIds.add(found.id);
            });

          (match.coursAttribues || match.disciplines || []).forEach((c: string) => {
            const m = c.match(/^(.+?)\s+\((.+?)\)$/);
            const clsName = m ? m[2].trim() : c.trim();
            const found = resolveClass(clsName);
            if (found) allowedIds.add(found.id);
          });

          try {
            const schedule = await LocalDatabaseService.getSchedules({ teacherId: match.id });
            schedule.forEach((s) => {
              if (s.classeId) allowedIds.add(s.classeId);
              const found = allClasses.find((c) => c.nom === s.nomClasse);
              if (found) allowedIds.add(found.id);
            });
          } catch (e) {}

          setAllowedClassIds(allowedIds);
          const titulaireCls = match.classeTitulaireId ? resolveClass(match.classeTitulaireId) : undefined;
          const firstAllowed = titulaireCls || allClasses.find((c) => allowedIds.has(c.id));
          setSelectedClasseId(firstAllowed?.id || '');
        } else {
          setSelectedClasseId('');
        }
      } else if (allClasses.length && !selectedClasseId) {
        setSelectedClasseId(allClasses[0].id);
      }
    };
    load();
  }, [currentUser]);

  const days = useMemo(() => {
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const lastDay = new Date(year, month + 1, 0).getDate();
    const res: { day: number; date: string; label: string; isSunday: boolean; isSaturday: boolean }[] = [];
    const dayNames = ['Di', 'Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa'];
    for (let d = 1; d <= lastDay; d++) {
      const date = new Date(year, month, d);
      const dow = date.getDay();
      res.push({
        day: d,
        date: toISODate(date),
        label: dayNames[dow],
        isSunday: dow === 0,
        isSaturday: dow === 6,
      });
    }
    return res;
  }, [monthDate]);

  const loadPresences = async () => {
    if (!selectedClasseId || !yearId) return;
    setLoading(true);
    try {
      const dateDebut = days[0]?.date;
      const dateFin = days[days.length - 1]?.date;
      const [allPresences, allStudents] = await Promise.all([
        LocalDatabaseService.getPresences({
          classeId: selectedClasseId,
          anneeScolaireId: yearId,
          dateDebut,
          dateFin,
          session,
        }),
        LocalDatabaseService.getEleves(),
      ]);
      setPresences(allPresences || []);
      const targetClassName = classes.find((c) => c.id === selectedClasseId)?.nom;
      const classStudents = (allStudents || []).filter(
        (e) => e.classId === selectedClasseId || (targetClassName && e.nomClasse === targetClassName)
      );
      setStudents(
        classStudents.sort((a, b) =>
          `${a.nom || ''} ${a.postnom || ''} ${a.prenom || ''}`.localeCompare(
            `${b.nom || ''} ${b.postnom || ''} ${b.prenom || ''}`,
            'fr'
          )
        )
      );
    } catch (e) {
      console.warn('[StudentPointageManager] Erreur chargement :', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPresences();
  }, [selectedClasseId, session, monthDate, yearId]);

  const presenceMap = useMemo(() => {
    const map = new Map<string, Presence>();
    presences.forEach((p) => {
      if (!p.eleveId || !p.dateJour) return;
      map.set(`${p.eleveId}__${p.dateJour}`, p);
    });
    return map;
  }, [presences]);

  const getPresenceRecord = (eleveId: string, date: string) => presenceMap.get(`${eleveId}__${date}`) || null;
  const getStatus = (eleveId: string, date: string): StatutPresence | null =>
    presenceMap.get(`${eleveId}__${date}`)?.statut || null;

  // Affecter directement un statut précis à un élève pour une date donnée
  const setDirectStatus = async (
    eleveId: string,
    date: string,
    nextStatus: StatutPresence | null,
    extra?: { motif?: string; heureArrivee?: string }
  ) => {
    const existing = presenceMap.get(`${eleveId}__${date}`);
    setSaving(true);
    try {
      if (nextStatus === null) {
        if (existing) {
          await LocalDatabaseService.deletePresence(existing.id);
          setPresences((prev) => prev.filter((x) => x.id !== existing.id));
        }
        return;
      }

      const payload: Presence = {
        id: existing?.id || uuid(),
        eleveId,
        anneeScolaireId: yearId,
        classeId: selectedClasseId,
        dateJour: date,
        session,
        statut: nextStatus,
        heureArrivee:
          nextStatus === 'RETARD'
            ? extra?.heureArrivee ?? existing?.heureArrivee ?? new Date().toTimeString().slice(0, 5)
            : undefined,
        motif: extra?.motif !== undefined ? extra.motif : existing?.motif,
        pointePar,
      };
      const saved = await LocalDatabaseService.addPresence(payload);
      if (saved) {
        setPresences((prev) => {
          const rest = prev.filter(
            (x) => !(x.eleveId === eleveId && x.dateJour === date && (x.session || 'JOURNEE') === session)
          );
          return [...rest, saved];
        });
      }
    } catch (e) {
      console.warn('[StudentPointageManager] Erreur pointage direct :', e);
    } finally {
      setSaving(false);
    }
  };

  // Cycle au clic dans la grille mensuelle
  const toggleStatus = async (eleveId: string, date: string, current: StatutPresence | null) => {
    const idx = STATUS_CYCLE.indexOf(current);
    const next = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];
    const existing = presenceMap.get(`${eleveId}__${date}`);

    if (next === 'JUSTIFIE') {
      setJustificationModal({
        eleveId,
        date,
        targetStatus: 'JUSTIFIE',
        heureArrivee: existing?.heureArrivee,
      });
      setJustificationText(existing?.motif || '');
      return;
    }

    await setDirectStatus(eleveId, date, next);
  };

  const openJustificationOrNoteModal = (eleveId: string, date: string, targetStatus: StatutPresence) => {
    const existing = presenceMap.get(`${eleveId}__${date}`);
    const nowTime = new Date().toTimeString().slice(0, 5);
    setJustificationModal({
      eleveId,
      date,
      targetStatus,
      heureArrivee: existing?.heureArrivee || nowTime,
    });
    setJustificationText(existing?.motif || '');
    setArrivalTimeText(existing?.heureArrivee || '07:45');
  };

  const saveModalDetails = async () => {
    if (!justificationModal) return;
    const { eleveId, date, targetStatus } = justificationModal;
    await setDirectStatus(eleveId, date, targetStatus, {
      motif: justificationText.trim() || undefined,
      heureArrivee: targetStatus === 'RETARD' ? arrivalTimeText : undefined,
    });
    setJustificationModal(null);
    setJustificationText('');
  };

  // Marquer un jour complet en PRESENT (uniquement les non-pointés ou tous)
  const markDayPresent = async (date: string, overwriteAll = false) => {
    if (!students.length) return;
    setSaving(true);
    try {
      const targets = overwriteAll
        ? students
        : students.filter((s) => !presenceMap.has(`${s.id}__${date}`));
      if (!targets.length) return;

      const toSave: Presence[] = targets.map((s) => {
        const existing = presenceMap.get(`${s.id}__${date}`);
        return {
          id: existing?.id || uuid(),
          eleveId: s.id,
          anneeScolaireId: yearId,
          classeId: selectedClasseId,
          dateJour: date,
          session,
          statut: 'PRESENT',
          pointePar,
        };
      });
      const saved = await LocalDatabaseService.bulkAddPresences(toSave);
      setPresences((prev) => {
        const updatedIds = new Set(targets.map((t) => `${t.id}__${date}`));
        const rest = prev.filter((p) => !updatedIds.has(`${p.eleveId}__${p.dateJour}`));
        return [...rest, ...saved];
      });
    } catch (e) {
      console.warn('[StudentPointageManager] Erreur markDayPresent :', e);
    } finally {
      setSaving(false);
    }
  };

  // Réinitialiser le pointage d'un jour donné
  const resetDayPresences = async (date: string) => {
    const dayRecords = presences.filter((p) => p.dateJour === date);
    if (!dayRecords.length) return;
    setSaving(true);
    try {
      await Promise.all(dayRecords.map((r) => LocalDatabaseService.deletePresence(r.id)));
      setPresences((prev) => prev.filter((p) => p.dateJour !== date));
    } catch (e) {
      console.warn('[StudentPointageManager] Erreur resetDayPresences :', e);
    } finally {
      setSaving(false);
    }
  };

  // Remplir les jours ouvrables (hors dimanches) du mois avec PRESENT pour les cellules vides
  const fillMonthWithPresent = async () => {
    if (!students.length || !days.length) return;
    setSaving(true);
    try {
      const toSave: Presence[] = [];
      days.forEach((d) => {
        if (d.isSunday) return; // Ignorer les dimanches
        students.forEach((s) => {
          if (!presenceMap.has(`${s.id}__${d.date}`)) {
            toSave.push({
              id: uuid(),
              eleveId: s.id,
              anneeScolaireId: yearId,
              classeId: selectedClasseId,
              dateJour: d.date,
              session,
              statut: 'PRESENT',
              pointePar,
            });
          }
        });
      });
      if (!toSave.length) return;
      const saved = await LocalDatabaseService.bulkAddPresences(toSave);
      setPresences((prev) => {
        const keys = new Set(saved.map((s) => `${s.eleveId}__${s.dateJour}`));
        const rest = prev.filter((p) => !keys.has(`${p.eleveId}__${p.dateJour}`));
        return [...rest, ...saved];
      });
    } catch (e) {
      console.warn('[StudentPointageManager] Erreur fillMonthWithPresent :', e);
    } finally {
      setSaving(false);
    }
  };

  // Cumuls mensuels par élève (P, A, R, J et Taux d'assiduité)
  const totals = useMemo(() => {
    const byStudent = new Map<string, { P: number; A: number; R: number; J: number; totalMarked: number; rate: number }>();
    students.forEach((s) => byStudent.set(s.id, { P: 0, A: 0, R: 0, J: 0, totalMarked: 0, rate: 100 }));
    presences.forEach((p) => {
      const t = byStudent.get(p.eleveId);
      if (!t) return;
      if (p.statut === 'PRESENT') t.P++;
      else if (p.statut === 'ABSENT') t.A++;
      else if (p.statut === 'RETARD') t.R++;
      else if (p.statut === 'JUSTIFIE') t.J++;
      t.totalMarked = t.P + t.A + t.R + t.J;
      t.rate = t.totalMarked > 0 ? Math.round(((t.P + t.R) / t.totalMarked) * 100) : 100;
    });
    return byStudent;
  }, [presences, students]);

  // Statistiques du jour sélectionné (pour le mode Appel Journalier)
  const selectedDaySummary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let retard = 0;
    let justifie = 0;
    students.forEach((s) => {
      const st = getStatus(s.id, selectedDate);
      if (st === 'PRESENT') present++;
      else if (st === 'ABSENT') absent++;
      else if (st === 'RETARD') retard++;
      else if (st === 'JUSTIFIE') justifie++;
    });
    const marked = present + absent + retard + justifie;
    const unmarked = Math.max(0, students.length - marked);
    const attendanceRate = marked > 0 ? Math.round(((present + retard) / marked) * 100) : 0;
    return { present, absent, retard, justifie, marked, unmarked, attendanceRate };
  }, [students, presences, selectedDate]);

  // Statistiques globales du mois
  const monthSummary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let retard = 0;
    let justifie = 0;
    presences.forEach((p) => {
      if (p.statut === 'PRESENT') present++;
      else if (p.statut === 'ABSENT') absent++;
      else if (p.statut === 'RETARD') retard++;
      else if (p.statut === 'JUSTIFIE') justifie++;
    });
    const total = present + absent + retard + justifie;
    const rate = total > 0 ? Math.round(((present + retard) / total) * 100) : 0;
    return { present, absent, retard, justifie, total, rate };
  }, [presences]);

  // Filtrage de la liste d'élèves en mode Appel Journalier
  const filteredDailyStudents = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return students.filter((s) => {
      const fullName = `${s.nom || ''} ${s.postnom || ''} ${s.prenom || ''} ${s.registrationNumber || ''}`.toLowerCase();
      if (q && !fullName.includes(q)) return false;
      const st = getStatus(s.id, selectedDate);
      if (statusFilter === 'ALL') return true;
      if (statusFilter === 'UNMARKED') return st === null;
      return st === statusFilter;
    });
  }, [students, searchQuery, statusFilter, selectedDate, presences]);

  const classOptions: SelectOption[] = useMemo(() => {
    const visible =
      isRestrictedUser && allowedClassIds ? classes.filter((c) => allowedClassIds.has(c.id)) : classes;
    return [
      { value: '', label: '— Sélectionner une classe —' },
      ...formatClassSelectOptions(visible),
    ];
  }, [classes, allowedClassIds, isRestrictedUser]);

  const navMonth = (delta: number) => {
    setMonthDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  // Export CSV de la feuille de présence mensuelle
  const exportMonthlyCSV = () => {
    if (!students.length) return;
    const clsName = classes.find((c) => c.id === selectedClasseId)?.nom || 'Classe';
    const monthLabel = monthDate.toLocaleString('fr-FR', { month: 'long', year: 'numeric' });
    const headers = [
      'Matricule',
      'Nom Complet',
      ...days.map((d) => `${d.label} ${d.day}`),
      'Presents',
      'Absents',
      'Retards',
      'Justifies',
      'Assiduite (%)',
    ];
    const rows = students.map((s) => {
      const t = totals.get(s.id) || { P: 0, A: 0, R: 0, J: 0, rate: 100 };
      const fullName = [s.nom, s.postnom, s.prenom].filter(Boolean).join(' ');
      const dayCols = days.map((d) => {
        const st = getStatus(s.id, d.date);
        return st ? st[0] : '';
      });
      return [s.registrationNumber || '', `"${fullName}"`, ...dayCols, t.P, t.A, t.R, t.J, `${t.rate}%`].join(',');
    });
    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Pointage_${clsName.replace(/\s+/g, '_')}_${monthLabel.replace(/\s+/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statusCell = (st: StatutPresence | null, isSunday: boolean) => {
    if (st === null) {
      return `w-6 h-6 rounded-none flex items-center justify-center text-[10px] font-bold cursor-pointer transition-colors border ${
        isSunday
          ? 'border-slate-200/50 bg-slate-100/60 dark:border-slate-800 dark:bg-slate-900/40 text-slate-300'
          : 'border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-slate-700 dark:hover:border-indigo-500 dark:hover:bg-slate-800'
      }`;
    }
    const base = 'w-6 h-6 rounded-none flex items-center justify-center text-[10px] font-bold cursor-pointer transition-colors border';
    if (st === 'PRESENT')
      return `${base} bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300`;
    if (st === 'ABSENT')
      return `${base} bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300`;
    if (st === 'RETARD')
      return `${base} bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300`;
    return `${base} bg-sky-500/15 border-sky-500/40 text-sky-700 dark:text-sky-300`;
  };

  const statusText = (st: StatutPresence | null) => (st === null ? '' : st[0]);

  if (!yearId) {
    return (
      <div className="p-6 text-center text-slate-500">
        Aucune année scolaire active. Veuillez d'abord créer une année scolaire.
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-fade-in">
      {/* BARRE DE PILOTAGE PRINCIPALE */}
      <div
        className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 p-4 border shadow-2xs"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        {/* Sélecteurs Classe & Vacation + Bascule Vue Journalière / Mensuelle */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex border" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
            <button
              type="button"
              onClick={() => setViewMode('journalier')}
              className={`h-9 px-3 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === 'journalier'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-500/10'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>Appel Journalier Rapide</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('mensuel')}
              className={`h-9 px-3 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === 'mensuel'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-500/10'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Grille Mensuelle</span>
            </button>
          </div>

          <CustomSelect
            value={selectedClasseId}
            onChange={setSelectedClasseId}
            options={classOptions}
            placeholder="Sélectionner une classe"
            className="w-60"
          />

          <CustomSelect
            value={session}
            onChange={(v) => setSession(v as SessionPointage)}
            options={SESSION_OPTIONS}
            placeholder="Vacation"
            className="w-48"
          />
        </div>

        {/* Navigation Temporelle (Jour ou Mois) + Actions Rapides */}
        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'journalier' ? (
            <>
              <div className="flex items-center border" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                <button
                  type="button"
                  onClick={() => setSelectedDate((d) => shiftISODate(d, -1))}
                  className="h-9 px-2.5 hover:bg-slate-500/10 cursor-pointer flex items-center"
                  title="Jour précédent"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="w-44">
                  <CustomDatePicker value={selectedDate} onChange={(d) => d && setSelectedDate(d)} />
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDate((d) => shiftISODate(d, 1))}
                  className="h-9 px-2.5 hover:bg-slate-500/10 cursor-pointer flex items-center"
                  title="Jour suivant"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {selectedDate !== todayISO && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayISO)}
                  className="h-9 px-3 border text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                >
                  Aujourd'hui
                </button>
              )}
            </>
          ) : (
            <div className="flex items-center border h-9" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
              <button
                type="button"
                onClick={() => navMonth(-1)}
                className="h-full px-2.5 hover:bg-slate-500/10 cursor-pointer"
                title="Mois précédent"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 text-xs font-bold min-w-[130px] text-center capitalize" style={{ color: 'var(--text-primary)' }}>
                {monthDate.toLocaleString('fr-FR', { month: 'long', year: 'numeric' })}
              </span>
              <button
                type="button"
                onClick={() => navMonth(1)}
                className="h-full px-2.5 hover:bg-slate-500/10 cursor-pointer"
                title="Mois suivant"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={saving || !selectedClasseId || !students.length}
            onClick={exportMonthlyCSV}
            className="h-9 px-3 border text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-500/10 disabled:opacity-50 cursor-pointer"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            title="Exporter la feuille de présence mensuelle en CSV"
          >
            <Download className="w-3.5 h-3.5 text-indigo-500" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          MODE 1 : APPEL JOURNALIER RAPIDE (1-CLIC PAR ÉLÈVE)
         ===================================================================== */}
      {viewMode === 'journalier' && selectedClasseId && (
        <div className="space-y-3">
          {/* CARTES KPI & BARRE D'AVANCEMENT DE L'APPEL DU JOUR */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
            <div
              onClick={() => setStatusFilter('ALL')}
              className={`p-3 border cursor-pointer transition-colors ${
                statusFilter === 'ALL' ? 'border-indigo-500 bg-indigo-500/5' : ''
              }`}
              style={{ background: 'var(--bg-surface)', borderColor: statusFilter === 'ALL' ? '#6366f1' : 'var(--border)' }}
            >
              <p className="text-[10px] font-bold uppercase text-slate-500">Effectif Classe</p>
              <div className="flex items-baseline justify-between mt-1">
                <span className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>{students.length}</span>
                <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                  {selectedDaySummary.marked}/{students.length} pointés
                </span>
              </div>
            </div>

            <div
              onClick={() => setStatusFilter('UNMARKED')}
              className={`p-3 border cursor-pointer transition-colors ${
                statusFilter === 'UNMARKED' ? 'border-slate-500 bg-slate-500/10' : ''
              }`}
              style={{ background: 'var(--bg-surface)', borderColor: statusFilter === 'UNMARKED' ? '#64748b' : 'var(--border)' }}
            >
              <p className="text-[10px] font-bold uppercase text-slate-500">Reste à pointer</p>
              <div className="flex items-baseline justify-between mt-1">
                <span className="text-lg font-bold text-slate-600 dark:text-slate-300">{selectedDaySummary.unmarked}</span>
                <span className="text-[10px] text-slate-400">En attente</span>
              </div>
            </div>

            <div
              onClick={() => setStatusFilter('PRESENT')}
              className={`p-3 border cursor-pointer transition-colors ${
                statusFilter === 'PRESENT' ? 'border-emerald-500 bg-emerald-500/10' : ''
              }`}
              style={{ background: 'var(--bg-surface)', borderColor: statusFilter === 'PRESENT' ? '#10b981' : 'var(--border)' }}
            >
              <p className="text-[10px] font-bold uppercase text-emerald-600">Présents (P)</p>
              <div className="flex items-baseline justify-between mt-1">
                <span className="text-lg font-bold text-emerald-600">{selectedDaySummary.present}</span>
                <span className="text-[11px] font-semibold text-emerald-600">{selectedDaySummary.attendanceRate}% assiduité</span>
              </div>
            </div>

            <div
              onClick={() => setStatusFilter('ABSENT')}
              className={`p-3 border cursor-pointer transition-colors ${
                statusFilter === 'ABSENT' ? 'border-rose-500 bg-rose-500/10' : ''
              }`}
              style={{ background: 'var(--bg-surface)', borderColor: statusFilter === 'ABSENT' ? '#ef4444' : 'var(--border)' }}
            >
              <p className="text-[10px] font-bold uppercase text-rose-600">Absents (A)</p>
              <div className="flex items-baseline justify-between mt-1">
                <span className="text-lg font-bold text-rose-600">{selectedDaySummary.absent}</span>
                <span className="text-[10px] text-rose-500">Non justifiés</span>
              </div>
            </div>

            <div
              onClick={() => setStatusFilter('RETARD')}
              className={`p-3 border cursor-pointer transition-colors ${
                statusFilter === 'RETARD' ? 'border-amber-500 bg-amber-500/10' : ''
              }`}
              style={{ background: 'var(--bg-surface)', borderColor: statusFilter === 'RETARD' ? '#f59e0b' : 'var(--border)' }}
            >
              <p className="text-[10px] font-bold uppercase text-amber-600">Retards (R)</p>
              <div className="flex items-baseline justify-between mt-1">
                <span className="text-lg font-bold text-amber-600">{selectedDaySummary.retard}</span>
                <span className="text-[10px] text-amber-500">Avec heure</span>
              </div>
            </div>

            <div
              onClick={() => setStatusFilter('JUSTIFIE')}
              className={`p-3 border cursor-pointer transition-colors ${
                statusFilter === 'JUSTIFIE' ? 'border-sky-500 bg-sky-500/10' : ''
              }`}
              style={{ background: 'var(--bg-surface)', borderColor: statusFilter === 'JUSTIFIE' ? '#0ea5e9' : 'var(--border)' }}
            >
              <p className="text-[10px] font-bold uppercase text-sky-600">Justifiés (J)</p>
              <div className="flex items-baseline justify-between mt-1">
                <span className="text-lg font-bold text-sky-600">{selectedDaySummary.justifie}</span>
                <span className="text-[10px] text-sky-500">Avec motif</span>
              </div>
            </div>
          </div>

          {/* BARRE DE RECHERCHE & ACTIONS EN LOT DU JOUR */}
          <div
            className="p-3 border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
          >
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un élève par nom, postnom ou matricule..."
                className="w-full pl-9 pr-8 text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute inset-y-0 right-2 my-auto w-6 h-6 flex items-center justify-center text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saving || selectedDaySummary.unmarked === 0}
                onClick={() => markDayPresent(selectedDate, false)}
                className="h-9 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Marquer comme PRÉSENT tous les élèves non encore pointés aujourd'hui"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Pointer le reste Présent ({selectedDaySummary.unmarked})</span>
              </button>

              <button
                type="button"
                disabled={saving || !students.length}
                onClick={() => markDayPresent(selectedDate, true)}
                className="h-9 px-3 border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Forcer toute la classe à PRÉSENT pour ce jour"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Tous Présents</span>
              </button>

              {selectedDaySummary.marked > 0 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => resetDayPresences(selectedDate)}
                  className="h-9 px-3 border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                  title="Effacer les pointages de ce jour"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Réinitialiser le jour</span>
                </button>
              )}
            </div>
          </div>

          {/* TABLEAU D'APPEL JOURNALIER */}
          <div className="border overflow-hidden shadow-2xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr style={{ background: 'var(--bg-sunken)', borderBottom: '1px solid var(--border)' }}>
                    <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-slate-500 w-10">#</th>
                    <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-slate-500">Élève</th>
                    <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-slate-500 w-32">Matricule</th>
                    <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-slate-500 text-center w-80">
                      Pointage Rapide ({selectedDate})
                    </th>
                    <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-slate-500">
                      Heure / Motif & Observation
                    </th>
                    <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-slate-500 text-center w-36">
                      Cumul Mois (A / R / J)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {filteredDailyStudents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                        Aucun élève ne correspond aux critères sélectionnés.
                      </td>
                    </tr>
                  ) : (
                    filteredDailyStudents.map((s, idx) => {
                      const rec = getPresenceRecord(s.id, selectedDate);
                      const st = rec?.statut || null;
                      const t = totals.get(s.id) || { P: 0, A: 0, R: 0, J: 0, rate: 100 };
                      const fullName = [s.nom, s.postnom, s.prenom].filter(Boolean).join(' ');

                      return (
                        <tr key={s.id} className="hover:bg-slate-500/5 transition-colors">
                          <td className="px-3 py-2 text-xs font-mono text-slate-400">{idx + 1}</td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`w-7 h-7 flex items-center justify-center text-[11px] font-bold text-white shrink-0 ${
                                  st === 'PRESENT'
                                    ? 'bg-emerald-600'
                                    : st === 'ABSENT'
                                    ? 'bg-rose-600'
                                    : st === 'RETARD'
                                    ? 'bg-amber-600'
                                    : st === 'JUSTIFIE'
                                    ? 'bg-sky-600'
                                    : 'bg-slate-500'
                                }`}
                              >
                                {(s.nom || 'E')[0]}
                              </div>
                              <div>
                                <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                                  {fullName}
                                </p>
                                <p className="text-[10px] text-slate-400">
                                  {s.gender === 'F' ? 'Féminin' : 'Masculin'} · Assiduité mois :{' '}
                                  <span className={t.rate < 80 ? 'text-rose-500 font-bold' : 'text-emerald-600 font-bold'}>
                                    {t.rate}%
                                  </span>
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2 text-xs font-mono text-slate-500">{s.registrationNumber || '—'}</td>

                          {/* BOUTONS DE POINTAGE 1-CLIC */}
                          <td className="px-3 py-2">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => setDirectStatus(s.id, selectedDate, st === 'PRESENT' ? null : 'PRESENT')}
                                className={`h-7 px-2.5 text-[11px] font-bold border transition-colors cursor-pointer flex items-center gap-1 ${
                                  st === 'PRESENT'
                                    ? 'bg-emerald-600 text-white border-emerald-700'
                                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-600'
                                }`}
                              >
                                <Check className="w-3 h-3" />
                                <span>Présent</span>
                              </button>

                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => setDirectStatus(s.id, selectedDate, st === 'ABSENT' ? null : 'ABSENT')}
                                className={`h-7 px-2.5 text-[11px] font-bold border transition-colors cursor-pointer flex items-center gap-1 ${
                                  st === 'ABSENT'
                                    ? 'bg-rose-600 text-white border-rose-700'
                                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-rose-500 hover:text-rose-600'
                                }`}
                              >
                                <UserX className="w-3 h-3" />
                                <span>Absent</span>
                              </button>

                              <button
                                type="button"
                                disabled={saving}
                                onClick={() =>
                                  st === 'RETARD'
                                    ? setDirectStatus(s.id, selectedDate, null)
                                    : openJustificationOrNoteModal(s.id, selectedDate, 'RETARD')
                                }
                                className={`h-7 px-2.5 text-[11px] font-bold border transition-colors cursor-pointer flex items-center gap-1 ${
                                  st === 'RETARD'
                                    ? 'bg-amber-600 text-white border-amber-700'
                                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-500 hover:text-amber-600'
                                }`}
                              >
                                <Clock className="w-3 h-3" />
                                <span>Retard</span>
                              </button>

                              <button
                                type="button"
                                disabled={saving}
                                onClick={() =>
                                  st === 'JUSTIFIE'
                                    ? setDirectStatus(s.id, selectedDate, null)
                                    : openJustificationOrNoteModal(s.id, selectedDate, 'JUSTIFIE')
                                }
                                className={`h-7 px-2.5 text-[11px] font-bold border transition-colors cursor-pointer flex items-center gap-1 ${
                                  st === 'JUSTIFIE'
                                    ? 'bg-sky-600 text-white border-sky-700'
                                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-sky-500 hover:text-sky-600'
                                }`}
                              >
                                <FileText className="w-3 h-3" />
                                <span>Justifié</span>
                              </button>
                            </div>
                          </td>

                          {/* DÉTAILS HEURE D'ARRIVÉE / MOTIF */}
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2">
                              {rec?.heureArrivee && (
                                <span className="px-2 py-0.5 text-[10.5px] font-mono font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                  Arrivée : {rec.heureArrivee}
                                </span>
                              )}
                              {rec?.motif ? (
                                <button
                                  type="button"
                                  onClick={() => openJustificationOrNoteModal(s.id, selectedDate, st || 'JUSTIFIE')}
                                  className="text-xs text-slate-600 dark:text-slate-300 hover:text-indigo-600 underline truncate max-w-[220px] cursor-pointer"
                                  title={rec.motif}
                                >
                                  {rec.motif}
                                </button>
                              ) : st && st !== 'PRESENT' ? (
                                <button
                                  type="button"
                                  onClick={() => openJustificationOrNoteModal(s.id, selectedDate, st)}
                                  className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                >
                                  + Ajouter un motif / heure
                                </button>
                              ) : (
                                <span className="text-[11px] text-slate-400">—</span>
                              )}
                            </div>
                          </td>

                          {/* CUMUL MENSUEL */}
                          <td className="px-3 py-2 text-center">
                            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold">
                              <span className="px-1.5 py-0.5 bg-rose-500/10 text-rose-600 border border-rose-500/20" title="Absences ce mois">
                                A:{t.A}
                              </span>
                              <span className="px-1.5 py-0.5 bg-amber-500/10 text-amber-600 border border-amber-500/20" title="Retards ce mois">
                                R:{t.R}
                              </span>
                              <span className="px-1.5 py-0.5 bg-sky-500/10 text-sky-600 border border-sky-500/20" title="Justifiés ce mois">
                                J:{t.J}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODE 2 : GRILLE MENSUELLE MATRICIELLE
         ===================================================================== */}
      {viewMode === 'mensuel' && selectedClasseId && (
        <div className="space-y-3">
          {/* LÉGENDE & BOUTON REMPLISSAGE MENSUEL */}
          <div
            className="p-3 border flex flex-wrap items-center justify-between gap-3 text-xs"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
          >
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-1.5">
                <span className="w-5 h-5 border border-slate-300 dark:border-slate-700 inline-block" />
                <span className="text-slate-500">Non pointé</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-5 h-5 bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-bold flex items-center justify-center text-[10px]">
                  P
                </span>
                <span className="text-slate-600 dark:text-slate-300">Présent ({monthSummary.present})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-5 h-5 bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 font-bold flex items-center justify-center text-[10px]">
                  A
                </span>
                <span className="text-slate-600 dark:text-slate-300">Absent ({monthSummary.absent})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-5 h-5 bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 font-bold flex items-center justify-center text-[10px]">
                  R
                </span>
                <span className="text-slate-600 dark:text-slate-300">Retard ({monthSummary.retard})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-5 h-5 bg-sky-500/15 border border-sky-500/40 text-sky-700 dark:text-sky-300 font-bold flex items-center justify-center text-[10px]">
                  J
                </span>
                <span className="text-slate-600 dark:text-slate-300">Justifié ({monthSummary.justifie})</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-500">
                Astuce : cliquez sur l'en-tête d'un jour pour pointer toute la colonne en Présent
              </span>
              <button
                type="button"
                disabled={saving || !selectedClasseId}
                onClick={fillMonthWithPresent}
                className="h-8 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Marquer toutes les cellules vides des jours ouvrables comme PRÉSENT"
              >
                <CalendarCheck className="w-3.5 h-3.5" />
                <span>Compléter le mois en Présent</span>
              </button>
            </div>
          </div>

          {/* TABLEAU MATRICIEL MENSUEL */}
          {!loading && (
            <div className="border overflow-hidden shadow-2xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
              <div className="overflow-x-auto">
                <table className="w-full text-[10px] sm:text-xs border-collapse">
                  <thead>
                    <tr style={{ background: 'var(--bg-sunken)' }}>
                      <th
                        className="sticky left-0 z-10 min-w-[175px] px-3 py-2 text-left font-bold border-r"
                        style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
                      >
                        Nom de l'élève ({students.length})
                      </th>
                      {days.map((d) => {
                        const isToday = d.date === todayISO;
                        return (
                          <th
                            key={d.date}
                            onClick={() => !d.isSunday && markDayPresent(d.date, false)}
                            title={
                              d.isSunday
                                ? 'Dimanche (jour chômé)'
                                : `Cliquer pour marquer les élèves non pointés comme PRÉSENTS le ${d.date}`
                            }
                            className={`min-w-[30px] px-0.5 py-1.5 text-center font-bold border-r select-none ${
                              d.isSunday ? 'opacity-50 cursor-default' : 'cursor-pointer hover:bg-indigo-500/15'
                            } ${isToday ? 'bg-indigo-600/15 text-indigo-600 dark:text-indigo-400' : ''}`}
                            style={{ borderColor: 'var(--border)' }}
                          >
                            <div className="text-[9.5px]">{d.label}</div>
                            <div className={d.isSunday ? 'text-rose-500' : isToday ? 'font-black underline' : ''}>
                              {d.day}
                            </div>
                          </th>
                        );
                      })}
                      <th className="min-w-[34px] px-1 py-2 text-center font-bold text-emerald-600 border-r" style={{ borderColor: 'var(--border)' }}>
                        P
                      </th>
                      <th className="min-w-[34px] px-1 py-2 text-center font-bold text-rose-600 border-r" style={{ borderColor: 'var(--border)' }}>
                        A
                      </th>
                      <th className="min-w-[34px] px-1 py-2 text-center font-bold text-amber-600 border-r" style={{ borderColor: 'var(--border)' }}>
                        R
                      </th>
                      <th className="min-w-[34px] px-1 py-2 text-center font-bold text-sky-600 border-r" style={{ borderColor: 'var(--border)' }}>
                        J
                      </th>
                      <th className="min-w-[54px] px-1.5 py-2 text-center font-bold text-indigo-600" style={{ borderColor: 'var(--border)' }}>
                        Taux
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((s, i) => {
                      const t = totals.get(s.id) || { P: 0, A: 0, R: 0, J: 0, rate: 100 };
                      return (
                        <tr key={s.id} className={i % 2 === 0 ? '' : 'bg-slate-500/5'}>
                          <td
                            className="sticky left-0 z-10 px-3 py-1.5 font-semibold border-r"
                            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
                          >
                            <div className="truncate max-w-[165px]" title={[s.nom, s.postnom, s.prenom].filter(Boolean).join(' ')}>
                              {[s.nom, s.postnom, s.prenom].filter(Boolean).join(' ')}
                            </div>
                          </td>
                          {days.map((d) => {
                            const rec = getPresenceRecord(s.id, d.date);
                            const st = rec?.statut || null;
                            const isToday = d.date === todayISO;
                            return (
                              <td
                                key={`${s.id}-${d.date}`}
                                className={`px-0.5 py-1 text-center border-r ${
                                  isToday ? 'bg-indigo-500/5' : d.isSunday ? 'bg-slate-500/5' : ''
                                }`}
                                style={{ borderColor: 'var(--border)' }}
                              >
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => toggleStatus(s.id, d.date, st)}
                                  className={statusCell(st, d.isSunday)}
                                  title={`${d.date} — ${st || 'Non pointé'}${rec?.heureArrivee ? ` (${rec.heureArrivee})` : ''}${rec?.motif ? ` : ${rec.motif}` : ''}`}
                                >
                                  {statusText(st)}
                                </button>
                              </td>
                            );
                          })}
                          <td className="px-1 py-1.5 text-center font-bold text-emerald-600 border-r" style={{ borderColor: 'var(--border)' }}>
                            {t.P}
                          </td>
                          <td className="px-1 py-1.5 text-center font-bold text-rose-600 border-r" style={{ borderColor: 'var(--border)' }}>
                            {t.A}
                          </td>
                          <td className="px-1 py-1.5 text-center font-bold text-amber-600 border-r" style={{ borderColor: 'var(--border)' }}>
                            {t.R}
                          </td>
                          <td className="px-1 py-1.5 text-center font-bold text-sky-600 border-r" style={{ borderColor: 'var(--border)' }}>
                            {t.J}
                          </td>
                          <td className="px-1.5 py-1.5 text-center font-bold">
                            <span className={t.rate < 80 ? 'text-rose-600' : 'text-emerald-600'}>{t.rate}%</span>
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
      )}

      {loading && (
        <div className="text-center text-xs text-slate-500 py-8">
          Chargement des données de présence...
        </div>
      )}

      {!selectedClasseId && !loading && (
        <div className="p-10 text-center text-slate-500 border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
          Sélectionnez une classe pour afficher l'appel journalier ou la grille mensuelle.
        </div>
      )}

      {/* MODAL DE JUSTIFICATION / HEURE DE RETARD */}
      {justificationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setJustificationModal(null)}>
          <div
            className="border p-5 w-full max-w-md shadow-2xl relative space-y-4"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border)' }}>
              <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                {justificationModal.targetStatus === 'RETARD'
                  ? 'Enregistrer un Retard'
                  : justificationModal.targetStatus === 'JUSTIFIE'
                  ? "Justification de l'Absence"
                  : "Observation sur l'Absence"}
              </h3>
              <button
                type="button"
                onClick={() => setJustificationModal(null)}
                className="p-1 hover:bg-slate-500/10 cursor-pointer"
                style={{ color: 'var(--text-primary)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs space-y-1 text-slate-500 dark:text-slate-400">
              <p>
                Élève :{' '}
                <strong style={{ color: 'var(--text-primary)' }}>
                  {[
                    students.find((s) => s.id === justificationModal.eleveId)?.nom,
                    students.find((s) => s.id === justificationModal.eleveId)?.postnom,
                    students.find((s) => s.id === justificationModal.eleveId)?.prenom,
                  ]
                    .filter(Boolean)
                    .join(' ')}
                </strong>
              </p>
              <p>Date : <strong style={{ color: 'var(--text-primary)' }}>{justificationModal.date}</strong></p>
            </div>

            {justificationModal.targetStatus === 'RETARD' && (
              <div className="space-y-1">
                <label className="block text-xs font-semibold">Heure d'arrivée constatée *</label>
                <input
                  type="time"
                  value={arrivalTimeText}
                  onChange={(e) => setArrivalTimeText(e.target.value)}
                  className="w-full"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-semibold">
                {justificationModal.targetStatus === 'JUSTIFIE' ? 'Motif du justificatif *' : 'Motif / Observation (optionnel)'}
              </label>
              <textarea
                value={justificationText}
                onChange={(e) => setJustificationText(e.target.value)}
                placeholder="Ex: Billet médical, convocation parentale, intempéries, transport..."
                rows={3}
                autoFocus
                className="w-full"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
              <button
                type="button"
                onClick={() => setJustificationModal(null)}
                disabled={saving}
                className="h-9 px-4 border text-xs font-bold hover:bg-slate-500/10 cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={saveModalDetails}
                disabled={saving || (justificationModal.targetStatus === 'JUSTIFIE' && !justificationText.trim())}
                className="h-9 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {saving ? 'Enregistrement...' : 'Valider le pointage'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
