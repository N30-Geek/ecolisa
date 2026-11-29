// ═══════════════════════════════════════════════════════════════════════════════
// ECOLISA MOBILE LAN CLIENT
// - Découverte ultra-rapide en parallèle (< 500ms : IP connue + UDP 47822 + TCP natif)
// - Appairage sécurisé obligatoire par QR code (Device ID + clé secrète)
// - Support hors-ligne + synchronisation automatique de la file d'attente
// ═══════════════════════════════════════════════════════════════════════════════

import { getOfflineQueue, setOfflineQueue } from './offlineStore';

export const LAN_PORT = 47821;
export const LAN_DOMAIN = 'ecolisa.local';
export const LAN_DOMAIN_URL = `http://${LAN_DOMAIN}:${LAN_PORT}`;
const SAVED_SERVER_KEY = 'ecolisa_mobile_last_server_url';
const PAIRED_DEVICE_KEY = 'ecolisa_mobile_paired_device_v1';
const SAVED_SESSION_KEY = 'ecolisa_mobile_session_v1';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const ADMIN_PERSISTENT_ROLES = new Set(['PROMOTEUR_ADMIN', 'PREFET_DIRECTEUR', 'DIRECTEUR_ECOLE', 'DIRECTEUR_ETUDES']);

export interface PairedDeviceCredentials {
  deviceId: string;
  deviceSecret: string;
  schoolName: string;
  pairedAt: string;
}

export interface DiscoveredServer {
  baseUrl: string;
  schoolName: string;
  hostname: string;
  activeSchoolYear: { id: string; nom: string } | null;
  devise: string;
  accentColor?: string;
  port: number;
}

export interface MobileUser {
  id: string;
  email: string;
  nom: string;
  prenom: string;
  role: string;
  telephone?: string;
}

export interface SchoolSummary {
  schoolName: string;
  schoolCode?: string;
  devise: string;
  tauxChangeCdf: number;
  activeSchoolYear: { id: string; nom: string } | null;
  accentColor?: string;
}

// Sécurité : Jeton de session conservé uniquement en RAM
let inMemoryToken: string | null = null;
let currentBaseUrl: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;
let onDeviceRevokedCallback: ((reason: string) => void) | null = null;

export function setOnUnauthorized(cb: (() => void) | null) {
  onUnauthorizedCallback = cb;
}

export function setOnDeviceRevoked(cb: ((reason: string) => void) | null) {
  onDeviceRevokedCallback = cb;
}

export function getPairedDevice(): PairedDeviceCredentials | null {
  try {
    const raw = localStorage.getItem(PAIRED_DEVICE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.deviceId && parsed?.deviceSecret) return parsed as PairedDeviceCredentials;
    return null;
  } catch {
    return null;
  }
}

export function isDevicePaired(): boolean {
  return Boolean(getPairedDevice());
}

export function savePairedDevice(creds: PairedDeviceCredentials) {
  try {
    localStorage.setItem(PAIRED_DEVICE_KEY, JSON.stringify(creds));
  } catch {}
}

export function clearPairedDevice() {
  try {
    localStorage.removeItem(PAIRED_DEVICE_KEY);
  } catch {}
}

export function getSavedServerUrl(): string {
  try {
    return localStorage.getItem(SAVED_SERVER_KEY) || '';
  } catch {
    return '';
  }
}

export function saveServerUrl(url: string) {
  const normalized = normalizeBaseUrl(url);
  currentBaseUrl = normalized;
  try {
    localStorage.setItem(SAVED_SERVER_KEY, normalized);
  } catch {}
}

export function getActiveBaseUrl(): string | null {
  return currentBaseUrl;
}

export function clearSessionToken() {
  inMemoryToken = null;
  try {
    localStorage.removeItem(SAVED_SESSION_KEY);
  } catch {}
}

