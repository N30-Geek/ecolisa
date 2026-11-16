import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, User, Camera, Mail, Phone, Briefcase, Award, Calendar, DollarSign, ShieldCheck, Check, Upload } from 'lucide-react';
import { ClasseScolaire, MembrePersonnel, RôleSystème } from '../../types';
import { LocalDatabaseService } from '../../services/localDatabase';
import { CustomSelect, SelectOption } from '../common/CustomSelect';
import { CustomDatePicker } from '../common/CustomDatePicker';
import { NumberInput } from '../common/NumberInput';
import { PhoneInput } from '../common/PhoneInput';
import { WebcamCaptureModal } from '../common/WebcamCaptureModal';

interface StaffModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (staff: MembrePersonnel) => Promise<void>;
  staffToEdit?: MembrePersonnel | null;
}

const roleOptions: SelectOption[] = [
  { value: 'PREFET_DIRECTEUR', label: 'Préfet des Études', icon: ShieldCheck },
  { value: 'DIRECTEUR_ECOLE', label: 'Directeur d’école (Primaire / Maternelle)', icon: ShieldCheck },
  { value: 'DIRECTEUR_ETUDES', label: 'Directeur des Études (Secondaire)', icon: ShieldCheck },
  { value: 'DIRECTEUR_DISCIPLINE', label: 'Directeur de Discipline', icon: ShieldCheck },
  { value: 'CENSEUR', label: 'Censeur des Études', icon: ShieldCheck },
  { value: 'SECRETAIRE', label: 'Secrétaire administratif', icon: Briefcase },
  { value: 'COMPTABLE', label: 'Comptable', icon: DollarSign },
  { value: 'INTENDANT', label: 'Économe / Intendant', icon: DollarSign },
  { value: 'TITULAIRE', label: 'Enseignant titulaire', icon: Briefcase },
  { value: 'ENSEIGNANT', label: 'Enseignant / Professeur de cours', icon: Briefcase },
];

const genderOptions: SelectOption[] = [
  { value: 'M', label: 'Masculin (M)' },
  { value: 'F', label: 'Féminin (F)' },
];

const currencyOptions: SelectOption[] = [
  { value: 'USD', label: 'Dollar Américain (USD $)' },
  { value: 'CDF', label: 'Franc Congolais (CDF FC)' },
];

const statusOptions: SelectOption[] = [
  { value: 'ACTIF', label: 'Actif en Poste', badge: 'EN SERVICE' },
  { value: 'EN_CONGE', label: 'En Congé Réglementaire' },
  { value: 'SUSPENDU', label: 'Suspendu / Inactif' },
];

