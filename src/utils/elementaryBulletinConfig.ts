import { LocalDatabaseService } from '../services/localDatabase';
import type { Discipline, ClasseScolaire, Eleve, Cote } from '../types';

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

// ─── Classement automatique (PLACE) sur les 13 colonnes du Degré Élémentaire ───

export interface ElementaryColumnRanks {
  p1: string;
  p2: string;
  ex1: string;
  t1: string;
  p3: string;
  p4: string;
  ex2: string;
  t2: string;
  p5: string;
  p6: string;
  ex3: string;
  t3: string;
  total: string;
  classSize: number;
}

export function formatFrenchRank(rank: number | null | undefined, exAequo = false): string {
  if (!rank || rank <= 0) return '';
  const suffix = rank === 1 ? 'er' : 'e';
  return `${rank}${suffix}${exAequo ? ' ex' : ''}`;
}

export function getDefaultApplicationFromPct(pct: number | null | undefined): string {
  if (pct === null || pct === undefined || isNaN(pct)) return '';
  if (pct >= 80) return 'E';
  if (pct >= 70) return 'TB';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'AB';
  return 'M';
}

const PERIOD_ALIASES = {
  p1: ['P1', '1ERE P', '1ERE_P', 'P.1', '1ERE PERIOD', '1ERE PERIODE', 'T1_P1'],
  p2: ['P2', '2EME P', '2EME_P', 'P.2', '2EME PERIOD', '2EME PERIODE', 'T1_P2'],
  ex1: ['EX1', 'EXAM1', 'EXAMEN1', 'EX_1', 'EXAMEN 1', 'T1_EX', 'EX_T1'],
  p3: ['P3', '3EME P', '3EME_P', 'P.3', '3EME PERIOD', '3EME PERIODE', 'T2_P1'],
  p4: ['P4', '4EME P', '4EME_P', 'P.4', '4EME PERIOD', '4EME PERIODE', 'T2_P2'],
  ex2: ['EX2', 'EXAM2', 'EXAMEN2', 'EX_2', 'EXAMEN 2', 'T2_EX', 'EX_T2'],
  p5: ['P5', '5EME P', '5EME_P', 'P.5', '5EME PERIOD', '5EME PERIODE', 'T3_P1'],
  p6: ['P6', '6EME P', '6EME_P', 'P.6', '6EME PERIOD', '6EME PERIODE', 'T3_P2'],
  ex3: ['EX3', 'EXAM3', 'EXAMEN3', 'EX_3', 'EXAMEN 3', 'T3_EX', 'EX_T3'],
};

/**
 * Calcule la PLACE réelle d'un élève dans sa classe sur chacune des 13 colonnes
 * du bulletin Degré Élémentaire (P1, P2, EX1, Trim 1, P3, P4, EX2, Trim 2, P5, P6, EX3, Trim 3, Total).
 */
