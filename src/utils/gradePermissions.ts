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

export function getGradeAccess(params: {
  role?: RôleSystème | string | null;
  workflowStatus?: StatutCote;
  isSubjectOwner: boolean;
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
    return {
      level: 'ENTRY',
      canEnterNew: editable,
      canCorrectSaved: editable,
      reason: editable
        ? undefined
        : 'Fiche soumise : modification impossible tant que la direction ne la renvoie pas.',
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
