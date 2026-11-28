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

async function runNativeUdpDiscovery(): Promise<{ found: boolean; baseUrl?: string; localIps: string[] }> {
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

async function scanSubnetPrefix(prefix: string, timeoutMs = 450): Promise<DiscoveredServer | null> {
  // Scanner le sous-réseau /24 par lots parallèles de 32 IP (rapide et fluide sur mobile)
  const ips: string[] = [];
  for (let i = 1; i <= 254; i++) {
    ips.push(`http://${prefix}.${i}:${LAN_PORT}`);
  }
  const batchSize = 32;
  for (let start = 0; start < ips.length; start += batchSize) {
    const batch = ips.slice(start, start + batchSize);
    const results = await Promise.all(batch.map((u) => probeServer(u, timeoutMs)));
    const hit = results.find((r) => r !== null);
    if (hit) return hit;
  }
  return null;
}

/**
 * Découverte automatique 3 niveaux du PC central Ecolisa (ecolisa.local) :
 * 1. Découverte UDP native Android (port 47822 -> < 100ms sur n'importe quel Wi-Fi ou Hotspot)
 * 2. Résolution directe mDNS (ecolisa.local:47821), dernière IP connue et passerelles courantes
 * 3. Scan rapide du sous-réseau exact du téléphone (ex: 10.27.50.x / 192.168.43.x / 192.168.1.x)
 */
export async function discoverLanServer(manualInput?: string): Promise<DiscoveredServer | null> {
  if (manualInput && manualInput.trim()) {
    const found = await probeServer(manualInput, 3500);
    if (found) {
      saveServerUrl(found.baseUrl);
    }
    return found;
  }

  // Niveau 1 : Découverte UDP native Capacitor Android (< 100ms)
  const nativeRes = await runNativeUdpDiscovery();
  if (nativeRes.found && nativeRes.baseUrl) {
    const verified = await probeServer(nativeRes.baseUrl, 2200);
    if (verified) {
      saveServerUrl(verified.baseUrl);
      return verified;
    }
  }

  // Niveau 2 : mDNS ecolisa.local + origine HTTP + dernière IP + passerelles Hotspot/Wi-Fi
  const candidates = new Set<string>();
  candidates.add(LAN_DOMAIN_URL);

  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
    const host = window.location.hostname;
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      candidates.add(`http://${host}:${LAN_PORT}`);
    } else if (window.location.port === String(LAN_PORT)) {
      candidates.add(window.location.origin);
    }
  }

  const saved = getSavedServerUrl();
  if (saved) candidates.add(saved);

  candidates.add(`http://127.0.0.1:${LAN_PORT}`);
  candidates.add(`http://10.0.2.2:${LAN_PORT}`);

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

  const results = await Promise.all(
    Array.from(candidates).map((url) => probeServer(url, 1500))
  );
  const directHit = results.find((r) => r !== null);
  if (directHit) {
    saveServerUrl(directHit.baseUrl);
    return directHit;
  }

  // Niveau 3 : Scan du sous-réseau exact du téléphone (détecté par Android) ou du dernier serveur connu
  const prefixesToScan = new Set<string>();
  for (const ip of nativeRes.localIps) {
    const parts = ip.split('.');
    if (parts.length === 4) prefixesToScan.add(`${parts[0]}.${parts[1]}.${parts[2]}`);
  }
  if (saved) {
    try {
      const host = new URL(saved).hostname;
      const parts = host.split('.');
      if (parts.length === 4) prefixesToScan.add(`${parts[0]}.${parts[1]}.${parts[2]}`);
    } catch {}
  }

  for (const prefix of prefixesToScan) {
    const hit = await scanSubnetPrefix(prefix, 450);
    if (hit) {
      saveServerUrl(hit.baseUrl);
      return hit;
    }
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
