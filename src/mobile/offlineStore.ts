// ═══════════════════════════════════════════════════════════════════════════════
// ECOLISA MOBILE OFFLINE-FIRST ENGINE
// - Cache chiffré/local des classes, élèves, matières, cotes et évaluations
// - File d'attente persistante (FIFO) pour synchronisation automatique dès retour
//   sur le réseau Wi-Fi de l'école
// ═══════════════════════════════════════════════════════════════════════════════

import type { MobileUser, SchoolSummary } from './lanClient';

const OFFLINE_AUTH_KEY = 'ecolisa_mobile_offline_auth_v1';
const OFFLINE_QUEUE_KEY = 'ecolisa_mobile_offline_queue_v1';
const OFFLINE_CTX_PREFIX = 'ecolisa_mobile_offline_ctx_v1_';
const OFFLINE_EVALS_PREFIX = 'ecolisa_mobile_offline_evals_v1_';

export interface OfflineAuthRecord {
  identifierNorm: string;
  emailNorm: string;
  secretHash: string;
  user: MobileUser;
  school: SchoolSummary;
  savedAt: string;
}

export interface OfflineQueueItem {
  id: string;
  createdAt: string;
  path: string;
  method: 'POST';
  body: any;
  label: string;
}

async function sha256Hex(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(text);
    const hashBuf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback déterministe si WebCrypto indisponible
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export async function saveOfflineAuth(
  identifier: string,
  password: string,
  user: MobileUser,
  school: SchoolSummary
): Promise<void> {
  try {
    const idNorm = identifier.trim().toLowerCase();
    const secretHash = await sha256Hex(`ecolisa_off::${user.id}::${password.trim()}`);
    const rec: OfflineAuthRecord = {
      identifierNorm: idNorm,
      emailNorm: (user.email || '').trim().toLowerCase(),
      secretHash,
      user,
      school,
      savedAt: new Date().toISOString(),
    };
    localStorage.setItem(OFFLINE_AUTH_KEY, JSON.stringify(rec));
  } catch {}
}

export function getSavedOfflineAuth(): OfflineAuthRecord | null {
  try {
    const raw = localStorage.getItem(OFFLINE_AUTH_KEY);
    return raw ? (JSON.parse(raw) as OfflineAuthRecord) : null;
  } catch {
    return null;
  }
}

export async function verifyOfflineLogin(
  identifier: string,
  password: string
): Promise<{ user: MobileUser; school: SchoolSummary } | null> {
  const rec = getSavedOfflineAuth();
  if (!rec) return null;
  const idNorm = identifier.trim().toLowerCase();
  const fullName = `${rec.user.prenom || ''} ${rec.user.nom || ''}`.trim().toLowerCase();
  const matchesId =
    idNorm === rec.identifierNorm ||
    (rec.emailNorm && idNorm === rec.emailNorm) ||
    (fullName && idNorm === fullName) ||
    idNorm === (rec.user.nom || '').trim().toLowerCase();
  if (!matchesId) return null;

  const expectedHash = await sha256Hex(`ecolisa_off::${rec.user.id}::${password.trim()}`);
  if (expectedHash !== rec.secretHash) return null;
  return { user: rec.user, school: rec.school };
}

export function saveOfflineTeacherContext(classId: string, payload: any): void {
  try {
    localStorage.setItem(`${OFFLINE_CTX_PREFIX}latest`, JSON.stringify({ savedAt: Date.now(), classId, payload }));
    if (classId) {
      localStorage.setItem(`${OFFLINE_CTX_PREFIX}${classId}`, JSON.stringify({ savedAt: Date.now(), classId, payload }));
    }
  } catch {}
}

export function loadOfflineTeacherContext(classId?: string): any | null {
  try {
    const raw =
      (classId ? localStorage.getItem(`${OFFLINE_CTX_PREFIX}${classId}`) : null) ||
      localStorage.getItem(`${OFFLINE_CTX_PREFIX}latest`);
    if (!raw) return null;
    return JSON.parse(raw)?.payload || null;
  } catch {
    return null;
  }
}

export function saveOfflineEvaluations(classId: string, evaluations: any[]): void {
  if (!classId) return;
  try {
    localStorage.setItem(`${OFFLINE_EVALS_PREFIX}${classId}`, JSON.stringify({ savedAt: Date.now(), evaluations }));
  } catch {}
}

export function loadOfflineEvaluations(classId: string): any[] {
  if (!classId) return [];
  try {
    const raw = localStorage.getItem(`${OFFLINE_EVALS_PREFIX}${classId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.evaluations) ? parsed.evaluations : [];
  } catch {
    return [];
  }
}

export function getOfflineQueue(): OfflineQueueItem[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineAction(path: string, body: any, label: string): OfflineQueueItem {
  const list = getOfflineQueue();
  const item: OfflineQueueItem = {
    id: `off_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    path,
    method: 'POST',
    body,
    label,
  };
  list.push(item);
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(list));
  } catch {}
  return item;
}

export function setOfflineQueue(items: OfflineQueueItem[]): void {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
  } catch {}
}

export function getOfflineQueueCount(): number {
  return getOfflineQueue().length;
}