export function computeElementaryClassRanks(
  targetStudentId: string,
  classStudents: Eleve[],
  classCotes: Cote[],
  allSubjects: Discipline[],
  relevantSubjects: Discipline[]
): ElementaryColumnRanks {
  const empty: ElementaryColumnRanks = {
    p1: '', p2: '', ex1: '', t1: '',
    p3: '', p4: '', ex2: '', t2: '',
    p5: '', p6: '', ex3: '', t3: '',
    total: '',
    classSize: classStudents.length,
  };

  if (!classStudents.length || !classCotes.length) return empty;

  // Pré-résoudre l'association spec -> liste d'IDs de matières possibles
  const specSubjectIds = new Map<string, Set<string>>();
  for (const spec of ELEMENTARY_BRANCHES_SPEC) {
    const ids = new Set<string>([spec.subjectId]);
    for (const s of [...relevantSubjects, ...allSubjects]) {
      const code = (s.code || '').toUpperCase();
      const nom = (s.nom || '').toLowerCase();
      if (
        s.id === spec.subjectId ||
        code === spec.subjectCode.toUpperCase() ||
        spec.searchKeys.some((k) => nom === k || code.toLowerCase() === k || nom.includes(k))
      ) {
        ids.add(s.id);
      }
    }
    specSubjectIds.set(spec.key, ids);
  }

  // Grouper les cotes par élève
  const cotesByStudent = new Map<string, Cote[]>();
  for (const c of classCotes) {
    if (!c.eleveId) continue;
    const arr = cotesByStudent.get(c.eleveId) || [];
    arr.push(c);
    cotesByStudent.set(c.eleveId, arr);
  }

  const normalizeAndClamp = (rawScore: number, maxFromCote: number | undefined, maxAllowed: number): number => {
    let s = Number(rawScore);
    const m = Number(maxFromCote || 0);
    if (m > 0 && m !== maxAllowed) {
      s = (s / m) * maxAllowed;
    }
    return Math.max(0, Math.min(maxAllowed, Math.round(s * 10) / 10));
  };

  type ColKey = 'p1' | 'p2' | 'ex1' | 't1' | 'p3' | 'p4' | 'ex2' | 't2' | 'p5' | 'p6' | 'ex3' | 't3' | 'total';
  const studentTotals = new Map<string, Partial<Record<ColKey, number>>>();

  const studentIds = Array.from(new Set([...classStudents.map((s) => s.id), targetStudentId]));

  for (const sid of studentIds) {
    const sCotes = cotesByStudent.get(sid) || [];
    if (!sCotes.length) continue;

    const totals: Partial<Record<ColKey, number>> = {};

    const findBranchVal = (spec: ElementaryBranchSpec, aliases: string[], maxAllowed: number): number | undefined => {
      const validIds = specSubjectIds.get(spec.key)!;
      for (const c of sCotes) {
        const p = (c.periode || '').toUpperCase();
        if (!aliases.includes(p)) continue;
        if (validIds.has(c.matiereId || '')) {
          return normalizeAndClamp(c.score, c.maxScore || (c as any).max_score, maxAllowed);
        }
      }
      return undefined;
    };

    let p1Sum = 0, p1Has = false;
    let p2Sum = 0, p2Has = false;
    let ex1Sum = 0, ex1Has = false;
    let t1Sum = 0, t1Has = false;

    let p3Sum = 0, p3Has = false;
    let p4Sum = 0, p4Has = false;
    let ex2Sum = 0, ex2Has = false;
    let t2Sum = 0, t2Has = false;

    let p5Sum = 0, p5Has = false;
    let p6Sum = 0, p6Has = false;
    let ex3Sum = 0, ex3Has = false;
    let t3Sum = 0, t3Has = false;

    let totalSum = 0, totalHas = false;

    for (const spec of ELEMENTARY_BRANCHES_SPEC) {
      const p1 = findBranchVal(spec, PERIOD_ALIASES.p1, spec.maxPer);
      const p2 = findBranchVal(spec, PERIOD_ALIASES.p2, spec.maxPer);
      const ex1 = findBranchVal(spec, PERIOD_ALIASES.ex1, spec.maxEx);
      if (p1 !== undefined) { p1Sum += p1; p1Has = true; }
      if (p2 !== undefined) { p2Sum += p2; p2Has = true; }
      if (ex1 !== undefined) { ex1Sum += ex1; ex1Has = true; }
      const hasB1 = p1 !== undefined || p2 !== undefined || ex1 !== undefined;
      const b1 = hasB1 ? Math.min(spec.maxTrim, (p1 || 0) + (p2 || 0) + (ex1 || 0)) : undefined;
      if (b1 !== undefined) { t1Sum += b1; t1Has = true; }

      const p3 = findBranchVal(spec, PERIOD_ALIASES.p3, spec.maxPer);
      const p4 = findBranchVal(spec, PERIOD_ALIASES.p4, spec.maxPer);
      const ex2 = findBranchVal(spec, PERIOD_ALIASES.ex2, spec.maxEx);
      if (p3 !== undefined) { p3Sum += p3; p3Has = true; }
      if (p4 !== undefined) { p4Sum += p4; p4Has = true; }
      if (ex2 !== undefined) { ex2Sum += ex2; ex2Has = true; }
      const hasB2 = p3 !== undefined || p4 !== undefined || ex2 !== undefined;
      const b2 = hasB2 ? Math.min(spec.maxTrim, (p3 || 0) + (p4 || 0) + (ex2 || 0)) : undefined;
      if (b2 !== undefined) { t2Sum += b2; t2Has = true; }

      const p5 = findBranchVal(spec, PERIOD_ALIASES.p5, spec.maxPer);
      const p6 = findBranchVal(spec, PERIOD_ALIASES.p6, spec.maxPer);
      const ex3 = findBranchVal(spec, PERIOD_ALIASES.ex3, spec.maxEx);
      if (p5 !== undefined) { p5Sum += p5; p5Has = true; }
      if (p6 !== undefined) { p6Sum += p6; p6Has = true; }
      if (ex3 !== undefined) { ex3Sum += ex3; ex3Has = true; }
      const hasB3 = p5 !== undefined || p6 !== undefined || ex3 !== undefined;
      const b3 = hasB3 ? Math.min(spec.maxTrim, (p5 || 0) + (p6 || 0) + (ex3 || 0)) : undefined;
      if (b3 !== undefined) { t3Sum += b3; t3Has = true; }

      if (b1 !== undefined || b2 !== undefined || b3 !== undefined) {
        totalSum += Math.min(spec.maxAnnuel, (b1 || 0) + (b2 || 0) + (b3 || 0));
        totalHas = true;
      }
    }

    if (p1Has) totals.p1 = Math.round(p1Sum * 10) / 10;
    if (p2Has) totals.p2 = Math.round(p2Sum * 10) / 10;
    if (ex1Has) totals.ex1 = Math.round(ex1Sum * 10) / 10;
    if (t1Has) totals.t1 = Math.round(t1Sum * 10) / 10;

    if (p3Has) totals.p3 = Math.round(p3Sum * 10) / 10;
    if (p4Has) totals.p4 = Math.round(p4Sum * 10) / 10;
    if (ex2Has) totals.ex2 = Math.round(ex2Sum * 10) / 10;
    if (t2Has) totals.t2 = Math.round(t2Sum * 10) / 10;

    if (p5Has) totals.p5 = Math.round(p5Sum * 10) / 10;
    if (p6Has) totals.p6 = Math.round(p6Sum * 10) / 10;
    if (ex3Has) totals.ex3 = Math.round(ex3Sum * 10) / 10;
    if (t3Has) totals.t3 = Math.round(t3Sum * 10) / 10;

    if (totalHas) totals.total = Math.round(totalSum * 10) / 10;

    studentTotals.set(sid, totals);
  }

  const rankForCol = (col: ColKey): string => {
    const targetVal = studentTotals.get(targetStudentId)?.[col];
    if (targetVal === undefined) return '';
    const allVals: number[] = [];
    studentTotals.forEach((t) => {
      if (t[col] !== undefined) allVals.push(t[col]!);
    });
    if (!allVals.length) return '';
    const strictlyBetter = allVals.filter((v) => v > targetVal).length;
    const sameCount = allVals.filter((v) => v === targetVal).length;
    return formatFrenchRank(strictlyBetter + 1, sameCount > 1);
  };

  return {
    p1: rankForCol('p1'),
    p2: rankForCol('p2'),
    ex1: rankForCol('ex1'),
    t1: rankForCol('t1'),
    p3: rankForCol('p3'),
    p4: rankForCol('p4'),
    ex2: rankForCol('ex2'),
    t2: rankForCol('t2'),
    p5: rankForCol('p5'),
    p6: rankForCol('p6'),
    ex3: rankForCol('ex3'),
    t3: rankForCol('t3'),
    total: rankForCol('total'),
    classSize: Math.max(classStudents.length, studentTotals.size),
  };
}

