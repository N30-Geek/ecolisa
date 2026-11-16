import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Users, Search, ShieldCheck, KeyRound, Lock, Eye, EyeOff,
  X, CheckCircle2, Crown, Sparkles, ArrowRight, UserCheck, Wallet, GraduationCap, School, ArrowLeft
} from 'lucide-react';
import { RôleSystème, UserAccount } from '../../types';
import { LocalDatabaseService, UserSession } from '../../services/localDatabase';
import { normalizeAccessCycle, roleRequiresPin, canAccessMaternelleAndPrimaire, expandMaternellePrimaireScope } from '../../utils/permissions';

interface AccountSwitcherModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserSession | null;
  onSwitchUser: (user: UserSession) => void;
}

const ROLE_LABELS: Record<RôleSystème, string> = {
  PROMOTEUR_ADMIN:      'Promoteur / Admin',
  PREFET_DIRECTEUR:     'Préfet des Études',
  DIRECTEUR_ECOLE:      'Directeur d’école (P/M)',
  DIRECTEUR_ETUDES:     'Dir. des Études',
  DIRECTEUR_DISCIPLINE: 'Dir. de Discipline',
  COMPTABLE:            'Comptable Intendant',
  SECRETAIRE:           'Secrétariat',
  INTENDANT:            'Intendant Financier',
  CENSEUR:              'Censeur des Études',
  TITULAIRE:            'Enseignant Titulaire',
  ENSEIGNANT:           'Professeur / Enseignant',
  PARENT_ELEVE:         'Parent & Élève',
};

const ROLE_COLORS: Record<RôleSystème, string> = {
  PROMOTEUR_ADMIN:      'from-violet-600 to-purple-700 text-white',
  PREFET_DIRECTEUR:     'from-indigo-600 to-blue-700 text-white',
  DIRECTEUR_ECOLE:      'from-blue-600 to-sky-700 text-white',
  DIRECTEUR_ETUDES:     'from-blue-600 to-cyan-700 text-white',
  DIRECTEUR_DISCIPLINE: 'from-amber-600 to-orange-700 text-white',
  COMPTABLE:            'from-emerald-600 to-teal-700 text-white',
  SECRETAIRE:           'from-pink-600 to-rose-700 text-white',
  INTENDANT:            'from-teal-600 to-emerald-700 text-white',
  CENSEUR:              'from-slate-600 to-slate-800 text-white',
  TITULAIRE:            'from-sky-600 to-indigo-700 text-white',
  ENSEIGNANT:           'from-teal-600 to-cyan-700 text-white',
  PARENT_ELEVE:         'from-rose-500 to-pink-700 text-white',
};

type PoleCategory = 'ALL' | 'DIRECTION' | 'PEDAGOGIE' | 'FINANCES' | 'PARENTS';
type AccountCycle = 'MATERNELLE' | 'PRIMAIRE' | 'SECONDAIRE';

const ACCOUNT_CYCLES: { id: AccountCycle; label: string; description: string; icon: React.ElementType; color: string }[] = [
  { id: 'MATERNELLE', label: 'Maternelle', description: 'Direction, enseignants et personnel du cycle maternel', icon: UserCheck, color: 'from-pink-500 to-rose-500' },
  { id: 'PRIMAIRE', label: 'Primaire', description: 'Direction, instituteurs et personnel de l’école primaire', icon: GraduationCap, color: 'from-sky-500 to-blue-600' },
  { id: 'SECONDAIRE', label: 'Secondaire', description: 'CTEB, Humanités, options et personnel secondaire', icon: School, color: 'from-indigo-500 to-violet-600' },
];

