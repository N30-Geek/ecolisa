// ═══════════════════════════════════════════════════════════════════════════════
// ECOLISA MOBILE LAN CLIENT
// - Découverte automatique du PC Administrateur sur Wi-Fi local ou Hotspot Android
// - Jeton conservé UNIQUEMENT en mémoire vive (RAM) -> authentification obligatoire
//   à chaque lancement, reconnexion réseau ou reprise après inactivité
// ═══════════════════════════════════════════════════════════════════════════════

export const LAN_PORT = 47821;
export const LAN_DOMAIN = 'ecolisa.local';
export const LAN_DOMAIN_URL = `http://${LAN_DOMAIN}:${LAN_PORT}`;
const SAVED_SERVER_KEY = 'ecolisa_mobile_last_server_url';

export interface DiscoveredServer {
  baseUrl: string;
  domain: string;
  domainUrl: string;
  mdnsActive?: boolean;
  schoolName: string;
  hostname: string;
  activeSchoolYear: { id: string; nom: string } | null;
  devise: string;
  accentColor?: string;
  ips: string[];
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

// Sécurité : Jeton conservé uniquement en RAM (jamais dans localStorage)
let inMemoryToken: string | null = null;
let currentBaseUrl: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setOnUnauthorized(cb: (() => void) | null) {
  onUnauthorizedCallback = cb;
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

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 2500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function probeServer(baseUrl: string, timeoutMs = 1800): Promise<DiscoveredServer | null> {
  const normalized = normalizeBaseUrl(baseUrl);
  if (!normalized) return null;
  try {
    const res = await fetchWithTimeout(`${normalized}/api/lan/discover`, { method: 'GET' }, timeoutMs);
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.ok && data.app === 'ECOLISA') {
      return {
        baseUrl: normalized,
        domain: data.domain || LAN_DOMAIN,
        domainUrl: data.domainUrl || LAN_DOMAIN_URL,
        mdnsActive: Boolean(data.mdnsActive),
        schoolName: data.schoolName || 'Ecolisa',
        hostname: data.hostname || 'PC Admin',
        activeSchoolYear: data.activeSchoolYear || null,
        devise: data.devise || 'USD',
        accentColor: data.accentColor || '#4f46e5',
        ips: Array.isArray(data.ips) ? data.ips : [],
        port: Number(data.port || LAN_PORT),
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Découverte automatique du PC central Ecolisa sur le réseau local (Wi-Fi ou Hotspot Android).
 * Teste d'abord : l'origine courante (si ouvert depuis le navigateur), la dernière IP connue,
 * puis les passerelles fréquentes Android Hotspot / Windows Hotspot / Wi-Fi local.
 */
export async function discoverLanServer(manualInput?: string): Promise<DiscoveredServer | null> {
  if (manualInput && manualInput.trim()) {
    const found = await probeServer(manualInput, 3500);
    if (found) {
      saveServerUrl(found.baseUrl);
    }
    return found;
  }

  const candidates = new Set<string>();

  // 0. Priorité absolue : nom de domaine local fixe DNS/mDNS (ecolisa.local)
  candidates.add(LAN_DOMAIN_URL);

  // 1. Si l'app est servie directement par le PC LAN dans un navigateur mobile
  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
    const host = window.location.hostname;
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      candidates.add(`http://${host}:${LAN_PORT}`);
    } else if (window.location.port === String(LAN_PORT)) {
      candidates.add(window.location.origin);
    }
  }

  // 2. Dernier serveur connu
  const saved = getSavedServerUrl();
  if (saved) candidates.add(saved);

  // 3. Localhost (utile pour tests émulateur / dev)
  candidates.add(`http://127.0.0.1:${LAN_PORT}`);
  // Emulateur Android Studio -> hôte PC
  candidates.add(`http://10.0.2.2:${LAN_PORT}`);

  // 4. Plages fréquentes Point d'accès Android (192.168.43.x), Windows Hotspot (192.168.137.x), iOS (172.20.10.x)
  const commonHosts = [
    '192.168.43.1',
    '192.168.137.1',
    '172.20.10.1',
    '192.168.1.1',
    '192.168.0.1',
  ];
  for (const h of commonHosts) {
    candidates.add(`http://${h}:${LAN_PORT}`);
  }

  // Tester les candidats prioritaires en parallèle
  const results = await Promise.all(
    Array.from(candidates).map((url) => probeServer(url, 1800))
  );
  const directHit = results.find((r) => r !== null);
  if (directHit) {
    saveServerUrl(directHit.baseUrl);
    return directHit;
  }

  // 5. Si le dernier serveur connu avait un sous-réseau (ex: 192.168.43.x), scanner rapidement .2..30 et .100..130
  if (saved) {
    try {
      const host = new URL(saved).hostname;
      const parts = host.split('.');
      if (parts.length === 4) {
        const prefix = `${parts[0]}.${parts[1]}.${parts[2]}`;
        const scanIps: string[] = [];
        for (let i = 2; i <= 25; i++) scanIps.push(`http://${prefix}.${i}:${LAN_PORT}`);
        for (let i = 100; i <= 125; i++) scanIps.push(`http://${prefix}.${i}:${LAN_PORT}`);
        const scanResults = await Promise.all(scanIps.map((u) => probeServer(u, 1100)));
        const hit = scanResults.find((r) => r !== null);
        if (hit) {
          saveServerUrl(hit.baseUrl);
          return hit;
        }
      }
    } catch {}
  }

  return null;
}

function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Mobile';
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'Android';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/iPhone/i.test(ua)) return 'iPhone';
  return 'Tablette / Mobile';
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
        'X-Ecolisa-Device': getDeviceLabel(),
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
  if (!res.ok || !data.ok || !data.token) {
    throw new Error(data.error || 'Connexion refusée.');
  }

  inMemoryToken = data.token;
  saveServerUrl(normalized);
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
        headers: { Authorization: `Bearer ${tok}` },
      },
      2500
    );
  } catch {}
}

export async function lanRequest<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  if (!currentBaseUrl || !inMemoryToken) {
    if (onUnauthorizedCallback) onUnauthorizedCallback();
    throw new Error('Authentification requise.');
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${inMemoryToken}`,
    'X-Ecolisa-Device': getDeviceLabel(),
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
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Erreur serveur (${res.status}).`);
  }
  return data as T;
}
