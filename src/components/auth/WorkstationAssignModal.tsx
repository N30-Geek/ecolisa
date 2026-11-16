import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Monitor, Shield, ShieldCheck, UserCheck, Users, X, Check,
  AlertCircle, Lock, Crown, GraduationCap, Search, Laptop
} from 'lucide-react';
import { UserAccount, WorkstationAssignment, WorkstationMode, RôleSystème } from '../../types';
import { LocalDatabaseService } from '../../services/localDatabase';

interface WorkstationAssignModalProps {
  isOpen: boolean;
  onClose: () => void;
  users: UserAccount[];
  currentAssignment: WorkstationAssignment | null;
  onSave: (assignment: WorkstationAssignment) => Promise<void>;
  requireAdminAuth?: boolean;
}

const ROLE_LABELS: Record<string, string> = {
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

export const WorkstationAssignModal: React.FC<WorkstationAssignModalProps> = ({
  isOpen,
  onClose,
  users,
  currentAssignment,
  onSave,
}) => {
  const [stationName, setStationName] = useState(currentAssignment?.stationName || 'Poste de Travail ECOLISA');
  const [mode, setMode] = useState<WorkstationMode>(currentAssignment?.mode || 'SHARED');
  const [selectedUserId, setSelectedUserId] = useState<string>(currentAssignment?.assignedUserId || '');
  const [hideOtherAccounts, setHideOtherAccounts] = useState<boolean>(
    currentAssignment?.hideOtherAccounts !== undefined ? currentAssignment.hideOtherAccounts : true
  );
  const [allowDirectionOverride, setAllowDirectionOverride] = useState<boolean>(
    currentAssignment?.allowDirectionOverride !== undefined ? currentAssignment.allowDirectionOverride : true
  );
  const [userSearch, setUserSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (currentAssignment) {
      setStationName(currentAssignment.stationName || 'Poste de Travail ECOLISA');
      setMode(currentAssignment.mode || 'SHARED');
      setSelectedUserId(currentAssignment.assignedUserId || '');
      setHideOtherAccounts(currentAssignment.hideOtherAccounts !== undefined ? currentAssignment.hideOtherAccounts : true);
      setAllowDirectionOverride(currentAssignment.allowDirectionOverride !== undefined ? currentAssignment.allowDirectionOverride : true);
    }
  }, [currentAssignment]);

  if (!isOpen) return null;

  const filteredUsers = users.filter(u => {
    if (!userSearch.trim()) return true;
    const q = userSearch.toLowerCase();
    const fullName = `${u.prenom || ''} ${u.nom || ''}`.toLowerCase();
    const roleLabel = (ROLE_LABELS[u.role] || u.role).toLowerCase();
    const email = (u.email || '').toLowerCase();
    return fullName.includes(q) || roleLabel.includes(q) || email.includes(q);
  });

  const selectedUserObj = users.find(u => u.id === selectedUserId);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'DEDICATED_USER' && !selectedUserId) {
      setError('Veuillez sélectionner l\'utilisateur auquel cette machine est assignée.');
      return;
    }

    setSaving(true);
    try {
      const payload: WorkstationAssignment = {
        stationName: stationName.trim() || 'Poste de Travail ECOLISA',
        mode,
        assignedUserId: mode === 'DEDICATED_USER' ? selectedUserId : undefined,
        assignedUserEmail: mode === 'DEDICATED_USER' ? selectedUserObj?.email : undefined,
        assignedUserName: mode === 'DEDICATED_USER' && selectedUserObj ? `${selectedUserObj.prenom || ''} ${selectedUserObj.nom}`.trim() : undefined,
        assignedUserRole: mode === 'DEDICATED_USER' ? selectedUserObj?.role : undefined,
        hideOtherAccounts: mode === 'DEDICATED_USER' ? hideOtherAccounts : (mode === 'DIRECTION_ONLY'),
        allowDirectionOverride,
        updatedAt: new Date().toISOString(),
      };

      await onSave(payload);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la sauvegarde de l\'attribution du poste.');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-sm animate-fade-in select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-none border shadow-2xl flex flex-col max-h-[92vh] overflow-hidden animate-scale-in"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
        onClick={e => e.stopPropagation()}
      >
        {/* HEADER MODAL */}
        <div
          className="p-4 sm:p-5 border-b flex items-center justify-between shrink-0"
          style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-none bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Laptop className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black tracking-tight" style={{ color: 'var(--text-primary)' }}>
                Signalisation & Attribution de cet Ordinateur
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Définissez l'appartenance de ce poste de travail et le niveau de visibilité des comptes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-none border border-slate-300 dark:border-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* BODY */}
        <form onSubmit={handleConfirm} className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1 sidebar-scroll">
          {error && (
            <div className="p-3 rounded-none bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{error}</span>
            </div>
          )}

          {/* NOM OU EMPLACEMENT DU POSTE */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
              Nom / Emplacement de cette Machine <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={stationName}
              onChange={e => setStationName(e.target.value)}
              placeholder="Ex: Bureau Préfet, Salle des Professeurs PC-02, Guichet Caisse Principale..."
              required
              className="w-full h-9 px-3 rounded-none border text-xs sm:text-sm font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            />
            <p className="text-[11px] text-slate-500">
              Ce libellé sera affiché sur la bannière de connexion pour signaler à qui appartient cette machine.
            </p>
          </div>

          {/* MODE D'ATTRIBUTION DU POSTE */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
              Mode d'Assignation & Restriction des Comptes
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Option 1: DEDICATED_USER */}
              <button
                type="button"
                onClick={() => setMode('DEDICATED_USER')}
                className={`p-3.5 rounded-none border text-left transition-colors cursor-pointer flex flex-col justify-between ${
                  mode === 'DEDICATED_USER'
                    ? 'border-indigo-600 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500'
                    : 'border-slate-300 dark:border-slate-700 hover:border-indigo-400 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <UserCheck className="w-5 h-5 text-indigo-500" />
                    {mode === 'DEDICATED_USER' && <Check className="w-4 h-4 text-indigo-600" />}
                  </div>
                  <p className="text-xs font-black">Poste Dédié</p>
                  <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                    Assigné à un utilisateur précis (ex: enseignant, comptable). Masque les autres comptes.
                  </p>
                </div>
                <span className="text-[10px] font-bold mt-3 text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                  Recommandé · Sécurité
                </span>
              </button>

              {/* Option 2: DIRECTION_ONLY */}
              <button
                type="button"
                onClick={() => setMode('DIRECTION_ONLY')}
                className={`p-3.5 rounded-none border text-left transition-colors cursor-pointer flex flex-col justify-between ${
                  mode === 'DIRECTION_ONLY'
                    ? 'border-indigo-600 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500'
                    : 'border-slate-300 dark:border-slate-700 hover:border-indigo-400 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <Crown className="w-5 h-5 text-amber-500" />
                    {mode === 'DIRECTION_ONLY' && <Check className="w-4 h-4 text-indigo-600" />}
                  </div>
                  <p className="text-xs font-black">Poste de Direction</p>
                  <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                    Réservé au Préfet, Directeur et Promoteur. Masque les comptes enseignants et élèves.
                  </p>
                </div>
                <span className="text-[10px] font-bold mt-3 text-amber-600 uppercase tracking-wider">
                  Direction & Administration
                </span>
              </button>

              {/* Option 3: SHARED */}
              <button
                type="button"
                onClick={() => setMode('SHARED')}
                className={`p-3.5 rounded-none border text-left transition-colors cursor-pointer flex flex-col justify-between ${
                  mode === 'SHARED'
                    ? 'border-indigo-600 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500'
                    : 'border-slate-300 dark:border-slate-700 hover:border-indigo-400 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <Users className="w-5 h-5 text-slate-500" />
                    {mode === 'SHARED' && <Check className="w-4 h-4 text-indigo-600" />}
                  </div>
                  <p className="text-xs font-black">Poste Partagé</p>
                  <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                    Terminal commun de l'établissement. Tous les profils et cycles restent sélectionnables.
                  </p>
                </div>
                <span className="text-[10px] font-bold mt-3 text-slate-500 uppercase tracking-wider">
                  Accès Public Interne
                </span>
              </button>
            </div>
          </div>

          {/* SÉLECTION DE L'UTILISATEUR ASSIGNÉ (SI MODE DÉDIÉ) */}
          {mode === 'DEDICATED_USER' && (
            <div className="p-4 rounded-none border bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-800 space-y-3 animate-fade-in">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Sélectionner l'Utilisateur Propriétaire de ce Poste *
                </label>
                {selectedUserObj && (
                  <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-100 dark:bg-indigo-900/60 px-2 py-0.5 border border-indigo-300 dark:border-indigo-700">
                    Sélectionné : {selectedUserObj.prenom} {selectedUserObj.nom}
                  </span>
                )}
              </div>

              {/* Recherche utilisateur */}
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Rechercher par nom, rôle ou identifiant..."
                  value={userSearch}
                  onChange={e => setUserSearch(e.target.value)}
                  className="w-full h-8.5 pl-9 pr-3 rounded-none border text-xs bg-white dark:bg-slate-900 font-medium focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                  style={{ borderColor: 'var(--border)' }}
                />
              </div>

              {/* Liste défilante des utilisateurs */}
              <div className="max-h-48 overflow-y-auto border divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900" style={{ borderColor: 'var(--border)' }}>
                {filteredUsers.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400">
                    Aucun utilisateur trouvé pour cette recherche.
                  </div>
                ) : (
                  filteredUsers.map(u => {
                    const isSelected = u.id === selectedUserId;
                    return (
                      <div
                        key={u.id}
                        onClick={() => setSelectedUserId(u.id)}
                        className={`p-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-indigo-50 dark:bg-indigo-950/60 border-l-4 border-indigo-600'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-7 h-7 rounded-none bg-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                            {(u.prenom?.[0] || u.nom[0] || 'U').toUpperCase()}
                          </div>
                          <div className="truncate">
                            <p className="text-xs font-bold truncate text-slate-900 dark:text-slate-100">
                              {u.prenom} {u.nom}
                            </p>
                            <p className="text-[10px] text-slate-500 truncate">
                              {ROLE_LABELS[u.role] || u.role} · <span className="font-mono">{u.email || u.usernameGenerated || u.id}</span>
                            </p>
                          </div>
                        </div>
                        {isSelected && (
                          <div className="px-2 py-0.5 rounded-none bg-indigo-600 text-white text-[10px] font-black shrink-0">
                            Propriétaire
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* OPTION DE CONFIDENTIALITÉ DES COMPTES */}
              <div className="pt-2 border-t border-indigo-200 dark:border-indigo-800 space-y-2">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hideOtherAccounts}
                    onChange={e => setHideOtherAccounts(e.target.checked)}
                    className="mt-0.5 rounded-none text-indigo-600 focus:ring-indigo-500 border-slate-300"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                      Masquer tous les autres comptes d'utilisateurs sur l'écran de connexion
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block leading-relaxed">
                      Protection de la confidentialité : seuls le nom et le mot de passe de l'utilisateur assigné seront affichés.
                      Les autres enseignants et élèves ne verront pas l'annuaire des comptes de l'école.
                    </span>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* DÉROGATION DIRECTION (PRÉFET / DIRECTEUR / PROMOTEUR) */}
          <div className="p-3.5 rounded-none border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <span className="font-bold text-slate-900 dark:text-slate-100 block">
                Accès de Secours Direction & Administration Garanti
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Même si cette machine est assignée à un enseignant ou à un membre du personnel et que les autres comptes sont masqués,
                le <strong>Préfet des Études</strong>, le <strong>Directeur</strong> et le <strong>Promoteur / Admin</strong> conservent
                un bouton de connexion administrative sécurisée pour déverrouiller ou administrer le poste en cas de besoin.
              </p>
            </div>
          </div>

          {/* ACTIONS */}
          <div className="pt-4 border-t flex items-center justify-end gap-3" style={{ borderColor: 'var(--border)' }}>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-none border text-xs font-bold hover:bg-slate-500/10 transition-colors cursor-pointer"
              style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 border border-indigo-700"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'Enregistrement...' : 'Valider & Appliquer au Poste'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
