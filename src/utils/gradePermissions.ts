import type { RôleSystème, StatutCote } from '../types';

/**
 * Droits d'accès à la saisie et à la correction des cotes.
 *
 * Principes :
 * - Lecture seule pour les profils non pédagogiques (finances, secrétariat, parents).
 * - Un enseignant / titulaire ne saisit que les cours qui lui sont attribués.
 * - Une cote déjà enregistrée est VERROUILLÉE : elle ne peut être modifiée
 *   qu'en « mode correction », avec un motif obligatoire, et chaque modification
 *   est journalisée dans l'historique de la cote.
 * - Après soumission, l'enseignant ne peut plus rien modifier. Seule la
 *   direction pédagogique peut encore corriger (y compris après validation).
 */

export type GradeAccessLevel = 'NONE' | 'READ' | 'ENTRY' | 'SUPERVISOR';

export interface GradeAccess {
  level: GradeAccessLevel;
  /** Saisie de cotes dans les cellules encore vides. */
  canEnterNew: boolean;
  /** Déverrouillage des cotes déjà enregistrées (avec motif). */
  canCorrectSaved: boolean;
  /** Message expliquant la restriction actuelle. */
  reason?: string;
}

export const SUPERVISOR_ROLES: RôleSystème[] = [
  'PROMOTEUR_ADMIN',
  'PREFET_DIRECTEUR',
  'DIRECTEUR_ECOLE',
  'DIRECTEUR_ETUDES',
  'CENSEUR',
];

export const TEACHING_ROLES: RôleSystème[] = ['ENSEIGNANT', 'TITULAIRE'];

const EDITABLE_STATUSES: (StatutCote | undefined)[] = [undefined, 'BROUILLON', 'REJETE_TITULAIRE', 'REJETE_DE'];

export const isEditableWorkflow = (status?: StatutCote) => EDITABLE_STATUSES.includes(status);

export interface ProposedGradeChange {
  coteId: string;
  periodCode: string;
  eleveId: string;
  eleveNom: string;
  oldScore: number;
  newScore: number;
  maxScore: number;
}

export interface GradeUnlockRequest {
  id: string;
  classeId: string;
  classeNom: string;
  matiereId: string;
  matiereNom: string;
  teacherId: string;
  teacherNom: string;
  motif: string;
  statut: 'EN_ATTENTE' | 'AUTORISEE' | 'REFUSEE' | 'CONSOMMEE';
  createdAt: string;
  decidedByNom?: string;
  decidedAt?: string;
  /** Modifications proposées en brouillon par l'enseignant, appliquées automatiquement dès approbation */
  proposedChanges?: ProposedGradeChange[];
}

export function getGradeAccess(params: {
  role?: RôleSystème | string | null;
  workflowStatus?: StatutCote;
  isSubjectOwner: boolean;
  hasSuperiorApproval?: boolean;
}): GradeAccess {
  const role = (params.role || '') as RôleSystème;
  const editable = isEditableWorkflow(params.workflowStatus);

  if (!role) {
    return { level: 'NONE', canEnterNew: false, canCorrectSaved: false, reason: 'Session invalide.' };
  }

  if (SUPERVISOR_ROLES.includes(role)) {
    return {
      level: 'SUPERVISOR',
      canEnterNew: editable,
      canCorrectSaved: true,
      reason: editable
        ? undefined
        : 'Fiche transmise : seules les corrections motivées de la direction sont possibles.',
    };
  }

  if (TEACHING_ROLES.includes(role)) {
    if (!params.isSubjectOwner) {
      return {
        level: 'READ',
        canEnterNew: false,
        canCorrectSaved: false,
        reason: "Ce cours ne vous est pas attribué : consultation uniquement.",
      };
    }
    const approvedBySuperior = Boolean(params.hasSuperiorApproval);
    return {
      level: 'ENTRY',
      canEnterNew: editable,
      canCorrectSaved: approvedBySuperior,
      reason: approvedBySuperior
        ? 'Autorisation de modification accordée par la Direction.'
        : editable
        ? 'Une fois enregistrées, les cotes sont verrouillées. Toute modification nécessite une autorisation de vos supérieurs (Directeur des Études / Préfet).'
        : 'Fiche soumise : modification impossible sans autorisation de la Direction.',
    };
  }

  return {
    level: 'READ',
    canEnterNew: false,
    canCorrectSaved: false,
    reason: 'Votre profil permet uniquement la consultation des cotes.',
  };
}

export interface CoteHistoryEntry {
  date: string;
  parId?: string;
  parNom?: string;
  ancien?: number | null;
  nouveau?: number | null;
  motif?: string;
}
