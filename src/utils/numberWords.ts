/**
 * Utilitaire de conversion des montants numériques en toutes lettres (Français administratif RDC / OHADA)
 * Indispensable pour la conformité des quittances de caisse, reçus scolaires et factures officielles.
 */

const UNITES = ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf'];
const DIZAINES_10_19 = ['dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const DIZAINES = ['', 'dix', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante-dix', 'quatre-vingts', 'quatre-vingt-dix'];

function convertUnder100(n: number): string {
  if (n < 10) return UNITES[n];
  if (n >= 10 && n < 20) return DIZAINES_10_19[n - 10];

  const tens = Math.floor(n / 10);
  const units = n % 10;

  if (tens === 7) {
    if (units === 1) return 'soixante et onze';
    return `soixante-${DIZAINES_10_19[units]}`;
  }
  if (tens === 8) {
    if (units === 0) return 'quatre-vingts';
    return `quatre-vingt-${UNITES[units]}`;
  }
  if (tens === 9) {
    return `quatre-vingt-${DIZAINES_10_19[units]}`;
  }

  if (units === 1 && tens !== 8) {
    return `${DIZAINES[tens]} et un`;
  }
  if (units === 0) {
    return DIZAINES[tens];
  }
  return `${DIZAINES[tens]}-${UNITES[units]}`;
}

function convertUnder1000(n: number): string {
  if (n === 0) return '';
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;

  let res = '';
  if (hundreds === 1) {
    res = 'cent';
  } else if (hundreds > 1) {
    res = rest === 0 ? `${UNITES[hundreds]} cents` : `${UNITES[hundreds]} cent`;
  }

  const restStr = convertUnder100(rest);
  if (res && restStr) return `${res} ${restStr}`;
  return res || restStr;
}

export function integerToFrenchWords(n: number): string {
  if (n === 0) return 'zéro';
  if (n < 0) return `moins ${integerToFrenchWords(-n)}`;

  const chunks: { value: number; singular: string; plural: string }[] = [
    { value: 1000000000, singular: 'milliard', plural: 'milliards' },
    { value: 1000000, singular: 'million', plural: 'millions' },
    { value: 1000, singular: 'mille', plural: 'mille' },
  ];

  let remaining = Math.floor(n);
  const parts: string[] = [];

  for (const chunk of chunks) {
    const count = Math.floor(remaining / chunk.value);
    if (count > 0) {
      if (chunk.value === 1000) {
        if (count === 1) {
          parts.push('mille');
        } else {
          parts.push(`${convertUnder1000(count)} mille`);
        }
      } else {
        const word = count > 1 ? chunk.plural : chunk.singular;
        parts.push(`${convertUnder1000(count)} ${word}`);
      }
      remaining %= chunk.value;
    }
  }

  if (remaining > 0) {
    parts.push(convertUnder1000(remaining));
  }

  return parts.join(' ').trim();
}

/**
 * Traduit un montant et sa devise en toutes lettres avec majuscule initiale.
 * Exemple: 2000 CDF -> "Deux mille Francs Congolais"
 *          35.50 USD -> "Trente-cinq Dollars Américains et cinquante Cents"
 */
export function formatAmountInFrenchWords(amount: number, currency: string = 'CDF'): string {
  const safeCurrency = (currency || 'USD').toUpperCase();
  const num = typeof amount === 'number' && !isNaN(amount) ? amount : Number(amount) || 0;
  if (num === 0) {
    const curName = safeCurrency === 'USD' ? 'Dollars Américains' : 'Francs Congolais';
    return `Zéro ${curName}`;
  }

  const isUSD = safeCurrency === 'USD';
  const majorName = isUSD ? 'Dollar' : 'Franc Congolais';
  const majorNamePlural = isUSD ? 'Dollars Américains' : 'Francs Congolais';
  const minorName = isUSD ? 'Cent' : 'Centime';
  const minorNamePlural = isUSD ? 'Cents' : 'Centimes';

  const intPart = Math.floor(Math.abs(num));
  const decPart = Math.round((Math.abs(num) - intPart) * 100);

  const intWords = integerToFrenchWords(intPart);
  const majorLabel = intPart > 1 ? majorNamePlural : majorName;

  let result = `${intWords} ${majorLabel}`;

  if (decPart > 0) {
    const decWords = convertUnder100(decPart);
    const minorLabel = decPart > 1 ? minorNamePlural : minorName;
    result += ` et ${decWords} ${minorLabel}`;
  }

  // Capitalize first letter
  return result.charAt(0).toUpperCase() + result.slice(1);
}