// ─── Métadonnées complémentaires du bulletin (Application, Conduite, Date, Chef) ───

export interface StudentBulletinExtras {
  application?: Partial<Record<'p1' | 'p2' | 'ex1' | 't1' | 'p3' | 'p4' | 'ex2' | 't2' | 'p5' | 'p6' | 'ex3' | 't3' | 'total', string>>;
  conduite?: Partial<Record<'p1' | 'p2' | 'ex1' | 't1' | 'p3' | 'p4' | 'ex2' | 't2' | 'p5' | 'p6' | 'ex3' | 't3' | 'total', string>>;
  faitA?: string;
  dateEmission?: string;
  chefEtablissement?: string;
  decisionOverride?: 'AUTO' | 'PASSE' | 'DOUBLE' | 'AUCUNE';
}

const EXTRAS_KEY_PREFIX = 'ecolisa_bulletin_extras_';

export function loadStudentBulletinExtras(studentId: string, yearLabel: string): StudentBulletinExtras {
  try {
    const raw = localStorage.getItem(`${EXTRAS_KEY_PREFIX}${studentId}_${yearLabel}`);
    if (raw) return JSON.parse(raw) as StudentBulletinExtras;
  } catch {
    // ignore
  }
  return {};
}

export function saveStudentBulletinExtras(
  studentId: string,
  yearLabel: string,
  extras: StudentBulletinExtras
): void {
  try {
    localStorage.setItem(`${EXTRAS_KEY_PREFIX}${studentId}_${yearLabel}`, JSON.stringify(extras));
  } catch {
    // ignore
  }
}
