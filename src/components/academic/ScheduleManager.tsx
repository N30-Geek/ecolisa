import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar, Clock, Plus, Search, Edit3, Trash2, Printer, Download,
  Users, BookOpen, Filter, CheckCircle2, X, Sparkles, Layers,
  Sun, Sunset, Moon, Settings, Coffee, School, GraduationCap,
  Award, Zap, MapPin, User, ArrowUpDown, SlidersHorizontal, FileText,
  AlertTriangle, ShieldCheck, Flag, Dumbbell, Beaker, Check, HelpCircle,
  Eye, RefreshCw, Info, CheckCircle, Maximize2, Minimize2
} from 'lucide-react';
import { LocalDatabaseService } from '../../services/localDatabase';
import type { ClasseScolaire, Discipline, MembrePersonnel, ScheduleSlot, HoraireCreneau, RôleSystème, TypeActiviteHoraire, VacationHoraire } from '../../types';
import { UserSession } from '../../services/localDatabase';
import { CustomSelect } from '../common/CustomSelect';
import { normalizeNiveau, getCoursesForContext } from '../../data/referentielEpstData';
import {
  getAvailableSubjectsForContext,
  getMissingEpstCoursesForContext,
  getAllowedOptionsForClass,
  isTeacherAllowedForSubject,
  dedupeClassesByName,
  formatClassSelectOptions,
  getClassCycle,
} from '../../utils/academicContext';
import { getOptionLabel } from '../../utils/options';
import { ScheduleExportModal } from './ScheduleExportModal';