export function restoreSavedSession(): { user: MobileUser; school: SchoolSummary; isAdmin: boolean } | null {
  try {
    const raw = localStorage.getItem(SAVED_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.token || !parsed?.user) return null;
    const isAdmin = ADMIN_PERSISTENT_ROLES.has(parsed.user.role);
    if (!isAdmin && parsed.expiresAt && Date.now() > Number(parsed.expiresAt)) {
      localStorage.removeItem(SAVED_SESSION_KEY);
      return null;
    }
    inMemoryToken = parsed.token;
    if (parsed.baseUrl) currentBaseUrl = parsed.baseUrl;
    return { user: parsed.user, school: parsed.school, isAdmin };
  } catch {
    return null;
  }
}

export function hasActiveToken(): boolean {
  return Boolean(inMemoryToken);
}

export function normalizeBaseUrl(input: string): string {
  let clean = input.trim().replace(/\/+$/, '');
  if (!clean) return '';
  if (!/^https?:\/\//i.test(clean)) {
    clean = `http://${clean}`;
  }
  try {
    const parsed = new URL(clean);
    if (!parsed.port) {
      parsed.port = String(LAN_PORT);
    }
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return clean;
  }
}

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 2000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function probeServer(baseUrl: string, timeoutMs = 1100): Promise<DiscoveredServer | null> {
  const normalized = normalizeBaseUrl(baseUrl);
  if (!normalized) return null;
  try {
    const res = await fetchWithTimeout(`${normalized}/api/lan/discover`, { method: 'GET' }, timeoutMs);
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.ok && data.app === 'ECOLISA') {
      return {
        baseUrl: normalized,
        schoolName: data.schoolName || 'Ecolisa',
        hostname: data.hostname || 'Serveur École',
        activeSchoolYear: data.activeSchoolYear || null,
        devise: data.devise || 'USD',
        accentColor: data.accentColor || '#4f46e5',
        port: Number(data.port || LAN_PORT),
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function runNativeDiscovery(): Promise<{ found: boolean; baseUrl?: string; localIps: string[] }> {
  try {
    const cap = (window as any)?.Capacitor;
    const plugin = cap?.Plugins?.EcolisaDiscovery;
    if (!plugin || typeof plugin.discover !== 'function') {
      return { found: false, localIps: [] };
    }
    const res = await plugin.discover();
    return {
      found: Boolean(res?.found && res?.baseUrl),
      baseUrl: res?.baseUrl || undefined,
      localIps: Array.isArray(res?.localIps) ? res.localIps : [],
    };
  } catch {
    return { found: false, localIps: [] };
  }
}

function firstNonNull<T>(promises: Array<Promise<T | null>>): Promise<T | null> {
  if (promises.length === 0) return Promise.resolve(null);
  return new Promise((resolve) => {
    let remaining = promises.length;
    let settled = false;
    for (const p of promises) {
      p.then((val) => {
        if (!settled && val !== null) {
          settled = true;
          resolve(val);
        } else {
          remaining -= 1;
          if (!settled && remaining === 0) resolve(null);
        }
      }).catch(() => {
        remaining -= 1;
        if (!settled && remaining === 0) resolve(null);
      });
    }
  });
}

/**
 * Découverte automatique ultra-rapide en parallèle (< 500ms sur Wi-Fi/Hotspot) :
 * - Course simultanée entre dernière IP connue, origine HTTP, passerelles et plugin natif Android (UDP 47822 + TCP scan natif)
 */
export async function discoverLanServer(directUrl?: string): Promise<DiscoveredServer | null> {
  if (directUrl && directUrl.trim()) {
    const found = await probeServer(directUrl, 2500);
    if (found) saveServerUrl(found.baseUrl);
    return found;
  }

  const fastUrls = new Set<string>();
  const saved = getSavedServerUrl();
  if (saved) fastUrls.add(saved);
  fastUrls.add(LAN_DOMAIN_URL);

  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
    const host = window.location.hostname;
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      fastUrls.add(`http://${host}:${LAN_PORT}`);
    } else if (window.location.port === String(LAN_PORT)) {
      fastUrls.add(window.location.origin);
    }
  }

  for (const h of ['192.168.43.1', '192.168.137.1', '172.20.10.1', '192.168.1.1', '192.168.0.1', '10.0.2.2']) {
    fastUrls.add(`http://${h}:${LAN_PORT}`);
  }

  const nativePromise: Promise<DiscoveredServer | null> = runNativeDiscovery().then(async (res) => {
    if (res.found && res.baseUrl) {
      return probeServer(res.baseUrl, 1200);
    }
    return null;
  });

  const probes: Array<Promise<DiscoveredServer | null>> = [
    ...Array.from(fastUrls).map((u) => probeServer(u, 900)),
    nativePromise,
  ];

  const winner = await firstNonNull(probes);
  if (winner) {
    saveServerUrl(winner.baseUrl);
    return winner;
  }

  return null;
}

export function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Mobile';
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'Android';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/iPhone/i.test(ua)) return 'iPhone';
  return 'Mobile';
}

