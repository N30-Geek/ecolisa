import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar, Clock, Users, BookOpen, CheckCircle2, AlertCircle,
  GraduationCap, ArrowRight, School, RotateCcw, Plus, Lock,
  Unlock, ShieldCheck, ClipboardCheck, FileText, UserCheck
} from 'lucide-react';
import { LocalDatabaseService, UserSession } from '../../services/localDatabase';
import { Cote, ClasseScolaire, Discipline, Eleve, MembrePersonnel, ScheduleSlot } from '../../types';
import { GradeUnlockRequest } from '../../utils/gradePermissions';

interface TeacherDashboardProps {
  activeSchoolYear?: string;
  onNavigate?: (tab: string) => void;
}

const DAYS_OF_WEEK = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

const toDayName = (d: Date) => {
  const i = d.getDay();
  return ['Dimanche', ...DAYS_OF_WEEK][i] || 'Lundi';
};

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({ activeSchoolYear, onNavigate }) => {
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [currentStaff, setCurrentStaff] = useState<MembrePersonnel | null>(null);
  const [classes, setClasses] = useState<ClasseScolaire[]>([]);
  const [subjects, setSubjects] = useState<Discipline[]>([]);
  const [students, setStudents] = useState<Eleve[]>([]);
  const [schedules, setSchedules] = useState<ScheduleSlot[]>([]);
  const [cotes, setCotes] = useState<Cote[]>([]);
  const [unlockRequests, setUnlockRequests] = useState<GradeUnlockRequest[]>([]);
  const [schoolYearName, setSchoolYearName] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const user = LocalDatabaseService.getCurrentUser();
      setCurrentUser(user);
      const [staffList, cls, subs, elvs, years, sched, allCotes, savedReqs] = await Promise.all([
        LocalDatabaseService.getStaff().catch(() => []),
        LocalDatabaseService.getClasses().catch(() => []),
        LocalDatabaseService.getSubjects().catch(() => []),
        LocalDatabaseService.getEleves().catch(() => []),
        LocalDatabaseService.getSchoolYears().catch(() => []),
        LocalDatabaseService.getSchedules({ schoolYearId: activeSchoolYear }).catch(() => []),
        LocalDatabaseService.getCotes().catch(() => []),
        LocalDatabaseService.getConfig('grade_unlock_requests').catch(() => []),
      ]);

      const activeYear =
        (years || []).find(y => y.id === activeSchoolYear) ||
        (years || []).find(y => y.statut === 'EN_COURS') ||
        (years || [])[0];
      setSchoolYearName(activeYear?.nom || activeYear?.id || 'Année scolaire');

      let staff: MembrePersonnel | null = null;
      if (user) {
        const userFullName = (user.nom || '').toLowerCase().trim();
        staff =
          (staffList || []).find(
            (s: MembrePersonnel) =>
              (s.email && s.email.toLowerCase() === user.email?.toLowerCase()) ||
              (userFullName &&
                (userFullName === `${(s.prenom || '').toLowerCase().trim()} ${(s.nom || '').toLowerCase().trim()}`.trim() ||
                  userFullName === `${(s.nom || '').toLowerCase().trim()} ${(s.prenom || '').toLowerCase().trim()}`.trim() ||
                  userFullName === (s.nom || '').toLowerCase().trim()))
          ) || null;
      }
      setCurrentStaff(staff);
      setClasses(cls || []);
      setSubjects(subs || []);
      setStudents(elvs || []);
      setUnlockRequests(Array.isArray(savedReqs) ? savedReqs : []);

      const staffFullName = staff ? `${(staff.prenom || '').trim()} ${(staff.nom || '').trim()}`.toLowerCase().trim() : '';
      const staffLastName = staff ? (staff.nom || '').toLowerCase().trim() : '';

      const mySchedule = staff
        ? (sched || []).filter(s => {
            const sid = s.professeurId || '';
            const sname = (s.nomProfesseur || '').toLowerCase().trim();
            if (sid && sid === staff.id) return true;
            if (!sname) return false;
            return sname === staffFullName || (staffLastName.length >= 3 && sname.includes(staffLastName));
          })
        : [];
      setSchedules(mySchedule);

      const myCotes = staff
        ? (allCotes || []).filter(
            c =>
              c.enseignantId === staff?.id ||
              (c.matiereId &&
                (staff?.disciplines || staff?.coursAttribues || []).some(d =>
                  d.toLowerCase().includes(c.matiereId!.toLowerCase())
                ))
          )
        : [];
      setCotes(myCotes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeSchoolYear]);

  const fullName = `${currentStaff?.prenom || ''} ${currentStaff?.nom || ''}`.trim() || currentUser?.nom || 'Enseignant';
  const todayName = useMemo(() => toDayName(new Date()), []);

  // 1. Détection des classes titularisées par cet enseignant (Rôle TITULAIRE ou désigné titulaire d'une classe)
  const titularizedClasses = useMemo(() => {
    if (!currentStaff && !currentUser) return [] as ClasseScolaire[];
    const staffFullLower = fullName.toLowerCase().trim();
    const staffLastLower = (currentStaff?.nom || '').toLowerCase().trim();
    const explicitTitulSet = new Set(
      [
        ...(currentStaff?.classesTitularisees || []),
        currentStaff?.classeTitulaireId || '',
        currentStaff?.salleUniqueId || '',
      ]
        .map(v => v.toLowerCase().trim())
        .filter(Boolean)
    );

    return classes.filter(c => {
      const cNom = c.nom.toLowerCase().trim();
      const cId = c.id.toLowerCase().trim();
      const cTit = (c.professeurTitulaire || '').toLowerCase().trim();
      if (explicitTitulSet.has(cNom) || explicitTitulSet.has(cId)) return true;
      if (cTit && (cTit === staffFullLower || (staffLastLower.length >= 3 && cTit.includes(staffLastLower)))) return true;
      return false;
    });
  }, [classes, currentStaff, currentUser, fullName]);

  const isTitulaire = currentUser?.role === 'TITULAIRE' || Boolean(currentStaff?.estTitulaire) || titularizedClasses.length > 0;

  // 2. Cours titularisés / affectés à cet enseignant
  const myCourses = useMemo(() => {
    const entries: { id: string; nom: string; code?: string; classeLabel: string; maxScore: number; volumeHoraire: number }[] = [];
    const seen = new Set<string>();

    const staffFullLower = fullName.toLowerCase().trim();
    const staffRevLower = `${currentStaff?.nom || ''} ${currentStaff?.prenom || ''}`.toLowerCase().trim();

    // Depuis la table des matières (subjects)
    subjects.forEach(s => {
      const subTeacher = (s.enseignantNom || '').toLowerCase().trim();
      const isMine =
        (currentStaff && s.enseignantId === currentStaff.id) ||
        (subTeacher && (subTeacher === staffFullLower || subTeacher === staffRevLower));
      if (isMine) {
        const clsLabel = s.classeIds && s.classeIds.length > 0 ? s.classeIds.join(', ') : (s.cycleCode || 'Mes classes');
        const key = `${s.nom.toLowerCase()}__${clsLabel.toLowerCase()}`;
        if (!seen.has(key)) {
          seen.add(key);
          entries.push({
            id: s.id,
            nom: s.nom,
            code: s.code,
            classeLabel: clsLabel,
            maxScore: s.maxScore || 20,
            volumeHoraire: s.volumeHoraire || 2,
          });
        }
      }
    });

    // Depuis la fiche RH (coursAttribues)
    (currentStaff?.coursAttribues || currentStaff?.disciplines || []).forEach((raw, idx) => {
      const m = raw.match(/^(.+?)\s*\(([^)]+)\)$/);
      const nom = m ? m[1].trim() : raw.trim();
      const clsLabel = m ? m[2].trim() : (titularizedClasses[0]?.nom || 'Mes classes');
      const key = `${nom.toLowerCase()}__${clsLabel.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        entries.push({
          id: `rh-${idx}`,
          nom,
          classeLabel: clsLabel,
          maxScore: 20,
          volumeHoraire: 2,
        });
      }
    });

    return entries;
  }, [subjects, currentStaff, fullName, titularizedClasses]);

  // 3. Classes et élèves affectés à l'enseignant par ses cours ou sa titularisation
  const assignedClasses = useMemo(() => {
    const classTokens = new Set<string>();
    titularizedClasses.forEach(c => {
      classTokens.add(c.id.toLowerCase());
      classTokens.add(c.nom.toLowerCase());
    });
    (currentStaff?.classesAssignees || []).forEach(c => classTokens.add(c.toLowerCase().trim()));
    myCourses.forEach(mc => {
      mc.classeLabel.split(',').forEach(part => classTokens.add(part.trim().toLowerCase()));
    });
    schedules.forEach(s => {
      if (s.classeId) classTokens.add(s.classeId.toLowerCase());
      if (s.nomClasse) classTokens.add(s.nomClasse.toLowerCase());
    });

    const filtered = classes.filter(c =>
      classTokens.has(c.id.toLowerCase()) ||
      classTokens.has(c.nom.toLowerCase().trim()) ||
      Array.from(classTokens).some(tok => tok.length >= 3 && (c.nom.toLowerCase().includes(tok) || tok.includes(c.nom.toLowerCase())))
    );
    return filtered.length > 0 ? filtered : classes;
  }, [classes, titularizedClasses, currentStaff, myCourses, schedules]);

  const myStudents = useMemo(() => {
    const classNames = new Set(assignedClasses.map(c => c.nom.toLowerCase().trim()));
    const classIds = new Set(assignedClasses.map(c => c.id.toLowerCase().trim()));
    return students.filter(st =>
      classIds.has((st.classId || '').toLowerCase().trim()) ||
      classNames.has((st.nomClasse || '').toLowerCase().trim())
    );
  }, [students, assignedClasses]);

  const todaySchedules = useMemo(
    () => schedules.filter(s => s.jour === todayName).sort((a, b) => a.heureDebut.localeCompare(b.heureDebut)),
    [schedules, todayName]
  );

  const myUnlockRequests = useMemo(() => {
    if (!currentStaff && !currentUser) return [];
    return unlockRequests.filter(
      r => r.teacherId === currentStaff?.id || r.teacherId === currentUser?.id || r.teacherNom.toLowerCase() === fullName.toLowerCase()
    );
  }, [unlockRequests, currentStaff, currentUser, fullName]);

  if (loading) {
    return (
      <div className="p-6 space-y-4 animate-fade-in">
        <div className="h-14 bg-slate-200 dark:bg-slate-800 rounded-xl animate-pulse" />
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
      {/* ═══ EN-TÊTE MINIMALISTE & IDENTITÉ DU COMPTE ENSEIGNANT ═══ */}
      <div
        className="p-4 sm:p-5 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-4"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white font-black text-sm flex items-center justify-center shrink-0">
            {fullName.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base font-black tracking-tight" style={{ color: 'var(--text-primary)' }}>
                {fullName}
              </h1>
              <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase border ${
                isTitulaire
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                  : 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30'
              }`}>
                {isTitulaire ? 'Professeur Titulaire de Classe & Cours' : 'Professeur Titulaire de Cours'}
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                {schoolYearName}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Espace personnel sécurisé · Accès strictement limité à vos cours, vos évaluations et vos élèves affectés.
            </p>
          </div>
        </div>

        {/* Actions Rapides Minimalistes */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onNavigate?.('grades')}
            className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Saisir les Points</span>
          </button>
          <button
            onClick={() => onNavigate?.('examens')}
            className="px-3 py-2 rounded-lg border text-xs font-bold flex items-center gap-1.5 hover:bg-slate-500/10 cursor-pointer transition-colors"
            style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            <Plus className="w-3.5 h-3.5 text-indigo-500" />
            <span>Créer Interrogation / Épreuve</span>
          </button>
          <button
            onClick={() => onNavigate?.('subjects')}
            className="px-3 py-2 rounded-lg border text-xs font-bold flex items-center gap-1.5 hover:bg-slate-500/10 cursor-pointer transition-colors"
            style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            <BookOpen className="w-3.5 h-3.5 text-emerald-500" />
            <span>Mes Cours</span>
          </button>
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

      {/* ═══ 4 INDICATEURS SYNTHÉTIQUES ÉPURÉS ═══ */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div
          onClick={() => onNavigate?.('classes')}
          className="p-3.5 rounded-xl border flex items-center justify-between cursor-pointer hover:border-indigo-500/40 transition-colors"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
        >
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-400">Classes Affectées</p>
            <p className="text-xl font-black font-mono mt-0.5" style={{ color: 'var(--text-primary)' }}>
              {assignedClasses.length}
            </p>
          </div>
          <School className="w-5 h-5 text-indigo-500" />
        </div>

        <div
          onClick={() => onNavigate?.('students')}
          className="p-3.5 rounded-xl border flex items-center justify-between cursor-pointer hover:border-emerald-500/40 transition-colors"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
        >
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-400">Mes Élèves Affectés</p>
            <p className="text-xl font-black font-mono mt-0.5 text-emerald-600 dark:text-emerald-400">
              {myStudents.length}
            </p>
          </div>
          <Users className="w-5 h-5 text-emerald-500" />
        </div>

        <div
          onClick={() => onNavigate?.('subjects')}
          className="p-3.5 rounded-xl border flex items-center justify-between cursor-pointer hover:border-amber-500/40 transition-colors"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
        >
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-400">Cours Titularisés</p>
            <p className="text-xl font-black font-mono mt-0.5 text-amber-600 dark:text-amber-400">
              {myCourses.length}
            </p>
          </div>
          <BookOpen className="w-5 h-5 text-amber-500" />
        </div>

        <div
          onClick={() => onNavigate?.('schedule')}
          className="p-3.5 rounded-xl border flex items-center justify-between cursor-pointer hover:border-sky-500/40 transition-colors"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
        >
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-400">Créneaux Horaires</p>
            <p className="text-xl font-black font-mono mt-0.5 text-sky-600 dark:text-sky-400">
              {schedules.length}
            </p>
          </div>
          <Clock className="w-5 h-5 text-sky-500" />
        </div>
      </div>

      {/* ═══ BLOC TITULARISATION DE CLASSE (SI L'ENSEIGNANT EST TITULAIRE D'UNE CLASSE) ═══ */}
      {isTitulaire && (
        <div
          className="p-4 sm:p-5 rounded-xl border space-y-3 bg-emerald-500/5 border-emerald-500/30"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-emerald-500/20 pb-3">
            <div className="flex items-center gap-2.5">
              <UserCheck className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <h2 className="text-xs font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                  Ma Responsabilité de Titulaire de Classe · {titularizedClasses.map(c => c.nom).join(', ') || 'Classe Titularisée'}
                </h2>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  Obligations officielles EPST RDC du titulaire envers ses élèves et la Direction des Études.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => onNavigate?.('students')}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Dossiers de mes Élèves ({myStudents.length})
              </button>
              <button
                onClick={() => onNavigate?.('pointage')}
                className="px-3 py-1.5 rounded-lg border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-500/10 cursor-pointer"
              >
                Registre d'Appel
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-lg border bg-white/70 dark:bg-slate-900/50 space-y-1" style={{ borderColor: 'var(--border)' }}>
              <p className="font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />
                1. Appel & Discipline de Classe
              </p>
              <p className="text-[11px] text-slate-500">
                Prélever les présences journalières des élèves de votre classe titularisée et veiller au respect du règlement.
              </p>
            </div>

            <div className="p-3 rounded-lg border bg-white/70 dark:bg-slate-900/50 space-y-1" style={{ borderColor: 'var(--border)' }}>
              <p className="font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                <GraduationCap className="w-3.5 h-3.5 text-indigo-600" />
                2. Centralisation & Vérification des Points
              </p>
              <p className="text-[11px] text-slate-500">
                Suivre l'avancement des cotes de votre classe et soumettre les fiches complètes au Directeur des Études.
              </p>
            </div>

            <div className="p-3 rounded-lg border bg-white/70 dark:bg-slate-900/50 space-y-1" style={{ borderColor: 'var(--border)' }}>
              <p className="font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                <FileText className="w-3.5 h-3.5 text-amber-600" />
                3. Documents Pédagogiques Obligatoires
              </p>
              <p className="text-[11px] text-slate-500">
                Journal de classe, cahier de préparation, prévision des matières et fiches de cotation.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ═══ GRILLE PRINCIPALE : MES COURS TITULARISÉS & HORAIRE DU JOUR ═══ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Colonne Gauche (7 cols) : Mes Cours Titularisés & Élèves Affectés */}
        <div
          className="lg:col-span-7 p-4 rounded-xl border space-y-3"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border)' }}>
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                <BookOpen className="w-4 h-4 text-indigo-500" />
                <span>Mes Cours Titularisés & Classes Affectées ({myCourses.length})</span>
              </h3>
              <p className="text-[11px] text-slate-400">
                Vous avez accès aux élèves et à la saisie des points uniquement pour vos cours.
              </p>
            </div>
            <button
              onClick={() => onNavigate?.('subjects')}
              className="px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[11px] font-bold hover:bg-indigo-500/20 cursor-pointer flex items-center gap-1"
            >
              <Plus className="w-3 h-3" /> Créer / Gérer Cours
            </button>
          </div>

          {myCourses.length === 0 ? (
            <div className="p-6 text-center rounded-lg border border-dashed text-xs text-slate-400 space-y-2" style={{ borderColor: 'var(--border)' }}>
              <p>Aucun cours titularisé dans votre compte pour le moment.</p>
              <button
                onClick={() => onNavigate?.('subjects')}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-bold text-xs cursor-pointer inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Créer mon premier cours
              </button>
            </div>
          ) : (
            <div className="divide-y max-h-72 overflow-y-auto" style={{ borderColor: 'var(--border)' }}>
              {myCourses.map(course => (
                <div key={course.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-xs truncate" style={{ color: 'var(--text-primary)' }}>
                      {course.nom}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Classe : <strong className="text-indigo-600 dark:text-indigo-400">{course.classeLabel}</strong> · Barème Période : /{course.maxScore} pts
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => onNavigate?.('examens')}
                      className="px-2.5 py-1 rounded border text-[10px] font-bold hover:bg-slate-500/10 cursor-pointer"
                      style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                    >
                      Interrogation
                    </button>
                    <button
                      onClick={() => onNavigate?.('grades')}
                      className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold cursor-pointer"
                    >
                      Saisir Points
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Colonne Droite (5 cols) : Mes Heures du Jour & Règles d'Accès Sécurisé */}
        <div className="lg:col-span-5 space-y-4">
          {/* Horaire d'aujourd'hui */}
          <div
            className="p-4 rounded-xl border space-y-3"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: 'var(--border)' }}>
              <h3 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                <Calendar className="w-4 h-4 text-emerald-500" />
                <span>Mes Heures du Jour ({todayName})</span>
              </h3>
              <button
                onClick={() => onNavigate?.('schedule')}
                className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Horaire complet
              </button>
            </div>

            {todaySchedules.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">
                Aucun créneau horaire programmé ce {todayName.toLowerCase()}.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {todaySchedules.map(s => (
                  <div key={s.id} className="p-2 rounded-lg border flex items-center justify-between text-xs bg-slate-500/5" style={{ borderColor: 'var(--border)' }}>
                    <div>
                      <p className="font-bold" style={{ color: 'var(--text-primary)' }}>{s.nomMatiere}</p>
                      <p className="text-[10px] text-slate-500">{s.nomClasse} · {s.salle}</p>
                    </div>
                    <span className="font-mono font-black text-indigo-600 dark:text-indigo-400 text-[11px]">
                      {s.heureDebut} - {s.heureFin}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sécurité Anti-Fraude & Engagements du Compte */}
          <div
            className="p-4 rounded-xl border space-y-2.5"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
          >
            <h3 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
              <ShieldCheck className="w-4 h-4 text-amber-500" />
              <span>Règles de Sécurité & Autorisations</span>
            </h3>

            <div className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  <strong>Droits ouverts :</strong> Création de vos cours, programmation de vos interrogations, appel de vos élèves et saisie des points.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                <span>
                  <strong>Verrouillage anti-fraude :</strong> Une fois les points enregistrés dans votre compte, ils sont immédiatement verrouillés. Toute modification nécessite l'autorisation du Directeur des Études ou du Préfet.
                </span>
              </div>
            </div>

            {myUnlockRequests.length > 0 && (
              <div className="pt-2 border-t space-y-1" style={{ borderColor: 'var(--border)' }}>
                <p className="text-[10px] font-black uppercase text-slate-400">Mes demandes de modification :</p>
                {myUnlockRequests.slice(0, 3).map(req => (
                  <div key={req.id} className="flex items-center justify-between text-[11px] p-1.5 rounded bg-slate-500/5">
                    <span className="font-bold truncate">{req.matiereNom} ({req.classeNom})</span>
                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                      req.statut === 'AUTORISEE'
                        ? 'bg-emerald-500/15 text-emerald-600'
                        : req.statut === 'REFUSEE'
                        ? 'bg-rose-500/15 text-rose-600'
                        : req.statut === 'CONSOMMEE'
                        ? 'bg-slate-500/15 text-slate-500'
                        : 'bg-amber-500/15 text-amber-600'
                    }`}>
                      {req.statut === 'AUTORISEE' ? 'Autorisée (Déverrouillée)' : req.statut === 'EN_ATTENTE' ? 'En attente Direction' : req.statut}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
