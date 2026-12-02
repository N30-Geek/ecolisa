import { LocalDatabaseService } from '../services/localDatabase';
import type { Discipline, ClasseScolaire } from '../types';

export type ElementaryBulletinType = 'STANDARD' | 'ENSEIGNEMENT_SPECIAL';

export const ELEMENTARY_BULLETIN_STORAGE_KEY = 'ecolisa_elementary_bulletin_type';
export const ELEMENTARY_BULLETIN_CONFIG_KEY = 'elementary_bulletin_type';
export const ELEMENTARY_BULLETIN_CHANGE_EVENT = 'ecolisa:elementary-bulletin-type:change';

export interface ElementaryBranchSpec {
  key: string;
  /** Libellé officiel affiché dans le bulletin Standard (IGE/P.S/004) */
  standardNom: string;
  /** Libellé complet pour Gestion des Matières en mode Standard */
  standardSubjectNom: string;
  /** Libellé officiel affiché dans le bulletin Enseignement Spécial (IGE/P.S/001) */
  specialNom: string;
  /** Libellé complet pour Gestion des Matières en mode Enseignement Spécial */
  specialSubjectNom: string;
  domain: string;
  category?: string;
  categorie: string;
  subjectCode: string;
  subjectId: string;
  maxPer: number;
  maxEx: number;
  maxTrim: number;
  maxAnnuel: number;
  volumeHoraire: number;
  isOptionMajora?: boolean;
  searchKeys: string[];
}

/**
 * 19 branches officielles du Degré Élémentaire (1ère & 2e Année Primaire) — EPST / EDU-NC RDC
 * Total Maxima Généraux : 280 / période | 560 / examen | 1120 / trimestre | 3360 / an
 * Couvre simultanément :
 * - Degré Élémentaire Standard (IGE/P.S/004)
 * - Degré Élémentaire / Enseignement Spécial (IGE/P.S/001)
 */