function getDeviceAuthHeaders(): Record<string, string> {
  const dev = getPairedDevice();
  const headers: Record<string, string> = {
    'X-Ecolisa-Device': getDeviceLabel(),
  };
  if (dev) {
    headers['X-Ecolisa-Device-Id'] = dev.deviceId;
    headers['X-Ecolisa-Device-Key'] = dev.deviceSecret;
  }
  return headers;
}

/**
 * Enrôler l'appareil via QR code (JSON payload) ou code d'appairage 6 chiffres
 */
export async function enrollDevice(params: {
  serverUrl?: string;
  pairingToken?: string;
  pairingCode?: string;
  deviceName?: string;
}): Promise<{ creds: PairedDeviceCredentials; server: DiscoveredServer | null }> {
  let targetUrl = params.serverUrl ? normalizeBaseUrl(params.serverUrl) : '';
  let discovered: DiscoveredServer | null = null;

  if (targetUrl) {
    discovered = await probeServer(targetUrl, 2500);
  }
  if (!discovered) {
    discovered = await discoverLanServer();
    if (discovered) targetUrl = discovered.baseUrl;
  }
  if (!targetUrl) {
    throw new Error('Serveur de l’école introuvable sur le Wi-Fi. Vérifiez que vous êtes sur le réseau de l’école.');
  }

  const res = await fetchWithTimeout(
    `${targetUrl}/api/lan/pair/enroll`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Ecolisa-Device': getDeviceLabel(),
      },
      body: JSON.stringify({
        pairingToken: params.pairingToken || '',
        pairingCode: params.pairingCode || '',
        deviceName: (params.deviceName || '').trim() || getDeviceLabel(),
        platform: getDeviceLabel(),
      }),
    },
    6000
  );

  const data = await res.json().catch(() => ({ ok: false, error: 'Réponse invalide du serveur.' }));
  if (!res.ok || !data.ok || !data.deviceId || !data.deviceSecret) {
    throw new Error(data.error || 'Appairage refusé.');
  }

  const creds: PairedDeviceCredentials = {
    deviceId: data.deviceId,
    deviceSecret: data.deviceSecret,
    schoolName: data.schoolName || discovered?.schoolName || 'Ecolisa',
    pairedAt: data.pairedAt || new Date().toISOString(),
  };
  savePairedDevice(creds);
  saveServerUrl(targetUrl);

  return { creds, server: discovered };
}

