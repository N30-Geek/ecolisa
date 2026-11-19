import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen, Calendar, CheckCircle2, ClipboardCheck, Clock,
  FileText, GraduationCap, Lock, RotateCcw, School, ShieldAlert,
  ShieldCheck, Unlock, UserCheck, Users, Award, Flag
} from 'lucide-react';
import { LocalDatabaseService, UserSession } from '../../services/localDatabase';
import {
  ClasseScolaire, Cote, Discipline, Eleve, EpreuveScolaire,
  MembrePersonnel, Presence, RôleSystème, ScheduleSlot
} from '../../types';
import { GradeUnlockRequest } from '../../utils/gradePermissions';
import { ROLE_DETAILS, ROLE_REQUIRED_DOCUMENTS } from '../../utils/permissions';

interface HierarchicalRoleDashboardProps {
  userRole: RôleSystème;
  activeSchoolYear?: string;
  onNavigate?: (tab: string) => void;
}

export const HierarchicalRoleDashboard: React.FC<HierarchicalRoleDashboardProps> = ({
  userRole,
  activeSchoolYear,
  onNavigate,
}) => {
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [classes, setClasses] = useState<ClasseScolaire[]>([]);
  const [subjects, setSubjects] = useState<Discipline[]>([]);
  const [teachers, setTeachers] = useState<MembrePersonnel[]>([]);
  const [students, setStudents] = useState<Eleve[]>([]);
  const [schedules, setSchedules] = useState<ScheduleSlot[]>([]);
  const [epreuves, setEpreuves] = useState<EpreuveScolaire[]>([]);
  const [cotes, setCotes] = useState<Cote[]>([]);
  const [presences, setPresences] = useState<Presence[]>([]);
  const [unlockRequests, setUnlockRequests] = useState<GradeUnlockRequest[]>([]);
  const [schoolYearName, setSchoolYearName] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const user = LocalDatabaseService.getCurrentUser();
      setCurrentUser(user);
      const [cls, subs, stf, elvs, sched, eps, cots, pres, years, reqs] = await Promise.all([
        LocalDatabaseService.getClasses().catch(() => []),
        LocalDatabaseService.getSubjects().catch(() => []),
        LocalDatabaseService.getStaff().catch(() => []),
        LocalDatabaseService.getEleves().catch(() => []),
        LocalDatabaseService.getSchedules({ schoolYearId: activeSchoolYear }).catch(() => []),
        LocalDatabaseService.getEpreuves().catch(() => []),
        LocalDatabaseService.getCotes().catch(() => []),
        LocalDatabaseService.getPresences().catch(() => []),
        LocalDatabaseService.getSchoolYears().catch(() => []),
        LocalDatabaseService.getConfig('grade_unlock_requests').catch(() => []),
      ]);

      const activeYear =
        (years || []).find(y => y.id === activeSchoolYear) ||
        (years || []).find(y => y.statut === 'EN_COURS') ||
        (years || [])[0];
      setSchoolYearName(activeYear?.nom || activeYear?.id || 'Année scolaire');

      setClasses(cls || []);
      setSubjects(subs || []);
      setTeachers(stf || []);
      setStudents(elvs || []);
      setSchedules(sched || []);
      setEpreuves(eps || []);
      setCotes(cots || []);
      setPresences(pres || []);
      setUnlockRequests(Array.isArray(reqs) ? reqs : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeSchoolYear, userRole]);

  const handleDecideUnlockRequest = async (reqId: string, decision: 'AUTORISEE' | 'REFUSEE') => {
    const deciderName = currentUser?.nom || ROLE_DETAILS[userRole]?.label || 'Direction';
    const nextList = unlockRequests.map(r =>
      r.id === reqId
        ? { ...r, statut: decision, decidedByNom: deciderName, decidedAt: new Date().toISOString() }
        : r
    );
    setUnlockRequests(nextList);
    await LocalDatabaseService.setConfig('grade_unlock_requests', nextList);
  };

  const pendingUnlockRequests = useMemo(
    () => unlockRequests.filter(r => r.statut === 'EN_ATTENTE'),
    [unlockRequests]
  );

  const assignedSubjectsCount = useMemo(
    () => subjects.filter(s => Boolean(s.enseignantId || s.enseignantNom)).length,
    [subjects]
  );

  const titularizedClassesCount = useMemo(
    () => classes.filter(c => Boolean(c.professeurTitulaire && c.professeurTitulaire.trim())).length,
    [classes]
  );

  const todayIso = useMemo(() => new Date().toISOString().split('T')[0], []);
  const todayPresences = useMemo(
    () => presences.filter(p => String((p as any).datePresence || (p as any).date || (p as any).datePointage || '').startsWith(todayIso)),
    [presences, todayIso]
  );
  const todayAbsencesCount = useMemo(
    () => todayPresences.filter(p => p.statut === 'ABSENT').length,
    [todayPresences]
  );
  const todayLateCount = useMemo(
    () => todayPresences.filter(p => p.statut === 'RETARD').length,
    [todayPresences]
  );

  const roleInfo = ROLE_DETAILS[userRole] || ROLE_DETAILS.DIRECTEUR_ETUDES;
  const requiredDocs = ROLE_REQUIRED_DOCUMENTS[userRole] || [];
  const isDisciplineRole = userRole === 'DIRECTEUR_DISCIPLINE';
  const isSecretaireRole = userRole === 'SECRETAIRE';
  const isPedagogicalDirector =
    userRole === 'DIRECTEUR_ETUDES' ||
    userRole === 'CENSEUR' ||
    userRole === 'PREFET_DIRECTEUR' ||
    userRole === 'DIRECTEUR_ECOLE';

  if (loading) {
    return (
      <div className="p-6 max-w-6xl mx-auto space-y-4 animate-fade-in">
        <div className="h-16 bg-slate-200 dark:bg-slate-800 rounded-xl animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-24 bg-slate-200 dark:bg-slate-800 rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 max-w-6xl mx-auto space-y-5 animate-fade-in pb-14">
      {/* ═══ EN-TÊTE HIÉRARCHIQUE MINIMALISTE & PROPRE ═══ */}
      <div
        className="p-4 sm:p-5 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-4"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-3.5">
          <div className={`w-11 h-11 rounded-xl text-white font-black text-sm flex items-center justify-center shrink-0 ${
            isDisciplineRole ? 'bg-amber-600' : isSecretaireRole ? 'bg-teal-600' : 'bg-indigo-600'
          }`}>
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base font-black tracking-tight" style={{ color: 'var(--text-primary)' }}>
                {currentUser?.nom || roleInfo.label}
              </h1>
              <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                {roleInfo.label} · Norme EPST RDC
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                {schoolYearName}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isDisciplineRole
                ? "Responsable du maintien de l'ordre, du Règlement d'Ordre Intérieur (ROI), de la ponctualité et des présences."
                : isSecretaireRole
                ? "Responsable des inscriptions, de la tenue des dossiers administratifs des élèves et des attestations scolaires."
                : "Responsable technique de l'enseignement : attribution des cours, grilles horaires, évaluations et centralisation des cotes."}
            </p>
          </div>
        </div>

        {/* Actions Rapides selon le Niveau Hiérarchique */}
        <div className="flex flex-wrap items-center gap-2">
          {isPedagogicalDirector && (
            <>
              <button
                onClick={() => onNavigate?.('subjects')}
                className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Affecter les Cours</span>
              </button>
              <button
                onClick={() => onNavigate?.('schedule')}
                className="px-3 py-2 rounded-lg border text-xs font-bold flex items-center gap-1.5 hover:bg-slate-500/10 cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                <span>Grilles Horaires</span>
              </button>
              <button
                onClick={() => onNavigate?.('grades')}
                className="px-3 py-2 rounded-lg border text-xs font-bold flex items-center gap-1.5 hover:bg-slate-500/10 cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                <GraduationCap className="w-3.5 h-3.5 text-emerald-500" />
                <span>Contrôle des Cotes</span>
              </button>
            </>
          )}

          {isDisciplineRole && (
            <>
              <button
                onClick={() => onNavigate?.('pointage')}
                className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>Contrôle des Présences</span>
              </button>
              <button
                onClick={() => onNavigate?.('students')}
                className="px-3 py-2 rounded-lg border text-xs font-bold flex items-center gap-1.5 hover:bg-slate-500/10 cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                <Users className="w-3.5 h-3.5 text-indigo-500" />
                <span>Fiches Élèves</span>
              </button>
              <button
                onClick={() => onNavigate?.('schedule')}
                className="px-3 py-2 rounded-lg border text-xs font-bold flex items-center gap-1.5 hover:bg-slate-500/10 cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                <Flag className="w-3.5 h-3.5 text-amber-500" />
                <span>Rassemblements & Horaires</span>
              </button>
            </>
          )}

          {isSecretaireRole && (
            <>
              <button
                onClick={() => onNavigate?.('students')}
                className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Dossiers & Inscriptions</span>
              </button>
              <button
                onClick={() => onNavigate?.('documents')}
                className="px-3 py-2 rounded-lg border text-xs font-bold flex items-center gap-1.5 hover:bg-slate-500/10 cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                <FileText className="w-3.5 h-3.5 text-teal-500" />
                <span>Attestations & Documents</span>
              </button>
            </>
          )}

          <button
            onClick={loadData}
            className="p-2 rounded-lg border text-slate-500 hover:text-indigo-600 cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
            title="Actualiser"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ═══ INDICATEURS CLÉS ADAPTÉS AU RÔLE HIÉRARCHIQUE ═══ */}
      {isPedagogicalDirector && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div
            onClick={() => onNavigate?.('classes')}
            className="p-3.5 rounded-xl border flex items-center justify-between cursor-pointer hover:border-indigo-500/40"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
          >
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">Classes Titularisées</p>
              <p className="text-xl font-black font-mono mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {titularizedClassesCount} / {classes.length}
              </p>
            </div>
            <UserCheck className="w-5 h-5 text-indigo-500" />
          </div>

          <div
            onClick={() => onNavigate?.('subjects')}
            className="p-3.5 rounded-xl border flex items-center justify-between cursor-pointer hover:border-emerald-500/40"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
          >
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">Cours Attribués</p>
              <p className="text-xl font-black font-mono mt-0.5 text-emerald-600 dark:text-emerald-400">
                {assignedSubjectsCount} / {subjects.length}
              </p>
            </div>
            <BookOpen className="w-5 h-5 text-emerald-500" />
          </div>

          <div
            onClick={() => onNavigate?.('examens')}
            className="p-3.5 rounded-xl border flex items-center justify-between cursor-pointer hover:border-sky-500/40"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
          >
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">Épreuves Programmées</p>
              <p className="text-xl font-black font-mono mt-0.5 text-sky-600 dark:text-sky-400">
                {epreuves.length}
              </p>
            </div>
            <Award className="w-5 h-5 text-sky-500" />
          </div>

          <div
            onClick={() => onNavigate?.('grades')}
            className="p-3.5 rounded-xl border flex items-center justify-between cursor-pointer hover:border-amber-500/40"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
          >
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">Demandes Déverrouillage</p>
              <p className="text-xl font-black font-mono mt-0.5 text-amber-600 dark:text-amber-400">
                {pendingUnlockRequests.length}
              </p>
            </div>
            <Lock className="w-5 h-5 text-amber-500" />
          </div>
        </div>
      )}

      {isDisciplineRole && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div
            onClick={() => onNavigate?.('students')}
            className="p-3.5 rounded-xl border flex items-center justify-between cursor-pointer"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
          >
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">Effectif Encadré</p>
              <p className="text-xl font-black font-mono mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {students.length} élèves
              </p>
            </div>
            <Users className="w-5 h-5 text-indigo-500" />
          </div>

          <div
            onClick={() => onNavigate?.('pointage')}
            className="p-3.5 rounded-xl border flex items-center justify-between cursor-pointer"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
          >
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">Présences du Jour</p>
              <p className="text-xl font-black font-mono mt-0.5 text-emerald-600 dark:text-emerald-400">
                {todayPresences.filter(p => p.statut === 'PRESENT').length}
              </p>
            </div>
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          </div>

          <div
            onClick={() => onNavigate?.('pointage')}
            className="p-3.5 rounded-xl border flex items-center justify-between cursor-pointer"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
          >
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">Absences du Jour</p>
              <p className="text-xl font-black font-mono mt-0.5 text-rose-600 dark:text-rose-400">
                {todayAbsencesCount}
              </p>
            </div>
            <ShieldAlert className="w-5 h-5 text-rose-500" />
          </div>

          <div
            onClick={() => onNavigate?.('pointage')}
            className="p-3.5 rounded-xl border flex items-center justify-between cursor-pointer"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
          >
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">Retards Signalés</p>
              <p className="text-xl font-black font-mono mt-0.5 text-amber-600 dark:text-amber-400">
                {todayLateCount}
              </p>
            </div>
            <Clock className="w-5 h-5 text-amber-500" />
          </div>
        </div>
      )}

      {/* ═══ DEMANDES D'AUTORISATION DE MODIFICATION DE COTES (POUR DIRECTEUR DES ÉTUDES / PRÉFET) ═══ */}
      {isPedagogicalDirector && (
        <div
          className="p-4 sm:p-5 rounded-xl border space-y-3"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-500" />
              <h2 className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                Contrôle Anti-Fraude · Demandes de Modification de Points Enregistrés ({pendingUnlockRequests.length})
              </h2>
            </div>
            <button
              onClick={() => onNavigate?.('grades')}
              className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Ouvrir le Registre des Cotes
            </button>
          </div>

          {pendingUnlockRequests.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">
              Aucune demande de déverrouillage en attente. Toutes les notes enregistrées par les enseignants sont scellées.
            </p>
          ) : (
            <div className="space-y-2">
              {pendingUnlockRequests.map(req => (
                <div
                  key={req.id}
                  className="p-3 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-amber-500/5 border-amber-500/30 text-xs"
                >
                  <div className="space-y-0.5">
                    <p className="font-bold" style={{ color: 'var(--text-primary)' }}>
                      {req.teacherNom} · <span className="text-indigo-600 dark:text-indigo-400">{req.matiereNom} ({req.classeNom})</span>
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      Motif déclaré : « {req.motif} »
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleDecideUnlockRequest(req.id, 'AUTORISEE')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black cursor-pointer flex items-center gap-1"
                    >
                      <Unlock className="w-3.5 h-3.5" /> Autoriser la modification
                    </button>
                    <button
                      onClick={() => handleDecideUnlockRequest(req.id, 'REFUSEE')}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Refuser
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ═══ ATTRIBUTIONS OFFICIELLES & DOCUMENTS RÉGLEMENTAIRES DU POSTE (NORME EPST RDC) ═══ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Colonne Gauche (7 cols) : Attributions & Modules de Pilotage Direct */}
        <div
          className="lg:col-span-7 p-4 rounded-xl border space-y-3"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
        >
          <h3 className="text-xs font-black uppercase tracking-wider border-b pb-2" style={{ color: 'var(--text-primary)', borderColor: 'var(--border)' }}>
            Attributions & Responsabilités Officielles du Poste ({roleInfo.label})
          </h3>

          {isPedagogicalDirector && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div
                onClick={() => onNavigate?.('subjects')}
                className="p-3 rounded-lg border hover:border-indigo-500/40 cursor-pointer space-y-1 bg-slate-500/5"
                style={{ borderColor: 'var(--border)' }}
              >
                <p className="font-bold text-indigo-600 dark:text-indigo-400">1. Attribution des Cours & Titularisation</p>
                <p className="text-[11px] text-slate-500">
                  Répartir les cours par spécialité au Secondaire et désigner le titulaire de chaque cours et de chaque classe.
                </p>
              </div>

              <div
                onClick={() => onNavigate?.('schedule')}
                className="p-3 rounded-lg border hover:border-indigo-500/40 cursor-pointer space-y-1 bg-slate-500/5"
                style={{ borderColor: 'var(--border)' }}
              >
                <p className="font-bold text-indigo-600 dark:text-indigo-400">2. Élaboration des Grilles Horaires</p>
                <p className="text-[11px] text-slate-500">
                  Superviser les vacations Avant-Midi / Après-Midi, contrôler les charges horaires et éliminer les chevauchements.
                </p>
              </div>

              <div
                onClick={() => onNavigate?.('examens')}
                className="p-3 rounded-lg border hover:border-indigo-500/40 cursor-pointer space-y-1 bg-slate-500/5"
                style={{ borderColor: 'var(--border)' }}
              >
                <p className="font-bold text-indigo-600 dark:text-indigo-400">3. Supervision des Interrogations & Examens</p>
                <p className="text-[11px] text-slate-500">
                  Suivre le calendrier des évaluations programmées par les enseignants et veiller à l'avancement des programmes.
                </p>
              </div>

              <div
                onClick={() => onNavigate?.('deliberation')}
                className="p-3 rounded-lg border hover:border-indigo-500/40 cursor-pointer space-y-1 bg-slate-500/5"
                style={{ borderColor: 'var(--border)' }}
              >
                <p className="font-bold text-indigo-600 dark:text-indigo-400">4. Centralisation des Cotes & Délibérations</p>
                <p className="text-[11px] text-slate-500">
                  Valider les fiches de cotation soumises par les titulaires et préparer les jurys de délibération.
                </p>
              </div>
            </div>
          )}

          {isDisciplineRole && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div
                onClick={() => onNavigate?.('pointage')}
                className="p-3 rounded-lg border hover:border-amber-500/40 cursor-pointer space-y-1 bg-slate-500/5"
                style={{ borderColor: 'var(--border)' }}
              >
                <p className="font-bold text-amber-600 dark:text-amber-400">1. Ponctualité & Registres d'Appel</p>
                <p className="text-[11px] text-slate-500">
                  Contrôler quotidiennement les présences, les absences et les retards dès l'entrée des classes.
                </p>
              </div>

              <div
                onClick={() => onNavigate?.('schedule')}
                className="p-3 rounded-lg border hover:border-amber-500/40 cursor-pointer space-y-1 bg-slate-500/5"
                style={{ borderColor: 'var(--border)' }}
              >
                <p className="font-bold text-amber-600 dark:text-amber-400">2. Salut au Drapeau & Pauses</p>
                <p className="text-[11px] text-slate-500">
                  Encadrer les élèves lors du rassemblement matinal, des récréations et à la sortie des vacations.
                </p>
              </div>

              <div
                onClick={() => onNavigate?.('students')}
                className="p-3 rounded-lg border hover:border-amber-500/40 cursor-pointer space-y-1 bg-slate-500/5"
                style={{ borderColor: 'var(--border)' }}
              >
                <p className="font-bold text-amber-600 dark:text-amber-400">3. Règlement d'Ordre Intérieur (ROI)</p>
                <p className="text-[11px] text-slate-500">
                  Veiller au port correct de l'uniforme réglementaire, à la discipline et à la liaison avec les parents.
                </p>
              </div>

              <div
                onClick={() => onNavigate?.('documents')}
                className="p-3 rounded-lg border hover:border-amber-500/40 cursor-pointer space-y-1 bg-slate-500/5"
                style={{ borderColor: 'var(--border)' }}
              >
                <p className="font-bold text-amber-600 dark:text-amber-400">4. Billets d'Entrée / Sortie & Convocations</p>
                <p className="text-[11px] text-slate-500">
                  Émettre les convocations parents et instruire les dossiers pour le conseil de discipline.
                </p>
              </div>
            </div>
          )}

          {isSecretaireRole && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div
                onClick={() => onNavigate?.('students')}
                className="p-3 rounded-lg border hover:border-teal-500/40 cursor-pointer space-y-1 bg-slate-500/5"
                style={{ borderColor: 'var(--border)' }}
              >
                <p className="font-bold text-teal-600 dark:text-teal-400">1. Inscriptions & Réinscriptions</p>
                <p className="text-[11px] text-slate-500">
                  Enregistrer les nouveaux dossiers élèves et tenir à jour le registre matricule.
                </p>
              </div>
              <div
                onClick={() => onNavigate?.('documents')}
                className="p-3 rounded-lg border hover:border-teal-500/40 cursor-pointer space-y-1 bg-slate-500/5"
                style={{ borderColor: 'var(--border)' }}
              >
                <p className="font-bold text-teal-600 dark:text-teal-400">2. Attestations & Correspondances</p>
                <p className="text-[11px] text-slate-500">
                  Délivrer les attestations de fréquentation et préparer les dossiers officiels.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Colonne Droite (5 cols) : Documents Réglementaires EPST & Périmètre d'Accès */}
        <div
          className="lg:col-span-5 p-4 rounded-xl border space-y-3"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
        >
          <h3 className="text-xs font-black uppercase tracking-wider border-b pb-2 flex items-center gap-1.5" style={{ color: 'var(--text-primary)', borderColor: 'var(--border)' }}>
            <FileText className="w-4 h-4 text-indigo-500" />
            <span>Documents Réglementaires Exigés (EPST RDC)</span>
          </h3>

          <ul className="space-y-1.5 text-xs">
            {requiredDocs.map((doc, idx) => (
              <li key={idx} className="flex items-center gap-2 p-2 rounded-lg bg-slate-500/5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{doc}</span>
              </li>
            ))}
          </ul>

          <div className="pt-2 border-t text-[11px] text-slate-500" style={{ borderColor: 'var(--border)' }}>
            <strong>Périmètre hiérarchique du compte :</strong> Accès strictement adapté à vos fonctions ({roleInfo.label}), sans exposition aux paramètres système ni à la comptabilité générale.
          </div>
        </div>
      </div>
    </div>
  );
};
