import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Save,
  RefreshCw,
  UserCheck,
  AlertCircle,
  BookOpen,
} from 'lucide-react';
import { lanRequest } from '../lanClient';

interface TeacherClass {
  id: string;
  nom: string;
  cycle_id: string;
  option_code: string;
  salle: string;
}

interface TeacherSubject {
  id: string;
  code: string;
  nom: string;
  maxScore: number;
  cycleCode: string;
}

interface StudentItem {
  id: string;
  registration_number: string;
  prenom: string;
  nom: string;
  postnom: string;
  sexe: string;
}

interface PresenceItem {
  eleve_id: string;
  statut: 'PRESENT' | 'ABSENT' | 'RETARD' | 'EXCUSE';
}

interface CoteItem {
  eleve_id: string;
  matiere_id: string;
  periode: string;
  type: string;
  score: number;
  max_score: number;
}

interface Props {
  activeSection: 'attendance' | 'grades';
}

const PERIODES = [
  { value: '1ERE_PERIODE', label: '1ère Période' },
  { value: '2EME_PERIODE', label: '2ème Période' },
  { value: 'EXAMEN_S1', label: 'Examen S1' },
  { value: '3EME_PERIODE', label: '3ème Période' },
  { value: '4EME_PERIODE', label: '4ème Période' },
  { value: 'EXAMEN_S2', label: 'Examen S2' },
];

