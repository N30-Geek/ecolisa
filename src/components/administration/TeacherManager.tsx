import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Users, BarChart3, GraduationCap, Building2, Wallet } from 'lucide-react';
import { MembrePersonnel } from '../../types';
import { LocalDatabaseService } from '../../services/localDatabase';
import { canEditPersonalInfo } from '../../utils/permissions';
import { isTeacherStaffRole, getStaffRoleLabel, normalizeStaffRole } from '../../utils/staffClassification';
import { showToast } from '../common/ToastNotification';
import { useSchoolConfig } from '../../hooks/useSchoolConfig';
import { convertCurrency } from '../../utils/currency';
import { TeacherDirectory } from './TeacherDirectory';
import { TeacherDetailPage } from './TeacherDetailPage';
import { LeavesManager } from './LeavesManager';
import { StaffFormPage } from './StaffFormPage';
import { useSearchTarget } from '../../hooks/useSearchTarget';

interface TeacherManagerProps {
  targetCategory?: 'ENSEIGNANT' | 'STAFF';
  activeSchoolYear?: string;
}

type ManagerTab = 'repertoire' | 'conges' | 'statistiques';
type ManagerView = 'LIST' | 'FORM' | 'DETAIL';

const StatsPanel: React.FC<{ teachers: MembrePersonnel[]; targetCategory: 'ENSEIGNANT' | 'STAFF' }> = ({
  teachers,
  targetCategory,
}) => {
  const { currency, referenceCurrency, exchangeRate, format } = useSchoolConfig();
  const isEnseignant = targetCategory === 'ENSEIGNANT';
  const categoryTeachers = isEnseignant
    ? teachers.filter(t => isTeacherStaffRole(t.role))
    : teachers.filter(t => !isTeacherStaffRole(t.role));

  const totalPayroll = useMemo(
    () =>
      categoryTeachers.reduce(
        (acc, s) => acc + convertCurrency(s.salaireBase || 0, s.devise || referenceCurrency, currency, exchangeRate),
        0
      ),
    [categoryTeachers, currency, referenceCurrency, exchangeRate]
  );

  const roles: Record<string, number> = {};
  const grades: Record<string, number> = {};
  const contrats: Record<string, number> = {};

  categoryTeachers.forEach(t => {
    const normRole = normalizeStaffRole(t.role);
    roles[normRole] = (roles[normRole] || 0) + 1;
    if (t.grade) grades[t.grade] = (grades[t.grade] || 0) + 1;
    if (t.typeContrat) contrats[t.typeContrat] = (contrats[t.typeContrat] || 0) + 1;
  });

  const roleMeta: Record<string, { label: string; color: string }> = {
    TITULAIRE:            { label: getStaffRoleLabel('TITULAIRE'), color: '#4f46e5' },
    ENSEIGNANT:           { label: getStaffRoleLabel('ENSEIGNANT'), color: '#6366f1' },
    PROMOTEUR_ADMIN:      { label: getStaffRoleLabel('PROMOTEUR_ADMIN'), color: '#7c3aed' },
    PREFET_DIRECTEUR:     { label: getStaffRoleLabel('PREFET_DIRECTEUR'), color: '#8b5cf6' },
    DIRECTEUR_ECOLE:      { label: getStaffRoleLabel('DIRECTEUR_ECOLE'), color: '#0ea5e9' },
    DIRECTEUR_ETUDES:     { label: getStaffRoleLabel('DIRECTEUR_ETUDES'), color: '#06b6d4' },
    DIRECTEUR_DISCIPLINE: { label: getStaffRoleLabel('DIRECTEUR_DISCIPLINE'), color: '#f97316' },
    CENSEUR:              { label: getStaffRoleLabel('CENSEUR'), color: '#14b8a6' },
    COMPTABLE:            { label: getStaffRoleLabel('COMPTABLE'), color: '#10b981' },
    INTENDANT:            { label: getStaffRoleLabel('INTENDANT'), color: '#059669' },
    SECRETAIRE:           { label: getStaffRoleLabel('SECRETAIRE'), color: '#f59e0b' },
  };

  const cardStyle: React.CSSProperties = {
    background: 'var(--bg-surface)',
    border: '1px solid var(--border)',
  };

  const BarChart: React.FC<{ data: [string, number][]; meta: Record<string, any>; total: number }> = ({ data, meta, total }) => (
    <div className="space-y-2.5">
      {data.sort((a, b) => b[1] - a[1]).map(([key, count]) => {
        const m = meta[key];
        const pct = total ? Math.round((count / total) * 100) : 0;
        const color = m?.color || '#6366f1';
        return (
          <div key={key}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                {m?.label || key}
              </span>
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {count} <span className="font-semibold">({pct}%)</span>
              </span>
            </div>
            <div className="w-full rounded-none h-1.5" style={{ background: 'var(--bg-sunken)' }}>
              <div
                className="h-1.5 rounded-none transition-all"
                style={{ width: `${pct}%`, background: color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );

  if (categoryTeachers.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <BarChart3 className="w-12 h-12 mb-4" style={{ color: 'var(--text-secondary)' }} />
        <p className="text-sm font-bold" style={{ color: 'var(--text-secondary)' }}>
          Aucune donnée statistique enregistrée
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-none p-4 flex items-center justify-between" style={cardStyle}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-none flex items-center justify-center bg-indigo-500/12 text-indigo-500">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Masse Salariale Mensuelle de Base ({isEnseignant ? 'Corps Professoral' : 'Personnel Administratif'})
            </p>
            <p className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
              {format(totalPayroll, currency)}
            </p>
          </div>
        </div>
        <span className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
          {categoryTeachers.length} agent{categoryTeachers.length !== 1 ? 's' : ''}
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div className="rounded-none p-5" style={cardStyle}>
        <h3 className="text-xs font-semibold uppercase tracking-wider mb-4" style={{ color: 'var(--text-secondary)' }}>
          Répartition par Fonction
        </h3>
        <BarChart data={Object.entries(roles)} meta={roleMeta} total={categoryTeachers.length} />
      </div>

      <div className="rounded-none p-5" style={cardStyle}>
        <h3 className="text-xs font-semibold uppercase tracking-wider mb-4" style={{ color: 'var(--text-secondary)' }}>
          Niveau d'Études & Diplômes
        </h3>
        <BarChart
          data={Object.entries(grades)}
          meta={{
            DOCTEUR: { label: 'Docteur (PhD)' },
            DES: { label: 'DES / Master' },
            LICENCIE: { label: 'Licencié' },
            AGREGE: { label: 'Agrégé EPST' },
            GRADUAT: { label: 'Gradué' },
            AUTRE: { label: 'Autre' },
          }}
          total={categoryTeachers.filter(t => t.grade).length}
        />
      </div>

      <div className="rounded-none p-5" style={cardStyle}>
        <h3 className="text-xs font-semibold uppercase tracking-wider mb-4" style={{ color: 'var(--text-secondary)' }}>
          Statut Contractuel
        </h3>
        <BarChart
          data={Object.entries(contrats)}
          meta={{
            PERMANENT: { label: 'Permanent / CDI', color: '#10b981' },
            VACATAIRE: { label: 'Vacataire / CDD', color: '#f59e0b' },
            INTERIMAIRE: { label: 'Intérimaire', color: '#f97316' },
            BENEVOLE: { label: 'Bénévole', color: '#8b5cf6' },
          }}
          total={categoryTeachers.filter(t => t.typeContrat).length}
        />
      </div>
      </div>
    </div>
  );
};

export const TeacherManager: React.FC<TeacherManagerProps> = ({
  targetCategory = 'ENSEIGNANT',
}) => {
  const [activeTab, setActiveTab] = useState<ManagerTab>('repertoire');
  const [view, setView] = useState<ManagerView>('LIST');
  const [teachers, setTeachers] = useState<MembrePersonnel[]>([]);
  const [loading, setLoading] = useState(true);

  const [isStaffModalOpen, setIsStaffModalOpen] = useState<boolean>(false);
  const [editingTeacher, setEditingTeacher] = useState<MembrePersonnel | null>(null);
  const [selectedTeacher, setSelectedTeacher] = useState<MembrePersonnel | null>(null);

  const currentUser = LocalDatabaseService.getCurrentUser();
  const canEditPersonnel = canEditPersonalInfo(currentUser?.role);

  const isEnseignant = targetCategory === 'ENSEIGNANT';
  const { apply } = useSearchTarget(isEnseignant ? 'teachers' : 'hr');

  const loadTeachers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await LocalDatabaseService.getStaff();
      setTeachers(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTeachers();
    setView('LIST');
  }, [loadTeachers, targetCategory]);

  useEffect(() => {
    const target = apply();
    if (target?.id && teachers.length > 0) {
      const found = teachers.find(t => t.id === target.id || `${t.prenom} ${t.nom}` === target.name);
      if (found) {
        setSelectedTeacher(found);
        setView('DETAIL');
      }
    }
  }, [apply, teachers]);

  const handleAdd = () => {
    if (!canEditPersonnel) return;
    setEditingTeacher(null);
    setView('FORM');
  };

  const handleEdit = (t: MembrePersonnel) => {
    if (!canEditPersonnel) return;
    setEditingTeacher(t);
    setView('FORM');
  };

  const handleView = (t: MembrePersonnel) => {
    setSelectedTeacher(t);
    setView('DETAIL');
  };

  const handleSaveFormPage = async (staffMember: MembrePersonnel) => {
    const normalizedMember: MembrePersonnel = {
      ...staffMember,
      role: normalizeStaffRole(staffMember.role) as any,
    };
    const exists = teachers.some((t) => t.id === normalizedMember.id);
    let saved: MembrePersonnel | null = null;
    if (exists) {
      saved = await LocalDatabaseService.updateStaff(normalizedMember.id, normalizedMember);
    } else {
      saved = await LocalDatabaseService.addStaff(normalizedMember);
    }
    const updatedStaff = saved || normalizedMember;
    await loadTeachers();

    const nowIsTeacher = isTeacherStaffRole(updatedStaff.role);
    const movedCategory = (isEnseignant && !nowIsTeacher) || (!isEnseignant && nowIsTeacher);
    if (movedCategory) {
      showToast(
        'Catégorie mise à jour',
        nowIsTeacher
          ? `${updatedStaff.prenom} ${updatedStaff.nom} a été transféré(e) vers Gestion des Enseignants (${getStaffRoleLabel(updatedStaff.role)}).`
          : `${updatedStaff.prenom} ${updatedStaff.nom} a été transféré(e) vers Personnel Administratif (${getStaffRoleLabel(updatedStaff.role)}).`,
        'info'
      );
      setSelectedTeacher(null);
      setView('LIST');
      return;
    }

    if (selectedTeacher && selectedTeacher.id === updatedStaff.id) {
      setSelectedTeacher(updatedStaff);
      setView('DETAIL');
    } else {
      setView('LIST');
    }
  };

  if (view === 'FORM' && canEditPersonnel) {
    return (
      <StaffFormPage
        staffToEdit={editingTeacher}
        targetCategory={targetCategory}
        onBack={() => setView(selectedTeacher ? 'DETAIL' : 'LIST')}
        onSave={handleSaveFormPage}
      />
    );
  }

  if (view === 'DETAIL' && selectedTeacher) {
    return (
      <TeacherDetailPage
        teacher={selectedTeacher}
        onBack={async () => {
          await loadTeachers();
          setSelectedTeacher(null);
          setView('LIST');
        }}
        onUpdate={async (updated) => {
          await loadTeachers();
          const nowIsTeacher = isTeacherStaffRole(updated.role);
          const movedCategory = (isEnseignant && !nowIsTeacher) || (!isEnseignant && nowIsTeacher);
          if (movedCategory) {
            showToast(
              'Affectation mise à jour',
              nowIsTeacher
                ? `${updated.prenom} ${updated.nom} est désormais classé(e) dans Gestion des Enseignants.`
                : `${updated.prenom} ${updated.nom} est désormais classé(e) dans Personnel Administratif.`,
              'info'
            );
            setSelectedTeacher(null);
            setView('LIST');
            return;
          }
          setSelectedTeacher(updated);
        }}
        onEdit={canEditPersonnel ? t => {
          setEditingTeacher(t);
          setView('FORM');
        } : undefined}
      />
    );
  }

  const categoryTeachersCount = isEnseignant
    ? teachers.filter(t => isTeacherStaffRole(t.role)).length
    : teachers.filter(t => !isTeacherStaffRole(t.role)).length;

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-none flex items-center justify-center shrink-0"
            style={{
              background: isEnseignant ? 'rgba(99,102,241,0.12)' : 'rgba(16,185,129,0.12)',
              border: `1px solid ${isEnseignant ? 'rgba(99,102,241,0.20)' : 'rgba(16,185,129,0.20)'}`,
            }}
          >
            {isEnseignant ? (
              <GraduationCap className="w-5 h-5 text-indigo-500" />
            ) : (
              <Building2 className="w-5 h-5 text-emerald-500" />
            )}
          </div>
          <div>
            <h1 className="text-lg font-semibold leading-tight" style={{ color: 'var(--text-primary)' }}>
              {isEnseignant ? 'Gestion des Enseignants & Professeurs' : 'Dossiers Personnel & Agents Administratifs'}
            </h1>
            <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {isEnseignant
                ? 'Registre du corps professoral, compétences et affectations'
                : 'Direction, comptabilité, secrétariat, discipline & services'}
            </p>
          </div>
        </div>

        <div
          className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-none border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 shadow-2xs"
        >
          <span>{categoryTeachersCount} enregistré{categoryTeachersCount !== 1 ? 's' : ''}</span>
        </div>
      </div>

      <div className="flex gap-1">
        <button
          onClick={() => setActiveTab('repertoire')}
          className="flex items-center gap-2 px-4 py-2 rounded-none text-sm font-bold transition-all cursor-pointer"
          style={{
            background: activeTab === 'repertoire' ? 'rgba(99,102,241,0.12)' : 'transparent',
            color: activeTab === 'repertoire' ? '#6366f1' : 'var(--text-secondary)',
            border: activeTab === 'repertoire' ? '1px solid rgba(99,102,241,0.22)' : '1px solid transparent',
          }}
        >
          <Users className="w-4 h-4" />
          Répertoire Personnel
        </button>
        <button
          onClick={() => setActiveTab('conges')}
          className="flex items-center gap-2 px-4 py-2 rounded-none text-sm font-bold transition-all cursor-pointer"
          style={{
            background: activeTab === 'conges' ? 'rgba(99,102,241,0.12)' : 'transparent',
            color: activeTab === 'conges' ? '#6366f1' : 'var(--text-secondary)',
            border: activeTab === 'conges' ? '1px solid rgba(99,102,241,0.22)' : '1px solid transparent',
          }}
        >
          <Building2 className="w-4 h-4" />
          Congés, Absences & Documents FST
        </button>
        <button
          onClick={() => setActiveTab('statistiques')}
          className="flex items-center gap-2 px-4 py-2 rounded-none text-sm font-bold transition-all cursor-pointer"
          style={{
            background: activeTab === 'statistiques' ? 'rgba(99,102,241,0.12)' : 'transparent',
            color: activeTab === 'statistiques' ? '#6366f1' : 'var(--text-secondary)',
            border: activeTab === 'statistiques' ? '1px solid rgba(99,102,241,0.22)' : '1px solid transparent',
          }}
        >
          <BarChart3 className="w-4 h-4" />
          Statistiques RH
        </button>
      </div>

      {activeTab === 'repertoire' && (
        <TeacherDirectory
          teachers={teachers}
          loading={loading}
          targetCategory={targetCategory}
          onAdd={handleAdd}
          onView={handleView}
          onEdit={handleEdit}
          canEdit={canEditPersonnel}
        />
      )}

      {activeTab === 'conges' && (
        <LeavesManager />
      )}

      {activeTab === 'statistiques' && (
        <StatsPanel teachers={teachers} targetCategory={targetCategory} />
      )}
    </div>
  );
};
