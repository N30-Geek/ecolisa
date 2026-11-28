import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Search, Plus, Users, UserCheck, Briefcase, TrendingUp,
  ChevronRight, SlidersHorizontal, UserPlus, GraduationCap,
  ChevronLeft, ArrowUpDown, Filter, Eye, Award, Maximize2, Minimize2,
  ChevronUp, ChevronDown, X, Copy, Pencil
} from 'lucide-react';
import { MembrePersonnel } from '../../types';
import { CustomSelect } from '../common/CustomSelect';
import { SortableTh } from '../common/SortableTh';
import { useContextMenu } from '../common/ContextMenuProvider';
import { isTeacherStaffRole, STAFF_ROLE_LABELS, normalizeStaffRole } from '../../utils/staffClassification';
import { useGlobalPageSize } from '../../hooks/usePagination';

interface TeacherDirectoryProps {
  teachers: MembrePersonnel[];
  loading: boolean;
  targetCategory: 'ENSEIGNANT' | 'STAFF';
  onAdd: () => void;
  onView: (t: MembrePersonnel) => void;
  onEdit: (t: MembrePersonnel) => void;
  canEdit?: boolean;
}

const avatarColor = (name: string): string => {
  const colors = [
    '#6366f1', '#8b5cf6', '#ec4899', '#f97316', '#10b981',
    '#06b6d4', '#3b82f6', '#84cc16', '#f59e0b', '#ef4444',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
};

const initials = (t: MembrePersonnel): string =>
  `${t.prenom?.[0] || ''}${t.nom?.[0] || ''}`.toUpperCase();

const roleLabel: Record<string, string> = STAFF_ROLE_LABELS;

const gradeLabel: Record<string, string> = {
  AGREGE: 'Agrégé EPST', LICENCIE: 'Licencié (L2)', GRADUAT: 'Gradué (L1)',
  DES: 'DES / Master', DOCTEUR: 'Docteur (PhD)', AUTRE: 'Autre Grade',
};

interface KpiCardProps {
  icon: React.ElementType;
  label: string;
  value: number | string;
  sub?: string;
  color: string;
  bg: string;
}

const KpiCard: React.FC<KpiCardProps> = ({ icon: Icon, label, value, sub, color, bg }) => (
  <div
    className="rounded-none p-3.5 flex items-center gap-3 border shadow-2xs transition-all hover:brightness-105"
    style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
  >
    <div
      className="w-10 h-10 rounded-none flex items-center justify-center shrink-0 shadow-2xs"
      style={{ background: bg, border: `1px solid ${color}33` }}
    >
      <Icon className="w-5 h-5" style={{ color }} />
    </div>
    <div className="min-w-0 flex-1">
      <p className="text-[10px] font-semibold uppercase tracking-wider truncate" style={{ color: 'var(--text-secondary)' }}>
        {label}
      </p>
      <p className="text-xl font-semibold leading-tight mt-0.5" style={{ color: 'var(--text-primary)' }}>
        {value}
      </p>
      {sub && <p className="text-[10px] font-normal truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>{sub}</p>}
    </div>
  </div>
);

const StatutBadge: React.FC<{ statut: MembrePersonnel['statut'] }> = ({ statut }) => {
  const cfgMap: Record<string, { label: string; bg: string; color: string; border: string }> = {
    ACTIF:     { label: 'Actif',     bg: 'rgba(16,185,129,0.10)',  color: '#10b981', border: 'rgba(16,185,129,0.25)' },
    EN_CONGE:  { label: 'En congé',  bg: 'rgba(245,158,11,0.10)',  color: '#f59e0b', border: 'rgba(245,158,11,0.25)' },
    SUSPENDU:  { label: 'Suspendu',  bg: 'rgba(239,68,68,0.10)',   color: '#ef4444', border: 'rgba(239,68,68,0.25)' },
    INACTIF:   { label: 'Inactif',   bg: 'rgba(239,68,68,0.10)',   color: '#ef4444', border: 'rgba(239,68,68,0.25)' },
  };
  const cfg = cfgMap[statut] || cfgMap.ACTIF;

  return (
    <span
      className="px-2 py-0.5 rounded-none text-[10px] font-semibold whitespace-nowrap"
      style={{ background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}` }}
    >
      {cfg.label}
    </span>
  );
};

const TeacherRow: React.FC<{
  teacher: MembrePersonnel;
  isEnseignant: boolean;
  onView: (t: MembrePersonnel) => void;
  onEdit: (t: MembrePersonnel) => void;
  canEdit?: boolean;
  density?: 'normal' | 'compact';
}> = ({ teacher, isEnseignant, onView, onEdit, canEdit, density = 'normal' }) => {
  const { openContextMenu } = useContextMenu();
  const [hovered, setHovered] = useState(false);
  const color = avatarColor(`${teacher.prenom}${teacher.nom}`);
  const ini = initials(teacher);
  const disciplines = (teacher.disciplines || []).slice(0, 2);
  const isCompact = density === 'compact';
  const fullName = `${teacher.prenom || ''} ${teacher.nom || ''}`.trim();

  return (
    <tr
      className="transition-colors cursor-pointer"
      style={{ borderBottom: '1px solid var(--border)', background: hovered ? 'var(--bg-sunken)' : 'transparent' }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => onView(teacher)}
      onContextMenu={e => {
        openContextMenu(
          e,
          [
            { id: 'view', label: 'Ouvrir dossier & affectations', icon: Eye, accent: true, onClick: () => onView(teacher) },
            ...(canEdit ? [{ id: 'edit', label: 'Modifier la fiche', icon: Pencil, onClick: () => onEdit(teacher) }] : []),
            { id: 'div', divider: true },
            { id: 'copy-name', label: 'Copier le nom complet', icon: Copy, onClick: () => { navigator.clipboard?.writeText(fullName).catch(() => {}); } },
            ...(teacher.matricule ? [{ id: 'copy-mat', label: `Copier matricule (${teacher.matricule})`, icon: Copy, onClick: () => { navigator.clipboard?.writeText(teacher.matricule!).catch(() => {}); } }] : []),
            ...(teacher.telephone ? [{ id: 'copy-tel', label: `Copier téléphone (${teacher.telephone})`, icon: Copy, onClick: () => { navigator.clipboard?.writeText(teacher.telephone!).catch(() => {}); } }] : []),
          ],
          fullName
        );
      }}
    >
      {/* Avatar + Nom */}
      <td className={isCompact ? 'px-2 py-1' : 'px-2.5 py-1.5'}>
        <div className="flex items-center gap-2">
          {teacher.avatarUrl ? (
            <img
              src={teacher.avatarUrl}
              alt={`${teacher.prenom} ${teacher.nom}`}
              className={isCompact ? "w-6 h-6 rounded-none object-cover border border-indigo-500/40 shrink-0 shadow-2xs" : "w-7 h-7 rounded-none object-cover border border-indigo-500/40 shrink-0 shadow-2xs"}
            />
          ) : (
            <div
              className={isCompact ? "w-6 h-6 rounded-none flex items-center justify-center text-[10px] font-semibold text-white shrink-0 shadow-2xs" : "w-7 h-7 rounded-none flex items-center justify-center text-xs font-semibold text-white shrink-0 shadow-2xs"}
              style={{ background: color }}
            >
              {ini}
            </div>
          )}
          <div className="min-w-0">
            <p className={isCompact ? "text-[11px] font-semibold leading-tight truncate" : "text-xs font-semibold leading-tight truncate"} style={{ color: 'var(--text-primary)' }}>
              {teacher.prenom} {teacher.postnom ? `${teacher.postnom} ` : ''}{teacher.nom}
            </p>
            <p className="text-[9px] text-slate-400 truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {teacher.grade ? gradeLabel[teacher.grade] || teacher.grade : 'Personnel Qualifié'}
            </p>
          </div>
        </div>
      </td>

      {/* Matricule EPST */}
      <td className={isCompact ? "px-2 py-1 text-xs" : "px-2.5 py-1.5 text-xs"}>
        <span className="px-1.5 py-0.5 rounded-none font-mono text-[10px] font-medium bg-indigo-500/10 text-indigo-600 border border-indigo-500/20 inline-block">
          {teacher.numeroMatriculeEPST || 'EPST-PRO-001'}
        </span>
      </td>

      {/* Fonction / Rôle */}
      <td className={isCompact ? "px-2 py-1 text-xs" : "px-2.5 py-1.5 text-xs"}>
        <span
          className="px-2 py-0.5 rounded-none text-[9.5px] font-semibold whitespace-nowrap"
          style={{ background: 'rgba(99,102,241,0.08)', color: '#6366f1', border: '1px solid rgba(99,102,241,0.18)' }}
        >
          {roleLabel[teacher.role] || teacher.role}
        </span>
      </td>

      {/* Sexe */}
      <td className={isCompact ? "px-2 py-1 text-xs font-medium" : "px-2.5 py-1.5 text-xs font-medium"}>
        <span className={`px-1.5 py-0.5 rounded-none text-[9.5px] font-semibold ${teacher.genre === 'F' ? 'bg-pink-500/10 text-pink-500 border border-pink-500/20' : 'bg-blue-500/10 text-blue-500 border border-blue-500/20'}`}>
          {teacher.genre === 'F' ? 'Féminin' : 'Masculin'}
        </span>
      </td>

      {/* Statut */}
      <td className={isCompact ? "px-2 py-1 text-xs" : "px-2.5 py-1.5 text-xs"}>
        <StatutBadge statut={teacher.statut} />
      </td>

      {/* Affectation / Contact */}
      <td className={isCompact ? "px-2 py-1 text-xs" : "px-2.5 py-1.5 text-xs"}>
        <p className="font-semibold truncate text-[11px]" style={{ color: 'var(--text-primary)' }}>
          {isEnseignant ? (disciplines.join(', ') || 'Sciences & Lettres') : (teacher.telephone || '—')}
        </p>
        <p className="text-[9px] text-slate-400 mt-0.5 truncate">
          {teacher.telephone ? teacher.telephone : 'Contrat Permanent'}
        </p>
      </td>

      {/* Actions */}
      <td className={isCompact ? "px-2 py-1 text-xs text-right" : "px-2.5 py-1.5 text-xs text-right"}>
        <div className="flex items-center gap-1 justify-end">
          <button
            type="button"
            onClick={e => { e.stopPropagation(); onView(teacher); }}
            className="flex items-center gap-1 h-6 px-2 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-medium transition-colors shadow-2xs cursor-pointer"
          >
            <Eye className="w-3 h-3" />
            <span>Fiche</span>
          </button>
        </div>
      </td>
    </tr>
  );
};

const EmptyState: React.FC<{ isEnseignant: boolean; onAdd: () => void; canEdit?: boolean }> = ({ isEnseignant, onAdd, canEdit }) => (
  <div className="flex flex-col items-center justify-center py-20 text-center">
    <div
      className="w-16 h-16 rounded-none flex items-center justify-center mb-4 border shadow-xs"
      style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
    >
      {isEnseignant ? (
        <GraduationCap className="w-8 h-8 text-indigo-500" />
      ) : (
        <Users className="w-8 h-8 text-emerald-500" />
      )}
    </div>
    <h3 className="text-base font-black mb-1" style={{ color: 'var(--text-primary)' }}>
      {isEnseignant ? 'Aucun enseignant enregistré' : 'Aucun membre du personnel enregistré'}
    </h3>
    <p className="text-xs mb-6 max-w-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
      {isEnseignant
        ? 'Commencez par inscrire les enseignants et professeurs de votre établissement.'
        : 'Commencez par enregistrer les membres de la direction et du personnel administratif.'}
    </p>
    {canEdit && (
      <button
        onClick={onAdd}
        className="flex items-center gap-2 px-5 py-2.5 rounded-none text-xs font-bold text-white shadow-md transition-all hover:bg-indigo-700 cursor-pointer"
        style={{ background: '#6366f1' }}
      >
        <UserPlus className="w-4 h-4" />
        {isEnseignant ? 'Inscrire un enseignant' : 'Ajouter un agent administratif'}
      </button>
    )}
  </div>
);

export const TeacherDirectory: React.FC<TeacherDirectoryProps> = ({
  teachers,
  loading,
  targetCategory,
  onAdd,
  onView,
  onEdit,
  canEdit = false,
}) => {
  const [search, setSearch] = useState('');
  const [filterStatut, setFilterStatut] = useState('');
  const [filterGenre, setFilterGenre] = useState('');
  const [filterRole, setFilterRole] = useState('');
  const [sortBy, setSortBy] = useState<string>('nom');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const handleSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  // Pagination (synchronisée avec le paramètre global >= 25)
  const globalPageSize = useGlobalPageSize();
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(globalPageSize);
  useEffect(() => { setPageSize(globalPageSize); }, [globalPageSize]);

  const isEnseignant = targetCategory === 'ENSEIGNANT';

  // Filtrer par la catégorie cible (ENSEIGNANT + TITULAIRE groupés dans Enseignants)
  const categoryTeachers = useMemo(() => {
    if (isEnseignant) {
      return teachers.filter(t => isTeacherStaffRole(t.role));
    } else {
      return teachers.filter(t => !isTeacherStaffRole(t.role));
    }
  }, [teachers, isEnseignant]);

  const filtered = useMemo(() => {
    let list = [...categoryTeachers];
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(t =>
        `${t.prenom} ${t.postnom || ''} ${t.nom}`.toLowerCase().includes(q) ||
        t.email?.toLowerCase().includes(q) ||
        t.telephone?.includes(q) ||
        t.numeroMatriculeEPST?.toLowerCase().includes(q) ||
        (t.disciplines || []).some(d => d.toLowerCase().includes(q))
      );
    }
    if (filterStatut) list = list.filter(t => t.statut === filterStatut);
    if (filterGenre) list = list.filter(t => t.genre === filterGenre);
    if (filterRole) list = list.filter(t => normalizeStaffRole(t.role) === normalizeStaffRole(filterRole));

    // Tri
    list.sort((a, b) => {
      let res = 0;
      switch (sortBy) {
        case 'matricule':
          res = (a.numeroMatriculeEPST || '').localeCompare(b.numeroMatriculeEPST || '');
          break;
        case 'role':
          res = (a.role || '').localeCompare(b.role || '');
          break;
        case 'genre':
          res = (a.genre || '').localeCompare(b.genre || '');
          break;
        case 'statut':
          res = (a.statut || '').localeCompare(b.statut || '');
          break;
        case 'disciplines':
          res = (a.disciplines?.join(', ') || a.telephone || '').localeCompare(b.disciplines?.join(', ') || b.telephone || '');
          break;
        case 'prenom':
          res = (a.prenom || '').localeCompare(b.prenom || '');
          break;
        case 'nom':
        default:
          res = `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`);
          break;
      }
      return sortOrder === 'asc' ? res : -res;
    });

    return list;
  }, [categoryTeachers, search, filterStatut, filterGenre, filterRole, sortBy, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  const actifs = categoryTeachers.filter(t => t.statut === 'ACTIF').length;
  const femmes = categoryTeachers.filter(t => t.genre === 'F').length;
  const permanents = categoryTeachers.filter(t => isEnseignant ? t.typeContrat === 'PERMANENT' : ['PREFET','DE','SURVEILLANT'].includes(t.role)).length;

  const [isTableFullscreen, setIsTableFullscreen] = useState(false);
  const [isFilterCollapsed, setIsFilterCollapsed] = useState(false);
  const [rowDensity, setRowDensity] = useState<'normal' | 'compact'>('normal');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTableFullscreen) {
        setIsTableFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isTableFullscreen]);

  useEffect(() => {
    if (isTableFullscreen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isTableFullscreen]);

  const renderTeacherTable = (isFullscreen: boolean = false) => (
    <div
      className={`rounded-none overflow-hidden border shadow-2xs flex flex-col ${isFullscreen ? 'flex-1 h-full' : ''}`}
      style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
    >
      {loading ? (
        <div className="flex items-center justify-center py-20 flex-1">
          <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState isEnseignant={isEnseignant} onAdd={onAdd} canEdit={canEdit} />
      ) : (
        <>
          <div className="overflow-x-auto overflow-y-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-sunken)' }}>
                  <SortableTh label={isEnseignant ? 'ENSEIGNANT & PHOTO' : 'MEMBRE DU PERSONNEL'} field="nom" currentSortField={sortBy} currentSortOrder={sortOrder} onSort={handleSort} />
                  <SortableTh label="MATRICULE EPST" field="matricule" currentSortField={sortBy} currentSortOrder={sortOrder} onSort={handleSort} />
                  <SortableTh label="FONCTION / RÔLE" field="role" currentSortField={sortBy} currentSortOrder={sortOrder} onSort={handleSort} />
                  <SortableTh label="SEXE" field="genre" currentSortField={sortBy} currentSortOrder={sortOrder} onSort={handleSort} />
                  <SortableTh label="STATUT" field="statut" currentSortField={sortBy} currentSortOrder={sortOrder} onSort={handleSort} />
                  <SortableTh label={isEnseignant ? 'MATIÈRES ASSIGNÉES' : 'TÉLÉPHONE / CONTACT'} field="disciplines" currentSortField={sortBy} currentSortOrder={sortOrder} onSort={handleSort} />
                  <th className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 text-right">
                    ACTIONS
                  </th>
                </tr>
              </thead>
              <tbody>
                {paginatedData.map(t => (
                  <TeacherRow
                    key={t.id}
                    teacher={t}
                    isEnseignant={isEnseignant}
                    onView={onView}
                    onEdit={onEdit}
                    canEdit={canEdit}
                    density={rowDensity}
                  />
                ))}
              </tbody>
            </table>
          </div>

          {/* BARRE DE PAGINATION INTÉGRÉE AU FOOTER */}
          <div
            className="px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-3 text-xs font-semibold shrink-0"
            style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center gap-3">
              <span className="text-slate-400 font-bold">Afficher :</span>
              <div className="w-28">
                <CustomSelect
                  value={pageSize.toString()}
                  onChange={v => { setPageSize(Number(v)); setCurrentPage(1); }}
                  options={[
                    { value: '5', label: '5 par page' },
                    { value: '10', label: '10 par page' },
                    { value: '25', label: '25 par page' },
                    { value: '50', label: '50 par page' },
                    { value: '100', label: '100 par page' },
                  ]}
                />
              </div>
              <span className="text-slate-400 font-medium text-[11px]">
                {(currentPage - 1) * pageSize + 1} – {Math.min(currentPage * pageSize, filtered.length)} sur {filtered.length} agent{filtered.length > 1 ? 's' : ''}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-none border text-xs font-bold flex items-center gap-1 transition-all disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-500/10 cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Précédent
              </button>

              <span className="px-3 py-1.5 rounded-none font-bold bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 text-xs">
                Page {currentPage} / {totalPages}
              </span>

              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-none border text-xs font-bold flex items-center gap-1 transition-all disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-500/10 cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                Suivant
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-4 select-none">
      {/* ── 1. CARTES KPI HEADER (EN-TÊTE DÉCOUPÉ) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          icon={Users}
          label={isEnseignant ? 'TOTAL ENSEIGNANTS INSCRITS' : 'TOTAL PERSONNEL ADMIN'}
          value={categoryTeachers.length}
          sub={isEnseignant ? 'Corps professoral qualifié' : 'Cadres & agents administratifs'}
          color="#6366f1"
          bg="rgba(99,102,241,0.10)"
        />
        <KpiCard
          icon={UserCheck}
          label="STATUT ACTIF"
          value={actifs}
          sub="En fonction dans l'établissement"
          color="#10b981"
          bg="rgba(16,185,129,0.10)"
        />
        <KpiCard
          icon={UserCheck}
          label="FEMMES (PARITÉ EPST)"
          value={femmes}
          sub="Effectif féminin engagé"
          color="#ec4899"
          bg="rgba(236,72,153,0.10)"
        />
        <KpiCard
          icon={Briefcase}
          label={isEnseignant ? 'PERMANENTS (CDI)' : 'DIRECTION & CADRES'}
          value={permanents}
          sub={isEnseignant ? 'Agents sous contrat permanent' : 'Cadres de direction scolaire'}
          color="#f59e0b"
          bg="rgba(245,158,11,0.10)"
        />
      </div>

      {/* ── 2. BARRE DE FILTRES CONTENEURISÉE (COLLAPSIBLE) ── */}
      <div
        className="rounded-none border shadow-xs"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between p-3 border-b" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center gap-2">
            <span className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
              {isEnseignant ? 'Répertoire des Enseignants' : 'Direction & Personnel Administratif'}
            </span>
            <span className="px-2 py-0.5 rounded-none text-[10px] font-bold bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
              {filtered.length} agent{filtered.length > 1 ? 's' : ''}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsTableFullscreen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
              title="Afficher le tableau en plein écran optimisé"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Plein Écran Table</span>
            </button>
            <button
              onClick={() => setIsFilterCollapsed(!isFilterCollapsed)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-none border text-xs font-semibold hover:bg-slate-500/10 transition-colors cursor-pointer"
              style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{isFilterCollapsed ? 'Afficher Filtres' : 'Masquer Filtres'}</span>
              {isFilterCollapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {!isFilterCollapsed && (
          <div className="p-3 sm:p-4 flex flex-wrap items-center gap-3">
            {/* Recherche */}
            <div className="flex-1 min-w-[220px] relative">
              <Search
                className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
              />
              <input
                className="w-full pl-10 pr-4 py-2 rounded-none text-xs border outline-none transition-all focus:ring-2 focus:ring-indigo-500/30 font-medium"
                style={{
                  background: 'var(--bg-sunken)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-primary)',
                }}
                placeholder={isEnseignant ? "Rechercher par nom, postnom, matricule, matière..." : "Rechercher un agent par nom, fonction..."}
                value={search}
                onChange={e => { setSearch(e.target.value); setCurrentPage(1); }}
              />
            </div>

            {/* Filtre par Sexe */}
            <div className="w-36">
              <CustomSelect
                value={filterGenre}
                onChange={v => { setFilterGenre(v); setCurrentPage(1); }}
                placeholder="Tous sexes"
                options={[
                  { value: '', label: 'Tous sexes' },
                  { value: 'M', label: 'Masculin (M)' },
                  { value: 'F', label: 'Féminin (F)' },
                ]}
              />
            </div>

            {/* Filtre par Statut */}
            <div className="w-36">
              <CustomSelect
                value={filterStatut}
                onChange={v => { setFilterStatut(v); setCurrentPage(1); }}
                placeholder="Tous statuts"
                options={[
                  { value: '', label: 'Tous statuts' },
                  { value: 'ACTIF', label: 'Actifs' },
                  { value: 'EN_CONGE', label: 'En congé' },
                  { value: 'SUSPENDU', label: 'Suspendus' },
                ]}
              />
            </div>

            {/* Tri */}
            <div className="w-36">
              <CustomSelect
                value={sortBy}
                onChange={v => setSortBy(v as 'nom' | 'prenom')}
                options={[
                  { value: 'nom', label: 'Nom Complexe' },
                  { value: 'prenom', label: 'Prénom' },
                ]}
              />
            </div>

            {/* Direction Tri */}
            <button
              onClick={() => setSortOrder(o => o === 'asc' ? 'desc' : 'asc')}
              className="flex items-center gap-1.5 px-3 py-2 rounded-none border text-xs font-bold transition-all cursor-pointer"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-indigo-500" />
              <span>{sortOrder === 'asc' ? 'Croissant' : 'Décroissant'}</span>
            </button>

            {/* Bouton d'ajout */}
            {canEdit && (
              <button
                onClick={onAdd}
                className="flex items-center gap-2 px-4 py-2 rounded-none text-xs font-bold text-white transition-all shrink-0 shadow-sm cursor-pointer hover:bg-indigo-700"
                style={{ background: '#6366f1' }}
              >
                <Plus className="w-4 h-4" />
                <span>{isEnseignant ? 'Inscrire Enseignant' : 'Ajouter Personnel'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── 3. TABLEAU & PAGINATION CONTENEURISÉE (NORMAL) ── */}
      {renderTeacherTable(false)}

      {/* ── 4. MODAL PLEIN ÉCRAN PORTAL EDGE-TO-EDGE ── */}
      {isTableFullscreen && createPortal(
        <div
          className="fixed inset-0 z-[99999] flex flex-col font-sans animate-fade-in"
          style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}
        >
          <div
            className="flex-1 flex flex-col overflow-hidden rounded-none"
            style={{ background: 'var(--bg-surface)' }}
          >
            {/* Top Bar Fullscreen */}
            <div
              className="h-12 px-4 border-b flex items-center justify-between gap-3 shrink-0 shadow-xs"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            >
              <div className="flex items-center gap-3 shrink-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-indigo-500">
                    {isEnseignant ? 'Personnel Enseignant (Plein Écran)' : 'Personnel Administratif (Plein Écran)'}
                  </span>
                  <span className="px-2 py-0.5 rounded-none text-[10px] font-bold bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
                    {filtered.length} agent{filtered.length > 1 ? 's' : ''}
                  </span>
                </div>
              </div>

              {/* Quick search (fluide plein conteneur) & filters */}
              <div className="flex items-center gap-2 flex-1 justify-end max-w-4xl">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    className="w-full pl-8 pr-3 py-1 rounded-none text-xs border outline-none font-medium transition-colors"
                    style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                    placeholder="Filtrer en direct..."
                    value={search}
                    onChange={e => { setSearch(e.target.value); setCurrentPage(1); }}
                  />
                </div>

                {/* Quick Genre Filter */}
                <div className="w-32 shrink-0">
                  <CustomSelect
                    value={filterGenre}
                    onChange={v => { setFilterGenre(v); setCurrentPage(1); }}
                    placeholder="Sexe"
                    options={[
                      { value: '', label: 'Tous sexes' },
                      { value: 'M', label: 'Masculin' },
                      { value: 'F', label: 'Féminin' },
                    ]}
                  />
                </div>

                {/* Quick Statut Filter */}
                <div className="w-32 shrink-0">
                  <CustomSelect
                    value={filterStatut}
                    onChange={v => { setFilterStatut(v); setCurrentPage(1); }}
                    placeholder="Statut"
                    options={[
                      { value: '', label: 'Tous statuts' },
                      { value: 'ACTIF', label: 'Actifs' },
                      { value: 'EN_CONGE', label: 'En congé' },
                      { value: 'SUSPENDU', label: 'Suspendus' },
                    ]}
                  />
                </div>

                {/* Density Switch */}
                <div className="flex items-center border rounded-none overflow-hidden shrink-0" style={{ borderColor: 'var(--border)' }}>
                  <button
                    onClick={() => setRowDensity('compact')}
                    className={`px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                      rowDensity === 'compact' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Compact
                  </button>
                  <button
                    onClick={() => setRowDensity('normal')}
                    className={`px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                      rowDensity === 'normal' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Normal
                  </button>
                </div>

                {canEdit && (
                  <button
                    onClick={onAdd}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-none text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-xs cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Ajouter</span>
                  </button>
                )}

                <button
                  onClick={() => setIsTableFullscreen(false)}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-none border text-xs font-bold shadow-xs cursor-pointer shrink-0 hover:bg-rose-500/10 hover:text-rose-600 hover:border-rose-500/30 transition-colors"
                  style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  title="Quitter le plein écran (Échap)"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Quitter Plein Écran (Échap)</span>
                </button>
              </div>
            </div>

            {/* Fullscreen Table Viewport */}
            <div className="flex-1 overflow-hidden flex flex-col" style={{ background: 'var(--bg-surface)' }}>
              {renderTeacherTable(true)}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