export const TeacherMobileView: React.FC<Props> = ({ activeSection }) => {
  const [classes, setClasses] = useState<TeacherClass[]>([]);
  const [subjects, setSubjects] = useState<TeacherSubject[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [selectedPeriode, setSelectedPeriode] = useState('1ERE_PERIODE');
  const [today, setToday] = useState(() => new Date().toISOString().slice(0, 10));

  const [presenceMap, setPresenceMap] = useState<Record<string, 'PRESENT' | 'ABSENT' | 'RETARD'>>({});
  const [gradeDrafts, setGradeDrafts] = useState<Record<string, string>>({});
  const [lockedGrades, setLockedGrades] = useState<Record<string, number>>({});

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const draftStorageKey = useMemo(
    () => `ecolisa_mob_grades_${selectedClassId}_${selectedSubjectId}_${selectedPeriode}`,
    [selectedClassId, selectedSubjectId, selectedPeriode]
  );

  const loadContext = useCallback(async (clsId = selectedClassId) => {
    setLoading(true);
    setFeedback(null);
    try {
      const qs = new URLSearchParams({ date: today });
      if (clsId) qs.set('classId', clsId);
      const res = await lanRequest<{
        classes: TeacherClass[];
        subjects: TeacherSubject[];
        students: StudentItem[];
        todayPresences: PresenceItem[];
        existingCotes: CoteItem[];
      }>(`/api/lan/teacher/context?${qs.toString()}`);

      setClasses(res.classes || []);
      setSubjects(res.subjects || []);

      const nextClassId = clsId || res.classes?.[0]?.id || '';
      if (!clsId && nextClassId) {
        setSelectedClassId(nextClassId);
        // Recharger immédiatement les élèves de la première classe
        const res2 = await lanRequest<{
          students: StudentItem[];
          todayPresences: PresenceItem[];
          existingCotes: CoteItem[];
        }>(`/api/lan/teacher/context?date=${encodeURIComponent(today)}&classId=${encodeURIComponent(nextClassId)}`);
        applyClassData(res2.students || [], res2.todayPresences || [], res2.existingCotes || []);
      } else {
        applyClassData(res.students || [], res.todayPresences || [], res.existingCotes || []);
      }

      if (!selectedSubjectId && res.subjects?.length) {
        setSelectedSubjectId(res.subjects[0].id);
      }
    } catch (e: any) {
      setFeedback({ type: 'err', text: e?.message || 'Erreur de chargement.' });
    } finally {
      setLoading(false);
    }
  }, [selectedClassId, selectedSubjectId, today]);

  const applyClassData = (
    stList: StudentItem[],
    presList: PresenceItem[],
    cotesList: CoteItem[]
  ) => {
    setStudents(stList);
    const pMap: Record<string, 'PRESENT' | 'ABSENT' | 'RETARD'> = {};
    for (const s of stList) pMap[s.id] = 'PRESENT';
    for (const p of presList) {
      if (p.statut === 'ABSENT' || p.statut === 'RETARD' || p.statut === 'PRESENT') {
        pMap[p.eleve_id] = p.statut;
      }
    }
    setPresenceMap(pMap);

    const existing: Record<string, number> = {};
    for (const c of cotesList) {
      if (c.matiere_id === selectedSubjectId && c.periode === selectedPeriode) {
        existing[c.eleve_id] = c.score;
      }
    }
    setLockedGrades(existing);
  };

  useEffect(() => {
    loadContext(selectedClassId);
  }, [selectedClassId, today]);

  // Restaurer le brouillon automatique local des notes
  useEffect(() => {
    if (!selectedClassId || !selectedSubjectId) return;
    try {
      const saved = localStorage.getItem(draftStorageKey);
      if (saved) {
        setGradeDrafts(JSON.parse(saved));
        return;
      }
    } catch {}
    const init: Record<string, string> = {};
    for (const [elId, sc] of Object.entries(lockedGrades)) {
      init[elId] = String(sc);
    }
    setGradeDrafts(init);
  }, [draftStorageKey, lockedGrades]);

  const currentSubject = subjects.find((s) => s.id === selectedSubjectId);
  const maxScore = currentSubject?.maxScore || 20;

  const handleGradeChange = (eleveId: string, val: string) => {
    setGradeDrafts((prev) => {
      const next = { ...prev, [eleveId]: val };
      try {
        localStorage.setItem(draftStorageKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleSaveAttendance = async () => {
    if (!selectedClassId || students.length === 0) return;
    setSaving(true);
    setFeedback(null);
    try {
      const items = students.map((s) => ({
        eleveId: s.id,
        statut: presenceMap[s.id] || 'PRESENT',
      }));
      const res = await lanRequest<{ saved: number; presents: number; absents: number }>(
        '/api/lan/teacher/presences',
        {
          method: 'POST',
          body: JSON.stringify({ classId: selectedClassId, date: today, items }),
        }
      );
      setFeedback({
        type: 'ok',
        text: `Appel synchronisé : ${res.presents} présent(s), ${res.absents} absent(s).`,
      });
    } catch (e: any) {
      setFeedback({ type: 'err', text: e?.message || 'Échec de l’enregistrement.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveGrades = async () => {
    if (!selectedClassId || !selectedSubjectId) return;
    setSaving(true);
    setFeedback(null);
    try {
      const entries = Object.entries(gradeDrafts)
        .filter(([, v]) => v !== '' && !Number.isNaN(Number(v)))
        .map(([eleveId, score]) => ({ eleveId, score: Number(score) }));

      if (entries.length === 0) {
        setFeedback({ type: 'err', text: 'Saisissez au moins une note avant d’enregistrer.' });
        setSaving(false);
        return;
      }

      const res = await lanRequest<{ savedCount: number; lockedSkipped: number }>(
        '/api/lan/teacher/grades',
        {
          method: 'POST',
          body: JSON.stringify({
            classId: selectedClassId,
            matiereId: selectedSubjectId,
            periode: selectedPeriode,
            type: selectedPeriode.startsWith('EXAMEN') ? 'EXAMEN' : 'INTERROGATION',
            maxScore,
            entries,
          }),
        }
      );

      try {
        localStorage.removeItem(draftStorageKey);
      } catch {}

      const extra = res.lockedSkipped > 0
        ? ` (${res.lockedSkipped} note(s) déjà verrouillée(s) requièrent une approbation Direction)`
        : '';
      setFeedback({
        type: 'ok',
        text: `${res.savedCount} cote(s) synchronisée(s) avec le PC central${extra}.`,
      });
      await loadContext(selectedClassId);
    } catch (e: any) {
      setFeedback({ type: 'err', text: e?.message || 'Erreur lors de la synchronisation.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 pb-24 max-w-3xl mx-auto space-y-4">
      {/* Sélecteur de classe commun */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-500">Classe</label>
          <button
            type="button"
            onClick={() => loadContext(selectedClassId)}
            className="text-xs font-semibold text-indigo-600 flex items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
        </div>

        <select
          value={selectedClassId}
          onChange={(e) => setSelectedClassId(e.target.value)}
          className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white"
        >
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nom} {c.salle ? `(${c.salle})` : ''}
            </option>
          ))}
        </select>

        {activeSection === 'attendance' ? (
          <div className="flex items-center justify-between gap-2">
            <input
              type="date"
              value={today}
              onChange={(e) => setToday(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            />
            <button
              type="button"
              onClick={() => {
                const all: Record<string, 'PRESENT'> = {};
                students.forEach((s) => (all[s.id] = 'PRESENT'));
                setPresenceMap(all);
              }}
              className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold"
            >
              Tous présents
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nom} (/{s.maxScore})
                </option>
              ))}
            </select>
            <select
              value={selectedPeriode}
              onChange={(e) => setSelectedPeriode(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            >
              {PERIODES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-semibold flex items-center gap-2 border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* LISTE DES ÉLÈVES */}
      {students.length === 0 ? (
        <div className="p-8 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-500">
          {loading ? 'Chargement des élèves...' : 'Aucun élève actif dans cette classe.'}
        </div>
      ) : activeSection === 'attendance' ? (
        <>
          <div className="space-y-2">
            {students.map((st, idx) => {
              const stVal = presenceMap[st.id] || 'PRESENT';
              return (
                <div
                  key={st.id}
                  className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {idx + 1}. {st.nom} {st.postnom || ''} {st.prenom}
                    </p>
                    <p className="text-[11px] text-slate-400">{st.registration_number || '—'}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {(['PRESENT', 'ABSENT', 'RETARD'] as const).map((status) => {
                      const active = stVal === status;
                      const label = status === 'PRESENT' ? 'P' : status === 'ABSENT' ? 'A' : 'R';
                      const cls =
                        status === 'PRESENT'
                          ? active
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                          : status === 'ABSENT'
                          ? active
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                          : active
                          ? 'bg-amber-500 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500';
                      return (
                        <button
                          key={status}
                          type="button"
                          onClick={() => setPresenceMap((p) => ({ ...p, [st.id]: status }))}
                          className={`w-10 h-10 rounded-xl font-black text-xs transition active:scale-95 ${cls}`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveAttendance}
            className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-lg shadow-indigo-600/25 flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <UserCheck className="w-4 h-4" />
            <span>{saving ? 'Synchronisation...' : 'Enregistrer l’appel sur le PC central'}</span>
          </button>
        </>
      ) : (
        <>
          <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-[11px] font-medium flex items-center gap-2">
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>Brouillon automatique actif sur votre téléphone · Barème : /{maxScore}</span>
          </div>

          <div className="space-y-2">
            {students.map((st, idx) => {
              const val = gradeDrafts[st.id] ?? '';
              return (
                <div
                  key={st.id}
                  className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {idx + 1}. {st.nom} {st.postnom || ''} {st.prenom}
                    </p>
                    <p className="text-[11px] text-slate-400">{st.registration_number || '—'}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={maxScore}
                      step="0.5"
                      placeholder="—"
                      value={val}
                      onChange={(e) => handleGradeChange(st.id, e.target.value)}
                      className="w-20 h-10 px-2.5 text-center rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-black text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <span className="text-xs font-bold text-slate-400">/{maxScore}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveGrades}
            className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-lg shadow-indigo-600/25 flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Synchronisation...' : 'Synchroniser les cotes vers le PC central'}</span>
          </button>
        </>
      )}
    </div>
  );
};