export const AccountSwitcherModal: React.FC<AccountSwitcherModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onSwitchUser,
}) => {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<PoleCategory>('ALL');
  const [selectedCycle, setSelectedCycle] = useState<AccountCycle | null>(null);
  const [selectedUser, setSelectedUser] = useState<UserAccount | null>(null);
  const [pinOrPassword, setPinOrPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [schoolConfig, setSchoolConfig] = useState<any>(null);

  useEffect(() => {
    LocalDatabaseService.getConfig('school_config').then((cfg: any) => {
      if (cfg) setSchoolConfig(cfg);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setSelectedUser(null);
      setSelectedCycle(null);
      setPinOrPassword('');
      setErrorMsg(null);
      return;
    }
    setLoading(true);
    LocalDatabaseService.getUsers()
      .then((res) => {
        setUsers(res || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [isOpen]);

  // Bloquer le défilement de fond
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [isOpen]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (u.statut === 'SUSPENDU') return false;
      if (selectedCycle && u.role !== 'PROMOTEUR_ADMIN') {
        let cycles: string[] = (u.cyclesAssignes || []).map(normalizeAccessCycle).filter(Boolean);
        if (canAccessMaternelleAndPrimaire(u.role)) {
          cycles = expandMaternellePrimaireScope(cycles);
        }
        if (cycles.length > 0 && !cycles.includes(selectedCycle)) return false;
      }

      // Filtre catégorie
      if (activeCategory === 'DIRECTION') {
        if (!['PROMOTEUR_ADMIN', 'PREFET_DIRECTEUR', 'DIRECTEUR_ECOLE', 'DIRECTEUR_ETUDES', 'DIRECTEUR_DISCIPLINE', 'CENSEUR', 'SECRETAIRE'].includes(u.role)) return false;
      } else if (activeCategory === 'PEDAGOGIE') {
        if (!['ENSEIGNANT', 'TITULAIRE', 'DIRECTEUR_ETUDES', 'CENSEUR'].includes(u.role)) return false;
      } else if (activeCategory === 'FINANCES') {
        if (!['COMPTABLE', 'INTENDANT', 'PROMOTEUR_ADMIN'].includes(u.role)) return false;
      } else if (activeCategory === 'PARENTS') {
        if (u.role !== 'PARENT_ELEVE') return false;
      }

      // Recherche textuelle
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const fullName = `${u.prenom || ''} ${u.nom || ''}`.toLowerCase();
        const roleLabel = (ROLE_LABELS[u.role] || u.role).toLowerCase();
        const email = (u.email || '').toLowerCase();
        const phone = (u.telephone || '').replace(/[^0-9]/g, '');
        return fullName.includes(q) || roleLabel.includes(q) || email.includes(q) || phone.includes(q);
      }

      return true;
    });
  }, [users, selectedCycle, activeCategory, search]);

  if (!isOpen) return null;

  const handleSelectUserToSwitch = (user: UserAccount) => {
    if (user.id === currentUser?.id) {
      onClose();
      return;
    }
    setSelectedUser(user);
    setPinOrPassword('');
    setErrorMsg(null);
  };

  const handleSubmitSwitch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setErrorMsg(null);

    if (selectedUser.role !== 'PROMOTEUR_ADMIN' && !selectedCycle) {
      setErrorMsg('Sélectionnez d’abord le cycle d’affectation du compte.');
      return;
    }

    setIsSubmitting(true);
    await new Promise((res) => setTimeout(res, 250));

    try {
      // Vérifier le mot de passe ou code PIN
      const verified = await LocalDatabaseService.verifyCredentials(
        selectedUser.email || selectedUser.id,
        pinOrPassword
      );

      if (!verified) {
        setIsSubmitting(false);
        try {
          await LocalDatabaseService.logAction(
            'ECHEC_AUTH',
            'SECURITE',
            'UserAccount',
            selectedUser.id,
            {
              roleCible: selectedUser.role,
              utilisateurSource: currentUser?.nom,
              roleSource: currentUser?.role,
              motif: 'Tentative de bascule refusée : code d’authentification erroné'
            }
          );
        } catch {}
        setErrorMsg('Accès refusé : Code PIN ou mot de passe incorrect. Incident consigné dans le journal d’audit.');
        return;
      }

      // Créer la nouvelle session avec le cycle sélectionné
      const newSession: UserSession = {
        id:      verified.id,
        email:   verified.email,
        nom:     `${verified.prenom || ''} ${verified.nom}`.trim(),
        role:    verified.role,
        token:   `token_${crypto.randomUUID()}`,
        pinCode: verified.pinCode || undefined,
        telephone: verified.telephone,
        cycle:   verified.role === 'PROMOTEUR_ADMIN' ? undefined : (selectedCycle || undefined),
        cyclesAssignes: selectedUser.cyclesAssignes,
      };

      // Consigner l'audit de sécurité
      try {
        await LocalDatabaseService.logAction(
          'BASCULE_SESSION',
          'SECURITE',
          'UserAccount',
          verified.id,
          {
            utilisateurSource: currentUser?.nom,
            roleSource: currentUser?.role,
            roleNouveau: verified.role,
            cycleNouveau: newSession.cycle,
            statut: 'SUCCES'
          }
        );
      } catch {}

      setIsSubmitting(false);
      onSwitchUser(newSession);
      onClose();
    } catch {
      setIsSubmitting(false);
      setErrorMsg('Erreur lors du changement de compte.');
    }
  };

  const getInitials = (u: UserAccount) =>
    `${(u.prenom || '').charAt(0)}${u.nom.charAt(0)}`.toUpperCase();

  return createPortal(
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-fade-in select-none">
      <div
        className="w-full max-w-3xl rounded-none border flex flex-col overflow-hidden animate-scale-in relative"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--elevation-3)',
        }}
      >
        {/* GRAND LOGO EN FILIGRANE D'ARRIÈRE-PLAN */}
        {schoolConfig?.logoUrl && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden z-0 select-none">
            <img
              src={schoolConfig.logoUrl}
              alt=""
              className="w-80 h-80 sm:w-96 sm:h-96 object-contain opacity-[0.06] dark:opacity-[0.04] filter blur-[0.2px] scale-105 pointer-events-none"
            />
          </div>
        )}

        {/* HEADER MODAL */}
        <div
          className="p-3.5 sm:p-4 border-b flex items-center justify-between relative z-10"
          style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-none bg-indigo-600/15 border border-indigo-500/25 flex items-center justify-center text-indigo-500 shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-sm tracking-tight" style={{ color: 'var(--text-primary)' }}>
                  Bascule Rapide de Compte
                </h3>
                <span className="px-1.5 py-0.5 rounded-none text-[9px] font-semibold uppercase bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/25">
                  Multi-Utilisateurs
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Session active : <strong className="text-indigo-500 font-semibold">{currentUser?.nom || 'Non défini'}</strong> ({ROLE_LABELS[currentUser?.role as RôleSystème] || currentUser?.role})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-none border transition-colors hover:bg-slate-500/10 cursor-pointer text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            style={{ borderColor: 'var(--border)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* BODY */}
        <div className="p-3.5 sm:p-4 space-y-3.5 max-h-[70vh] overflow-y-auto sidebar-scroll relative z-10">
          {/* Si aucun utilisateur sélectionné pour entrer le PIN -> Afficher la liste */}
          {!selectedUser ? (
            !selectedCycle ? (
              <div className="space-y-3">
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">1. Choisissez le cycle de travail</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Les comptes et les responsabilités seront filtrés selon le cycle sélectionné.</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {ACCOUNT_CYCLES.map(cycle => {
                    const CycleIcon = cycle.icon;
                    const accountCount = users.filter(user => {
                      if (user.statut === 'SUSPENDU') return false;
                      if (user.role === 'PROMOTEUR_ADMIN') return true;
                      let assigned: string[] = (user.cyclesAssignes || []).map(normalizeAccessCycle).filter(Boolean);
                      if (canAccessMaternelleAndPrimaire(user.role)) {
                        assigned = expandMaternellePrimaireScope(assigned);
                      }
                      return assigned.length === 0 || assigned.includes(cycle.id);
                    }).length;
                    return (
                      <button
                        key={cycle.id}
                        onClick={() => setSelectedCycle(cycle.id)}
                        className="group p-3 rounded-none border text-left transition-all hover:-translate-y-0.5 hover:shadow-2xs cursor-pointer"
                        style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
                      >
                        <div className={`w-8 h-8 rounded-none bg-gradient-to-br ${cycle.color} text-white flex items-center justify-center mb-2 shadow-2xs group-hover:scale-105 transition-transform`}>
                          <CycleIcon className="w-4 h-4" />
                        </div>
                        <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>{cycle.label}</p>
                        <p className="text-[10.5px] text-slate-400 mt-0.5 min-h-7 leading-snug">{cycle.description}</p>
                        <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-slate-200 dark:border-slate-800">
                          <span className="text-[10.5px] font-semibold text-indigo-600 dark:text-indigo-400">{accountCount} compte{accountCount > 1 ? 's' : ''}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-500 group-hover:translate-x-0.5 transition-all" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <button onClick={() => { setSelectedCycle(null); setActiveCategory('ALL'); setSearch(''); }} className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer">
                  <ArrowLeft className="w-3.5 h-3.5" /> Changer de cycle
                </button>
                <span className="px-2 py-0.5 rounded-none bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-semibold uppercase border border-indigo-500/20">{ACCOUNT_CYCLES.find(cycle => cycle.id === selectedCycle)?.label}</span>
              </div>
              {/* FILTRES PAR PÔLE */}
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {[
                  { id: 'ALL', label: 'Tous les comptes', icon: Users },
                  { id: 'DIRECTION', label: 'Direction & Admin', icon: Crown },
                  { id: 'PEDAGOGIE', label: 'Pédagogie & Profs', icon: GraduationCap },
                  { id: 'FINANCES', label: 'Finances & Caisse', icon: Wallet },
                  { id: 'PARENTS', label: 'Parents', icon: UserCheck },
                ].map((t) => {
                  const Icon = t.icon;
                  const isActive = activeCategory === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setActiveCategory(t.id as PoleCategory)}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-none text-xs font-medium transition-colors shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-indigo-600 text-white font-semibold shadow-2xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-500/10 border border-transparent'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* RECHERCHE */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher par nom, rôle, e-mail ou téléphone..."
                  className="w-full h-8 pl-8.5 pr-3 rounded-none border text-xs font-normal focus:outline-none focus:ring-1 focus:ring-indigo-500/40"
                  style={{
                    background: 'var(--bg-sunken)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-primary)',
                  }}
                  autoFocus
                />
              </div>

              {/* GRILLE DES COMPTES */}
              {loading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2">
                  <span className="w-5 h-5 border-2 border-indigo-500/30 border-t-indigo-500 rounded-none animate-spin" />
                  <span className="text-xs text-slate-400">Chargement des profils...</span>
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Aucun compte trouvé pour ces critères de recherche.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {filteredUsers.map((user) => {
                    const isCurrent = user.id === currentUser?.id;
                    const colorClass = ROLE_COLORS[user.role] || 'from-slate-700 to-slate-800 text-white';
                    const requiresPin = roleRequiresPin(user.role);

                    return (
                      <button
                        key={user.id}
                        onClick={() => handleSelectUserToSwitch(user)}
                        className={`flex items-center gap-2.5 p-2 rounded-none border text-left transition-all cursor-pointer group ${
                          isCurrent
                            ? 'border-indigo-500/40 bg-indigo-500/10'
                            : 'hover:border-indigo-500/50 hover:bg-slate-500/5'
                        }`}
                        style={{
                          background: isCurrent ? undefined : 'var(--bg-surface)',
                          borderColor: isCurrent ? undefined : 'var(--border)',
                        }}
                      >
                        <div
                          className={`w-8 h-8 rounded-none bg-gradient-to-br ${colorClass} flex items-center justify-center font-semibold text-xs shrink-0 shadow-2xs group-hover:scale-105 transition-transform overflow-hidden`}
                        >
                          {user.avatarUrl ? (
                            <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <span>{getInitials(user)}</span>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <p className="font-semibold text-xs truncate" style={{ color: 'var(--text-primary)' }}>
                              {user.prenom ? `${user.prenom} ` : ''}{user.nom}
                            </p>
                            {isCurrent && (
                              <span className="px-1 py-0.2 rounded-none text-[8.5px] font-semibold bg-indigo-600 text-white shrink-0">
                                Actif
                              </span>
                            )}
                          </div>

                          <p className="text-[10px] font-medium text-indigo-600 dark:text-indigo-400 truncate">
                            {ROLE_LABELS[user.role] || user.role}
                          </p>
                          {user.role !== 'PROMOTEUR_ADMIN' && (user.cyclesAssignes || []).length === 0 && (
                            <p className="text-[9px] font-medium text-amber-500">Affectation de cycle à définir</p>
                          )}

                          <div className="flex items-center gap-1.5 text-[9px] text-slate-400 mt-0.5">
                            {requiresPin ? (
                              <span className="flex items-center gap-0.5 text-amber-500">
                                <KeyRound className="w-2.5 h-2.5" /> PIN requis
                              </span>
                            ) : (
                              <span className="flex items-center gap-0.5 text-slate-400">
                                <Lock className="w-2.5 h-2.5" /> Mot de passe
                              </span>
                            )}
                          </div>
                        </div>

                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-500 group-hover:translate-x-0.5 transition-all shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}
            </>
            )
          ) : (
            /* FORMULAIRE DE VALIDATION PIN / MOT DE PASSE DU COMPTE CHOISI */
            <form onSubmit={handleSubmitSwitch} className="space-y-3.5 animate-fade-in">
              <div
                className="p-3 rounded-none border flex items-center gap-3"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
              >
                <div
                  className={`w-10 h-10 rounded-none bg-gradient-to-br ${
                    ROLE_COLORS[selectedUser.role] || 'from-slate-700 to-slate-800 text-white'
                  } flex items-center justify-center font-semibold text-sm shadow-2xs overflow-hidden shrink-0`}
                >
                  {selectedUser.avatarUrl ? (
                    <img src={selectedUser.avatarUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <span>{getInitials(selectedUser)}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="px-1.5 py-0.5 rounded-none text-[9px] font-semibold uppercase tracking-wider bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/25">
                    {ROLE_LABELS[selectedUser.role] || selectedUser.role}
                  </span>
                  <h4 className="font-semibold text-xs mt-0.5" style={{ color: 'var(--text-primary)' }}>
                    {selectedUser.prenom ? `${selectedUser.prenom} ` : ''}{selectedUser.nom}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {selectedUser.email || selectedUser.telephone || 'Compte interne'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedUser(null)}
                  className="text-xs font-semibold text-indigo-500 hover:underline cursor-pointer"
                >
                  Changer
                </button>
              </div>

              {errorMsg && (
                <div className="p-2.5 rounded-none bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-medium animate-fade-in">
                  {errorMsg}
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wide flex items-center justify-between text-indigo-500">
                  <span className="flex items-center gap-1.5">
                    <KeyRound className="w-3 h-3" />
                    Code PIN de Sécurité ou Mot de Passe *
                  </span>
                  <span className="text-[10px] text-slate-400 font-normal normal-case">PIN standard : 1234 (Admin: 0000)</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={pinOrPassword}
                    onChange={(e) => setPinOrPassword(e.target.value)}
                    placeholder="Saisissez le code PIN (4 chiffres) ou mot de passe..."
                    maxLength={32}
                    required
                    autoFocus
                    className="w-full h-8.5 pl-3 pr-10 rounded-none border font-medium text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500/40"
                    style={{
                      background: 'var(--bg-sunken)',
                      borderColor: 'var(--border)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-500 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <div className="flex items-center gap-1.5 p-2 rounded-none bg-indigo-500/5 border border-indigo-500/15 text-[10.5px] text-slate-500 dark:text-slate-400 mt-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span>Sécurité d'accès RBAC : Toute tentative d'élévation de privilèges non autorisée est auditée.</span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedUser(null)}
                  className="flex-1 h-8 rounded-none border text-xs font-semibold transition-colors hover:bg-slate-500/10 cursor-pointer"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                >
                  Retour
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 h-8 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-none animate-spin" />
                  ) : (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
                      <span>Basculer sur cette Session</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
