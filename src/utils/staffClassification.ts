// ═══════════════════════════════════════════════════════════════════════════════
// CLASSIFICATION CANONIQUE DU PERSONNEL (ENSEIGNANTS vs PERSONNEL ADMINISTRATIF)
// Source unique de vérité pour TeacherManager, TeacherDirectory, StaffFormPage,
// TeacherAffectationModal et la synchronisation des comptes utilisateurs.
// ═══════════════════════════════════════════════════════════════════════════════

export const TEACHER_STAFF_ROLES = new Set(['ENSEIGNANT', 'TITULAIRE']);

export function normalizeStaffRole(role?: string | null): string {
  const r = String(role || '').trim().toUpperCase();
  if (r === 'PREFET') return 'PREFET_DIRECTEUR';
  if (r === 'DE') return 'DIRECTEUR_ETUDES';
  if (r === 'SURVEILLANT') return 'DIRECTEUR_DISCIPLINE';
  if (r === 'ADMIN') return 'SECRETAIRE';
  if (r === 'COMPTABLE_INTENDANT') return 'COMPTABLE';
  return r || 'ENSEIGNANT';
}

export function isTeacherStaffRole(role?: string | null): boolean {
  return TEACHER_STAFF_ROLES.has(normalizeStaffRole(role));
}

export const STAFF_ROLE_LABELS: Record<string, string> = {
  TITULAIRE: 'Enseignant Titulaire',
  ENSEIGNANT: 'Enseignant / Professeur',
  PROMOTEUR_ADMIN: 'Promoteur / Administrateur',
  PREFET_DIRECTEUR: 'Préfet des Études',
  DIRECTEUR_ECOLE: 'Directeur d’École',
  DIRECTEUR_ETUDES: 'Directeur des Études',
  DIRECTEUR_DISCIPLINE: 'Directeur de Discipline',
  CENSEUR: 'Censeur des Études',
  COMPTABLE: 'Comptable',
  INTENDANT: 'Économe / Intendant',
  SECRETAIRE: 'Secrétaire Administratif',
  // Alias hérités
  PREFET: 'Préfet des Études',
  DE: 'Directeur des Études',
  SURVEILLANT: 'Directeur de Discipline',
  ADMIN: 'Secrétaire Administratif',
};

export function getStaffRoleLabel(role?: string | null): string {
  const norm = normalizeStaffRole(role);
  return STAFF_ROLE_LABELS[norm] || STAFF_ROLE_LABELS[String(role || '').toUpperCase()] || String(role || 'Personnel');
}