export const ELEMENTARY_BRANCHES_SPEC: ElementaryBranchSpec[] = [
  // ── I. DOMAINE DES LANGUES ──
  // LANGUES CONGOLAISES (Sous-total : 40 / 80 / 160 / 480)
  {
    key: 'lang_cg_oral',
    standardNom: 'Expression Orale',
    standardSubjectNom: 'Expression Orale (Langues Congolaises)',
    specialNom: 'Exp. Orale/L. des Signes (1)',
    specialSubjectNom: 'Exp. Orale / L. des Signes (Langues Congolaises)',
    domain: 'DOMAINE DES LANGUES',
    category: 'LANGUES CONGOLAISES',
    categorie: 'LANGUES',
    subjectCode: 'PR-LANG-01',
    subjectId: 'epst-pr-lang-01',
    maxPer: 20,
    maxEx: 40,
    maxTrim: 80,
    maxAnnuel: 240,
    volumeHoraire: 3,
    isOptionMajora: true,
    searchKeys: [
      'pr-lang-01',
      'exp. orale/l. des signes',
      'l. des signes',
      'langue des signes',
      'expression orale (langues congolaises)',
      'expression orale congolaise',
      'langues congolaises oral',
    ],
  },
  {
    key: 'lang_cg_ecrit',
    standardNom: 'Expression Ecrite',
    standardSubjectNom: 'Expression Écrite (Langues Congolaises)',
    specialNom: 'Exp. Ecrite/Braille Int. (1)',
    specialSubjectNom: 'Exp. Écrite / Braille Int. (Langues Congolaises)',
    domain: 'DOMAINE DES LANGUES',
    category: 'LANGUES CONGOLAISES',
    categorie: 'LANGUES',
    subjectCode: 'PR-LANG-02',
    subjectId: 'epst-pr-lang-02',
    maxPer: 20,
    maxEx: 40,
    maxTrim: 80,
    maxAnnuel: 240,
    volumeHoraire: 3,
    isOptionMajora: true,
    searchKeys: [
      'pr-lang-02',
      'exp. ecrite/braille',
      'exp. écrite/braille',
      'braille int',
      'braille',
      'expression écrite (langues congolaises)',
      'expression ecrite (langues congolaises)',
      'langues congolaises ecrit',
    ],
  },
  // FRANÇAIS (Sous-total : 30 / 60 / 120 / 360)
  {
    key: 'fr_vocab',
    standardNom: 'Vocabulaire',
    standardSubjectNom: 'Vocabulaire (Français)',
    specialNom: 'Vocabulaire',
    specialSubjectNom: 'Vocabulaire (Français)',
    domain: 'DOMAINE DES LANGUES',
    category: 'FRANÇAIS',
    categorie: 'LANGUES',
    subjectCode: 'PR-FR-01',
    subjectId: 'epst-pr-fr-01',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    volumeHoraire: 2,
    searchKeys: ['pr-fr-01', 'vocabulaire (français)', 'vocabulaire (francais)', 'vocabulaire'],
  },
  {
    key: 'fr_oral',
    standardNom: 'Expression Orale',
    standardSubjectNom: 'Expression Orale (Français)',
    specialNom: 'Exp. Orale/Art & Parole (1)',
    specialSubjectNom: 'Exp. Orale / Art & Parole (Français)',
    domain: 'DOMAINE DES LANGUES',
    category: 'FRANÇAIS',
    categorie: 'LANGUES',
    subjectCode: 'PR-FR-02',
    subjectId: 'epst-pr-fr-02',
    maxPer: 20,
    maxEx: 40,
    maxTrim: 80,
    maxAnnuel: 240,
    volumeHoraire: 3,
    isOptionMajora: true,
    searchKeys: [
      'pr-fr-02',
      'exp. orale/art & parole',
      'art & parole',
      'expression orale (français)',
      'expression orale (francais)',
      'français expression orale',
    ],
  },
  // LECTURE - ECRITURE EN LANGUES CONGOLAISES / LECTURE LABIALE (30 / 60 / 120 / 360)
  {
    key: 'lect_ecrit_cg',
    standardNom: 'LECT. – ECRITURE EN LANGUES CONGOLAISES',
    standardSubjectNom: 'Lecture – Écriture en Langues Congolaises',
    specialNom: 'LECTURE – ECRITURE EN LANGUES CONGOLAISES / LECTURE LABIALE (1)',
    specialSubjectNom: 'Lecture – Écriture en Langues Congolaises / Lecture Labiale',
    domain: 'DOMAINE DES LANGUES',
    categorie: 'LANGUES',
    subjectCode: 'PR-LECT-01',
    subjectId: 'epst-pr-lect-01',
    maxPer: 30,
    maxEx: 60,
    maxTrim: 120,
    maxAnnuel: 360,
    volumeHoraire: 5,
    isOptionMajora: true,
    searchKeys: [
      'pr-lect-01',
      'lecture labiale',
      'lecture – écriture en langues congolaises',
      'lect. – écriture en langues congolaises',
      'lect. - ecriture en langues congolaises',
      'lect. – ecriture',
      'lecture écriture',
    ],
  },

  // ── II. DOMAINE DES MATHEMATIQUES, SCIENCES ET TECHNOLOGIE (Sous-total : 110 / 220 / 440 / 1320) ──
  // MATHEMATIQUES
  {
    key: 'math_mesures',
    standardNom: 'Mesures des grandeurs',
    standardSubjectNom: 'Mesures des grandeurs',
    specialNom: 'Mesures des grandeurs',
    specialSubjectNom: 'Mesures des grandeurs',
    domain: 'DOMAINE DES MATHEMATIQUES, SCIENCES ET TECHNOLOGIE',
    category: 'MATHEMATIQUES',
    categorie: 'SCIENCES_EXACTES',
    subjectCode: 'PR-MATH-01',
    subjectId: 'epst-pr-math-01',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    volumeHoraire: 2,
    searchKeys: ['pr-math-01', 'mesures des grandeurs', 'mesure des grandeurs', 'mesures'],
  },
  {
    key: 'math_formes',
    standardNom: 'Formes géométriques',
    standardSubjectNom: 'Formes géométriques',
    specialNom: 'Formes géométriques',
    specialSubjectNom: 'Formes géométriques',
    domain: 'DOMAINE DES MATHEMATIQUES, SCIENCES ET TECHNOLOGIE',
    category: 'MATHEMATIQUES',
    categorie: 'SCIENCES_EXACTES',
    subjectCode: 'PR-MATH-02',
    subjectId: 'epst-pr-math-02',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    volumeHoraire: 2,
    searchKeys: ['pr-math-02', 'formes géométriques', 'formes geometriques'],
  },
  {
    key: 'math_numeration',
    standardNom: 'Numération',
    standardSubjectNom: 'Numération',
    specialNom: 'Numération',
    specialSubjectNom: 'Numération',
    domain: 'DOMAINE DES MATHEMATIQUES, SCIENCES ET TECHNOLOGIE',
    category: 'MATHEMATIQUES',
    categorie: 'SCIENCES_EXACTES',
    subjectCode: 'PR-MATH-03',
    subjectId: 'epst-pr-math-03',
    maxPer: 20,
    maxEx: 40,
    maxTrim: 80,
    maxAnnuel: 240,
    volumeHoraire: 3,
    isOptionMajora: true,
    searchKeys: ['pr-math-03', 'numération', 'numeration'],
  },
  {
    key: 'math_operations',
    standardNom: 'Opérations',
    standardSubjectNom: 'Opérations',
    specialNom: 'Opérations',
    specialSubjectNom: 'Opérations',
    domain: 'DOMAINE DES MATHEMATIQUES, SCIENCES ET TECHNOLOGIE',
    category: 'MATHEMATIQUES',
    categorie: 'SCIENCES_EXACTES',
    subjectCode: 'PR-MATH-04',
    subjectId: 'epst-pr-math-04',
    maxPer: 20,
    maxEx: 40,
    maxTrim: 80,
    maxAnnuel: 240,
    volumeHoraire: 3,
    isOptionMajora: true,
    searchKeys: ['pr-math-04', 'opérations', 'operations'],
  },
  {
    key: 'math_problemes',
    standardNom: 'Problèmes',
    standardSubjectNom: 'Problèmes',
    specialNom: 'Problèmes',
    specialSubjectNom: 'Problèmes',
    domain: 'DOMAINE DES MATHEMATIQUES, SCIENCES ET TECHNOLOGIE',
    category: 'MATHEMATIQUES',
    categorie: 'SCIENCES_EXACTES',
    subjectCode: 'PR-MATH-05',
    subjectId: 'epst-pr-math-05',
    maxPer: 20,
    maxEx: 40,
    maxTrim: 80,
    maxAnnuel: 240,
    volumeHoraire: 2,
    isOptionMajora: true,
    searchKeys: ['pr-math-05', 'problèmes', 'problemes'],
  },
  // SCIENCES
  {
    key: 'sc_eveil',
    standardNom: "Sciences d'éveil",
    standardSubjectNom: "Sciences d'éveil",
    specialNom: "Sciences d'éveil",
    specialSubjectNom: "Sciences d'éveil",
    domain: 'DOMAINE DES MATHEMATIQUES, SCIENCES ET TECHNOLOGIE',
    category: 'SCIENCES',
    categorie: 'SCIENCES_EXACTES',
    subjectCode: 'PR-SC-01',
    subjectId: 'epst-pr-sc-01',
    maxPer: 20,
    maxEx: 40,
    maxTrim: 80,
    maxAnnuel: 240,
    volumeHoraire: 2,
    searchKeys: ['pr-sc-01', "sciences d'éveil", "sciences d'eveil", 'sciences éveil', 'éveil scientifique'],
  },
  // TECHNOLOGIE
  {
    key: 'sc_techno',
    standardNom: 'Technologie',
    standardSubjectNom: 'Technologie',
    specialNom: 'Technologie',
    specialSubjectNom: 'Technologie',
    domain: 'DOMAINE DES MATHEMATIQUES, SCIENCES ET TECHNOLOGIE',
    category: 'TECHNOLOGIE',
    categorie: 'TECHNIQUE_PROF',
    subjectCode: 'PR-TECH-01',
    subjectId: 'epst-pr-tech-01',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    volumeHoraire: 1,
    searchKeys: ['pr-tech-01', 'technologie', 'techno'],
  },

  // ── III. DOMAINE DE L'UNIVERS SOCIAL ET ENVIRONNEMENT (Sous-total : 20 / 40 / 80 / 240) ──
  {
    key: 'soc_civique',
    standardNom: 'Ed. Civ. & Morale',
    standardSubjectNom: 'Éducation Civique & Morale',
    specialNom: 'Education Civ. & Morale',
    specialSubjectNom: 'Éducation Civique & Morale',
    domain: "DOMAINE DE L'UNIVERS SOCIAL ET ENVIRONNEMENT",
    categorie: 'SCIENCES_HUMAINES',
    subjectCode: 'PR-SOC-01',
    subjectId: 'epst-pr-soc-01',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    volumeHoraire: 1,
    searchKeys: [
      'pr-soc-01',
      'education civ. & morale',
      'ed. civ. & morale',
      'éducation civique & morale',
      'education civique & morale',
      'civique & morale',
    ],
  },
  {
    key: 'soc_sante_env',
    standardNom: 'Ed. Santé & Env.',
    standardSubjectNom: 'Éducation Santé & Environnement',
    specialNom: 'Education Santé & Env.',
    specialSubjectNom: 'Éducation Santé & Environnement',
    domain: "DOMAINE DE L'UNIVERS SOCIAL ET ENVIRONNEMENT",
    categorie: 'SCIENCES_HUMAINES',
    subjectCode: 'PR-SOC-02',
    subjectId: 'epst-pr-soc-02',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    volumeHoraire: 1,
    searchKeys: [
      'pr-soc-02',
      'education santé & env.',
      'education sante & env.',
      'ed. santé & env.',
      'éducation santé & environnement',
      'education sante & environnement',
      'santé & environnement',
    ],
  },

  // ── IV. DOMAINE DES ARTS (Sous-total : 20 / 40 / 80 / 240) ──
  {
    key: 'art_plastiques',
    standardNom: 'Arts plastiques',
    standardSubjectNom: 'Arts plastiques',
    specialNom: 'Arts plastiques',
    specialSubjectNom: 'Arts plastiques',
    domain: 'DOMAINE DES ARTS',
    category: 'EDUCATION ARTISTIQUE',
    categorie: 'EVEIL_ART',
    subjectCode: 'PR-ART-01',
    subjectId: 'epst-pr-art-01',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    volumeHoraire: 1,
    searchKeys: ['pr-art-01', 'arts plastiques', 'art plastique'],
  },
  {
    key: 'art_dramatiques',
    standardNom: 'Arts dramatiques',
    standardSubjectNom: 'Arts dramatiques',
    specialNom: 'Arts dramatiques',
    specialSubjectNom: 'Arts dramatiques',
    domain: 'DOMAINE DES ARTS',
    category: 'EDUCATION ARTISTIQUE',
    categorie: 'EVEIL_ART',
    subjectCode: 'PR-ART-02',
    subjectId: 'epst-pr-art-02',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    volumeHoraire: 1,
    searchKeys: ['pr-art-02', 'arts dramatiques', 'art dramatique'],
  },

  // ── V. DOMAINE DU DEVELOPPEMENT PERSONNEL (Sous-total : 30 / 60 / 120 / 360) ──
  {
    key: 'dev_eps',
    standardNom: 'Ed. phys. & sportive',
    standardSubjectNom: 'Éducation Physique & Sportive',
    specialNom: 'Ed. phys. &sport./Mobil. (1)',
    specialSubjectNom: 'Éducation Physique & Sportive / Mobilité',
    domain: 'DOMAINE DU DEVELOPPEMENT PERSONNEL',
    categorie: 'EVEIL_ART',
    subjectCode: 'PR-DEV-01',
    subjectId: 'epst-pr-dev-01',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    volumeHoraire: 2,
    searchKeys: [
      'pr-dev-01',
      'ed. phys. &sport./mobil.',
      'ed. phys. & sportive / mobilité',
      'mobilité',
      'mobilite',
      'ed. phys. & sportive',
      'éducation physique & sportive',
      'education physique et sportive',
    ],
  },
  {
    key: 'dev_trav_prod',
    standardNom: 'Init. Trav. Prod.',
    standardSubjectNom: 'Initiation aux Travaux Productifs',
    specialNom: 'Init. Trav. Prod./Act. V. J. (1)',
    specialSubjectNom: 'Init. Trav. Prod. / Activités Vie Journalière',
    domain: 'DOMAINE DU DEVELOPPEMENT PERSONNEL',
    categorie: 'PRATIQUE',
    subjectCode: 'PR-DEV-02',
    subjectId: 'epst-pr-dev-02',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    volumeHoraire: 1,
    searchKeys: [
      'pr-dev-02',
      'init. trav. prod./act. v. j.',
      'act. v. j.',
      'activités vie journalière',
      'init. trav. prod.',
      'initiation aux travaux productifs',
      'travaux productifs',
    ],
  },
  {
    key: 'dev_religion',
    standardNom: 'Religion (1)',
    standardSubjectNom: 'Religion',
    specialNom: 'Religion (1)',
    specialSubjectNom: 'Religion',
    domain: 'DOMAINE DU DEVELOPPEMENT PERSONNEL',
    categorie: 'SCIENCES_HUMAINES',
    subjectCode: 'PR-DEV-03',
    subjectId: 'epst-pr-dev-03',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    volumeHoraire: 1,
    searchKeys: ['pr-dev-03', 'religion', 'religion (1)', 'morale religieuse'],
  },
];

