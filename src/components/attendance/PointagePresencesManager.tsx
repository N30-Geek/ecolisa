import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  UserCog,
  GraduationCap,
  Clock,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
  Check,
  UserCheck,
  UserX,
  FileText,
  RotateCcw,
  Download,
  ListChecks,
  LayoutGrid,
} from 'lucide-react';
import { StudentPointageManager } from './StudentPointageManager';
import { LocalDatabaseService, UserSession } from '../../services/localDatabase';
import { MembrePersonnel, Presence, StatutPresence } from '../../types';
import { CustomDatePicker } from '../common/CustomDatePicker';
import { CustomSelect, SelectOption } from '../common/CustomSelect';

const uuid = () => (window as any).crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const STAFF_CLASS_ID = 'STAFF_ATTENDANCE';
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

interface PointagePresencesManagerProps {
  activeSchoolYear?: string;
  currentUser?: UserSession | null;
}

export const PointagePresencesManager: React.FC<PointagePresencesManagerProps> = ({
  activeSchoolYear,
  currentUser,
}) => {
  const isTeacherOnly = currentUser?.role === 'TITULAIRE' || currentUser?.role === 'ENSEIGNANT';
  const [activeTab, setActiveTab] = useState<'eleves' | 'personnel'>('eleves');

  return (
    <div className="space-y-4 animate-fade-in">
      {/* HEADER */}
      <div
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 border shadow-2xs"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center border border-indigo-500/20 shrink-0">
            <CalendarCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Système de Pointage & Assiduité
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Appel journalier rapide 1-clic, suivi des heures d'arrivée, justificatifs et grilles mensuelles
            </p>
          </div>
        </div>

        {!isTeacherOnly && (
          <div className="inline-flex border" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
            <button
              type="button"
              onClick={() => setActiveTab('eleves')}
              className={`h-9 px-4 text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer ${
                activeTab === 'eleves'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-500/10'
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              <span>Pointage Élèves</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('personnel')}
              className={`h-9 px-4 text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer ${
                activeTab === 'personnel'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-500/10'
              }`}
            >
              <UserCog className="w-4 h-4" />
              <span>Pointage Personnel (RH)</span>
            </button>
          </div>
        )}
      </div>

      {activeTab === 'eleves' || isTeacherOnly ? (
        <StudentPointageManager activeSchoolYear={activeSchoolYear} currentUser={currentUser} />
      ) : (
        <StaffPointageView currentUser={currentUser} />
      )}
    </div>
  );
};

// ============================================================================
// SOUS-COMPOSANT : POINTAGE DU PERSONNEL (ENSEIGNANTS & CORPS ADMINISTRATIF)
// ============================================================================
const StaffPointageView: React.FC<{ currentUser?: UserSession | null }> = ({ currentUser }) => {
  const todayISO = useMemo(() => toISODate(new Date()), []);
  const [viewMode, setViewMode] = useState<'journalier' | 'mensuel'>('journalier');
  const [selectedDate, setSelectedDate] = useState<string>(todayISO);
  const [monthDate, setMonthDate] = useState<Date>(new Date());
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNMARKED' | StatutPresence>('ALL');

  const [staffList, setStaffList] = useState<MembrePersonnel[]>([]);
  const [presences, setPresences] = useState<Presence[]>([]);
  const [yearId, setYearId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [detailModal, setDetailModal] = useState<{
    staffId: string;
    date: string;
    targetStatus: StatutPresence;
  } | null>(null);
  const [motifText, setMotifText] = useState('');
  const [arrivalTimeText, setArrivalTimeText] = useState('07:30');

  const pointePar = useMemo(() => currentUser?.nom || currentUser?.email || 'Direction', [currentUser]);

  useEffect(() => {
    if (!selectedDate) return;
    const [y, m] = selectedDate.split('-').map(Number);
    if (y && m && (monthDate.getFullYear() !== y || monthDate.getMonth() !== m - 1)) {
      setMonthDate(new Date(y, m - 1, 1));
    }
  }, [selectedDate]);

  useEffect(() => {
    const init = async () => {
      const [staff, yrs] = await Promise.all([
        LocalDatabaseService.getStaff().catch(() => []),
        LocalDatabaseService.getSchoolYears().catch(() => []),
      ]);
      const active = yrs.find((y) => y.statut === 'EN_COURS') || yrs[0];
      if (active) setYearId(active.id);
      setStaffList(
        (staff || [])
          .filter((s) => s.statut !== 'SUSPENDU')
          .sort((a, b) => `${a.nom || ''} ${a.prenom || ''}`.localeCompare(`${b.nom || ''} ${b.prenom || ''}`, 'fr'))
      );
    };
    init();
  }, []);

  const days = useMemo(() => {
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const lastDay = new Date(year, month + 1, 0).getDate();
    const res: { day: number; date: string; label: string; isSunday: boolean }[] = [];
    const dayNames = ['Di', 'Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa'];
    for (let d = 1; d <= lastDay; d++) {
      const date = new Date(year, month, d);
      const dow = date.getDay();
      res.push({
        day: d,
        date: toISODate(date),
        label: dayNames[dow],
        isSunday: dow === 0,
      });
    }
    return res;
  }, [monthDate]);

  const loadStaffPresences = async () => {
    if (!days.length) return;
    setLoading(true);
    try {
      const dateDebut = days[0]?.date;
      const dateFin = days[days.length - 1]?.date;
      const all = await LocalDatabaseService.getPresences({
        classeId: STAFF_CLASS_ID,
        dateDebut,
        dateFin,
      });
      setPresences(all || []);
    } catch (e) {
      console.warn('[StaffPointageView] Erreur chargement :', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStaffPresences();
  }, [monthDate, yearId]);

  const presenceMap = useMemo(() => {
    const map = new Map<string, Presence>();
    presences.forEach((p) => {
      if (!p.eleveId || !p.dateJour) return;
      map.set(`${p.eleveId}__${p.dateJour}`, p);
    });
    return map;
  }, [presences]);

  const getRecord = (staffId: string, date: string) => presenceMap.get(`${staffId}__${date}`) || null;
  const getStatus = (staffId: string, date: string): StatutPresence | null =>
    presenceMap.get(`${staffId}__${date}`)?.statut || null;

  const setDirectStaffStatus = async (
    staffId: string,
    date: string,
    nextStatus: StatutPresence | null,
    extra?: { motif?: string; heureArrivee?: string }
  ) => {
    const existing = presenceMap.get(`${staffId}__${date}`);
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
        eleveId: staffId,
        anneeScolaireId: yearId,
        classeId: STAFF_CLASS_ID,
        dateJour: date,
        session: 'JOURNEE',
        statut: nextStatus,
        heureArrivee:
          nextStatus === 'PRESENT'
            ? extra?.heureArrivee ?? existing?.heureArrivee ?? '07:30'
            : nextStatus === 'RETARD'
            ? extra?.heureArrivee ?? existing?.heureArrivee ?? '08:05'
            : undefined,
        motif: extra?.motif !== undefined ? extra.motif : existing?.motif,
        pointePar,
      };
      const saved = await LocalDatabaseService.addPresence(payload);
      if (saved) {
        setPresences((prev) => {
          const rest = prev.filter((x) => !(x.eleveId === staffId && x.dateJour === date));
          return [...rest, saved];
        });
      }
    } catch (e) {
      console.warn('[StaffPointageView] Erreur pointage personnel :', e);
    } finally {
      setSaving(false);
    }
  };

  const markDayAllStaffPresent = async (date: string, overwriteAll = false) => {
    if (!staffList.length) return;
    setSaving(true);
    try {
      const targets = overwriteAll ? staffList : staffList.filter((s) => !presenceMap.has(`${s.id}__${date}`));
      if (!targets.length) return;
      const toSave: Presence[] = targets.map((s) => ({
        id: presenceMap.get(`${s.id}__${date}`)?.id || uuid(),
        eleveId: s.id,
        anneeScolaireId: yearId,
        classeId: STAFF_CLASS_ID,
        dateJour: date,
        session: 'JOURNEE',
        statut: 'PRESENT',
        heureArrivee: '07:30',
        pointePar,
      }));
      const saved = await LocalDatabaseService.bulkAddPresences(toSave);
      setPresences((prev) => {
        const keys = new Set(targets.map((t) => `${t.id}__${date}`));
        const rest = prev.filter((p) => !keys.has(`${p.eleveId}__${p.dateJour}`));
        return [...rest, ...saved];
      });
    } catch (e) {
      console.warn('[StaffPointageView] Erreur markDayAllStaffPresent :', e);
    } finally {
      setSaving(false);
    }
  };

  const resetDayStaffPresences = async (date: string) => {
    const dayRecords = presences.filter((p) => p.dateJour === date);
    if (!dayRecords.length) return;
    setSaving(true);
    try {
      await Promise.all(dayRecords.map((r) => LocalDatabaseService.deletePresence(r.id)));
      setPresences((prev) => prev.filter((p) => p.dateJour !== date));
    } catch (e) {
      console.warn('[StaffPointageView] Erreur resetDayStaffPresences :', e);
    } finally {
      setSaving(false);
    }
  };

  const filteredStaff = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return staffList.filter((s) => {
      if (categoryFilter === 'ADMIN') {
        if (s.role === 'TITULAIRE' || s.role === 'ENSEIGNANT') return false;
      } else if (categoryFilter === 'ENSEIGNANTS') {
        if (s.role !== 'TITULAIRE' && s.role !== 'ENSEIGNANT') return false;
      }
      if (q) {
        const text = `${s.nom || ''} ${s.prenom || ''} ${s.matricule || ''} ${(s as any).fonction || ''} ${s.role || ''}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      if (viewMode === 'journalier' && statusFilter !== 'ALL') {
        const st = getStatus(s.id, selectedDate);
        if (statusFilter === 'UNMARKED') return st === null;
        return st === statusFilter;
      }
      return true;
    });
  }, [staffList, categoryFilter, searchQuery, statusFilter, viewMode, selectedDate, presences]);

  const dayStats = useMemo(() => {
    let present = 0;
    let absent = 0;
    let retard = 0;
    let justifie = 0;
    staffList.forEach((s) => {
      const st = getStatus(s.id, selectedDate);
      if (st === 'PRESENT') present++;
      else if (st === 'ABSENT') absent++;
      else if (st === 'RETARD') retard++;
      else if (st === 'JUSTIFIE') justifie++;
    });
    const marked = present + absent + retard + justifie;
    const unmarked = Math.max(0, staffList.length - marked);
    const rate = marked > 0 ? Math.round(((present + retard) / marked) * 100) : 0;
    return { present, absent, retard, justifie, marked, unmarked, rate };
  }, [staffList, presences, selectedDate]);

  const totalsByStaff = useMemo(() => {
    const map = new Map<string, { P: number; A: number; R: number; J: number; rate: number }>();
    staffList.forEach((s) => map.set(s.id, { P: 0, A: 0, R: 0, J: 0, rate: 100 }));
    presences.forEach((p) => {
      const t = map.get(p.eleveId);
      if (!t) return;
      if (p.statut === 'PRESENT') t.P++;
      else if (p.statut === 'ABSENT') t.A++;
      else if (p.statut === 'RETARD') t.R++;
      else if (p.statut === 'JUSTIFIE') t.J++;
      const tot = t.P + t.A + t.R + t.J;
      t.rate = tot > 0 ? Math.round(((t.P + t.R) / tot) * 100) : 100;
    });
    return map;
  }, [staffList, presences]);

  const categoryOptions: SelectOption[] = [
    { value: 'ALL', label: 'Tout le Personnel (44)' },
    { value: 'ADMIN', label: 'Corps Administratif & Direction' },
    { value: 'ENSEIGNANTS', label: 'Corps Enseignant & Titulaires' },
  ];

  const exportStaffCSV = () => {
    if (!staffList.length) return;
    const monthLabel = monthDate.toLocaleString('fr-FR', { month: 'long', year: 'numeric' });
    const headers = [
      'Matricule',
      'Agent',
      'Fonction / Role',
      ...days.map((d) => `${d.label} ${d.day}`),
      'Presents',
      'Absents',
      'Retards',
      'Justifies',
      'Assiduite (%)',
    ];
    const rows = filteredStaff.map((s) => {
      const t = totalsByStaff.get(s.id) || { P: 0, A: 0, R: 0, J: 0, rate: 100 };
      const fullName = `${s.prenom || ''} ${s.nom || ''}`.trim();
      const dayCols = days.map((d) => {
        const st = getStatus(s.id, d.date);
        return st ? st[0] : '';
      });
      return [
        s.matricule || '',
        `"${fullName}"`,
        `"${(s as any).fonction || s.role || ''}"`,
        ...dayCols,
        t.P,
        t.A,
        t.R,
        t.J,
        `${t.rate}%`,
      ].join(',');
    });
    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Pointage_Personnel_${monthLabel.replace(/\s+/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* BARRE DE PILOTAGE PERSONNEL */}
      <div
        className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 p-4 border shadow-2xs"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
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
              <span>Registre Journalier RH</span>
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
              <span>Grille Mensuelle RH</span>
            </button>
          </div>

          <CustomSelect
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={categoryOptions}
            className="w-64"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'journalier' ? (
            <div className="flex items-center border" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
              <button
                type="button"
                onClick={() => setSelectedDate((d) => shiftISODate(d, -1))}
                className="h-9 px-2.5 hover:bg-slate-500/10 cursor-pointer flex items-center"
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
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center border h-9" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
              <button
                type="button"
                onClick={() => setMonthDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
                className="h-full px-2.5 hover:bg-slate-500/10 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 text-xs font-bold min-w-[130px] text-center capitalize" style={{ color: 'var(--text-primary)' }}>
                {monthDate.toLocaleString('fr-FR', { month: 'long', year: 'numeric' })}
              </span>
              <button
                type="button"
                onClick={() => setMonthDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
                className="h-full px-2.5 hover:bg-slate-500/10 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={exportStaffCSV}
            className="h-9 px-3 border text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-500/10 cursor-pointer"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            <Download className="w-3.5 h-3.5 text-indigo-500" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* CARTES KPI DU PERSONNEL */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
        <div
          onClick={() => setStatusFilter('ALL')}
          className="p-3 border cursor-pointer"
          style={{ background: 'var(--bg-surface)', borderColor: statusFilter === 'ALL' ? '#6366f1' : 'var(--border)' }}
        >
          <p className="text-[10px] font-bold uppercase text-slate-500">Effectif RH</p>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>{staffList.length}</span>
            <span className="text-[11px] font-semibold text-indigo-600">{dayStats.marked}/{staffList.length} pointés</span>
          </div>
        </div>
        <div
          onClick={() => setStatusFilter('UNMARKED')}
          className="p-3 border cursor-pointer"
          style={{ background: 'var(--bg-surface)', borderColor: statusFilter === 'UNMARKED' ? '#64748b' : 'var(--border)' }}
        >
          <p className="text-[10px] font-bold uppercase text-slate-500">Non pointés</p>
          <p className="text-lg font-bold text-slate-600 dark:text-slate-300 mt-1">{dayStats.unmarked}</p>
        </div>
        <div
          onClick={() => setStatusFilter('PRESENT')}
          className="p-3 border cursor-pointer"
          style={{ background: 'var(--bg-surface)', borderColor: statusFilter === 'PRESENT' ? '#10b981' : 'var(--border)' }}
        >
          <p className="text-[10px] font-bold uppercase text-emerald-600">Présents (P)</p>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-lg font-bold text-emerald-600">{dayStats.present}</span>
            <span className="text-[11px] font-semibold text-emerald-600">{dayStats.rate}%</span>
          </div>
        </div>
        <div
          onClick={() => setStatusFilter('ABSENT')}
          className="p-3 border cursor-pointer"
          style={{ background: 'var(--bg-surface)', borderColor: statusFilter === 'ABSENT' ? '#ef4444' : 'var(--border)' }}
        >
          <p className="text-[10px] font-bold uppercase text-rose-600">Absents (A)</p>
          <p className="text-lg font-bold text-rose-600 mt-1">{dayStats.absent}</p>
        </div>
        <div
          onClick={() => setStatusFilter('RETARD')}
          className="p-3 border cursor-pointer"
          style={{ background: 'var(--bg-surface)', borderColor: statusFilter === 'RETARD' ? '#f59e0b' : 'var(--border)' }}
        >
          <p className="text-[10px] font-bold uppercase text-amber-600">Retards (R)</p>
          <p className="text-lg font-bold text-amber-600 mt-1">{dayStats.retard}</p>
        </div>
        <div
          onClick={() => setStatusFilter('JUSTIFIE')}
          className="p-3 border cursor-pointer"
          style={{ background: 'var(--bg-surface)', borderColor: statusFilter === 'JUSTIFIE' ? '#0ea5e9' : 'var(--border)' }}
        >
          <p className="text-[10px] font-bold uppercase text-sky-600">Justifiés / Congé</p>
          <p className="text-lg font-bold text-sky-600 mt-1">{dayStats.justifie}</p>
        </div>
      </div>

      {/* RECHERCHE & ACTIONS EN LOT PERSONNEL */}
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
            placeholder="Rechercher un enseignant ou cadre par nom, matricule, fonction..."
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

        {viewMode === 'journalier' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving || dayStats.unmarked === 0}
              onClick={() => markDayAllStaffPresent(selectedDate, false)}
              className="h-9 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Pointer le reste Présent à 07:30 ({dayStats.unmarked})</span>
            </button>
            {dayStats.marked > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => resetDayStaffPresences(selectedDate)}
                className="h-9 px-3 border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Réinitialiser le jour</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* VUE 1 : REGISTRE JOURNALIER DU PERSONNEL */}
      {viewMode === 'journalier' ? (
        <div className="border overflow-hidden shadow-2xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr style={{ background: 'var(--bg-sunken)', borderBottom: '1px solid var(--border)' }}>
                  <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-slate-500">Agent / Enseignant</th>
                  <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-slate-500">Fonction & Affectation</th>
                  <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-slate-500 text-center w-80">
                    Pointage du {selectedDate}
                  </th>
                  <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-slate-500">
                    Heure d'arrivée / Motif
                  </th>
                  <th className="px-3 py-2.5 text-[11px] font-bold uppercase text-slate-500 text-center w-36">
                    Cumul Mois (P / A / R)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                {filteredStaff.map((s) => {
                  const rec = getRecord(s.id, selectedDate);
                  const st = rec?.statut || null;
                  const t = totalsByStaff.get(s.id) || { P: 0, A: 0, R: 0, J: 0, rate: 100 };

                  return (
                    <tr key={s.id} className="hover:bg-slate-500/5 transition-colors">
                      <td className="px-3 py-2">
                        <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {s.titreOfficiel || `${s.prenom || ''} ${s.nom}`}
                        </p>
                        <p className="text-[10.5px] font-mono text-slate-400">{s.matricule || s.id}</p>
                      </td>
                      <td className="px-3 py-2">
                        <p className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold">
                          {(s as any).fonction || s.role}
                        </p>
                        <p className="text-[10.5px] text-slate-500 truncate max-w-[240px]">
                          {s.specialite || (s.cyclesAssignes || []).join(', ')}
                        </p>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              setDirectStaffStatus(s.id, selectedDate, st === 'PRESENT' ? null : 'PRESENT', {
                                heureArrivee: '07:30',
                              })
                            }
                            className={`h-7 px-2.5 text-[11px] font-bold border transition-colors cursor-pointer flex items-center gap-1 ${
                              st === 'PRESENT'
                                ? 'bg-emerald-600 text-white border-emerald-700'
                                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-500'
                            }`}
                          >
                            <Check className="w-3 h-3" />
                            <span>Présent</span>
                          </button>

                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => setDirectStaffStatus(s.id, selectedDate, st === 'ABSENT' ? null : 'ABSENT')}
                            className={`h-7 px-2.5 text-[11px] font-bold border transition-colors cursor-pointer flex items-center gap-1 ${
                              st === 'ABSENT'
                                ? 'bg-rose-600 text-white border-rose-700'
                                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-rose-500'
                            }`}
                          >
                            <UserX className="w-3 h-3" />
                            <span>Absent</span>
                          </button>

                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => {
                              if (st === 'RETARD') {
                                setDirectStaffStatus(s.id, selectedDate, null);
                              } else {
                                setDetailModal({ staffId: s.id, date: selectedDate, targetStatus: 'RETARD' });
                                setArrivalTimeText(rec?.heureArrivee || '08:05');
                                setMotifText(rec?.motif || '');
                              }
                            }}
                            className={`h-7 px-2.5 text-[11px] font-bold border transition-colors cursor-pointer flex items-center gap-1 ${
                              st === 'RETARD'
                                ? 'bg-amber-600 text-white border-amber-700'
                                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-500'
                            }`}
                          >
                            <Clock className="w-3 h-3" />
                            <span>Retard</span>
                          </button>

                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => {
                              if (st === 'JUSTIFIE') {
                                setDirectStaffStatus(s.id, selectedDate, null);
                              } else {
                                setDetailModal({ staffId: s.id, date: selectedDate, targetStatus: 'JUSTIFIE' });
                                setMotifText(rec?.motif || '');
                              }
                            }}
                            className={`h-7 px-2.5 text-[11px] font-bold border transition-colors cursor-pointer flex items-center gap-1 ${
                              st === 'JUSTIFIE'
                                ? 'bg-sky-600 text-white border-sky-700'
                                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-sky-500'
                            }`}
                          >
                            <FileText className="w-3 h-3" />
                            <span>Justifié</span>
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          {rec?.heureArrivee && (
                            <span className="px-2 py-0.5 text-[10.5px] font-mono font-bold bg-slate-500/10 border" style={{ borderColor: 'var(--border)' }}>
                              {rec.heureArrivee}
                            </span>
                          )}
                          {rec?.motif ? (
                            <span className="text-xs text-slate-600 dark:text-slate-300 truncate max-w-[200px]" title={rec.motif}>
                              {rec.motif}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold">
                          <span className="px-1.5 py-0.5 bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                            P:{t.P}
                          </span>
                          <span className="px-1.5 py-0.5 bg-rose-500/10 text-rose-600 border border-rose-500/20">
                            A:{t.A}
                          </span>
                          <span className="px-1.5 py-0.5 bg-amber-500/10 text-amber-600 border border-amber-500/20">
                            R:{t.R}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* VUE 2 : GRILLE MENSUELLE DU PERSONNEL */
        <div className="border overflow-hidden shadow-2xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
          <div className="overflow-x-auto">
            <table className="w-full text-[10px] sm:text-xs border-collapse">
              <thead>
                <tr style={{ background: 'var(--bg-sunken)' }}>
                  <th
                    className="sticky left-0 z-10 min-w-[185px] px-3 py-2 text-left font-bold border-r"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
                  >
                    Agent / Enseignant ({filteredStaff.length})
                  </th>
                  {days.map((d) => (
                    <th
                      key={d.date}
                      onClick={() => !d.isSunday && markDayAllStaffPresent(d.date, false)}
                      className={`min-w-[30px] px-0.5 py-1.5 text-center font-bold border-r ${
                        d.isSunday ? 'opacity-50' : 'cursor-pointer hover:bg-indigo-500/15'
                      }`}
                      style={{ borderColor: 'var(--border)' }}
                      title={d.isSunday ? 'Dimanche' : `Pointer tout le personnel PRÉSENT le ${d.date}`}
                    >
                      <div className="text-[9.5px]">{d.label}</div>
                      <div className={d.isSunday ? 'text-rose-500' : ''}>{d.day}</div>
                    </th>
                  ))}
                  <th className="min-w-[34px] px-1 py-2 text-center font-bold text-emerald-600 border-r" style={{ borderColor: 'var(--border)' }}>P</th>
                  <th className="min-w-[34px] px-1 py-2 text-center font-bold text-rose-600 border-r" style={{ borderColor: 'var(--border)' }}>A</th>
                  <th className="min-w-[34px] px-1 py-2 text-center font-bold text-amber-600 border-r" style={{ borderColor: 'var(--border)' }}>R</th>
                  <th className="min-w-[34px] px-1 py-2 text-center font-bold text-sky-600 border-r" style={{ borderColor: 'var(--border)' }}>J</th>
                  <th className="min-w-[50px] px-1.5 py-2 text-center font-bold text-indigo-600">Taux</th>
                </tr>
              </thead>
              <tbody>
                {filteredStaff.map((s, i) => {
                  const t = totalsByStaff.get(s.id) || { P: 0, A: 0, R: 0, J: 0, rate: 100 };
                  return (
                    <tr key={s.id} className={i % 2 === 0 ? '' : 'bg-slate-500/5'}>
                      <td
                        className="sticky left-0 z-10 px-3 py-1.5 font-semibold border-r"
                        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
                      >
                        <div className="truncate max-w-[175px]">{s.titreOfficiel || `${s.prenom || ''} ${s.nom}`}</div>
                      </td>
                      {days.map((d) => {
                        const st = getStatus(s.id, d.date);
                        const idx = STATUS_CYCLE.indexOf(st);
                        const next = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];
                        return (
                          <td key={`${s.id}-${d.date}`} className="px-0.5 py-1 text-center border-r" style={{ borderColor: 'var(--border)' }}>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => setDirectStaffStatus(s.id, d.date, next)}
                              className={`w-6 h-6 flex items-center justify-center text-[10px] font-bold border cursor-pointer ${
                                st === 'PRESENT'
                                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                  : st === 'ABSENT'
                                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300'
                                  : st === 'RETARD'
                                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                                  : st === 'JUSTIFIE'
                                  ? 'bg-sky-500/15 border-sky-500/40 text-sky-700 dark:text-sky-300'
                                  : 'border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {st ? st[0] : ''}
                            </button>
                          </td>
                        );
                      })}
                      <td className="px-1 py-1.5 text-center font-bold text-emerald-600 border-r" style={{ borderColor: 'var(--border)' }}>{t.P}</td>
                      <td className="px-1 py-1.5 text-center font-bold text-rose-600 border-r" style={{ borderColor: 'var(--border)' }}>{t.A}</td>
                      <td className="px-1 py-1.5 text-center font-bold text-amber-600 border-r" style={{ borderColor: 'var(--border)' }}>{t.R}</td>
                      <td className="px-1 py-1.5 text-center font-bold text-sky-600 border-r" style={{ borderColor: 'var(--border)' }}>{t.J}</td>
                      <td className="px-1.5 py-1.5 text-center font-bold text-emerald-600">{t.rate}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL RETARD / JUSTIFICATION PERSONNEL */}
      {detailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setDetailModal(null)}>
          <div
            className="border p-5 w-full max-w-md shadow-2xl space-y-4"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border)' }}>
              <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                {detailModal.targetStatus === 'RETARD' ? "Enregistrer l'heure d'arrivée (Retard)" : "Justification d'absence / Congé"}
              </h3>
              <button type="button" onClick={() => setDetailModal(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {detailModal.targetStatus === 'RETARD' && (
              <div className="space-y-1">
                <label className="block text-xs font-semibold">Heure d'arrivée *</label>
                <input
                  type="time"
                  value={arrivalTimeText}
                  onChange={(e) => setArrivalTimeText(e.target.value)}
                  className="w-full"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-semibold">Motif / Observation</label>
              <textarea
                rows={3}
                value={motifText}
                onChange={(e) => setMotifText(e.target.value)}
                placeholder="Ex: Mission officielle, autorisation Préfet, congé médical..."
                className="w-full"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="h-9 px-4 border text-xs font-bold cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={async () => {
                  await setDirectStaffStatus(detailModal.staffId, detailModal.date, detailModal.targetStatus, {
                    heureArrivee: detailModal.targetStatus === 'RETARD' ? arrivalTimeText : undefined,
                    motif: motifText.trim() || undefined,
                  });
                  setDetailModal(null);
                  setMotifText('');
                }}
                className="h-9 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                Valider
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