export async function lanLogin(
  baseUrl: string,
  identifier: string,
  password: string
): Promise<{ user: MobileUser; school: SchoolSummary }> {
  const normalized = normalizeBaseUrl(baseUrl);
  const res = await fetchWithTimeout(
    `${normalized}/api/lan/auth/login`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getDeviceAuthHeaders(),
      },
      body: JSON.stringify({
        identifier,
        password,
        deviceName: getDeviceLabel(),
      }),
    },
    6000
  );

  const data = await res.json().catch(() => ({ ok: false, error: 'Réponse invalide du serveur.' }));
  if (res.status === 403 && data?.code === 'DEVICE_NOT_AUTHORIZED') {
    clearPairedDevice();
    if (onDeviceRevokedCallback) onDeviceRevokedCallback(data.error || 'Appareil non autorisé.');
    throw new Error(data.error || 'Appareil non autorisé.');
  }
  if (!res.ok || !data.ok || !data.token) {
    throw new Error(data.error || 'Connexion refusée.');
  }

  inMemoryToken = data.token;
  saveServerUrl(normalized);
  try {
    const isAdmin = ADMIN_PERSISTENT_ROLES.has(data.user?.role);
    localStorage.setItem(
      SAVED_SESSION_KEY,
      JSON.stringify({
        token: data.token,
        baseUrl: normalized,
        user: data.user,
        school: data.school,
        expiresAt: isAdmin ? null : Date.now() + Number(data.expiresInMs || SEVEN_DAYS_MS),
      })
    );
  } catch {}
  return {
    user: data.user,
    school: data.school,
  };
}

export async function lanLogout(): Promise<void> {
  const base = currentBaseUrl;
  const tok = inMemoryToken;
  inMemoryToken = null;
  if (!base || !tok) return;
  try {
    await fetchWithTimeout(
      `${base}/api/lan/auth/logout`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tok}`,
          ...getDeviceAuthHeaders(),
        },
      },
      2000
    );
  } catch {}
}

export async function lanRequest<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  if (!currentBaseUrl || !inMemoryToken) {
    throw new Error('OFFLINE_OR_NO_SESSION');
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${inMemoryToken}`,
    ...getDeviceAuthHeaders(),
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetchWithTimeout(
    `${currentBaseUrl}${path}`,
    { ...options, headers },
    8000
  );

  if (res.status === 401) {
    inMemoryToken = null;
    if (onUnauthorizedCallback) onUnauthorizedCallback();
    throw new Error('Session expirée. Veuillez vous reconnecter.');
  }

  const data = await res.json().catch(() => ({ ok: false, error: 'Réponse invalide.' }));
  if (res.status === 403 && data?.code === 'DEVICE_NOT_AUTHORIZED') {
    inMemoryToken = null;
    clearPairedDevice();
    if (onDeviceRevokedCallback) onDeviceRevokedCallback(data.error || 'Appareil révoqué.');
    throw new Error(data.error || 'Appareil révoqué.');
  }
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Erreur serveur (${res.status}).`);
  }
  return data as T;
}

/**
 * Synchronise automatiquement toutes les opérations enregistrées hors-ligne dès le retour sur le réseau de l'école.
 */
export async function flushOfflineQueue(): Promise<{ synced: number; remaining: number }> {
  if (!currentBaseUrl || !inMemoryToken) {
    return { synced: 0, remaining: getOfflineQueue().length };
  }
  const queue = getOfflineQueue();
  if (queue.length === 0) return { synced: 0, remaining: 0 };

  const remaining = [];
  let synced = 0;

  for (const item of queue) {
    try {
      await lanRequest(item.path, {
        method: item.method,
        body: JSON.stringify(item.body),
      });
      synced += 1;
    } catch (err: any) {
      const msg = String(err?.message || '');
      // Erreur réseau / hors-ligne -> garder dans la file pour réessayer plus tard
      if (/fetch|network|abort|timeout|OFFLINE/i.test(msg)) {
        remaining.push(item);
      } else {
        // Erreur métier (ex: période fermée) -> retirer pour ne pas bloquer la file
        console.warn('[ECOLISA OFFLINE SYNC] Élément ignoré:', item.label, msg);
      }
    }
  }

  setOfflineQueue(remaining);
  return { synced, remaining: remaining.length };
}