const uuid = () => {
  if (typeof window !== 'undefined' && (window as any).crypto?.randomUUID) {
    return (window as any).crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

const DAYS_OF_WEEK = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

// ── TYPES D'ACTIVITÉS PÉDAGOGIQUES ──────────────────────────────────────────

interface ActivityTypeConfig {
  value: TypeActiviteHoraire;
  label: string;
  color: string;
  bg: string;
  border: string;
  abbr: string;
  icon: React.FC<any>;
}

const ACTIVITY_TYPES: ActivityTypeConfig[] = [
  { value: 'COURS',        label: 'Cours régulier',                      color: '#6366f1', bg: 'bg-indigo-500/10 dark:bg-indigo-500/20',   border: 'border-indigo-500/30', abbr: 'COURS', icon: BookOpen      },
  { value: 'SPORT',        label: 'Éducation Physique & Sportive (EPS)',  color: '#10b981', bg: 'bg-emerald-500/10 dark:bg-emerald-500/20', border: 'border-emerald-500/30', abbr: 'EPS',   icon: Dumbbell      },
  { value: 'TP_LABO',      label: 'Travaux Pratiques / Labo & Atelier',  color: '#06b6d4', bg: 'bg-cyan-500/10 dark:bg-cyan-500/20',       border: 'border-cyan-500/30',    abbr: 'TP',    icon: Beaker        },
  { value: 'RASSEMBLEMENT', label: 'Rassemblement & Montée des Couleurs', color: '#f59e0b', bg: 'bg-amber-500/10 dark:bg-amber-500/20',     border: 'border-amber-500/30',   abbr: 'RASS',  icon: Flag          },
  { value: 'ETUDE',        label: 'Étude Dirigée / Devoirs Surveillés',  color: '#8b5cf6', bg: 'bg-purple-500/10 dark:bg-purple-500/20',   border: 'border-purple-500/30',  abbr: 'ÉTUDE', icon: GraduationCap },
  { value: 'CULTE',        label: 'Culte & Pastorale Scolaire',          color: '#ec4899', bg: 'bg-pink-500/10 dark:bg-pink-500/20',       border: 'border-pink-500/30',    abbr: 'CULTE', icon: School        },
  { value: 'AUTRE',        label: 'Activité Parascolaire / Club',        color: '#64748b', bg: 'bg-slate-500/10 dark:bg-slate-500/20',     border: 'border-slate-500/30',   abbr: 'ACT',   icon: Award         },
];

const getActivityConfig = (type?: TypeActiviteHoraire): ActivityTypeConfig => {
  return ACTIVITY_TYPES.find(a => a.value === type) || ACTIVITY_TYPES[0];
};

// ── MODÈLES OFFICIELS RDC (AVANT-MIDI & APRÈS-MIDI) ──────────────────────────

// Secondaire / CTEB / Humanités : 6 heures de 45 min avec UNE SEULE pause
const SLOTS_MATIN_SECOND: HoraireCreneau[] = [
  { id: 'sec-m1', debut: '07:30', fin: '08:15', label: '1ère Heure (07h30 - 08h15)' },
  { id: 'sec-m2', debut: '08:15', fin: '09:00', label: '2ème Heure (08h15 - 09h00)' },
  { id: 'sec-m3', debut: '09:00', fin: '09:45', label: '3ème Heure (09h00 - 09h45)' },
  { id: 'sec-m-b1', debut: '09:45', fin: '10:05', label: 'Récréation Générale (09h45 - 10h05)', isBreak: true, breakType: 'PAUSE_1' },
  { id: 'sec-m4', debut: '10:05', fin: '10:50', label: '4ème Heure (10h05 - 10h50)' },
  { id: 'sec-m5', debut: '10:50', fin: '11:35', label: '5ème Heure (10h50 - 11h35)' },
  { id: 'sec-m6', debut: '11:35', fin: '12:20', label: '6ème Heure (11h35 - 12h20)' },
];

const SLOTS_APRES_MIDI_SECOND: HoraireCreneau[] = [
  { id: 'sec-a1', debut: '12:30', fin: '13:15', label: '1ère Heure (12h30 - 13h15)' },
  { id: 'sec-a2', debut: '13:15', fin: '14:00', label: '2ème Heure (13h15 - 14h00)' },
  { id: 'sec-a3', debut: '14:00', fin: '14:45', label: '3ème Heure (14h00 - 14h45)' },
  { id: 'sec-a-b1', debut: '14:45', fin: '15:05', label: 'Récréation Générale (14h45 - 15h05)', isBreak: true, breakType: 'PAUSE_1' },
  { id: 'sec-a4', debut: '15:05', fin: '15:50', label: '4ème Heure (15h05 - 15h50)' },
  { id: 'sec-a5', debut: '15:50', fin: '16:35', label: '5ème Heure (15h50 - 16h35)' },
  { id: 'sec-a6', debut: '16:35', fin: '17:20', label: '6ème Heure (16h35 - 17h20)' },
];

// Primaire : 8h00 - 12h15 avec DEUX pauses (5 heures de 45 min)
const SLOTS_PRIMAIRE: HoraireCreneau[] = [
  { id: 'prim-1', debut: '08:00', fin: '08:45', label: '1ère Heure (08h00 - 08h45)' },
  { id: 'prim-2', debut: '08:45', fin: '09:30', label: '2ème Heure (08h45 - 09h30)' },
  { id: 'prim-b1', debut: '09:30', fin: '09:45', label: '1ère Pause (09h30 - 09h45)', isBreak: true, breakType: 'PAUSE_1' },
  { id: 'prim-3', debut: '09:45', fin: '10:30', label: '3ème Heure (09h45 - 10h30)' },
  { id: 'prim-4', debut: '10:30', fin: '11:15', label: '4ème Heure (10h30 - 11h15)' },
  { id: 'prim-b2', debut: '11:15', fin: '11:30', label: '2ème Pause (11h15 - 11h30)', isBreak: true, breakType: 'PAUSE_2' },
  { id: 'prim-5', debut: '11:30', fin: '12:15', label: '5ème Heure (11h30 - 12h15)' },
];

// Maternelle : 8h00 ou 9h00 avec TROIS pauses, activités de 30 min
const SLOTS_MATERNELLE: HoraireCreneau[] = [
  { id: 'mat-1', debut: '08:00', fin: '08:30', label: '1ère Activité (08h00 - 08h30)' },
  { id: 'mat-2', debut: '08:30', fin: '09:00', label: '2ème Activité (08h30 - 09h00)' },
  { id: 'mat-b1', debut: '09:00', fin: '09:15', label: '1ère Pause - Goûter (09h00 - 09h15)', isBreak: true, breakType: 'PAUSE_1' },
  { id: 'mat-3', debut: '09:15', fin: '09:45', label: '3ème Activité (09h15 - 09h45)' },
  { id: 'mat-b2', debut: '09:45', fin: '10:15', label: '2ème Pause - Jeux (09h45 - 10h15)', isBreak: true, breakType: 'PAUSE_2' },
  { id: 'mat-4', debut: '10:15', fin: '10:45', label: '4ème Activité (10h15 - 10h45)' },
  { id: 'mat-b3', debut: '10:45', fin: '11:00', label: '3ème Pause - Repos (10h45 - 11h00)', isBreak: true, breakType: 'PAUSE_3' },
  { id: 'mat-5', debut: '11:00', fin: '11:30', label: '5ème Activité / Conte (11h00 - 11h30)' },
];

const SLOTS_MATERNELLE_9H: HoraireCreneau[] = [
  { id: 'mat9-1', debut: '09:00', fin: '09:30', label: '1ère Activité (09h00 - 09h30)' },
  { id: 'mat9-2', debut: '09:30', fin: '10:00', label: '2ème Activité (09h30 - 10h00)' },
  { id: 'mat9-b1', debut: '10:00', fin: '10:15', label: '1ère Pause - Goûter (10h00 - 10h15)', isBreak: true, breakType: 'PAUSE_1' },
  { id: 'mat9-3', debut: '10:15', fin: '10:45', label: '3ème Activité (10h15 - 10h45)' },
  { id: 'mat9-b2', debut: '10:45', fin: '11:15', label: '2ème Pause - Jeux (10h45 - 11h15)', isBreak: true, breakType: 'PAUSE_2' },
  { id: 'mat9-4', debut: '11:15', fin: '11:45', label: '4ème Activité (11h15 - 11h45)' },
  { id: 'mat9-b3', debut: '11:45', fin: '12:00', label: '3ème Pause - Repos (11h45 - 12h00)', isBreak: true, breakType: 'PAUSE_3' },
  { id: 'mat9-5', debut: '12:00', fin: '12:30', label: '5ème Activité / Conte (12h00 - 12h30)' },
];

const SLOTS_MATIN = SLOTS_MATIN_SECOND;
const SLOTS_APRES_MIDI = SLOTS_APRES_MIDI_SECOND;

const AVATAR_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16'];

// ── COMPOSANT PRINCIPAL ───────────────────────────────────────────────────────

type ScheduleTab = 'grid' | 'teachers' | 'config' | 'activities';

interface ScheduleManagerProps {
  activeSchoolYear?: string;
}

export const ScheduleManager: React.FC<ScheduleManagerProps> = ({ activeSchoolYear }) => {
  const [classes, setClasses] = useState<ClasseScolaire[]>([]);
  const [subjects, setSubjects] = useState<Discipline[]>([]);
  const [teachers, setTeachers] = useState<MembrePersonnel[]>([]);
  const [slots, setSlots] = useState<ScheduleSlot[]>([]);
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [currentStaff, setCurrentStaff] = useState<MembrePersonnel | null>(null);
  const [loading, setLoading] = useState(true);

  // Onglet principal
  const [activeTab, setActiveTab] = useState<ScheduleTab>('grid');

  // Mode de filtrage de la grille
  const [viewMode, setViewMode] = useState<'CLASS' | 'TEACHER' | 'ROOM' | 'SUBJECT'>('CLASS');

  // Vacation / Groupe : Avant-Midi vs Après-Midi
  const [vacation, setVacation] = useState<VacationHoraire>('MATIN');
  const [selectedCycle, setSelectedCycle] = useState<string>('ALL');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('ALL');
  const [selectedRoomName, setSelectedRoomName] = useState<string>('ALL');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('ALL');
  const [selectedDay, setSelectedDay] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Tranches Horaires Actives pour chaque Vacation
  const [customTimeSlots, setCustomTimeSlots] = useState<Record<string, HoraireCreneau[]>>({
    MATIN: SLOTS_MATIN,
    APRES_MIDI: SLOTS_APRES_MIDI,
    SOIR: SLOTS_APRES_MIDI,
    SUR_MESURE: SLOTS_MATERNELLE,
  });

  const seededContexts = useRef(new Set<string>());

  const isTeacher = currentUser?.role === 'ENSEIGNANT' || currentUser?.role === 'TITULAIRE';
  const isReadOnly = isTeacher;

  // Modales
  const [showModal, setShowModal] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printLayoutMode, setPrintLayoutMode] = useState<'SYNTHETIQUE' | 'COMPLET'>('SYNTHETIQUE');
  const [printIsFullscreen, setPrintIsFullscreen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<ScheduleSlot | null>(null);

  // Formulaire d'ajout / modification de créneau
  const [formData, setFormData] = useState({
    jour: 'Lundi' as any,
    heureDebut: '07:30',
    heureFin: '08:15',
    classeId: '',
    matiereId: '',
    professeurId: '',
    salle: '',
    typeActivite: 'COURS' as TypeActiviteHoraire,
    remarque: '',
    vacation: 'MATIN' as VacationHoraire,
  });

  // Pour la modale de configuration des tranches horaires
  const [editingTimeSlotId, setEditingTimeSlotId] = useState<string | null>(null);
  const [newSlotTime, setNewSlotTime] = useState({
    debut: '07:30',
    fin: '08:15',
    label: '',
    isBreak: false,
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const user = LocalDatabaseService.getCurrentUser();
      setCurrentUser(user);

      const [cls, subs, stf, userAssigned, savedSlots, savedTimeSlots] = await Promise.all([
        LocalDatabaseService.getClasses(),
        LocalDatabaseService.getSubjects(),
        LocalDatabaseService.getStaff(),
        LocalDatabaseService.getCurrentUserAssignedClasses(),
        LocalDatabaseService.getSchedules({ schoolYearId: activeSchoolYear }),
        LocalDatabaseService.getScheduleTimeSlots({ schoolYearId: activeSchoolYear }),
      ]);

      let staff: MembrePersonnel | null = null;
      if (user) {
        const userFullName = (user.nom || '').toLowerCase().trim();
        staff = (stf || []).find((s: MembrePersonnel) =>
          (s.email && s.email.toLowerCase() === user.email?.toLowerCase()) ||
          (userFullName &&
            (userFullName === `${(s.prenom || '').toLowerCase().trim()} ${(s.nom || '').toLowerCase().trim()}`.trim() ||
             userFullName === (s.nom || '').toLowerCase().trim()))
        ) || null;
      }
      setCurrentStaff(staff);

      let filteredCls = cls || [];
      if (userAssigned !== null) {
        filteredCls = (cls || []).filter(c =>
          userAssigned.some(ac =>
            ac.toLowerCase().trim() === c.nom.toLowerCase().trim() ||
            c.nom.toLowerCase().includes(ac.toLowerCase().trim()) ||
            ac.toLowerCase().includes(c.nom.toLowerCase().trim())
          )
        );
      }

      const dedupedClasses = dedupeClassesByName(filteredCls);
      setClasses(dedupedClasses);
      setSubjects(subs || []);
      setTeachers(stf || []);

      const isTeacherRole = user?.role === 'ENSEIGNANT' || user?.role === 'TITULAIRE';
      if (isTeacherRole && staff) {
        setViewMode('TEACHER');
        setSelectedTeacherId(staff.id);
        setSlots((savedSlots || []).filter(s =>
          s.professeurId === staff!.id ||
          (s.nomProfesseur || '').toLowerCase().includes((staff!.nom || '').toLowerCase())
        ));
      } else {
        setSlots(savedSlots || []);
      }

      const grouped: Record<string, HoraireCreneau[]> = {
        MATIN: SLOTS_MATIN,
        APRES_MIDI: SLOTS_APRES_MIDI,
        SOIR: SLOTS_APRES_MIDI,
        SUR_MESURE: SLOTS_MATERNELLE,
      };
      if (savedTimeSlots && savedTimeSlots.length > 0) {
        for (const ts of savedTimeSlots) {
          if (!ts.vacation) continue;
          if (!grouped[ts.vacation]) grouped[ts.vacation] = [];
          grouped[ts.vacation].push(ts);
        }
      }
      setCustomTimeSlots(grouped);

      if (dedupedClasses.length > 0) {
        setSelectedClassId(prev => (prev && dedupedClasses.some(c => c.id === prev) ? prev : dedupedClasses[0].id));
      }
    } catch (e) {
      console.error('[ScheduleManager] Erreur chargement :', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeSchoolYear]);

  // Mode d'affichage pour Primaire / Maternelle (où 1 seul maître titulaire gère toute la classe)
  const [primaryViewSubMode, setPrimaryViewSubMode] = useState<'GLOBAL_VACATION' | 'WEEKLY_CANVAS'>('GLOBAL_VACATION');
  // Sous-onglet du régime dans l'onglet Enseignants : Secondaire (par horaire) vs Primaire/Maternelle (titulaire unique)
  const [teacherRegimeTab, setTeacherRegimeTab] = useState<'SECONDAIRE' | 'PRIMAIRE_MATERNELLE'>('SECONDAIRE');

  const isClassPrimaryOrPreschool = (cls?: ClasseScolaire): boolean => {
    if (!cls) return false;
    const cyc = getClassCycle(cls);
    if (cyc === 'PRIMAIRE' || cyc === 'MATERNELLE') return true;
    const raw = `${cls.cycleId || ''} ${cls.cycleCode || ''} ${cls.nom || ''}`.toUpperCase();
    return raw.includes('PRIMAIRE') || raw.includes('MATERNELLE') || raw.includes('PRESCHOOL');
  };

  // FILTRAGE DES CLASSES PAR CYCLE
  const filteredClasses = useMemo(() => {
    if (selectedCycle === 'ALL') return classes;
    if (selectedCycle === 'SECONDAIRE_ALL') {
      return classes.filter(c => !isClassPrimaryOrPreschool(c));
    }
    return classes.filter(c => {
      const cyc = getClassCycle(c);
      return cyc === selectedCycle || c.cycleId === selectedCycle || c.nom.toUpperCase().includes(selectedCycle);
    });
  }, [classes, selectedCycle]);

  useEffect(() => {
    if (filteredClasses.length > 0) {
      const isValid = filteredClasses.some(c => c.id === selectedClassId);
      if (!isValid) {
        setSelectedClassId(filteredClasses[0].id);
      }
    }
  }, [filteredClasses, selectedClassId]);

  const currentClassObj = useMemo(() => classes.find(c => c.id === selectedClassId), [classes, selectedClassId]);
  const modalClassObj = useMemo(() => classes.find(c => c.id === (formData.classeId || selectedClassId)), [classes, formData.classeId, selectedClassId]);

  const currentClassIsPrimaryOrPreschool = useMemo(() => isClassPrimaryOrPreschool(currentClassObj), [currentClassObj]);
  const modalClassIsPrimaryOrPreschool = useMemo(() => isClassPrimaryOrPreschool(modalClassObj), [modalClassObj]);

  // Synchroniser automatiquement la vacation avec celle de la classe sélectionnée si définie
  useEffect(() => {
    if (currentClassObj?.vacationDefaut) {
      setVacation(currentClassObj.vacationDefaut);
    }
  }, [currentClassObj?.id, currentClassObj?.vacationDefaut]);

  const findTitulaireStaffForClass = (cls?: ClasseScolaire): MembrePersonnel | undefined => {
    if (!cls) return undefined;
    const titName = (cls.professeurTitulaire || '').toLowerCase().trim();
    const className = (cls.nom || '').toLowerCase().trim();
    return teachers.find(t => {
      const fullName = `${t.prenom || ''} ${t.nom || ''}`.toLowerCase().trim();
      const revName = `${t.nom || ''} ${t.prenom || ''}`.toLowerCase().trim();
      if (titName && (fullName === titName || revName === titName || fullName.includes(titName) || titName.includes(fullName))) {
        return true;
      }
      if (t.classeTitulaireId && (t.classeTitulaireId === cls.id || t.classeTitulaireId.toLowerCase() === className)) {
        return true;
      }
      if ((t.classesTitularisees || []).some(ct => ct.toLowerCase().trim() === className || ct === cls.id)) {
        return true;
      }
      return false;
    });
  };

  const currentClassTitulaireStaff = useMemo(
    () => findTitulaireStaffForClass(currentClassObj),
    [currentClassObj, teachers]
  );

  // Matières de la classe active (pour affichage du programme du Maître Titulaire au Primaire/Maternelle)
  const currentClassSubjects = useMemo(() => {
    if (!currentClassObj) return subjects;
    return getAvailableSubjectsForContext(
      subjects,
      currentClassObj,
      currentClassObj.optionCode || 'TRONC_COMMUN',
      null,
      classes
    );
  }, [subjects, currentClassObj, classes]);

  // Matières disponibles selon le contexte de la modale
  const availableModalSubjects = useMemo(() => {
    if (!modalClassObj) return subjects;
    return getAvailableSubjectsForContext(
      subjects,
      modalClassObj,
      modalClassObj.optionCode || 'TRONC_COMMUN',
      null,
      classes
    );
  }, [subjects, modalClassObj, classes]);

  // Auto-chargement des cours EPST si aucun n'est disponible
  useEffect(() => {
    if (!modalClassObj || availableModalSubjects.length > 0) return;
    const classCycle = modalClassObj.cycleId;
    const activeOption = modalClassObj.optionCode || 'TRONC_COMMUN';
    const key = `${classCycle}-${activeOption}-${normalizeNiveau(modalClassObj.nom) || ''}`;
    if (seededContexts.current.has(key)) return;

    const missing = getMissingEpstCoursesForContext(subjects, modalClassObj, activeOption);
    if (missing.length === 0) {
      seededContexts.current.add(key);
      return;
    }

    (async () => {
      try {
        for (const c of missing) {
          await LocalDatabaseService.addSubject({
            id: `epst-${c.code.toLowerCase()}`,
            code: c.code,
            nom: c.nom,
            categorie: c.categorie,
            maxScore: c.maxScore,
            maxExamen: c.maxExamen,
            maxSemestre: c.maxSemestre,
            maxAnnuel: c.maxAnnuel,
            coefficient: c.coefficient,
            volumeHoraire: c.volumeHoraire,
            cycleCode: c.cycleCode,
            optionCode: c.optionCode || 'TRONC_COMMUN',
            niveau: c.niveau,
            groupeMaternelle: c.groupeMaternelle,
            isOptionMajora: c.isOptionMajora,
            ordre: c.ordre,
          } as any);
        }
        seededContexts.current.add(key);
        const fresh = await LocalDatabaseService.getSubjects();
        setSubjects(fresh || []);
      } catch (err) {
        console.error('[ScheduleManager] Erreur auto-chargement EPST :', err);
      }
    })();
  }, [modalClassObj, availableModalSubjects, subjects]);

  const relevantTeachers = useMemo(() => {
    const selectedSub = subjects.find(s => s.id === formData.matiereId);
    const targetCl = modalClassObj || classes[0];

    if (selectedSub && targetCl) {
      if (selectedSub.enseignantId) {
        const assigned = teachers.find(t => t.id === selectedSub.enseignantId);
        return assigned ? [assigned] : teachers;
      }
      return teachers.filter(t => isTeacherAllowedForSubject(t, selectedSub, targetCl, classes));
    }

    if (targetCl) {
      const className = (targetCl.nom || '').toLowerCase();
      return teachers.filter(t =>
        (t.coursAttribues || []).some(c => c.toLowerCase().includes(className) || className.includes(c.toLowerCase())) ||
        (t.classesAssignees || []).some(c => c.toLowerCase().includes(className) || className.includes(c.toLowerCase())) ||
        (t.classesTitularisees || []).some(c => c.toLowerCase().includes(className) || className.includes(c.toLowerCase())) ||
        (t.classeTitulaireId || '').toLowerCase().includes(className) || className.includes((t.classeTitulaireId || '').toLowerCase()) ||
        (t.disciplines || []).some(d => targetCl.nom?.toLowerCase().includes(d.toLowerCase()))
      );
    }

    return teachers;
  }, [teachers, subjects, formData.matiereId, modalClassObj, classes]);

  const availableRooms = useMemo(() => {
    const roomSet = new Set<string>();
    classes.forEach(c => {
      if (c.salle) roomSet.add(c.salle);
      if (c.salles) c.salles.forEach(s => roomSet.add(s));
    });
    slots.forEach(s => {
      if (s.salle) roomSet.add(s.salle);
    });
    return Array.from(roomSet);
  }, [classes, slots]);

  const activeTimeSlots = useMemo(() => {
    const currentList = customTimeSlots[vacation] || SLOTS_MATIN;
    return [...currentList].sort((a, b) => a.debut.localeCompare(b.debut));
  }, [customTimeSlots, vacation]);

  // ── DÉTECTION EN DIRECT DES CONFLITS HORAIRES ──────────────────────────────
  const activeConflicts = useMemo(() => {
    const conflicts: { slot1: ScheduleSlot; slot2: ScheduleSlot; type: 'TEACHER' | 'ROOM'; description: string }[] = [];
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        const s1 = slots[i];
        const s2 = slots[j];
        if (s1.jour !== s2.jour) continue;
        const overlaps = s1.heureDebut < s2.heureFin && s1.heureFin > s2.heureDebut;
        if (!overlaps) continue;

        // Conflit Enseignant (même enseignant dans 2 classes différentes au même moment)
        if (s1.professeurId && s2.professeurId && s1.professeurId === s2.professeurId && s1.classeId !== s2.classeId) {
          conflicts.push({
            slot1: s1,
            slot2: s2,
            type: 'TEACHER',
            description: `${s1.nomProfesseur} est programmé à la fois en ${s1.nomClasse} (${s1.nomMatiere}) et en ${s2.nomClasse} (${s2.nomMatiere}) le ${s1.jour} (${s1.heureDebut}-${s1.heureFin}).`
          });
        }
        // Conflit Salle (même salle occupée par 2 classes différentes au même moment)
        else if (s1.salle && s2.salle && s1.salle.trim().toLowerCase() === s2.salle.trim().toLowerCase() && s1.classeId !== s2.classeId) {
          conflicts.push({
            slot1: s1,
            slot2: s2,
            type: 'ROOM',
            description: `La salle "${s1.salle}" est occupée simultanément par ${s1.nomClasse} et ${s2.nomClasse} le ${s1.jour} (${s1.heureDebut}-${s1.heureFin}).`
          });
        }
      }
    }
    return conflicts;
  }, [slots]);

  // ── CALCUL DES CHARGES HORAIRES DES ENSEIGNANTS (SECONDAIRE PAR HORAIRE vs PRIMAIRE/MATERNELLE TITULAIRE UNIQUE) ──
  const teacherWorkloadData = useMemo(() => {
    const parseMinutes = (timeStr?: string): number => {
      if (!timeStr) return 0;
      const [h, m] = timeStr.split(':').map(Number);
      if (isNaN(h) || isNaN(m)) return 0;
      return h * 60 + m;
    };

    return teachers.map(teacher => {
      const fullName = `${teacher.prenom || ''} ${teacher.nom || ''}`.toLowerCase().trim();
      const teacherSlots = slots.filter(s => s.professeurId === teacher.id);

      // Classes primaires/maternelles dont cet enseignant est le Maître Titulaire / Éducatrice unique
      const titularPrimaryClasses = classes.filter(c => {
        if (!isClassPrimaryOrPreschool(c)) return false;
        const tit = (c.professeurTitulaire || '').toLowerCase().trim();
        if (tit && (tit === fullName || fullName.includes(tit) || tit.includes(fullName))) return true;
        if (teacher.classeTitulaireId && (teacher.classeTitulaireId === c.id || teacher.classeTitulaireId.toLowerCase() === c.nom.toLowerCase())) return true;
        if ((teacher.classesTitularisees || []).some(ct => ct.toLowerCase() === c.nom.toLowerCase() || ct === c.id)) return true;
        return false;
      });

      const cycleStr = `${(teacher as any).cycle || ''} ${(teacher.cyclesAssignes || []).join(' ')} ${(teacher.classesAssignees || []).join(' ')}`.toUpperCase();
      const isPrimaryOrPreschoolTeacher =
        titularPrimaryClasses.length > 0 ||
        cycleStr.includes('PRIMAIRE') ||
        cycleStr.includes('MATERNELLE') ||
        cycleStr.includes('PRESCHOOL');

      const totalMinutes = teacherSlots.reduce((acc, s) => {
        const diff = parseMinutes(s.heureFin) - parseMinutes(s.heureDebut);
        return acc + (diff > 0 ? diff : 45);
      }, 0);

      // Au Primaire/Maternelle, l'enseignant unique encadre toute la vacation (forfait EPST 22.5h à 27h/sem) sans besoin d'attribution par heure
      let weeklyHours = Math.round((totalMinutes / 60) * 10) / 10;
      if (isPrimaryOrPreschoolTeacher && titularPrimaryClasses.length > 0 && weeklyHours === 0) {
        const isMat = getClassCycle(titularPrimaryClasses[0]) === 'MATERNELLE';
        weeklyHours = isMat ? 18 : 22.5; // 6 jours x 5 périodes de 45 min = 22.5h de cours effectifs (+ pauses = 27h présence)
      }

      const assignedClasses = Array.from(
        new Set([
          ...titularPrimaryClasses.map(c => c.nom),
          ...teacherSlots.map(s => s.nomClasse).filter(Boolean),
        ])
      );
      const assignedSubjects = Array.from(new Set(teacherSlots.map(s => s.nomMatiere).filter(Boolean)));
      const teacherConflicts = activeConflicts.filter(c => c.slot1.professeurId === teacher.id || c.slot2.professeurId === teacher.id);

      let status: 'NORMAL' | 'UNDERLOAD' | 'OVERLOAD' = 'NORMAL';
      if (!isPrimaryOrPreschoolTeacher) {
        if (weeklyHours < 12 && teacherSlots.length > 0) status = 'UNDERLOAD';
        else if (weeklyHours > 24) status = 'OVERLOAD';
      }

      return {
        teacher,
        isPrimaryOrPreschoolTeacher,
        titularPrimaryClasses,
        weeklyHours,
        totalSlots: teacherSlots.length,
        assignedClasses,
        assignedSubjects,
        hasConflicts: teacherConflicts.length > 0,
        conflicts: teacherConflicts,
        status,
        slots: teacherSlots,
      };
    }).sort((a, b) => b.weeklyHours - a.weeklyHours);
  }, [teachers, slots, activeConflicts, classes]);

  // Affectation directe du Maître Titulaire unique, de la Vacation et de la Salle pour une classe Primaire ou Maternelle
  const handleUpdatePrimaryClassAssignment = async (
    classId: string,
    updates: { professeurTitulaire?: string; vacationDefaut?: VacationHoraire; salle?: string }
  ) => {
    const targetCls = classes.find(c => c.id === classId);
    if (!targetCls) return;
    const updatedCls: ClasseScolaire = {
      ...targetCls,
      ...updates,
    };
    try {
      await LocalDatabaseService.updateClass(classId, updates);
      setClasses(prev => prev.map(c => (c.id === classId ? updatedCls : c)));
      if (updates.vacationDefaut && classId === selectedClassId) {
        setVacation(updates.vacationDefaut);
      }
    } catch (e) {
      console.error('[ScheduleManager] Erreur mise à jour classe primaire/maternelle :', e);
    }
  };

  // Génération automatique en 1 clic du canevas hebdomadaire des branches EPST pour le Maître Titulaire (Primaire/Maternelle)
  const handleGeneratePrimaryWeeklyCanvas = async () => {
    if (!currentClassObj) return;
    const availableBranches = currentClassSubjects.length > 0 ? currentClassSubjects : subjects;
    if (availableBranches.length === 0) {
      alert('Aucune branche trouvée pour cette classe.');
      return;
    }

    const titulaireStaff = findTitulaireStaffForClass(currentClassObj);
    const titulaireName = currentClassObj.professeurTitulaire || (titulaireStaff ? `${titulaireStaff.prenom} ${titulaireStaff.nom}` : 'Maître Titulaire');
    const titulaireId = titulaireStaff?.id || '';
    const roomName = currentClassObj.salle || 'Salle de classe';

    const teachingPeriods = activeTimeSlots.filter(t => !t.isBreak);
    if (teachingPeriods.length === 0) return;

    // Supprimer les anciens créneaux de cette classe dans cette vacation avant de régénérer proprement
    const existingForClass = slots.filter(s => s.classeId === currentClassObj.id && s.vacation === vacation);
    for (const old of existingForClass) {
      await LocalDatabaseService.deleteSchedule(old.id);
    }

    const newGeneratedSlots: ScheduleSlot[] = [];
    let branchIdx = 0;

    for (const day of DAYS_OF_WEEK) {
      for (const period of teachingPeriods) {
        const branch = availableBranches[branchIdx % availableBranches.length];
        branchIdx++;
        const slotObj: ScheduleSlot = {
          id: uuid(),
          schoolYearId: activeSchoolYear,
          classeId: currentClassObj.id,
          nomClasse: currentClassObj.nom,
          vacation,
          jour: day as any,
          heureDebut: period.debut,
          heureFin: period.fin,
          matiereId: branch.id,
          nomMatiere: branch.nom,
          professeurId: titulaireId,
          nomProfesseur: titulaireName,
          salle: roomName,
          couleurBg: getActivityConfig('COURS').bg,
          typeActivite: 'COURS',
          remarque: 'Enseignant titulaire unique de la classe',
        };
        const saved = await LocalDatabaseService.addSchedule(slotObj);
        newGeneratedSlots.push(saved || slotObj);
      }
    }

    setSlots(prev => [
      ...prev.filter(s => !(s.classeId === currentClassObj.id && s.vacation === vacation)),
      ...newGeneratedSlots,
    ]);
    setPrimaryViewSubMode('WEEKLY_CANVAS');
  };

  // Créneaux filtrés pour la grille active
  const classSlots = useMemo(() => {
    return slots.filter(s => {
      if (s.vacation !== vacation) return false;

      if (viewMode === 'CLASS' && selectedClassId && s.classeId !== selectedClassId) return false;
      if (viewMode === 'TEACHER' && selectedTeacherId !== 'ALL' && s.professeurId !== selectedTeacherId) return false;
      if (viewMode === 'ROOM' && selectedRoomName !== 'ALL' && s.salle !== selectedRoomName) return false;
      if (viewMode === 'SUBJECT' && selectedSubjectId !== 'ALL' && s.matiereId !== selectedSubjectId) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          s.nomMatiere.toLowerCase().includes(q) ||
          s.nomProfesseur.toLowerCase().includes(q) ||
          s.nomClasse.toLowerCase().includes(q) ||
          s.salle.toLowerCase().includes(q);
        if (!match) return false;
      }

      return true;
    });
  }, [slots, vacation, viewMode, selectedClassId, selectedTeacherId, selectedRoomName, selectedSubjectId, searchQuery]);

  // Activités spéciales seules (hors cours réguliers)
  const specialActivitiesSlots = useMemo(() => {
    return slots.filter(s => s.typeActivite && s.typeActivite !== 'COURS');
  }, [slots]);

  // Statistiques de la grille affichée
  const scheduleStats = useMemo(() => {
    const parseMinutes = (timeStr?: string): number => {
      if (!timeStr) return 0;
      const [h, m] = timeStr.split(':').map(Number);
      if (isNaN(h) || isNaN(m)) return 0;
      return h * 60 + m;
    };
    const totalSlots = classSlots.length;
    const totalMinutes = classSlots.reduce((sum, s) => {
      const diff = parseMinutes(s.heureFin) - parseMinutes(s.heureDebut);
      return sum + (diff > 0 ? diff : 45);
    }, 0);
    const courseHours = Math.round((totalMinutes / 60) * 10) / 10;
    const uniqueSubjects = new Set(classSlots.map(s => s.nomMatiere)).size;
    const uniqueTeachers = new Set(classSlots.map(s => s.professeurId).filter(Boolean)).size;

    return {
      totalSlots,
      courseHours,
      uniqueSubjects,
      uniqueTeachers,
    };
  }, [classSlots]);

  const handleOpenAddForCell = (day: string, timeStart: string, timeEnd: string) => {
    setEditingSlot(null);
    const targetCl = currentClassObj || classes[0];
    const autoTitulaire = isClassPrimaryOrPreschool(targetCl) ? findTitulaireStaffForClass(targetCl) : undefined;
    setFormData({
      jour: day as any,
      heureDebut: timeStart,
      heureFin: timeEnd,
      classeId: targetCl?.id || '',
      matiereId: '',
      professeurId: autoTitulaire?.id || '',
      salle: targetCl?.salle || 'Salle principale',
      typeActivite: 'COURS',
      remarque: '',
      vacation: vacation,
    });
    setShowModal(true);
  };

  const handleOpenEditSlot = (slot: ScheduleSlot) => {
    setEditingSlot(slot);
    setFormData({
      jour: slot.jour,
      heureDebut: slot.heureDebut,
      heureFin: slot.heureFin,
      classeId: slot.classeId,
      matiereId: slot.matiereId,
      professeurId: slot.professeurId || '',
      salle: slot.salle,
      typeActivite: slot.typeActivite || 'COURS',
      remarque: slot.remarque || '',
      vacation: slot.vacation,
    });
    setShowModal(true);
  };

  const autoPickTeacherForSubject = (subject: Discipline | undefined, targetClass: ClasseScolaire | undefined) => {
    if (isClassPrimaryOrPreschool(targetClass)) {
      const tit = findTitulaireStaffForClass(targetClass);
      if (tit) return tit.id;
    }
    if (!subject) return '';
    if (subject.enseignantId) return subject.enseignantId;
    const subName = subject.nom.toLowerCase();
    const found = teachers.find(t =>
      (t.id === subject.enseignantId) ||
      (t.disciplines || []).some(d => d.toLowerCase().includes(subName) || subName.includes(d.toLowerCase())) ||
      (t.coursAttribues || []).some(c => c.toLowerCase().includes(subName) || subName.includes(c.toLowerCase()))
    );
    if (found) return found.id;
    return '';
  };

  const handleMatiereChange = (matiereId: string) => {
    const selectedSub = subjects.find(s => s.id === matiereId);
    const targetCl = classes.find(c => c.id === (formData.classeId || selectedClassId)) || classes[0];
    const autoProfId = autoPickTeacherForSubject(selectedSub, targetCl);
    setFormData(prev => ({
      ...prev,
      matiereId,
      professeurId: autoProfId || prev.professeurId,
      salle: prev.salle || targetCl?.salle || currentClassObj?.salle || 'Salle B-06',
    }));
  };

  const handleActivityTypeChange = (type: TypeActiviteHoraire) => {
    let defaultTitle = formData.matiereId;
    let defaultRoom = formData.salle;
    if (type === 'SPORT') {
      defaultRoom = 'Terrain de Sport / Gymnase';
    } else if (type === 'TP_LABO') {
      defaultRoom = 'Laboratoire Scientifique / Salle Informatique';
    } else if (type === 'RASSEMBLEMENT') {
      defaultRoom = "Cour d'Honneur";
    } else if (type === 'CULTE') {
      defaultRoom = 'Chapelle / Salle Polyvalente';
    } else if (type === 'ETUDE') {
      defaultRoom = "Salle d'Étude Surveillée";
    }

    setFormData(prev => ({
      ...prev,
      typeActivite: type,
      salle: defaultRoom,
    }));
  };

  const handleSaveSlot = async () => {
    if (!formData.classeId && viewMode === 'CLASS') return alert('Veuillez choisir une classe.');
    const targetClassId = formData.classeId || selectedClassId || (classes[0]?.id || 'cls-1');
    const targetClassName = classes.find(c => c.id === targetClassId)?.nom || 'Classe';

    const selectedSub = subjects.find(s => s.id === formData.matiereId);
    const selectedProf = teachers.find(t => t.id === formData.professeurId);
    const roomName = (formData.salle || modalClassObj?.salle || currentClassObj?.salle || 'Salle principale').trim();

    // Détermination de l'intitulé de la matière ou de l'activité
    let subjectName = selectedSub?.nom || 'Discipline';
    if (formData.typeActivite === 'SPORT' && !formData.matiereId) subjectName = 'Éducation Physique & Sportive (EPS)';
    else if (formData.typeActivite === 'RASSEMBLEMENT') subjectName = 'Rassemblement & Montée des Couleurs';
    else if (formData.typeActivite === 'ETUDE' && !formData.matiereId) subjectName = 'Étude Dirigée / Devoirs Surveillés';
    else if (formData.typeActivite === 'CULTE' && !formData.matiereId) subjectName = 'Culte & Pastorale Scolaire';

    // Vérification stricte des conflits horaires
    const allSchedules = await LocalDatabaseService.getSchedules({ schoolYearId: activeSchoolYear });
    const checkPool = (allSchedules && allSchedules.length > 0) ? allSchedules : slots;
    const conflict = checkPool.find((slot) => {
      if (editingSlot && slot.id === editingSlot.id) return false;
      if (slot.jour !== formData.jour) return false;
      const overlaps = formData.heureDebut < slot.heureFin && formData.heureFin > slot.heureDebut;
      if (!overlaps) return false;

      // Rassemblement général : autorisé à partager la cour
      if (formData.typeActivite === 'RASSEMBLEMENT' && slot.typeActivite === 'RASSEMBLEMENT') return false;

      const sameTeacher = Boolean(formData.professeurId && slot.professeurId && slot.professeurId === formData.professeurId);
      const sameRoom = Boolean(roomName && slot.salle && slot.salle.trim().toLowerCase() === roomName.toLowerCase() && slot.classeId !== targetClassId);
      return sameTeacher || sameRoom;
    });

    if (conflict) {
      const sameTeacher = Boolean(formData.professeurId && conflict.professeurId === formData.professeurId);
      const reason = sameTeacher
        ? `L'enseignant ${conflict.nomProfesseur} est déjà programmé en ${conflict.nomClasse} (${conflict.heureDebut} - ${conflict.heureFin}).`
        : `La salle "${conflict.salle}" est déjà occupée par ${conflict.nomClasse} (${conflict.heureDebut} - ${conflict.heureFin}).`;
      alert(`Conflit d'horaire détecté le ${formData.jour} :\n${reason}`);
      return;
    }

    const newSlot: ScheduleSlot = {
      id: editingSlot ? editingSlot.id : uuid(),
      schoolYearId: activeSchoolYear,
      classeId: targetClassId,
      nomClasse: targetClassName,
      vacation: formData.vacation || vacation,
      jour: formData.jour,
      heureDebut: formData.heureDebut,
      heureFin: formData.heureFin,
      matiereId: formData.matiereId || `act-${formData.typeActivite.toLowerCase()}`,
      nomMatiere: subjectName,
      professeurId: formData.professeurId,
      nomProfesseur: selectedProf ? `${selectedProf.prenom} ${selectedProf.nom}` : (formData.typeActivite === 'RASSEMBLEMENT' ? 'Direction / Discipline' : 'Non assigné'),
      salle: roomName,
      couleurBg: getActivityConfig(formData.typeActivite).bg,
      typeActivite: formData.typeActivite,
      remarque: formData.remarque,
    };

    try {
      const saved = await LocalDatabaseService.addSchedule(newSlot);
      if (saved) {
        if (editingSlot) {
          setSlots(slots.map(s => s.id === editingSlot.id ? saved : s));
        } else {
          setSlots([...slots, saved]);
        }
      }
    } catch (e) {
      console.error('[ScheduleManager] Erreur sauvegarde créneau :', e);
      alert('Erreur lors de la sauvegarde du créneau.');
      return;
    }
    setShowModal(false);
  };

  const handleDeleteSlot = async (id: string) => {
    if (!window.confirm('Supprimer ce créneau d\'emploi du temps ?')) return;
    try {
      await LocalDatabaseService.deleteSchedule(id);
      setSlots(slots.filter(s => s.id !== id));
    } catch (e) {
      console.error('[ScheduleManager] Erreur suppression créneau :', e);
      alert('Erreur lors de la suppression.');
    }
  };

  const handleSaveCustomTimeSlot = async () => {
    if (!newSlotTime.debut || !newSlotTime.fin) return alert('Veuillez entrer l\'heure de début et de fin.');
    const labelText = newSlotTime.label || (newSlotTime.isBreak ? `Pause (${newSlotTime.debut} - ${newSlotTime.fin})` : `Période (${newSlotTime.debut} - ${newSlotTime.fin})`);

    const updated: HoraireCreneau = {
      id: editingTimeSlotId || uuid(),
      schoolYearId: activeSchoolYear,
      vacation,
      debut: newSlotTime.debut,
      fin: newSlotTime.fin,
      label: labelText,
      isBreak: newSlotTime.isBreak,
      breakType: newSlotTime.isBreak ? 'PAUSE_1' : undefined,
      ordre: 0,
    };

    try {
      await LocalDatabaseService.addScheduleTimeSlot(updated);
      if (editingTimeSlotId) {
        setCustomTimeSlots(prev => ({
          ...prev,
          [vacation]: (prev[vacation] || []).map(t =>
            t.id === editingTimeSlotId ? updated : t
          )
        }));
        setEditingTimeSlotId(null);
      } else {
        setCustomTimeSlots(prev => ({
          ...prev,
          [vacation]: [...(prev[vacation] || []), updated]
        }));
      }
    } catch (e) {
      console.error('[ScheduleManager] Erreur sauvegarde tranche :', e);
      alert('Erreur lors de la sauvegarde de la tranche horaire.');
    }

    setNewSlotTime({ debut: '07:30', fin: '08:15', label: '', isBreak: false });
  };

  const handleEditTimeSlot = (ts: HoraireCreneau) => {
    setEditingTimeSlotId(ts.id);
    setNewSlotTime({
      debut: ts.debut,
      fin: ts.fin,
      label: ts.label,
      isBreak: !!ts.isBreak,
    });
  };

  const syncTimeSlots = async (list: HoraireCreneau[], targetVacation: typeof vacation) => {
    try {
      const existing = await LocalDatabaseService.getScheduleTimeSlots({ schoolYearId: activeSchoolYear, vacation: targetVacation });
      for (const e of existing) {
        if (!list.some(l => l.id === e.id)) {
          await LocalDatabaseService.deleteScheduleTimeSlot(e.id);
        }
      }
      for (const l of list) {
        await LocalDatabaseService.addScheduleTimeSlot({ ...l, schoolYearId: activeSchoolYear, vacation: targetVacation });
      }
    } catch (e) {
      console.error('[ScheduleManager] Erreur synchronisation tranches :', e);
    }
  };

  const handleRemoveCustomTimeSlot = async (id: string) => {
    const next = (customTimeSlots[vacation] || []).filter(t => t.id !== id);
    setCustomTimeSlots(prev => ({ ...prev, [vacation]: next }));
    await syncTimeSlots(next, vacation);
  };

  const handleApplyPreset = async (preset: 'SECONDAIRE' | 'PRIMAIRE' | 'MATERNELLE' | 'MATERNELLE_9H') => {
    let presetList: HoraireCreneau[] = [];
    if (preset === 'SECONDAIRE') {
      if (vacation === 'MATIN') presetList = SLOTS_MATIN_SECOND;
      else if (vacation === 'APRES_MIDI' || vacation === 'SOIR') presetList = SLOTS_APRES_MIDI_SECOND;
      else presetList = SLOTS_MATIN_SECOND;
    } else if (preset === 'PRIMAIRE') {
      presetList = SLOTS_PRIMAIRE;
    } else if (preset === 'MATERNELLE') {
      presetList = SLOTS_MATERNELLE;
    } else if (preset === 'MATERNELLE_9H') {
      presetList = SLOTS_MATERNELLE_9H;
    }

    presetList = presetList.map(ts => ({ ...ts, schoolYearId: activeSchoolYear, vacation }));
    setCustomTimeSlots(prev => ({ ...prev, [vacation]: presetList }));
    await syncTimeSlots(presetList, vacation);
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* ═══ EN-TÊTE PRINCIPAL DU MODULE ═══ */}
      <div
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 rounded-2xl border shadow-md"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/30">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-black tracking-tight" style={{ color: 'var(--text-primary)' }}>
                Emplois du Temps & Plannings Scolaires
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">
                EPST · Grilles & Horaires
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Définition des vacations Avant-Midi / Après-Midi, assignation des cours aux enseignants et impression officielle.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setShowPrintModal(true)}
            className="px-3.5 py-2.5 rounded-xl border text-xs font-black flex items-center gap-1.5 hover:bg-slate-500/10 transition-all cursor-pointer shadow-xs"
            style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            title="Aperçu et impression directe A4"
          >
            <Printer className="w-4 h-4 text-indigo-500" /> Imprimer Grille (A4)
          </button>

          <button
            onClick={() => setShowExportModal(true)}
            className="px-3.5 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-black text-xs shadow-md flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <FileText className="w-4 h-4" /> Exporter PDF
          </button>

          {!isReadOnly && (
            <button
              onClick={() => handleOpenAddForCell('Lundi', activeTimeSlots.find(t => !t.isBreak)?.debut || '07:30', activeTimeSlots.find(t => !t.isBreak)?.fin || '08:15')}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-black text-xs shadow-md shadow-indigo-500/25 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Nouveau Créneau / Activité
            </button>
          )}
        </div>
      </div>

      {/* ═══ ONGLETS PRINCIPAUX DU MODULE ═══ */}
      <div className="flex items-center gap-1.5 p-1.5 rounded-2xl border shadow-xs overflow-x-auto"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
        {(isReadOnly
          ? [{ id: 'grid', label: 'Mon Emploi du Temps', icon: Calendar, count: classSlots.length }]
          : [
              { id: 'grid',       label: 'Grille Hebdomadaire',               icon: Calendar, count: classSlots.length },
              { id: 'teachers',   label: 'Affectations & Charges Enseignants', icon: Users,    count: teacherWorkloadData.length, alert: activeConflicts.length > 0 },
              { id: 'config',     label: 'Définition des Horaires & Groupes',  icon: Settings },
              { id: 'activities', label: 'Autres Activités & Événements',     icon: Zap,      count: specialActivitiesSlots.length },
            ]
        ).map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button key={tab.id} onClick={() => setActiveTab(tab.id as ScheduleTab)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black whitespace-nowrap transition-all duration-200 cursor-pointer ${
                isActive ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/25'
                         : 'text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-500/10'
              }`}>
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.alert && (
                <span className="px-1.5 py-0.2 rounded-full text-[9px] font-mono bg-rose-500 text-white animate-pulse">
                  {activeConflicts.length} conflit(s)
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ═══ ONGLET 1 : GRILLE HEBDOMADAIRE INTERACTIVE ═══ */}
      {activeTab === 'grid' && (
        <div className="space-y-5 animate-fade-in">
          {/* CARTES INDICATEURS / KPIS DE L'EMPLOI DU TEMPS */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl border flex items-center gap-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
              <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-600 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[10px] text-slate-400 font-black uppercase">Volume Horaire</p>
                <p className="text-base font-black font-mono" style={{ color: 'var(--text-primary)' }}>{scheduleStats.courseHours} hrs / sem</p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl border flex items-center gap-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[10px] text-slate-400 font-black uppercase">Cours & Activités</p>
                <p className="text-base font-black font-mono text-amber-600 dark:text-amber-400">{scheduleStats.uniqueSubjects} matières</p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl border flex items-center gap-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[10px] text-slate-400 font-black uppercase">Profs Mobilisés</p>
                <p className="text-base font-black font-mono text-emerald-600 dark:text-emerald-400">{scheduleStats.uniqueTeachers} enseignants</p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl border flex items-center gap-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
              <div className="w-9 h-9 rounded-xl bg-purple-500/15 text-purple-600 flex items-center justify-center shrink-0">
                <Coffee className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[10px] text-slate-400 font-black uppercase">Pauses & Récréations</p>
                <p className="text-base font-black font-mono text-purple-600 dark:text-purple-400">{activeTimeSlots.filter(t => t.isBreak).length} pauses</p>
              </div>
            </div>
          </div>

          {/* SÉLECTEUR DU MODE D'AFFICHAGE & FILTRAGE AVANCÉ */}
          <div className="p-4 rounded-2xl border space-y-4 shadow-xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b" style={{ borderColor: 'var(--border)' }}>
              {!isReadOnly ? (
                <div className="flex rounded-xl p-1 border gap-1 bg-slate-500/10" style={{ borderColor: 'var(--border)' }}>
                  <button
                    onClick={() => setViewMode('CLASS')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                      viewMode === 'CLASS' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <School className="w-4 h-4" /> Vue par Classe
                  </button>
                  <button
                    onClick={() => setViewMode('TEACHER')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                      viewMode === 'TEACHER' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <User className="w-4 h-4" /> Vue par Enseignant
                  </button>
                  <button
                    onClick={() => setViewMode('ROOM')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                      viewMode === 'ROOM' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <MapPin className="w-4 h-4" /> Vue par Salle / Local
                  </button>
                  <button
                    onClick={() => setViewMode('SUBJECT')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                      viewMode === 'SUBJECT' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <BookOpen className="w-4 h-4" /> Vue par Discipline
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs font-black text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 px-3 py-1.5 rounded-xl border border-indigo-500/20">
                  <User className="w-4 h-4" /> Mon emploi du temps (lecture seule)
                </div>
              )}

              {/* SÉLECTION DE VACATION : AVANT-MIDI vs APRÈS-MIDI */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-bold text-slate-500 shrink-0">Groupe d'Horaires :</span>
                <button
                  onClick={() => setVacation('MATIN')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                    vacation === 'MATIN' ? 'bg-amber-500 text-white shadow-xs' : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 hover:bg-slate-500/20'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" /> Groupe d'Avant-Midi (Matin)
                </button>
                <button
                  onClick={() => setVacation('APRES_MIDI')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                    vacation === 'APRES_MIDI' ? 'bg-indigo-600 text-white shadow-xs' : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 hover:bg-slate-500/20'
                  }`}
                >
                  <Sunset className="w-3.5 h-3.5" /> Groupe d'Après-Midi
                </button>
                <button
                  onClick={() => setVacation('SUR_MESURE')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                    vacation === 'SUR_MESURE' ? 'bg-purple-600 text-white shadow-xs' : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 hover:bg-slate-500/20'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" /> Sur Mesure / Soir
                </button>
              </div>
            </div>

            {/* FILTRES DYNAMIQUES */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              {viewMode === 'CLASS' && (
                <div>
                  <label className="text-[11px] font-bold text-slate-500 mb-1 block">Classe / Promotion</label>
                  <CustomSelect
                    value={selectedClassId}
                    onChange={(v) => setSelectedClassId(v)}
                    options={formatClassSelectOptions(filteredClasses)}
                    placeholder="Sélectionner une classe..."
                  />
                </div>
              )}

              {viewMode === 'TEACHER' && !isReadOnly && (
                <div>
                  <label className="text-[11px] font-bold text-slate-500 mb-1 block">Professeur / Enseignant</label>
                  <CustomSelect
                    value={selectedTeacherId}
                    onChange={(v) => setSelectedTeacherId(v)}
                    options={[
                      { value: 'ALL', label: 'Tous les professeurs' },
                      ...teachers.map(t => ({ value: t.id, label: `${t.prenom} ${t.nom}` }))
                    ]}
                  />
                </div>
              )}

              {viewMode === 'TEACHER' && isReadOnly && currentStaff && (
                <div>
                  <label className="text-[11px] font-bold text-slate-500 mb-1 block">Enseignant</label>
                  <div className="px-3 py-2 rounded-xl border bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-xs font-bold" style={{ borderColor: 'var(--border)' }}>
                    {currentStaff.prenom} {currentStaff.nom}
                  </div>
                </div>
              )}

              {viewMode === 'ROOM' && (
                <div>
                  <label className="text-[11px] font-bold text-slate-500 mb-1 block">Salle Physique / Local</label>
                  <CustomSelect
                    value={selectedRoomName}
                    onChange={(v) => setSelectedRoomName(v)}
                    options={[
                      { value: 'ALL', label: 'Toutes les salles' },
                      ...availableRooms.map(r => ({ value: r, label: `Local : ${r}` }))
                    ]}
                  />
                </div>
              )}

              {viewMode === 'SUBJECT' && (
                <div>
                  <label className="text-[11px] font-bold text-slate-500 mb-1 block">Matière / Discipline</label>
                  <CustomSelect
                    value={selectedSubjectId}
                    onChange={(v) => setSelectedSubjectId(v)}
                    options={[
                      { value: 'ALL', label: 'Toutes les matières' },
                      ...subjects.map(s => ({ value: s.id, label: s.nom }))
                    ]}
                  />
                </div>
              )}

              <div>
                <label className="text-[11px] font-bold text-slate-500 mb-1 block">Cycle Scolaire</label>
                <CustomSelect
                  value={selectedCycle}
                  onChange={(v) => setSelectedCycle(v)}
                  options={[
                    { value: 'ALL', label: 'Tous les Cycles' },
                    { value: 'SECONDAIRE_ALL', label: 'Secondaire Complet (7è CTEB à 4è Humanités)' },
                    { value: 'SECONDAIRE_CTEB', label: 'Cycle CTEB (7è / 8è Éducation de Base)' },
                    { value: 'HUMANITES', label: 'Cycle Humanités (1ère à 4è)' },
                    { value: 'PRIMAIRE', label: 'Cycle Primaire (Maître Titulaire Unique)' },
                    { value: 'MATERNELLE', label: 'Cycle Maternelle (Éducatrice Unique)' },
                  ]}
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-500 mb-1 block">Jour de la Semaine</label>
                <CustomSelect
                  value={selectedDay}
                  onChange={(v) => setSelectedDay(v)}
                  options={[
                    { value: 'ALL', label: 'Toute la Semaine (Grille Complète)' },
                    ...DAYS_OF_WEEK.map(d => ({ value: d, label: d }))
                  ]}
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-500 mb-1 block">Recherche Filtre</label>
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Recherche Prof, Salle, Cours..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-8 py-1.5 rounded-xl border text-xs bg-slate-500/10 focus:outline-none focus:border-indigo-500 font-medium"
                    style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* ═══ BANDEAU DE RÉGIME PÉDAGOGIQUE RDC (SECONDAIRE PAR HORAIRE vs PRIMAIRE/MATERNELLE TITULAIRE UNIQUE) ═══ */}
          {viewMode === 'CLASS' && currentClassObj && !currentClassIsPrimaryOrPreschool && (
            <div className="p-3.5 rounded-2xl border bg-indigo-500/10 border-indigo-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-indigo-600 text-white shrink-0 mt-0.5">
                  <GraduationCap className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-black text-indigo-700 dark:text-indigo-300 uppercase tracking-wide">
                      Régime Secondaire & Humanités (7è/8è CTEB à 4è Humanités) · Attribution des Cours par Horaire
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-600 text-white">
                      Rotation Horaire des Professeurs
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    Dans ce cycle, les enseignants spécialisés changent de classe à chaque heure pour dispenser leurs cours. Attribuez chaque tranche horaire au professeur titulaire du cours pour contrôler les charges et éviter les chevauchements.
                  </p>
                </div>
              </div>
            </div>
          )}

          {viewMode === 'CLASS' && currentClassObj && currentClassIsPrimaryOrPreschool && (
            <div className="p-5 rounded-2xl border space-y-4 shadow-xs bg-emerald-500/5 border-emerald-500/30">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-emerald-500/20">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-600 text-white shrink-0">
                    <School className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-black text-emerald-700 dark:text-emerald-300 uppercase tracking-wide">
                        Régime {getClassCycle(currentClassObj) === 'MATERNELLE' ? 'Maternelle' : 'École Primaire'} (Norme EPST RDC) · Enseignant Titulaire Unique
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-600 text-white">
                        Sans rotation horaire obligatoire
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      Au cycle Primaire et Maternelle en RDC, un seul enseignant titulaire encadre sa classe durant toute la vacation ({vacation === 'MATIN' ? "Groupe d'Avant-Midi" : "Groupe d'Après-Midi"}). Il n'est pas nécessaire d'attribuer un professeur par heure de cours.
                    </p>
                  </div>
                </div>

                {/* Commutateur Mode Global (Sans horaire par cours) vs Canevas Journalier des Leçons */}
                <div className="flex items-center gap-1.5 p-1 rounded-xl border bg-white/60 dark:bg-slate-900/60 shrink-0" style={{ borderColor: 'var(--border)' }}>
                  <button
                    onClick={() => setPrimaryViewSubMode('GLOBAL_VACATION')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                      primaryViewSubMode === 'GLOBAL_VACATION'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-500/10'
                    }`}
                  >
                    Affectation Globale (Sans horaire par cours)
                  </button>
                  <button
                    onClick={() => setPrimaryViewSubMode('WEEKLY_CANVAS')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                      primaryViewSubMode === 'WEEKLY_CANVAS'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-500/10'
                    }`}
                  >
                    Canevas des Leçons (Grille Murale)
                  </button>
                </div>
              </div>

              {/* Formulaire direct d'affectation du Maître Titulaire Unique & de la Vacation de la classe */}
              {!isReadOnly && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl border bg-white/70 dark:bg-slate-900/50" style={{ borderColor: 'var(--border)' }}>
                  <div>
                    <label className="text-[11px] font-black text-slate-600 dark:text-slate-300 mb-1 block">
                      {getClassCycle(currentClassObj) === 'MATERNELLE' ? 'Éducatrice Titulaire de la Classe' : 'Maître Titulaire Unique de la Classe'}
                    </label>
                    <CustomSelect
                      value={currentClassTitulaireStaff?.id || ''}
                      onChange={(staffId) => {
                        const stf = teachers.find(t => t.id === staffId);
                        const fullName = stf ? `${stf.prenom} ${stf.nom}`.trim() : '';
                        handleUpdatePrimaryClassAssignment(currentClassObj.id, { professeurTitulaire: fullName });
                      }}
                      options={[
                        { value: '', label: currentClassObj.professeurTitulaire ? `${currentClassObj.professeurTitulaire} (Actuel)` : '— Désigner le Maître Titulaire —' },
                        ...teachers.map(t => ({ value: t.id, label: `${t.prenom} ${t.nom}` }))
                      ]}
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-black text-slate-600 dark:text-slate-300 mb-1 block">
                      Vacation / Groupe Horaire de la Classe
                    </label>
                    <CustomSelect
                      value={currentClassObj.vacationDefaut || vacation}
                      onChange={(val) => handleUpdatePrimaryClassAssignment(currentClassObj.id, { vacationDefaut: val as VacationHoraire })}
                      options={[
                        { value: 'MATIN', label: "Groupe d'Avant-Midi (07h30 - 12h15)" },
                        { value: 'APRES_MIDI', label: "Groupe d'Après-Midi (12h30 - 17h15)" },
                      ]}
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-black text-slate-600 dark:text-slate-300 mb-1 block">
                      Salle / Local Fixe de la Classe
                    </label>
                    <input
                      type="text"
                      value={currentClassObj.salle || ''}
                      onChange={(e) => handleUpdatePrimaryClassAssignment(currentClassObj.id, { salle: e.target.value })}
                      placeholder="Ex: Salle 1ère Primaire A"
                      className="w-full px-3 py-1.5 rounded-xl border text-xs font-bold bg-slate-500/10 focus:outline-none focus:border-emerald-500"
                      style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                    />
                  </div>
                </div>
              )}

              {/* VUE 1 (PAR DÉFAUT AU PRIMAIRE/MATERNELLE) : FICHE GLOBALE DE VACATION & BRANCHES DU MAÎTRE TITULAIRE */}
              {primaryViewSubMode === 'GLOBAL_VACATION' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1">
                  {/* Cadre Horaire Journalier de la Vacation */}
                  <div className="lg:col-span-5 p-4 rounded-xl border space-y-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                    <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: 'var(--border)' }}>
                      <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                        <Clock className="w-4 h-4 text-emerald-600" />
                        <span>Horaire Journalier de la Vacation (Lundi à Samedi)</span>
                      </h4>
                      <span className="px-2 py-0.5 rounded text-[10px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                        {vacation === 'MATIN' ? 'Avant-Midi' : 'Après-Midi'}
                      </span>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {activeTimeSlots.map((ts, i) => (
                        <div
                          key={ts.id || i}
                          className={`p-2 rounded-lg border flex items-center justify-between ${
                            ts.isBreak
                              ? 'bg-amber-500/15 border-amber-500/30 text-amber-800 dark:text-amber-300 font-bold'
                              : 'bg-slate-500/5 border-slate-500/15'
                          }`}
                        >
                          <span className="font-mono font-black">{ts.debut} - {ts.fin}</span>
                          <span className="font-bold">{ts.label}</span>
                          <span className="text-[10px] text-slate-500 font-medium">
                            {ts.isBreak ? 'Pause Cour' : (currentClassObj.professeurTitulaire || 'Maître Titulaire')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Liste des Branches EPST confiées globalement au Maître Titulaire Unique */}
                  <div className="lg:col-span-7 p-4 rounded-xl border space-y-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                    <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: 'var(--border)' }}>
                      <div>
                        <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                          <BookOpen className="w-4 h-4 text-emerald-600" />
                          <span>Branches du Programme EPST confiées au Titulaire ({currentClassSubjects.length})</span>
                        </h4>
                        <p className="text-[10px] text-slate-400">
                          Toutes ces disciplines sont dispensées par {currentClassObj.professeurTitulaire || 'le Maître Titulaire de la classe'} sans attribution horaire séparée.
                        </p>
                      </div>
                      {!isReadOnly && (
                        <button
                          onClick={handleGeneratePrimaryWeeklyCanvas}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-black cursor-pointer shrink-0"
                          title="Générer un canevas hebdomadaire mural si vous souhaitez imprimer une grille jour par jour"
                        >
                          Générer Grille Murale (Optionnel)
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
                      {currentClassSubjects.map(sub => (
                        <div key={sub.id} className="p-2.5 rounded-xl border flex items-center justify-between bg-slate-500/5" style={{ borderColor: 'var(--border)' }}>
                          <div className="min-w-0">
                            <p className="font-bold text-xs truncate" style={{ color: 'var(--text-primary)' }}>{sub.nom}</p>
                            <p className="text-[10px] text-slate-400">
                              Titulaire : <strong className="text-emerald-600 dark:text-emerald-400">{currentClassObj.professeurTitulaire || 'Maître Titulaire'}</strong>
                            </p>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-black bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
                            Max {sub.maxScore} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TABLEAU HEBDOMADAIRE PRINCIPAL (Affiché toujours au Secondaire, ou en mode Canevas au Primaire/Maternelle) */}
          {(!currentClassIsPrimaryOrPreschool || viewMode !== 'CLASS' || primaryViewSubMode === 'WEEKLY_CANVAS') && (
          <div
            className="rounded-2xl border overflow-hidden shadow-xs"
            id="schedule-print-section"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
          >
            <div className="p-4 border-b flex items-center justify-between flex-wrap gap-2" style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}>
              <h3 className="font-black text-xs uppercase tracking-wider flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                <Clock className="w-4 h-4 text-indigo-500" />
                <span>
                  Planning Hebdomadaire · {viewMode === 'CLASS' ? (currentClassObj?.nom || 'Classe') : viewMode === 'TEACHER' ? `Prof: ${teachers.find(t => t.id === selectedTeacherId)?.nom || 'Tous'}` : viewMode === 'ROOM' ? `Salle: ${selectedRoomName}` : `Matière: ${subjects.find(s => s.id === selectedSubjectId)?.nom || 'Toutes'}`} · {vacation === 'MATIN' ? "Groupe d'Avant-Midi" : "Groupe d'Après-Midi"}
                </span>
              </h3>
              <div className="flex items-center gap-2">
                {viewMode === 'CLASS' && currentClassIsPrimaryOrPreschool && !isReadOnly && (
                  <button
                    onClick={handleGeneratePrimaryWeeklyCanvas}
                    className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black cursor-pointer"
                  >
                    Remplir automatiquement avec le Maître Titulaire
                  </button>
                )}
                <span className="text-xs text-slate-400 font-medium">
                  {activeTimeSlots.filter(t => t.isBreak).length} Pauses configurées
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[850px]">
                <thead>
                  <tr className="border-b text-[11px] font-black uppercase text-slate-500" style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}>
                    <th className="p-3 w-44 text-center border-r" style={{ borderColor: 'var(--border)' }}>Tranche Horaire</th>
                    {(selectedDay === 'ALL' ? DAYS_OF_WEEK : [selectedDay]).map(day => (
                      <th key={day} className="p-3 text-center border-r font-black text-indigo-600 dark:text-indigo-400" style={{ borderColor: 'var(--border)' }}>
                        {day}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y text-xs font-medium" style={{ borderColor: 'var(--border)' }}>
                  {activeTimeSlots.map((slotTime, idx) => {
                    if (slotTime.isBreak) {
                      return (
                        <tr key={idx} className="bg-amber-500/10 text-amber-700 dark:text-amber-300 font-bold border-y" style={{ borderColor: 'var(--border)' }}>
                          <td className="p-3 text-center font-mono font-black border-r" style={{ borderColor: 'var(--border)' }}>
                            {slotTime.debut} - {slotTime.fin}
                          </td>
                          <td colSpan={selectedDay === 'ALL' ? DAYS_OF_WEEK.length : 1} className="p-3 text-center tracking-wider text-xs font-black uppercase flex items-center justify-center gap-2">
                            <Coffee className="w-4 h-4 text-amber-500" />
                            <span>{slotTime.label}</span>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={idx} className="hover:bg-slate-500/5 transition-colors">
                        <td className="p-3 text-center font-mono font-bold text-slate-500 border-r" style={{ borderColor: 'var(--border)' }}>
                          <div>{slotTime.debut} - {slotTime.fin}</div>
                          <span className="text-[9px] text-slate-400 font-normal">{slotTime.label}</span>
                        </td>

                        {(selectedDay === 'ALL' ? DAYS_OF_WEEK : [selectedDay]).map(day => {
                          const matchingSlot = classSlots.find(s => s.jour === day && s.heureDebut === slotTime.debut);
                          const actConfig = matchingSlot ? getActivityConfig(matchingSlot.typeActivite) : null;

                          return (
                            <td key={day} className="p-2 border-r align-top" style={{ borderColor: 'var(--border)' }}>
                              {matchingSlot ? (
                                <div className={`p-2.5 rounded-xl border space-y-1 relative group ${actConfig ? actConfig.bg : 'bg-indigo-500/15'} ${actConfig ? actConfig.border : 'border-indigo-500/30'}`}>
                                  <div className="flex items-start justify-between gap-1">
                                    <div className="min-w-0">
                                      {matchingSlot.typeActivite && matchingSlot.typeActivite !== 'COURS' && (
                                        <span className="inline-block px-1.5 py-0.2 rounded text-[9px] font-black uppercase mb-0.5 border"
                                          style={{ background: `${actConfig?.color}20`, color: actConfig?.color, borderColor: `${actConfig?.color}40` }}>
                                          {actConfig?.abbr}
                                        </span>
                                      )}
                                      <span className="font-bold text-xs tracking-tight truncate block" style={{ color: 'var(--text-primary)' }}>
                                        {matchingSlot.nomMatiere}
                                      </span>
                                    </div>
                                    {!isReadOnly && (
                                      <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-all">
                                        <button
                                          onClick={() => handleOpenEditSlot(matchingSlot)}
                                          className="p-1 rounded text-indigo-500 hover:bg-indigo-500/20 cursor-pointer"
                                          title="Modifier"
                                        >
                                          <Edit3 className="w-3 h-3" />
                                        </button>
                                        <button
                                          onClick={() => handleDeleteSlot(matchingSlot.id)}
                                          className="p-1 rounded text-rose-500 hover:bg-rose-500/20 cursor-pointer"
                                          title="Supprimer"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                  <p className="text-[10.5px] opacity-80 font-medium truncate flex items-center gap-1">
                                    <User className="w-3 h-3 text-indigo-500" />
                                    <span>{matchingSlot.nomProfesseur}</span>
                                  </p>
                                  <div className="flex items-center justify-between text-[9.5px] opacity-75 font-mono pt-0.5">
                                    <span className="flex items-center gap-0.5">
                                      <MapPin className="w-3 h-3 text-amber-500" />
                                      <span>{matchingSlot.salle}</span>
                                    </span>
                                    <span>{matchingSlot.heureDebut}</span>
                                  </div>
                                </div>
                              ) : (
                                <div
                                  className={`h-16 rounded-xl border border-dashed flex items-center justify-center text-slate-400 opacity-40 ${isReadOnly ? '' : 'hover:opacity-100 hover:bg-indigo-500/10 cursor-pointer'}`}
                                  style={{ borderColor: 'var(--border)' }}
                                  onClick={!isReadOnly ? () => handleOpenAddForCell(day, slotTime.debut, slotTime.fin) : undefined}
                                  title={isReadOnly ? 'Créneau libre' : 'Cliquer pour ajouter un cours ou une activité'}
                                >
                                  {!isReadOnly && <Plus className="w-4 h-4" />}
                                </div>
                              )}
                            </td>
                          );
                        })}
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

      {/* ═══ ONGLET 2 : AFFECTATIONS & CHARGES ENSEIGNANTS (SECONDAIRE PAR HORAIRE vs PRIMAIRE/MATERNELLE TITULAIRE UNIQUE) ═══ */}
      {activeTab === 'teachers' && (
        <div className="space-y-4 animate-fade-in">
          {/* Sélecteur de Régime Pédagogique EPST RDC */}
          <div className="p-4 rounded-2xl border shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                Régime d'Attribution des Enseignants (Système Éducatif RDC · EPST)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Au Secondaire (7è/8è CTEB & Humanités), les cours sont attribués par horaire aux professeurs spécialisés. Au Primaire et en Maternelle, un seul Maître Titulaire est affecté à la classe entière.
              </p>
            </div>

            <div className="flex items-center gap-1.5 p-1 rounded-xl border bg-slate-500/10 shrink-0" style={{ borderColor: 'var(--border)' }}>
              <button
                onClick={() => setTeacherRegimeTab('SECONDAIRE')}
                className={`px-3.5 py-2 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                  teacherRegimeTab === 'SECONDAIRE'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-500/10'
                }`}
              >
                <GraduationCap className="w-4 h-4" /> Secondaire (7è CTEB & Humanités · Par Horaire)
              </button>
              <button
                onClick={() => setTeacherRegimeTab('PRIMAIRE_MATERNELLE')}
                className={`px-3.5 py-2 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                  teacherRegimeTab === 'PRIMAIRE_MATERNELLE'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-500/10'
                }`}
              >
                <School className="w-4 h-4" /> Primaire & Maternelle (Titulaire Unique · Sans Horaire)
              </button>
            </div>
          </div>

          {activeConflicts.length > 0 && teacherRegimeTab === 'SECONDAIRE' && (
            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 space-y-2">
              <div className="flex items-center gap-2 font-black text-sm">
                <AlertTriangle className="w-5 h-5 animate-pulse" />
                <span>{activeConflicts.length} conflit(s) d'horaire détecté(s) dans l'établissement !</span>
              </div>
              <ul className="text-xs space-y-1 pl-7 list-disc">
                {activeConflicts.map((c, i) => (
                  <li key={i}>{c.description}</li>
                ))}
              </ul>
            </div>
          )}

          {/* SOUS-VUE A : SECONDAIRE (7è/8è CTEB & HUMANITÉS) — ATTRIBUTION DES COURS PAR HORAIRE */}
          {teacherRegimeTab === 'SECONDAIRE' && (
          <div className="p-4 rounded-2xl border shadow-xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                  Attribution Horaire des Cours · Secondaire (7è/8è CTEB & Humanités) ({teacherWorkloadData.filter(tw => !tw.isPrimaryOrPreschoolTeacher || tw.totalSlots > 0).length})
                </h3>
                <p className="text-[10px] text-slate-400">
                  Suivi des professeurs qui changent d'heures et de classes pour dispenser leurs cours spécialisés, avec détection des chevauchements horaires.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="modern-table w-full">
                <thead>
                  <tr className="table-sticky-header">
                    <th className="text-left font-black">Professeur (Secondaire)</th>
                    <th className="text-left font-black">Classes & Cours Attribués par Horaire</th>
                    <th className="text-center font-black">Volume Horaire (Semaine)</th>
                    <th className="text-center font-black">Statut Charge</th>
                    <th className="text-center font-black">Conflits Horaires</th>
                    <th className="text-right font-black">Actions de Pilotage</th>
                  </tr>
                </thead>
                <tbody>
                  {teacherWorkloadData
                    .filter(tw => !tw.isPrimaryOrPreschoolTeacher || tw.totalSlots > 0)
                    .map((tw, idx) => {
                    const aColor = AVATAR_COLORS[idx % AVATAR_COLORS.length];
                    const secondaryClasses = classes.filter(c => !isClassPrimaryOrPreschool(c));
                    const defaultSecClass = secondaryClasses[0] || classes[0];
                    return (
                      <tr key={tw.teacher.id} className="hover:bg-slate-500/5 transition-colors">
                        <td>
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-[10px] font-black shrink-0 shadow-xs"
                              style={{ background: aColor }}>
                              {(tw.teacher.prenom[0] || '').toUpperCase()}{(tw.teacher.nom[0] || '').toUpperCase()}
                            </div>
                            <div>
                              <p className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                                {tw.teacher.prenom} {tw.teacher.nom}
                              </p>
                              <p className="text-[10px] text-slate-400 font-mono">{tw.teacher.matricule || tw.teacher.role}</p>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="max-w-xs space-y-1">
                            <div className="flex items-center gap-1 flex-wrap">
                              {tw.assignedClasses.slice(0, 3).map(c => (
                                <span key={c} className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-500/10 text-slate-600 dark:text-slate-300">
                                  {c}
                                </span>
                              ))}
                              {tw.assignedClasses.length > 3 && (
                                <span className="text-[9px] text-slate-400">+{tw.assignedClasses.length - 3}</span>
                              )}
                              {tw.assignedClasses.length === 0 && <span className="text-[10px] text-slate-400">Aucune heure attribuée</span>}
                            </div>
                            {tw.assignedSubjects.length > 0 && (
                              <p className="text-[10px] text-indigo-500 font-medium truncate">
                                {tw.assignedSubjects.join(', ')}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="text-center">
                          <span className="font-black text-sm font-mono" style={{ color: tw.weeklyHours > 22 ? '#ef4444' : tw.weeklyHours >= 12 ? '#10b981' : '#f59e0b' }}>
                            {tw.weeklyHours}h
                          </span>
                          <span className="text-[10px] text-slate-400 block font-medium">({tw.totalSlots} créneau{tw.totalSlots !== 1 ? 'x' : ''})</span>
                        </td>
                        <td className="text-center">
                          {tw.status === 'OVERLOAD' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/15 text-rose-600 border border-rose-500/30">
                              Surcharge ({tw.weeklyHours}h)
                            </span>
                          ) : tw.status === 'UNDERLOAD' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/15 text-amber-600 border border-amber-500/30">
                              Sous-chargé ({tw.weeklyHours}h)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
                              Normale ({tw.weeklyHours}h)
                            </span>
                          )}
                        </td>
                        <td className="text-center">
                          {tw.hasConflicts ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white animate-pulse">
                              <AlertTriangle className="w-3 h-3" /> {tw.conflicts.length} Conflit(s)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-500">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Aucun
                            </span>
                          )}
                        </td>
                        <td className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                setViewMode('TEACHER');
                                setSelectedTeacherId(tw.teacher.id);
                                setActiveTab('grid');
                              }}
                              className="px-2.5 py-1 rounded-lg border text-[10px] font-bold hover:bg-slate-500/10 cursor-pointer"
                              style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                              title="Afficher la grille de cet enseignant"
                            >
                              Voir la Grille
                            </button>
                            {!isReadOnly && (
                              <button
                                onClick={() => {
                                  setEditingSlot(null);
                                  setFormData({
                                    jour: 'Lundi',
                                    heureDebut: activeTimeSlots.find(t => !t.isBreak)?.debut || '07:30',
                                    heureFin: activeTimeSlots.find(t => !t.isBreak)?.fin || '08:15',
                                    classeId: defaultSecClass?.id || '',
                                    matiereId: '',
                                    professeurId: tw.teacher.id,
                                    salle: defaultSecClass?.salle || 'Salle principale',
                                    typeActivite: 'COURS',
                                    remarque: '',
                                    vacation: vacation,
                                  });
                                  setShowModal(true);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-black cursor-pointer inline-flex items-center gap-1"
                              >
                                <Plus className="w-3 h-3" /> Attribuer Horaire
                              </button>
                            )}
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

          {/* SOUS-VUE B : PRIMAIRE & MATERNELLE — AFFECTATION GLOBALE DU MAÎTRE TITULAIRE UNIQUE PAR CLASSE (SANS HORAIRE PAR COURS) */}
          {teacherRegimeTab === 'PRIMAIRE_MATERNELLE' && (
            <div className="p-4 rounded-2xl border shadow-xs space-y-4" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Affectation Globale par Classe · Primaire & Maternelle (Maître Titulaire Unique)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Au Primaire et en Maternelle, un seul enseignant titulaire assure tous les cours de sa classe pendant toute la vacation. Aucune attribution heure par heure n'est requise.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="modern-table w-full">
                  <thead>
                    <tr className="table-sticky-header">
                      <th className="text-left font-black">Classe (Primaire / Maternelle)</th>
                      <th className="text-left font-black">Maître Titulaire / Éducatrice Unique</th>
                      <th className="text-left font-black">Groupe de Vacation</th>
                      <th className="text-left font-black">Salle / Local Fixe</th>
                      <th className="text-center font-black">Charge Hebdomadaire</th>
                      <th className="text-right font-black">Fiche & Programme</th>
                    </tr>
                  </thead>
                  <tbody>
                    {classes.filter(c => isClassPrimaryOrPreschool(c)).length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-8 text-xs text-slate-400">
                          Aucune classe du cycle Primaire ou Maternelle trouvée dans l'année scolaire active.
                        </td>
                      </tr>
                    ) : (
                      classes
                        .filter(c => isClassPrimaryOrPreschool(c))
                        .map((cls) => {
                          const cyc = getClassCycle(cls);
                          const titStaff = findTitulaireStaffForClass(cls);
                          const classVac = cls.vacationDefaut || 'MATIN';
                          return (
                            <tr key={cls.id} className="hover:bg-slate-500/5 transition-colors">
                              <td>
                                <div className="flex items-center gap-2">
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                    cyc === 'MATERNELLE'
                                      ? 'bg-pink-500/15 text-pink-600 dark:text-pink-400'
                                      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  }`}>
                                    {cyc === 'MATERNELLE' ? 'MATERNELLE' : 'PRIMAIRE'}
                                  </span>
                                  <span className="font-black text-xs" style={{ color: 'var(--text-primary)' }}>{cls.nom}</span>
                                </div>
                              </td>
                              <td>
                                {!isReadOnly ? (
                                  <div className="max-w-xs">
                                    <CustomSelect
                                      value={titStaff?.id || ''}
                                      onChange={(staffId) => {
                                        const stf = teachers.find(t => t.id === staffId);
                                        const fullName = stf ? `${stf.prenom} ${stf.nom}`.trim() : '';
                                        handleUpdatePrimaryClassAssignment(cls.id, { professeurTitulaire: fullName });
                                      }}
                                      options={[
                                        { value: '', label: cls.professeurTitulaire ? `${cls.professeurTitulaire}` : '— Choisir le Maître Titulaire —' },
                                        ...teachers.map(t => ({ value: t.id, label: `${t.prenom} ${t.nom}` }))
                                      ]}
                                    />
                                  </div>
                                ) : (
                                  <span className="font-bold text-xs">{cls.professeurTitulaire || 'Non désigné'}</span>
                                )}
                              </td>
                              <td>
                                {!isReadOnly ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      onClick={() => handleUpdatePrimaryClassAssignment(cls.id, { vacationDefaut: 'MATIN' })}
                                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer transition-all ${
                                        classVac === 'MATIN'
                                          ? 'bg-amber-500 text-white shadow-xs'
                                          : 'bg-slate-500/10 text-slate-500 hover:bg-slate-500/20'
                                      }`}
                                    >
                                      Avant-Midi (07h30-12h15)
                                    </button>
                                    <button
                                      onClick={() => handleUpdatePrimaryClassAssignment(cls.id, { vacationDefaut: 'APRES_MIDI' })}
                                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer transition-all ${
                                        classVac === 'APRES_MIDI'
                                          ? 'bg-indigo-600 text-white shadow-xs'
                                          : 'bg-slate-500/10 text-slate-500 hover:bg-slate-500/20'
                                      }`}
                                    >
                                      Après-Midi (12h30-17h15)
                                    </button>
                                  </div>
                                ) : (
                                  <span className="font-bold text-xs">
                                    {classVac === 'MATIN' ? "Avant-Midi (07h30-12h15)" : "Après-Midi (12h30-17h15)"}
                                  </span>
                                )}
                              </td>
                              <td>
                                <span className="font-mono text-xs font-bold text-slate-600 dark:text-slate-300">
                                  {cls.salle || 'Salle fixe'}
                                </span>
                              </td>
                              <td className="text-center">
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                                  {cyc === 'MATERNELLE' ? 'Temps Plein · 18h/sem' : 'Temps Plein · 22.5h/sem'}
                                </span>
                              </td>
                              <td className="text-right">
                                <button
                                  onClick={() => {
                                    setViewMode('CLASS');
                                    setSelectedClassId(cls.id);
                                    setVacation(classVac);
                                    setPrimaryViewSubMode('GLOBAL_VACATION');
                                    setActiveTab('grid');
                                  }}
                                  className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black cursor-pointer"
                                >
                                  Voir Fiche Vacation
                                </button>
                              </td>
                            </tr>
                          );
                        })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══ ONGLET 3 : CONFIGURATION DES HEURES & GROUPES (AVANT-MIDI / APRÈS-MIDI) ═══ */}
      {activeTab === 'config' && (
        <div className="space-y-4 animate-fade-in">
          <div className="p-5 rounded-2xl border shadow-xs space-y-4" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b" style={{ borderColor: 'var(--border)' }}>
              <div>
                <h3 className="text-sm font-black tracking-tight" style={{ color: 'var(--text-primary)' }}>
                  Définition des Horaires & Tranches par Groupe
                </h3>
                <p className="text-xs text-slate-400">
                  Configurez les heures de début, de fin et insérez les récréations pour le groupe actif.
                </p>
              </div>

              {/* Sélection du groupe pour configuration */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-bold text-slate-500">Groupe cible :</span>
                <button onClick={() => setVacation('MATIN')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${vacation === 'MATIN' ? 'bg-amber-500 text-white shadow-xs' : 'bg-slate-500/10 text-slate-500'}`}>
                  Avant-Midi (Matin)
                </button>
                <button onClick={() => setVacation('APRES_MIDI')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${vacation === 'APRES_MIDI' ? 'bg-indigo-600 text-white shadow-xs' : 'bg-slate-500/10 text-slate-500'}`}>
                  Après-Midi
                </button>
                <button onClick={() => setVacation('SUR_MESURE')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${vacation === 'SUR_MESURE' ? 'bg-purple-600 text-white shadow-xs' : 'bg-slate-500/10 text-slate-500'}`}>
                  Sur Mesure
                </button>
              </div>
            </div>

            {/* Modèles officiels RDC en 1 clic */}
            <div className="flex items-center gap-2 flex-wrap pt-1 pb-2">
              <span className="font-bold text-slate-500 text-xs">Modèles officiels RDC :</span>
              <button onClick={() => handleApplyPreset('SECONDAIRE')}
                className="px-3 py-1 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 font-bold text-xs hover:bg-indigo-500/25 transition-all cursor-pointer">
                Secondaire / Humanités (6h de 45 min · 1 récréation)
              </button>
              <button onClick={() => handleApplyPreset('PRIMAIRE')}
                className="px-3 py-1 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-bold text-xs hover:bg-emerald-500/25 transition-all cursor-pointer">
                Primaire (5h de 45 min · 2 récréations)
              </button>
              <button onClick={() => handleApplyPreset('MATERNELLE')}
                className="px-3 py-1 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-300 font-bold text-xs hover:bg-rose-500/25 transition-all cursor-pointer">
                Maternelle 8h (3 pauses)
              </button>
            </div>

            {/* Liste des tranches actuelles */}
            <div className="space-y-2 max-h-72 overflow-y-auto p-3 rounded-xl border bg-slate-500/5" style={{ borderColor: 'var(--border)' }}>
              {activeTimeSlots.map(ts => (
                <div key={ts.id}
                  className={`p-3 rounded-xl border flex items-center justify-between font-mono text-xs ${
                    ts.isBreak ? 'bg-amber-500/15 border-amber-500/30 text-amber-600 dark:text-amber-400 font-bold' : 'bg-slate-500/10 border-slate-500/20'
                  }`}>
                  <div className="flex items-center gap-3">
                    <span className="font-black text-sm">{ts.debut} - {ts.fin}</span>
                    <span className="font-sans font-bold">· {ts.label}</span>
                    {ts.isBreak && <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 font-sans font-black">Pause / Récréation</span>}
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => handleEditTimeSlot(ts)}
                      className="p-1 rounded text-indigo-500 hover:bg-indigo-500/20 cursor-pointer" title="Modifier">
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => handleRemoveCustomTimeSlot(ts.id)}
                      className="p-1 rounded text-rose-500 hover:bg-rose-500/20 cursor-pointer" title="Supprimer">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Formulaire ajout / édition d'une tranche */}
            <div className="p-4 rounded-xl border space-y-3 bg-slate-500/5" style={{ borderColor: 'var(--border)' }}>
              <h4 className="font-bold text-xs uppercase tracking-wider text-indigo-500">
                {editingTimeSlotId ? 'Modifier la Tranche Horaire' : 'Définir une Nouvelle Tranche Horaire / Pause'}
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-bold mb-1 block">Heure Début (ex: 07:30)</label>
                  <input type="text" value={newSlotTime.debut} onChange={(e) => setNewSlotTime({ ...newSlotTime, debut: e.target.value })}
                    placeholder="07:30" className="w-full px-3 py-2 rounded-xl border font-mono font-bold bg-slate-500/10 focus:outline-none" style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }} />
                </div>
                <div>
                  <label className="text-xs font-bold mb-1 block">Heure Fin (ex: 08:15)</label>
                  <input type="text" value={newSlotTime.fin} onChange={(e) => setNewSlotTime({ ...newSlotTime, fin: e.target.value })}
                    placeholder="08:15" className="w-full px-3 py-2 rounded-xl border font-mono font-bold bg-slate-500/10 focus:outline-none" style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }} />
                </div>
                <div>
                  <label className="text-xs font-bold mb-1 block">Libellé (ex: 1ère Heure ou Récréation)</label>
                  <input type="text" value={newSlotTime.label} onChange={(e) => setNewSlotTime({ ...newSlotTime, label: e.target.value })}
                    placeholder="1ère Heure..." className="w-full px-3 py-2 rounded-xl border font-medium bg-slate-500/10 focus:outline-none" style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }} />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold">
                  <input type="checkbox" checked={newSlotTime.isBreak} onChange={(e) => setNewSlotTime({ ...newSlotTime, isBreak: e.target.checked })}
                    className="w-4 h-4 rounded text-indigo-600 focus:ring-0 cursor-pointer" />
                  <span>Marquer comme Pause / Récréation (aucun cours pendant cette tranche)</span>
                </label>

                <div className="flex items-center gap-2">
                  {editingTimeSlotId && (
                    <button onClick={() => { setEditingTimeSlotId(null); setNewSlotTime({ debut: '07:30', fin: '08:15', label: '', isBreak: false }); }}
                      className="px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer" style={{ borderColor: 'var(--border)' }}>
                      Annuler
                    </button>
                  )}
                  <button onClick={handleSaveCustomTimeSlot}
                    className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs shadow-xs cursor-pointer">
                    {editingTimeSlotId ? 'Mettre à jour la tranche' : 'Ajouter la tranche'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══ ONGLET 4 : AUTRES ACTIVITÉS & ÉVÉNEMENTS ═══ */}
      {activeTab === 'activities' && (
        <div className="space-y-4 animate-fade-in">
          <div className="p-4 rounded-2xl border shadow-xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                  Activités Spéciales & Parascolaires ({specialActivitiesSlots.length})
                </h3>
                <p className="text-[10px] text-slate-400">
                  Rassemblements, séances de sport, ateliers en laboratoire, études dirigées et cultes scolaires.
                </p>
              </div>

              <button
                onClick={() => {
                  setEditingSlot(null);
                  setFormData({
                    jour: 'Lundi',
                    heureDebut: '07:15',
                    heureFin: '07:45',
                    classeId: classes[0]?.id || '',
                    matiereId: '',
                    professeurId: '',
                    salle: "Cour d'Honneur",
                    typeActivite: 'RASSEMBLEMENT',
                    remarque: 'Montée des Couleurs et communication de la direction',
                    vacation: vacation,
                  });
                  setShowModal(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs font-black shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Programmer une Activité
              </button>
            </div>

            {specialActivitiesSlots.length === 0 ? (
              <div className="p-8 text-center rounded-xl border text-xs text-slate-400" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                Aucune activité spéciale programmée. Utilisez le bouton ci-dessus pour planifier un rassemblement, du sport ou une séance de labo.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {specialActivitiesSlots.map(slot => {
                  const cfg = getActivityConfig(slot.typeActivite);
                  const Icon = cfg.icon;
                  return (
                    <div key={slot.id} className={`p-4 rounded-2xl border space-y-2 ${cfg.bg} ${cfg.border}`}>
                      <div className="flex items-center justify-between">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase border"
                          style={{ background: `${cfg.color}25`, color: cfg.color, borderColor: `${cfg.color}40` }}>
                          {cfg.label}
                        </span>
                        <div className="flex items-center gap-1">
                          <button onClick={() => handleOpenEditSlot(slot)} className="p-1 rounded text-indigo-500 hover:bg-indigo-500/20 cursor-pointer">
                            <Edit3 className="w-3 h-3" />
                          </button>
                          <button onClick={() => handleDeleteSlot(slot.id)} className="p-1 rounded text-rose-500 hover:bg-rose-500/20 cursor-pointer">
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <h4 className="font-black text-sm" style={{ color: 'var(--text-primary)' }}>{slot.nomMatiere}</h4>

                      <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                        <div className="flex items-center justify-between">
                          <span className="font-bold">{slot.jour}</span>
                          <span className="font-mono">{slot.heureDebut} - {slot.heureFin}</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span>Classe : <strong className="text-indigo-400">{slot.nomClasse}</strong></span>
                          <span>Lieu : {slot.salle}</span>
                        </div>
                        {slot.nomProfesseur && (
                          <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-500/20">
                            Encadrant : {slot.nomProfesseur}
                          </div>
                        )}
                        {slot.remarque && (
                          <p className="text-[10px] italic text-slate-400 pt-0.5">
                            "{slot.remarque}"
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ═══ MODALE D'AJOUT / ÉDITION DE CRÉNEAU / ACTIVITÉ ═══ */}
      {showModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-[2px] animate-fade-in"
            onClick={() => setShowModal(false)}
          >
            <div
              className="w-full max-w-xl rounded-2xl border shadow-2xl p-6 space-y-4 max-h-[92vh] overflow-y-auto"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border)' }}>
                <div className="flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-indigo-500" />
                  <h3 className="font-black text-base">
                    {editingSlot ? 'Modifier le Créneau' : 'Programmer un Cours ou une Activité'}
                  </h3>
                </div>
                <button onClick={() => setShowModal(false)} className="p-1 rounded-lg hover:bg-slate-500/20 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3.5 text-xs">
                {/* Choix du type de créneau (Cours vs Activités spéciales) */}
                <div>
                  <label className="font-bold mb-1.5 block">Nature du créneau</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {ACTIVITY_TYPES.map(act => (
                      <button
                        key={act.value}
                        type="button"
                        onClick={() => handleActivityTypeChange(act.value)}
                        className={`p-2 rounded-xl text-left border transition-all cursor-pointer ${
                          formData.typeActivite === act.value
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-500/10'
                        }`}
                      >
                        <span className="font-black text-[11px] block truncate">{act.abbr}</span>
                        <span className={`text-[9px] truncate block ${formData.typeActivite === act.value ? 'text-indigo-100' : 'text-slate-400'}`}>
                          {act.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold mb-1 block">Groupe d'Horaires</label>
                    <CustomSelect
                      value={formData.vacation}
                      onChange={(v) => setFormData({ ...formData, vacation: v as any })}
                      options={[
                        { value: 'MATIN', label: "Avant-Midi (Matin)" },
                        { value: 'APRES_MIDI', label: "Après-Midi" },
                        { value: 'SUR_MESURE', label: "Sur Mesure" },
                      ]}
                    />
                  </div>

                  <div>
                    <label className="font-bold mb-1 block">Classe / Promotion</label>
                    <CustomSelect
                      value={formData.classeId || selectedClassId}
                      onChange={(v) => {
                        const targetCl = classes.find(c => c.id === v);
                        const autoTit = isClassPrimaryOrPreschool(targetCl) ? findTitulaireStaffForClass(targetCl) : undefined;
                        setFormData({
                          ...formData,
                          classeId: v,
                          professeurId: autoTit ? autoTit.id : formData.professeurId,
                          salle: targetCl?.salle || formData.salle,
                        });
                      }}
                      options={formatClassSelectOptions(classes)}
                      placeholder="Sélectionner une classe..."
                    />
                  </div>
                </div>

                {modalClassIsPrimaryOrPreschool && (
                  <div className="p-2.5 rounded-xl border bg-emerald-500/10 border-emerald-500/30 text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                    <strong>Régime Primaire / Maternelle (EPST RDC) :</strong> Le Maître Titulaire de la classe ({modalClassObj?.professeurTitulaire || 'Enseignant unique'}) assure l'ensemble des leçons de la classe. Il est pré-sélectionné automatiquement.
                  </div>
                )}

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="font-bold mb-1 block">Jour de la Semaine</label>
                    <CustomSelect
                      value={formData.jour}
                      onChange={(v) => setFormData({ ...formData, jour: v as any })}
                      options={DAYS_OF_WEEK.map(d => ({ value: d, label: d }))}
                    />
                  </div>
                  <div>
                    <label className="font-bold mb-1 block">Heure Début</label>
                    <CustomSelect
                      value={formData.heureDebut}
                      onChange={(v) => setFormData({ ...formData, heureDebut: v })}
                      options={activeTimeSlots.filter(t => !t.isBreak).map(t => ({ value: t.debut, label: t.debut }))}
                    />
                  </div>
                  <div>
                    <label className="font-bold mb-1 block">Heure Fin</label>
                    <CustomSelect
                      value={formData.heureFin}
                      onChange={(v) => setFormData({ ...formData, heureFin: v })}
                      options={activeTimeSlots.filter(t => !t.isBreak).map(t => ({ value: t.fin, label: t.fin }))}
                    />
                  </div>
                </div>

                {formData.typeActivite === 'COURS' || formData.typeActivite === 'TP_LABO' ? (
                  <div>
                    <label className="font-bold mb-1 flex items-center justify-between">
                      <span>Cours / Discipline académique</span>
                      <span className="text-[10px] text-slate-400">({availableModalSubjects.length} disponible(s))</span>
                    </label>
                    <CustomSelect
                      value={formData.matiereId}
                      onChange={handleMatiereChange}
                      options={[
                        { value: '', label: '— Choisir un cours —' },
                        ...availableModalSubjects.map(s => ({ value: s.id, label: `${s.nom} (Max ${s.maxScore} pts)` }))
                      ]}
                      placeholder="Choisir le cours..."
                    />
                  </div>
                ) : (
                  <div>
                    <label className="font-bold mb-1 block">Intitulé de l'Activité Spéciale</label>
                    <input
                      type="text"
                      value={formData.matiereId ? subjects.find(s => s.id === formData.matiereId)?.nom || '' : ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData(prev => ({ ...prev, matiereId: val }));
                      }}
                      placeholder={
                        formData.typeActivite === 'SPORT' ? 'Ex: Football & Athlétisme (Gymnase)' :
                        formData.typeActivite === 'RASSEMBLEMENT' ? 'Ex: Rassemblement & Montée des Couleurs' :
                        formData.typeActivite === 'ETUDE' ? 'Ex: Étude Dirigée & Préparation Devoirs' :
                        'Ex: Pastorale & Méditation'
                      }
                      className="w-full px-3 py-2 rounded-xl border font-bold bg-slate-500/10 focus:outline-none"
                      style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold mb-1 block">Enseignant / Encadrant Titulaire</label>
                    <CustomSelect
                      value={formData.professeurId}
                      onChange={(v) => setFormData({ ...formData, professeurId: v })}
                      options={[
                        { value: '', label: '— Choisir un enseignant —' },
                        ...relevantTeachers.map(t => ({ value: t.id, label: `${t.prenom} ${t.nom}` }))
                      ]}
                      placeholder="Sélectionner l'enseignant..."
                    />
                  </div>

                  <div>
                    <label className="font-bold mb-1 block">Salle / Local / Terrain</label>
                    <input
                      type="text"
                      value={formData.salle}
                      onChange={(e) => setFormData({ ...formData, salle: e.target.value })}
                      placeholder="ex: Salle B-06, Labo Info, Terrain de sport"
                      className="w-full px-3 py-2 rounded-xl border font-medium bg-slate-500/10 focus:outline-none"
                      style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                    />
                  </div>
                </div>

                <div>
                  <label className="font-bold mb-1 block">Remarque ou consignes particulières (optionnel)</label>
                  <input
                    type="text"
                    value={formData.remarque}
                    onChange={(e) => setFormData({ ...formData, remarque: e.target.value })}
                    placeholder="Ex: Tenue de sport exigée, blouse de laboratoire, etc."
                    className="w-full px-3 py-2 rounded-xl border font-medium bg-slate-500/10 focus:outline-none"
                    style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
                <button
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border font-bold text-xs hover:bg-slate-500/10 cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                >
                  Annuler
                </button>
                <button
                  onClick={handleSaveSlot}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md cursor-pointer"
                >
                  {editingSlot ? 'Mettre à jour le créneau' : 'Enregistrer le créneau'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ═══ MODALE APERÇU IMPRESSION DIRECTE (FORMAT PAPIER A4 PAYSAGE) ═══ */}
      {showPrintModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 bg-slate-950/85 backdrop-blur-[2px] animate-fade-in"
            onClick={() => setShowPrintModal(false)}
          >
            <style>{`
              @media print {
                @page {
                  size: A4 landscape !important;
                  margin: 6mm !important;
                }
                html, body {
                  width: 100% !important;
                  height: 100% !important;
                  background: #ffffff !important;
                  color: #0f172a !important;
                }
                .printable-document {
                  width: 100% !important;
                  max-width: 100% !important;
                  margin: 0 !important;
                  padding: 4mm !important;
                  border: none !important;
                  box-shadow: none !important;
                }
              }
            `}</style>
            <div
              className={`border shadow-2xl p-4 sm:p-6 space-y-4 overflow-y-auto transition-all ${
                printIsFullscreen
                  ? 'fixed inset-0 w-screen h-screen z-[100000] rounded-none'
                  : 'w-full max-w-7xl rounded-2xl max-h-[96vh]'
              }`}
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b no-print" style={{ borderColor: 'var(--border)' }}>
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-500">
                    <Printer className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-black text-base flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      <span>Aperçu avant Impression · Grille Officielle EPST</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
                        Format A4 Paysage
                      </span>
                    </h3>
                    <p className="text-xs text-slate-400">
                      Impression plein format paysage conforme aux standards des établissements scolaires.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {/* Switcher Mode Synthétique vs Complet */}
                  <div className="inline-flex rounded-xl p-1 bg-slate-500/10 border" style={{ borderColor: 'var(--border)' }}>
                    <button
                      type="button"
                      onClick={() => setPrintLayoutMode('SYNTHETIQUE')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                        printLayoutMode === 'SYNTHETIQUE'
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      Synthétique (Grille Lundi-Samedi)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintLayoutMode('COMPLET')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                        printLayoutMode === 'COMPLET'
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      Complet (+ Répartition & Charges)
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPrintIsFullscreen(f => !f)}
                    className="p-2 rounded-xl border text-xs font-bold hover:bg-slate-500/10 transition-all cursor-pointer text-slate-600 dark:text-slate-300"
                    style={{ borderColor: 'var(--border)' }}
                    title={printIsFullscreen ? 'Quitter le mode plein écran' : 'Afficher en plein écran'}
                  >
                    {printIsFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                  </button>

                  <button
                    onClick={() => window.print()}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs shadow-md flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" /> Imprimer en Paysage
                  </button>
                  <button onClick={() => setShowPrintModal(false)} className="p-2 rounded-xl hover:bg-rose-500/15 hover:text-rose-600 text-slate-400 transition-colors">
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* DOCUMENT IMPRIMABLE OFFICIEL (CLASS printable-document) */}
              <div className="printable-document p-6 bg-white text-slate-900 rounded-xl border border-slate-300 shadow-sm space-y-4 font-sans">
                {/* En-tête officiel RDC EPST */}
                <div className="border-b-2 border-slate-900 pb-3">
                  <div className="flex items-start justify-between text-left">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-wider text-slate-700">RÉPUBLIQUE DÉMOCRATIQUE DU CONGO</p>
                      <p className="text-[9px] font-bold text-slate-600">MINISTÈRE DE L'ÉDUCATION NATIONALE ET NOUVELLE CITOYENNETÉ</p>
                      <p className="text-[9px] text-slate-500">PROVINCE ÉDUCATIONNELLE DE KINSHASA · ÉTABLISSEMENT ECOLISA</p>
                    </div>
                    <div className="text-center">
                      <h2 className="text-base font-black tracking-tight uppercase text-slate-900">GRILLE HORAIRE & EMPLOI DU TEMPS OFFICIEL</h2>
                      <p className="text-xs font-black text-indigo-800">
                        {vacation === 'MATIN' ? "GROUPE D'AVANT-MIDI (MATIN)" : vacation === 'APRES_MIDI' ? "GROUPE D'APRÈS-MIDI" : "HORAIRE SPÉCIAL"}
                        {printLayoutMode === 'COMPLET' ? ' — ÉTAT COMPLET' : ' — GRILLE SYNTHÉTIQUE'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-bold text-slate-700">{activeSchoolYear || 'Année 2026-2027'}</p>
                      <p className="text-[9px] text-slate-500">Établi le {new Date().toLocaleDateString('fr-CD')}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-300 text-xs">
                    <div>
                      <span className="font-bold text-slate-600">Classe / Promotion : </span>
                      <strong className="text-slate-900">{currentClassObj?.nom || 'Toutes classes'}</strong>
                      {currentClassObj?.optionCode && currentClassObj.optionCode !== 'TRONC_COMMUN' && (
                        <span className="text-slate-600 font-medium"> ({getOptionLabel(currentClassObj.optionCode)})</span>
                      )}
                    </div>
                    {currentClassObj?.professeurTitulaire && (
                      <div>
                        <span className="font-bold text-slate-600">Titulaire : </span>
                        <strong className="text-slate-900">{currentClassObj.professeurTitulaire}</strong>
                      </div>
                    )}
                    {currentClassObj?.salle && (
                      <div>
                        <span className="font-bold text-slate-600">Local fixe : </span>
                        <span className="font-mono font-bold text-slate-900">{currentClassObj.salle}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Grille complète (Secondaire ou Canevas Mural) vs Fiche Globale de Vacation & Maître Titulaire (Primaire/Maternelle sans horaire par cours) */}
                {viewMode === 'CLASS' && currentClassIsPrimaryOrPreschool && primaryViewSubMode === 'GLOBAL_VACATION' ? (
                  <div className="space-y-4">
                    <div className="p-3 rounded-lg border border-slate-400 bg-slate-50 text-xs flex items-center justify-between">
                      <div>
                        <span className="font-black uppercase text-slate-800">Régime Pédagogique EPST RDC : </span>
                        <span className="font-bold text-slate-700">
                          Enseignant Titulaire Unique ({currentClassObj?.professeurTitulaire || 'Maître Titulaire'}) assurant l'ensemble des branches de la classe sur la vacation.
                        </span>
                      </div>
                      <span className="font-mono font-black text-slate-900">
                        {getClassCycle(currentClassObj) === 'MATERNELLE' ? 'Volume : 18h / sem' : 'Volume : 22h30 / sem (6 jours)'}
                      </span>
                    </div>

                    <div className="grid grid-cols-12 gap-4">
                      {/* Tableau de l'Horaire Journalier de la Vacation */}
                      <div className="col-span-5">
                        <h4 className="text-[11px] font-black uppercase text-slate-800 mb-1.5">
                          1. Horaire Journalier de la Vacation (Lundi à Samedi)
                        </h4>
                        <table className="w-full border-collapse border border-slate-400 text-xs">
                          <thead>
                            <tr className="bg-slate-100 text-[10px] font-black uppercase text-slate-800">
                              <th className="border border-slate-400 p-1.5 text-center">Heures</th>
                              <th className="border border-slate-400 p-1.5 text-left">Période / Activité</th>
                            </tr>
                          </thead>
                          <tbody>
                            {activeTimeSlots.map(ts => (
                              <tr key={ts.id} className={ts.isBreak ? 'bg-amber-50 font-bold' : ''}>
                                <td className="border border-slate-400 p-1.5 text-center font-mono font-bold text-[10px]">
                                  {ts.debut} - {ts.fin}
                                </td>
                                <td className="border border-slate-400 p-1.5 text-[11px]">
                                  {ts.label}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Tableau des Branches Officielles confiées au Maître Titulaire */}
                      <div className="col-span-7">
                        <h4 className="text-[11px] font-black uppercase text-slate-800 mb-1.5">
                          2. Branches du Programme National confiées au Maître Titulaire
                        </h4>
                        <table className="w-full border-collapse border border-slate-400 text-xs">
                          <thead>
                            <tr className="bg-slate-100 text-[10px] font-black uppercase text-slate-800">
                              <th className="border border-slate-400 p-1.5 text-left">Branche / Discipline EPST</th>
                              <th className="border border-slate-400 p-1.5 text-center">Titulaire Responsable</th>
                              <th className="border border-slate-400 p-1.5 text-center"> Pondération</th>
                            </tr>
                          </thead>
                          <tbody>
                            {currentClassSubjects.map(sub => (
                              <tr key={sub.id}>
                                <td className="border border-slate-400 p-1.5 font-bold text-slate-900 text-[11px]">
                                  {sub.nom}
                                </td>
                                <td className="border border-slate-400 p-1.5 text-center text-[10px] text-slate-700">
                                  {currentClassObj?.professeurTitulaire || 'Maître Titulaire'}
                                </td>
                                <td className="border border-slate-400 p-1.5 text-center font-mono font-bold text-[10px]">
                                  Max {sub.maxScore} pts
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <table className="w-full border-collapse border border-slate-400 text-xs">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-400 text-[10px] font-black uppercase text-slate-800">
                          <th className="border border-slate-400 p-2 text-center w-32">Heure & Période</th>
                          {DAYS_OF_WEEK.map(d => (
                            <th key={d} className="border border-slate-400 p-2 text-center font-black">
                              {d}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {activeTimeSlots.map(ts => {
                          if (ts.isBreak) {
                            return (
                              <tr key={ts.id} className="bg-amber-50/70 border border-slate-400 text-center font-bold">
                                <td className="border border-slate-400 p-2 font-mono font-black text-[10px] text-amber-900">
                                  {ts.debut} - {ts.fin}
                                </td>
                                <td colSpan={DAYS_OF_WEEK.length} className="border border-slate-400 p-2 font-black uppercase text-amber-900 tracking-wider">
                                  — {ts.label || 'RÉCRÉATION / PAUSE GÉNÉRALE'} —
                                </td>
                              </tr>
                            );
                          }

                          return (
                            <tr key={ts.id} className="border border-slate-400">
                              <td className="border border-slate-400 p-2 text-center font-mono font-bold text-[10px] bg-slate-50">
                                <div>{ts.debut} - {ts.fin}</div>
                                <div className="text-[9px] text-slate-500 font-normal">{ts.label}</div>
                              </td>
                              {DAYS_OF_WEEK.map(day => {
                                const slot = classSlots.find(s => s.jour === day && s.heureDebut === ts.debut);
                                if (!slot) return <td key={day} className="border border-slate-400 p-2 text-center text-slate-300">—</td>;

                                return (
                                  <td key={day} className="border border-slate-400 p-2 align-top text-center">
                                    <div className="font-bold text-slate-900 text-xs">
                                      {slot.typeActivite && slot.typeActivite !== 'COURS' && (
                                        <span className="font-black text-[9px] uppercase mr-1 text-indigo-800">
                                          [{slot.typeActivite}]
                                        </span>
                                      )}
                                      {slot.nomMatiere}
                                    </div>
                                    {slot.nomProfesseur && (
                                      <div className="text-[10px] text-slate-600 mt-0.5">
                                        {slot.nomProfesseur}
                                      </div>
                                    )}
                                    {slot.salle && (
                                      <div className="text-[9px] font-mono text-slate-500 mt-0.5">
                                        {slot.salle}
                                      </div>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                    {/* Tableau complémentaire en mode COMPLET */}
                    {printLayoutMode === 'COMPLET' && currentClassSubjects.length > 0 && (
                      <div className="pt-3 border-t border-slate-300 space-y-2">
                        <h4 className="text-[11px] font-black uppercase text-slate-800 tracking-wider">
                          Récapitulatif des Disciplines, Enseignants Assignés & Salles
                        </h4>
                        <table className="w-full border-collapse border border-slate-400 text-xs">
                          <thead>
                            <tr className="bg-slate-100 text-[10px] font-black uppercase text-slate-800">
                              <th className="border border-slate-400 p-1.5 text-left">Discipline / Cours</th>
                              <th className="border border-slate-400 p-1.5 text-center">Enseignant Responsable</th>
                              <th className="border border-slate-400 p-1.5 text-center">Séances Programmées</th>
                              <th className="border border-slate-400 p-1.5 text-center">Local de Cours</th>
                              <th className="border border-slate-400 p-1.5 text-center">Pondération Max</th>
                            </tr>
                          </thead>
                          <tbody>
                            {currentClassSubjects.map(sub => {
                              const subSlots = classSlots.filter(s => s.matiereId === sub.id);
                              const teacherName = subSlots[0]?.nomProfesseur || (currentClassObj?.professeurTitulaire || 'Non assigné');
                              const room = subSlots[0]?.salle || currentClassObj?.salle || 'Salle de classe';
                              return (
                                <tr key={sub.id}>
                                  <td className="border border-slate-400 p-1.5 font-bold text-slate-900 text-[11px]">{sub.nom}</td>
                                  <td className="border border-slate-400 p-1.5 text-center text-[10px] text-slate-700">{teacherName}</td>
                                  <td className="border border-slate-400 p-1.5 text-center font-mono font-bold text-[10px]">{subSlots.length} h / sem</td>
                                  <td className="border border-slate-400 p-1.5 text-center font-mono text-[10px] text-slate-600">{room}</td>
                                  <td className="border border-slate-400 p-1.5 text-center font-mono font-bold text-[10px] text-indigo-700">{sub.maxScore} pts</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}

                {/* Bloc des signatures officielles EPST */}
                <div className="pt-4 border-t border-slate-300 grid grid-cols-3 gap-6 text-center text-xs">
                  <div>
                    <p className="font-bold text-slate-700 mb-8">Le Délégué de Classe</p>
                    <p className="text-[10px] text-slate-400 font-mono">(Signature)</p>
                  </div>
                  <div>
                    <p className="font-bold text-slate-700 mb-8">Le Professeur Titulaire</p>
                    <p className="text-[10px] text-slate-400 font-mono">(Signature)</p>
                  </div>
                  <div>
                    <p className="font-bold text-slate-700 mb-8">Le Préfet des Études / Directeur</p>
                    <p className="text-[10px] text-slate-400 font-mono">(Sceau & Visa Officiel)</p>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ═══ MODALE D'EXPORTATION PDF ═══ */}
      <ScheduleExportModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        slots={slots}
        classes={classes}
        teachers={teachers}
        subjects={subjects}
        timeSlots={customTimeSlots[vacation] || activeTimeSlots}
        activeSchoolYear={activeSchoolYear}
        currentUser={currentUser}
        currentStaff={currentStaff}
      />
    </div>
  );
};