/**
 * Lit le type de bulletin Degré Élémentaire configuré pour l'établissement (synchrone via localStorage).
 */
export function getElementaryBulletinType(): ElementaryBulletinType {
  try {
    const raw = localStorage.getItem(ELEMENTARY_BULLETIN_STORAGE_KEY);
    if (raw === 'ENSEIGNEMENT_SPECIAL' || raw === 'STANDARD') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'STANDARD';
}

/**
 * Charge le type de bulletin Degré Élémentaire depuis la base locale (avec fallback localStorage).
 */
export async function loadElementaryBulletinType(): Promise<ElementaryBulletinType> {
  try {
    const cfg = await LocalDatabaseService.getConfig(ELEMENTARY_BULLETIN_CONFIG_KEY);
    if (cfg === 'ENSEIGNEMENT_SPECIAL' || cfg === 'STANDARD') {
      try {
        localStorage.setItem(ELEMENTARY_BULLETIN_STORAGE_KEY, cfg);
      } catch {
        // ignore
      }
      return cfg;
    }
  } catch {
    // fallback localStorage
  }
  return getElementaryBulletinType();
}

/**
 * Persiste le choix du type de bulletin Degré Élémentaire pour l'établissement.
 */
export async function setElementaryBulletinType(type: ElementaryBulletinType): Promise<void> {
  try {
    localStorage.setItem(ELEMENTARY_BULLETIN_STORAGE_KEY, type);
  } catch {
    // ignore
  }
  try {
    await LocalDatabaseService.setConfig(ELEMENTARY_BULLETIN_CONFIG_KEY, type, true);
  } catch {
    // ignore db error, localStorage already updated
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ELEMENTARY_BULLETIN_CHANGE_EVENT, { detail: type }));
  }
}