export const StaffModal: React.FC<StaffModalProps> = ({
  isOpen,
  onClose,
  onSave,
  staffToEdit,
}) => {
  const [formData, setFormData] = useState<Partial<MembrePersonnel>>({
    matricule: `STF-${Math.floor(1000 + Math.random() * 9000)}`,
    prenom: '',
    nom: '',
    postnom: '',
    sexe: 'M',
    telephone: '',
    email: '',
    role: 'ENSEIGNANT',
    qualification: 'Licencié en Pédagogie',
    specialite: '',
    dateEmbauche: new Date().toISOString().split('T')[0],
    salaireBase: 350,
    devise: 'USD',
    statut: 'ACTIF',
    photoUrl: '',
    cyclesAssignes: [],
    classesAssignees: [],
    sallesAssignees: [],
  });

  const [isWebcamOpen, setIsWebcamOpen] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [schoolClasses, setSchoolClasses] = useState<ClasseScolaire[]>([]);

  useEffect(() => {
    if (isOpen) LocalDatabaseService.getClasses().then(setSchoolClasses).catch(() => setSchoolClasses([]));
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [isOpen]);

  useEffect(() => {
    if (staffToEdit) {
      setFormData({ ...staffToEdit });
    } else {
      setFormData({
        matricule: `STF-${Math.floor(1000 + Math.random() * 9000)}`,
        prenom: '',
        nom: '',
        postnom: '',
        sexe: 'M',
        telephone: '',
        email: '',
        role: 'ENSEIGNANT',
        qualification: 'Licencié en Pédagogie',
        specialite: '',
        dateEmbauche: new Date().toISOString().split('T')[0],
        salaireBase: 350,
        devise: 'USD',
        statut: 'ACTIF',
        photoUrl: '',
        cyclesAssignes: [],
        classesAssignees: [],
        sallesAssignees: [],
      });
    }
  }, [staffToEdit, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.prenom || !formData.nom) {
      setErrorMessage('Le prénom et le nom de famille sont obligatoires.');
      return;
    }
    if (!formData.cyclesAssignes?.length) {
      setErrorMessage('Sélectionnez au moins un cycle d’affectation pour définir le périmètre d’accès.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const mappedRole: MembrePersonnel['role'] = (formData.role as MembrePersonnel['role']) || 'ENSEIGNANT';

      const fullStaff: MembrePersonnel = {
        ...formData,
        id: staffToEdit?.id || `staff_${Date.now()}`,
        numeroMatriculeEPST: formData.matricule || formData.numeroMatriculeEPST || `STF-${Math.floor(1000 + Math.random() * 9000)}`,
        matricule: formData.matricule || `STF-${Math.floor(1000 + Math.random() * 9000)}`,
        prenom: formData.prenom || '',
        nom: formData.nom || '',
        postnom: formData.postnom || '',
        genre: (formData.sexe || formData.genre || 'M') as 'M' | 'F',
        sexe: (formData.sexe || formData.genre || 'M') as 'M' | 'F',
        telephone: formData.telephone || '',
        email: formData.email || '',
        role: mappedRole,
        diplome: formData.qualification || formData.diplome || '',
        qualification: formData.qualification || '',
        specialite: formData.specialite || '',
        dateEmbauche: formData.dateEmbauche || new Date().toISOString().split('T')[0],
        salaireBase: Number(formData.salaireBase) || 0,
        devise: (formData.devise as string) || 'USD',
        statut: (formData.statut as any) || 'ACTIF',
        avatarUrl: formData.photoUrl || formData.avatarUrl || '',
        photoUrl: formData.photoUrl || formData.avatarUrl || '',
      };

      await onSave(fullStaff);
      onClose();
    } catch (err: any) {
      console.error('[StaffModal] Erreur de sauvegarde :', err);
      setErrorMessage(err?.message || 'Une erreur est survenue lors de l’enregistrement.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      setFormData((prev) => ({ ...prev, photoUrl: reader.result as string }));
    };
    reader.readAsDataURL(file);
  };

  if (!isOpen) return null;

  return createPortal(
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-sm" onClick={onClose}>
        <div
          className="w-full max-w-4xl rounded-none border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] transition-colors"
          onClick={e => e.stopPropagation()}
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
        >
          {/* En-tête de la Modale */}
          <div className="flex items-center justify-between p-5 border-b shrink-0" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-none bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30 shrink-0">
                <User className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-black tracking-tight" style={{ color: 'var(--text-primary)' }}>
                  {staffToEdit ? 'Modifier la Fiche du Personnel' : 'Nouveau Membre du Personnel'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Enregistrement administratif, photo de profil et affectation des rôles
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-none text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-500/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Formulaire défilant */}
          <form onSubmit={handleSubmit} className="p-6 overflow-y-auto sidebar-scroll space-y-6 flex-1">
            {errorMessage && (
              <div className="p-3.5 rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-xs font-bold">
                {errorMessage}
              </div>
            )}

            {/* Photo de Profil & Boutons de Capture */}
            <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-xl border" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
              <div className="relative group shrink-0">
                {formData.photoUrl ? (
                  <img
                    src={formData.photoUrl}
                    alt="Photo Personnel"
                    className="w-24 h-24 rounded-2xl object-cover border-2 border-indigo-500 shadow-md"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-2xl bg-indigo-500/10 border-2 border-dashed border-indigo-500/40 flex items-center justify-center text-indigo-500 font-extrabold text-2xl">
                    {formData.prenom ? formData.prenom[0].toUpperCase() : 'P'}
                  </div>
                )}
              </div>

              <div className="space-y-2 flex-1 text-center sm:text-left">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Photo Officielle d’Identité
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Prenez la photo directement via la WebCam intégrée ou téléversez un fichier image (JPG/PNG).
                </p>

                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsWebcamOpen(true)}
                    className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition-all cursor-pointer border border-indigo-500/40"
                  >
                    <Camera className="w-4 h-4 text-white" />
                    <span>Prendre via WebCam</span>
                  </button>

                  <label className="px-3.5 py-2 rounded-lg border text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-500/10 transition-all flex items-center gap-1.5 cursor-pointer" style={{ borderColor: 'var(--border)' }}>
                    <Upload className="w-4 h-4 text-indigo-500" />
                    <span>Choisir une Image</span>
                    <input type="file" accept="image/*" className="hidden" onChange={handleFileUpload} />
                  </label>
                </div>
              </div>
            </div>

            {/* Identités Principales */}
            <div className="space-y-4">
              <h3 className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                1. Identité & Numéro de Matricule
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold block mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Matricule Officiel *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.matricule || ''}
                    onChange={(e) => setFormData({ ...formData, matricule: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-xs font-bold transition-all focus:ring-2 focus:ring-indigo-500 outline-none"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Prénom *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="ex: Jean-Paul"
                    value={formData.prenom || ''}
                    onChange={(e) => setFormData({ ...formData, prenom: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-xs font-bold transition-all focus:ring-2 focus:ring-indigo-500 outline-none"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Nom de Famille *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="ex: KABAMBA"
                    value={formData.nom || ''}
                    onChange={(e) => setFormData({ ...formData, nom: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-xs font-bold transition-all focus:ring-2 focus:ring-indigo-500 outline-none"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold block mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Postnom (Facultatif)
                  </label>
                  <input
                    type="text"
                    placeholder="ex: MBUYI"
                    value={formData.postnom || ''}
                    onChange={(e) => setFormData({ ...formData, postnom: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-xs font-bold transition-all focus:ring-2 focus:ring-indigo-500 outline-none"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Genre / Sexe *
                  </label>
                  <CustomSelect
                    options={genderOptions}
                    value={formData.sexe || 'M'}
                    onChange={(v) => setFormData({ ...formData, sexe: v as 'M' | 'F' })}
                  />
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Statut d'Activité
                  </label>
                  <CustomSelect
                    options={statusOptions}
                    value={formData.statut || 'ACTIF'}
                    onChange={(v) => setFormData({ ...formData, statut: v as any })}
                  />
                </div>
              </div>
            </div>

            {/* Affectation Professionnelle & Qualifications */}
            <div className="space-y-4 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
              <h3 className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                2. Affectation Professionnelle & Rôle
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold block mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Rôle & Fonction Système *
                  </label>
                  <CustomSelect
                    options={roleOptions}
                    value={(formData.role as string) || 'ENSEIGNANT'}
                    onChange={(v) => setFormData({ ...formData, role: v as any })}
                  />
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Diplôme & Qualification Académique
                  </label>
                  <input
                    type="text"
                    placeholder="ex: Licencié en Mathématique-Physique / ISP"
                    value={formData.qualification || ''}
                    onChange={(e) => setFormData({ ...formData, qualification: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-xs font-bold transition-all focus:ring-2 focus:ring-indigo-500 outline-none"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl space-y-4" style={{ background: 'var(--bg-sunken)' }}>
                <div>
                  <label className="text-xs font-bold block mb-2" style={{ color: 'var(--text-primary)' }}>
                    Cycles d’affectation et périmètre d’accès *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { id: 'MATERNELLE', label: 'Maternelle' },
                      { id: 'PRIMAIRE', label: 'Primaire' },
                      { id: 'SECONDAIRE', label: 'Secondaire (CTEB & Humanités)' },
                    ].map(cycle => {
                      const selected = (formData.cyclesAssignes || []).includes(cycle.id);
                      return (
                        <button key={cycle.id} type="button" onClick={() => {
                          const cycles = new Set(formData.cyclesAssignes || []);
                          if (selected) cycles.delete(cycle.id); else cycles.add(cycle.id);
                          setFormData({ ...formData, cyclesAssignes: Array.from(cycles), cyclePrincipal: Array.from(cycles)[0] as any, classesAssignees: [], sallesAssignees: [] });
                        }} className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold transition-all ${selected ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-indigo-500/10'}`}>
                          {cycle.label}{selected && <Check className="w-4 h-4" />}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-slate-400 mt-2">Le Promoteur/Admin général conserve seul l’accès global. Tous les autres comptes sont limités aux cycles sélectionnés.</p>
                </div>

                {!!formData.cyclesAssignes?.length && (
                  <div>
                    <label className="text-xs font-bold block mb-2" style={{ color: 'var(--text-primary)' }}>Classes et salles spécifiques</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto sidebar-scroll">
                      {schoolClasses.filter(classe => {
                        const code = (classe.cycleId || classe.cycleCode || '').toUpperCase();
                        const group = code === 'HUMANITES' || code === 'CTEB' || code === 'SECONDAIRE_CTEB' ? 'SECONDAIRE' : code;
                        return formData.cyclesAssignes?.includes(group);
                      }).map(classe => {
                        const selected = (formData.classesAssignees || []).includes(classe.nom);
                        return (
                          <button key={classe.id} type="button" onClick={() => {
                            const assigned = new Set(formData.classesAssignees || []);
                            if (selected) assigned.delete(classe.nom); else assigned.add(classe.nom);
                            const selectedClasses = schoolClasses.filter(item => assigned.has(item.nom));
                            setFormData({ ...formData, classesAssignees: Array.from(assigned), sallesAssignees: Array.from(new Set(selectedClasses.map(item => item.salle).filter(Boolean))) });
                          }} className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs transition-all ${selected ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'}`}>
                            <span><strong className="block">{classe.nom}</strong><span className="text-[10px] opacity-70">Salle : {classe.salle || 'Non définie'}</span></span>
                            {selected && <Check className="w-4 h-4 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                    {schoolClasses.length === 0 && <p className="text-[10px] text-amber-500">Aucune classe configurée pour l’année scolaire active.</p>}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold block mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Spécialité / Discipline Principale
                  </label>
                  <input
                    type="text"
                    placeholder="ex: Mathématiques & Physique Appliquée"
                    value={formData.specialite || ''}
                    onChange={(e) => setFormData({ ...formData, specialite: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-xs font-bold transition-all focus:ring-2 focus:ring-indigo-500 outline-none"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Date d’Embauche / Prise de Fonction
                  </label>
                  <CustomDatePicker
                    value={formData.dateEmbauche || new Date().toISOString().split('T')[0]}
                    onChange={(d) => setFormData({ ...formData, dateEmbauche: d })}
                  />
                </div>
              </div>

              {/* Affectation Spécifique Pédagogique (si Enseignant) */}
              {(formData.role === 'ENSEIGNANT' || formData.role === 'TITULAIRE') && (
                <div className="p-4 rounded-xl border space-y-4 animate-fade-in" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      Affectation Pédagogique par Cycle & Classe
                    </h4>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 border border-indigo-500/20">
                      Accès Restreint aux Cours Attributes
                    </span>
                  </div>

                  {/* CAS MATERNELLE OU PRIMAIRE : Salle unique & titulaire automatique */}
                  {(formData.cyclePrincipal === 'MATERNELLE' || formData.cyclePrincipal === 'PRIMAIRE') && (
                    <div className="space-y-3 p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-xs animate-fade-in">
                      <p className="font-bold text-indigo-700 dark:text-indigo-300">
                        ℹ️ En {formData.cyclePrincipal === 'MATERNELLE' ? 'Maternelle' : 'Primaire'}, l'enseignant est l'unique maître/titulaire de sa classe et dispense toutes les matières.
                      </p>
                      <div>
                        <label className="text-xs font-bold block mb-1" style={{ color: 'var(--text-primary)' }}>
                          Salle / Classe Attribuée (ex: 1ère Année A / Salle 04)
                        </label>
                        <input
                          type="text"
                          placeholder="Nom de la salle ou promotion (ex: 3ème Primaire B)"
                          value={formData.salleUniqueId || formData.classeTitulaireId || ''}
                          onChange={e => setFormData({ ...formData, salleUniqueId: e.target.value, classeTitulaireId: e.target.value, estTitulaire: true })}
                          className="w-full px-3 py-2 rounded-lg border text-xs font-bold outline-none"
                          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                        />
                      </div>
                    </div>
                  )}

                  {/* CAS SECONDAIRE : Classes, Cours & Titularisation */}
                  {(formData.cyclePrincipal === 'SECONDAIRE' || !formData.cyclePrincipal) && (
                    <div className="space-y-3 animate-fade-in">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs font-bold block mb-1" style={{ color: 'var(--text-primary)' }}>
                            Classes Attribuées (séparées par des virgules)
                          </label>
                          <input
                            type="text"
                            placeholder="ex: 7e CTEB A, 8e CTEB B, 1e Math-Physique"
                            value={(formData.classesAssignees || []).join(', ')}
                            onChange={e => setFormData({ ...formData, classesAssignees: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })}
                            className="w-full px-3 py-2 rounded-lg border text-xs font-bold outline-none"
                            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                          />
                        </div>
                        <div>
                          <label className="text-xs font-bold block mb-1" style={{ color: 'var(--text-primary)' }}>
                            Cours / Matières Attribués (séparés par des virgules)
                          </label>
                          <input
                            type="text"
                            placeholder="ex: Mathématiques, Physique, Chimie"
                            value={(formData.coursAttribues || formData.disciplines || []).join(', ')}
                            onChange={e => setFormData({
                              ...formData,
                              coursAttribues: e.target.value.split(',').map(s => s.trim()).filter(Boolean),
                              disciplines: e.target.value.split(',').map(s => s.trim()).filter(Boolean),
                            })}
                            className="w-full px-3 py-2 rounded-lg border text-xs font-bold outline-none"
                            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 pt-1">
                        <label className="flex items-center gap-2 cursor-pointer text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                          <input
                            type="checkbox"
                            checked={!!formData.estTitulaire}
                            onChange={e => setFormData({ ...formData, estTitulaire: e.target.checked })}
                            className="w-4 h-4 rounded border-slate-300 accent-indigo-600"
                          />
                          Est Titulaire de Classe ou d'Option
                        </label>
                        {formData.estTitulaire && (
                          <input
                            type="text"
                            placeholder="Classe/Option titularisée (ex: 4e Humanités Math-Physique)"
                            value={formData.classeTitulaireId || formData.optionTitulaireCode || ''}
                            onChange={e => setFormData({ ...formData, classeTitulaireId: e.target.value, optionTitulaireCode: e.target.value })}
                            className="flex-1 px-3 py-1.5 rounded-lg border text-xs font-bold outline-none"
                            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                          />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Coordonnées & Rémunération */}
            <div className="space-y-4 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
              <h3 className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                3. Coordonnées & Rémunération Contractuelle
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold block mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Téléphone Principal (WhatsApp)
                  </label>
                  <PhoneInput
                    value={formData.telephone || ''}
                    onChange={(val) => setFormData({ ...formData, telephone: val })}
                    className="w-full"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Adresse E-mail Professionnelle
                  </label>
                  <input
                    type="email"
                    placeholder="ex: prof.kabamba@ecolisa.edu"
                    value={formData.email || ''}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-xs font-bold transition-all focus:ring-2 focus:ring-indigo-500 outline-none"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold block mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Salaire de Base Mensuel
                  </label>
                  <NumberInput
                    value={formData.salaireBase || 0}
                    onChange={v => setFormData({ ...formData, salaireBase: v })}
                    min={0}
                    placeholder="Salaire"
                    className="w-full px-3 py-2 rounded-lg border text-xs font-bold transition-all outline-none"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Devise de Paie
                  </label>
                  <CustomSelect
                    options={currencyOptions}
                    value={formData.devise || 'USD'}
                    onChange={(v) => setFormData({ ...formData, devise: v as string })}
                  />
                </div>
              </div>
            </div>

            {/* Pied de page actions */}
            <div className="pt-4 border-t flex items-center justify-end gap-3" style={{ borderColor: 'var(--border)' }}>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-none border text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-500/10 transition-colors cursor-pointer"
                style={{ borderColor: 'var(--border)' }}
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2.5 rounded-none bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs shadow-xs transition-colors flex items-center gap-2 cursor-pointer border border-indigo-700"
              >
                <Check className="w-4 h-4" />
                <span>{staffToEdit ? 'Enregistrer les Modifications' : 'Créer le Membre du Personnel'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Modale de prise de photo WebCam */}
      <WebcamCaptureModal
        isOpen={isWebcamOpen}
        onClose={() => setIsWebcamOpen(false)}
        onCapture={(img) => setFormData((prev) => ({ ...prev, photoUrl: img }))}
        title={`Prise de photo pour ${formData.prenom || ''} ${formData.nom || 'Personnel'}`}
      />
    </>,
    document.body
  );
};
