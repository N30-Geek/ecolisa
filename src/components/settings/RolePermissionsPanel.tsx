import React, { useState } from 'react';
import { Shield, RotateCcw, Check } from 'lucide-react';
import { RôleSystème } from '../../types';
import {
  ROLE_DETAILS,
  getRolePermissionOverrides,
  saveRolePermissionOverrides,
  resetRolePermissionOverrides,
} from '../../utils/permissions';
import { showToast } from '../common/ToastNotification';

const CONFIGURABLE_ROLES: RôleSystème[] = [
  'PREFET_DIRECTEUR',
  'DIRECTEUR_ECOLE',
  'DIRECTEUR_ETUDES',
  'DIRECTEUR_DISCIPLINE',
  'CENSEUR',
  'COMPTABLE',
  'INTENDANT',
  'SECRETAIRE',
  'TITULAIRE',
  'ENSEIGNANT',
];

const FEATURE_MODULES: Array<{ id: string; label: string }> = [
  { id: 'dashboard', label: 'Tableau de bord' },
  { id: 'students', label: 'Élèves' },
  { id: 'classes', label: 'Classes & Salles' },
  { id: 'subjects', label: 'Matières' },
  { id: 'teachers', label: 'Enseignants' },
  { id: 'schedule', label: 'Horaires' },
  { id: 'grades', label: 'Grille de cotes' },
  { id: 'examens', label: 'Évaluations & Examens' },
  { id: 'deliberation', label: 'Délibérations' },
  { id: 'pointage', label: 'Présences' },
  { id: 'discipline', label: 'Discipline' },
  { id: 'documents', label: 'Documents' },
  { id: 'invoices', label: 'Facturation' },
  { id: 'cash', label: 'Caisse' },
  { id: 'hr', label: 'Personnel (RH)' },
  { id: 'users', label: 'Comptes & Accès' },
  { id: 'audit', label: 'Journal d’audit' },
  { id: 'settings', label: 'Paramètres' },
];

export const RolePermissionsPanel: React.FC = () => {
  const [selectedRole, setSelectedRole] = useState<RôleSystème>('PREFET_DIRECTEUR');
  const [overrides, setOverrides] = useState(() => getRolePermissionOverrides());

  const defaultTabs = ROLE_DETAILS[selectedRole]?.allowedTabs || [];
  const currentTabs = Array.isArray(overrides[selectedRole]) ? overrides[selectedRole]! : defaultTabs;
  const isCustomized = Array.isArray(overrides[selectedRole]);

  const toggleTab = (tabId: string) => {
    const nextTabs = currentTabs.includes(tabId)
      ? currentTabs.filter((t) => t !== tabId)
      : [...currentTabs, tabId];
    const nextOverrides = { ...overrides, [selectedRole]: nextTabs };
    setOverrides(nextOverrides);
    saveRolePermissionOverrides(nextOverrides);
    showToast('Accès mis à jour', `Permissions de « ${ROLE_DETAILS[selectedRole].label} » enregistrées.`, 'success');
  };

  const handleReset = () => {
    resetRolePermissionOverrides(selectedRole);
    setOverrides(getRolePermissionOverrides());
    showToast('Réinitialisé', 'Droits par défaut automatiques restaurés pour ce rôle.', 'info');
  };

  return (
    <div
      className="p-4 rounded-none border space-y-3"
      style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-indigo-600" />
          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white">
              Matrice des droits d’accès par rôle (Personnalisation manuelle)
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Par défaut, chaque rôle reçoit automatiquement ses droits officiels. Vous pouvez ajuster manuellement l’accès aux modules ci-dessous.
            </p>
          </div>
        </div>
        {isCustomized && (
          <button
            type="button"
            onClick={handleReset}
            className="px-2.5 py-1.5 text-[11px] font-bold border hover:border-indigo-500 flex items-center gap-1 cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <RotateCcw className="w-3 h-3" />
            <span>Par défaut (auto)</span>
          </button>
        )}
      </div>

      {/* Sélecteur de rôle */}
      <div className="flex flex-wrap gap-1.5">
        {CONFIGURABLE_ROLES.map((r) => {
          const active = selectedRole === r;
          const custom = Array.isArray(overrides[r]);
          return (
            <button
              key={r}
              type="button"
              onClick={() => setSelectedRole(r)}
              className={`px-2.5 py-1 text-[11px] font-bold border transition cursor-pointer ${
                active
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
              }`}
            >
              {ROLE_DETAILS[r]?.label.split(' ')[0] || r}
              {custom && <span className="ml-1 text-[9px] opacity-80">•</span>}
            </button>
          );
        })}
      </div>

      {/* Modules cochables */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 pt-1">
        {FEATURE_MODULES.map((mod) => {
          const enabled = currentTabs.includes(mod.id);
          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => toggleTab(mod.id)}
              className={`px-2.5 py-2 border text-left text-xs font-semibold flex items-center justify-between gap-2 transition cursor-pointer ${
                enabled
                  ? 'bg-indigo-500/10 border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                  : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400'
              }`}
            >
              <span className="truncate">{mod.label}</span>
              <span
                className={`w-4 h-4 flex items-center justify-center border shrink-0 ${
                  enabled ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 dark:border-slate-600'
                }`}
              >
                {enabled && <Check className="w-3 h-3" />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