/**
 * Vérifie si une classe appartient au Degré Élémentaire (1ère ou 2ème Année Primaire).
 */
export function isElementaryDegreeClass(classeNom?: string, cycleId?: string): boolean {
  const cCycle = (cycleId || '').toUpperCase();
  const cNom = (classeNom || '').toLowerCase();

  // Exclure explicitement Maternelle, Secondaire, Humanités, CTEB
  if (
    cCycle.includes('MATERN') ||
    cCycle.includes('PRESCHOOL') ||
    cCycle.includes('SECONDAIRE') ||
    cCycle.includes('HUMANITE') ||
    cCycle.includes('CTEB') ||
    cNom.includes('matern') ||
    cNom.includes('secondaire') ||
    cNom.includes('humanit') ||
    cNom.includes('7') ||
    cNom.includes('8')
  ) {
    return false;
  }

  const isPrimaryContext = cCycle.includes('PRIM') || cNom.includes('prim') || cNom.includes('élémentaire') || cNom.includes('elementaire');
  if (!isPrimaryContext) return false;

  // Vérifier si 1ère ou 2ème année (exclure 3e, 4e, 5e, 6e)
  if (/(?:^|\D)[3456](?:\D|$)/.test(cNom)) return false;
  return /(?:^|\D)[12](?:\D|$)/.test(cNom) || cNom.includes('1ère') || cNom.includes('1ere') || cNom.includes('2ème') || cNom.includes('2eme') || cNom.includes('2e') || cNom.includes('élémentaire') || cNom.includes('elementaire');
}

/**
 * Actualise et synchronise les 19 matières officielles du Degré Élémentaire (1ère & 2ème Année Primaire)
 * dans la table `subjects` de LocalDatabaseService selon le mode choisi :
 * - 'STANDARD' (IGE/P.S/004)
 * - 'ENSEIGNEMENT_SPECIAL' (IGE/P.S/001)
 *
 * Met à jour les matières existantes (par ID officiel, code `PR-...` ou correspondance de nom)
 * en préservant les affectations enseignants (`enseignantId` / `enseignantNom`) et en ajoutant
 * les matières manquantes rattachées aux classes de 1ère & 2ème Année Primaire existantes.
 */
export async function syncElementarySubjectsToDb(
  mode: ElementaryBulletinType
): Promise<{ updated: number; created: number; total: number; classesLinked: string[] }> {
  const [existingSubjects, allClasses] = await Promise.all([
    LocalDatabaseService.getSubjects(),
    LocalDatabaseService.getClasses(),
  ]);

  const elementaryClasses: ClasseScolaire[] = (allClasses || []).filter((c) =>
    isElementaryDegreeClass(c.nom, c.cycleId)
  );
  const elementaryClassNames = elementaryClasses.map((c) => c.nom);

  let updated = 0;
  let created = 0;

  for (const spec of ELEMENTARY_BRANCHES_SPEC) {
    const targetName = mode === 'ENSEIGNEMENT_SPECIAL' ? spec.specialSubjectNom : spec.standardSubjectNom;

    // Chercher une matière existante correspondante (par ID, code ou searchKeys en cycle PRIMAIRE)
    const existing = existingSubjects.find((s) => {
      if (s.id === spec.subjectId) return true;
      if (s.code && s.code.toUpperCase() === spec.subjectCode.toUpperCase()) return true;
      const isPrim = (s.cycleCode || '').toUpperCase().includes('PRIM');
      if (!isPrim) return false;
      const nomLow = (s.nom || '').toLowerCase().trim();
      return spec.searchKeys.some((k) => nomLow === k || nomLow.includes(k));
    });

    if (existing) {
      const mergedClasses = Array.from(
        new Set([...(existing.classeIds || []), ...elementaryClassNames])
      );
      await LocalDatabaseService.updateSubject(existing.id, {
        code: spec.subjectCode,
        nom: targetName,
        categorie: spec.categorie,
        cycleCode: 'PRIMAIRE',
        optionCode: existing.optionCode || 'TRONC_COMMUN',
        maxScore: spec.maxPer,
        maxExamen: spec.maxEx,
        maxSemestre: spec.maxTrim,
        maxAnnuel: spec.maxAnnuel,
        coefficient: spec.maxPer >= 20 ? 2 : 1,
        volumeHoraire: existing.volumeHoraire || spec.volumeHoraire,
        isOptionMajora: spec.isOptionMajora ?? existing.isOptionMajora ?? false,
        classeIds: mergedClasses.length > 0 ? mergedClasses : existing.classeIds,
      });
      updated++;
    } else {
      const newSub: Discipline = {
        id: spec.subjectId,
        code: spec.subjectCode,
        nom: targetName,
        categorie: spec.categorie,
        cycleCode: 'PRIMAIRE',
        optionCode: 'TRONC_COMMUN',
        maxScore: spec.maxPer,
        maxExamen: spec.maxEx,
        maxSemestre: spec.maxTrim,
        maxAnnuel: spec.maxAnnuel,
        coefficient: spec.maxPer >= 20 ? 2 : 1,
        volumeHoraire: spec.volumeHoraire,
        isOptionMajora: spec.isOptionMajora ?? false,
        classeIds: elementaryClassNames.length > 0 ? elementaryClassNames : undefined,
      };
      await LocalDatabaseService.addSubject(newSub);
      created++;
    }
  }

  return {
    updated,
    created,
    total: ELEMENTARY_BRANCHES_SPEC.length,
    classesLinked: elementaryClassNames,
  };
}
