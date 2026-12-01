// ═══════════════════════════════════════════════════════════════════════════════
// ECOLISA LAN SERVER — Serveur Réseau Local Sécurisé pour Ecolisa Mobile (APK)
// Port par défaut : 47821 (écoute 0.0.0.0 — Wi-Fi local ou Point d'accès Android)
// Zero dépendance externe : Node http + crypto + os + fs + path uniquement
// ═══════════════════════════════════════════════════════════════════════════════
'use strict';

const http = require('http');
const dgram = require('dgram');
const crypto = require('crypto');
const os = require('os');
const fs = require('fs');
const path = require('path');

const DEFAULT_LAN_PORT = 47821;
const DISCOVERY_UDP_PORT = 47822;
const MDNS_ADDR = '224.0.0.251';
const MDNS_PORT = 5353;
const DEFAULT_DOMAIN = 'ecolisa.local';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_TTL_MS = SEVEN_DAYS_MS; // Session mobile durable 7 jours (persistante pour Direction/Admin)
const DEVICE_AUTH_TTL_MS = SEVEN_DAYS_MS; // Autorisation hebdomadaire des appareils non-admin
const MAX_BODY_BYTES = 1024 * 1024; // 1 Mo max par requête
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const RATE_LIMIT_MAX_FAILS = 5;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

const PROMOTER_ROLES = new Set([
  'PROMOTEUR_ADMIN',
  'PREFET_DIRECTEUR',
  'DIRECTEUR_ECOLE',
  'DIRECTEUR_ETUDES',
  'DIRECTEUR_DISCIPLINE',
]);

const TEACHER_ROLES = new Set([
  'ENSEIGNANT',
  'TITULAIRE',
  'PROMOTEUR_ADMIN',
  'PREFET_DIRECTEUR',
  'DIRECTEUR_ECOLE',
  'DIRECTEUR_ETUDES',
]);

const FINANCE_ROLES = new Set([
  'COMPTABLE',
  'INTENDANT',
  'SECRETAIRE',
  'PROMOTEUR_ADMIN',
  'PREFET_DIRECTEUR',
  'DIRECTEUR_ECOLE',
]);

function safeJsonParse(str, fallback = {}) {
  if (!str) return fallback;
  if (typeof str === 'object') return str;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function slugifyDomain(name) {
  const base = String(name || 'ecolisa')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  return base ? `${base}.local` : DEFAULT_DOMAIN;
}

// ─────────────────────────────────────────────────────────────────────────────
//  RÉPONDEUR mDNS LOCAL (RFC 6762 — UDP 224.0.0.251:5353, zéro dépendance)
//  Associe dynamiquement ecolisa.local (+ <ecole>.local) à l'IP Wi-Fi active
// ─────────────────────────────────────────────────────────────────────────────
function encodeDnsName(name) {
  const parts = name.replace(/\.$/, '').split('.').filter(Boolean);
  const bufs = [];
  for (const p of parts) {
    const b = Buffer.from(p, 'utf8');
    bufs.push(Buffer.from([b.length]), b);
  }
  bufs.push(Buffer.from([0]));
  return Buffer.concat(bufs);
}

function parseDnsQuestionName(msg, offset) {
  const labels = [];
  let pos = offset;
  let safety = 0;
  while (pos < msg.length && safety < 64) {
    safety++;
    const len = msg[pos];
    if (len === 0) {
      pos += 1;
      break;
    }
    if ((len & 0xc0) === 0xc0) {
      pos += 2;
      break;
    }
    pos += 1;
    labels.push(msg.slice(pos, pos + len).toString('utf8'));
    pos += len;
  }
  return { name: labels.join('.').toLowerCase(), nextOffset: pos };
}

function buildMdnsAResponse(domainName, ipv4) {
  const ipBytes = ipv4.split('.').map((n) => Number(n) & 0xff);
  if (ipBytes.length !== 4) return null;
  const header = Buffer.alloc(12);
  header.writeUInt16BE(0, 0);      // ID = 0 for mDNS
  header.writeUInt16BE(0x8400, 2); // Standard response, authoritative
  header.writeUInt16BE(0, 4);      // QDCOUNT = 0
  header.writeUInt16BE(1, 6);      // ANCOUNT = 1
  header.writeUInt16BE(0, 8);
  header.writeUInt16BE(0, 10);

  const nameBuf = encodeDnsName(domainName);
  const tail = Buffer.alloc(14);
  tail.writeUInt16BE(1, 0);       // TYPE = A
  tail.writeUInt16BE(0x8001, 2);  // CLASS = IN + cache flush
  tail.writeUInt32BE(60, 4);      // TTL = 60s (se met à jour vite si changement de Wi-Fi)
  tail.writeUInt16BE(4, 8);       // RDLENGTH = 4
  tail[10] = ipBytes[0];
  tail[11] = ipBytes[1];
  tail[12] = ipBytes[2];
  tail[13] = ipBytes[3];

  return Buffer.concat([header, nameBuf, tail]);
}

function startMdnsResponder(getDomains, getAllIps) {
  let socket = null;
  let announceTimer = null;
  let active = false;
  let joinedIps = new Set();
  let lastIpSignature = '';

  const getPrimaryIp = () => {
    const list = getAllIps();
    return list[0]?.address || '127.0.0.1';
  };

  const syncMemberships = () => {
    if (!socket || !active) return;
    const list = getAllIps();
    const currentSet = new Set(list.map((x) => x.address));
    const sig = Array.from(currentSet).sort().join(',');
    for (const ip of currentSet) {
      if (!joinedIps.has(ip)) {
        try {
          socket.addMembership(MDNS_ADDR, ip);
          joinedIps.add(ip);
        } catch {}
      }
    }
    if (sig !== lastIpSignature) {
      lastIpSignature = sig;
      console.log(`[ECOLISA mDNS] Interfaces Wi-Fi/LAN mises à jour : ${sig || 'aucune'} -> ${getDomains().join(', ')}`);
      announce();
    }
  };

  const announce = () => {
    if (!socket || !active) return;
    const ips = getAllIps();
    if (!ips.length) return;
    const domains = getDomains();
    for (const ipObj of ips) {
      for (const d of domains) {
        const pkt = buildMdnsAResponse(d, ipObj.address);
        if (pkt) {
          try {
            socket.setMulticastInterface(ipObj.address);
          } catch {}
          try {
            socket.send(pkt, 0, pkt.length, MDNS_PORT, MDNS_ADDR);
          } catch {}
        }
      }
    }
  };

  try {
    socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    socket.on('error', (err) => {
      console.warn('[ECOLISA mDNS] Avertissement socket UDP:', err.message);
      active = false;
    });

    socket.on('message', (msg, rinfo) => {
      if (msg.length < 12) return;
      const flags = msg.readUInt16BE(2);
      if ((flags & 0x8000) !== 0) return;
      const qdCount = msg.readUInt16BE(4);
      if (qdCount === 0) return;

      const ips = getAllIps();
      if (!ips.length) return;
      // Choisir l'IP sur le même sous-réseau /24 que le téléphone qui interroge !
      const remotePrefix = String(rinfo?.address || '').split('.').slice(0, 3).join('.');
      const matchedIp = ips.find((x) => x.address.startsWith(`${remotePrefix}.`))?.address || ips[0].address;

      const allowed = new Set(getDomains().map((d) => d.toLowerCase()));
      let offset = 12;
      for (let i = 0; i < qdCount && offset < msg.length; i++) {
        const { name, nextOffset } = parseDnsQuestionName(msg, offset);
        offset = nextOffset + 4;
        if (allowed.has(name)) {
          const pkt = buildMdnsAResponse(name, matchedIp);
          if (pkt) {
            try {
              socket.send(pkt, 0, pkt.length, MDNS_PORT, MDNS_ADDR);
            } catch {}
            // Réponse unicast directe au demandeur (plus fiable sur certains routeurs/hotspots)
            if (rinfo && rinfo.address && rinfo.port) {
              try {
                socket.send(pkt, 0, pkt.length, rinfo.port, rinfo.address);
              } catch {}
            }
          }
        }
      }
    });

    socket.bind(MDNS_PORT, () => {
      try {
        try { socket.addMembership(MDNS_ADDR); } catch {}
        socket.setMulticastTTL(255);
        socket.setMulticastLoopback(true);
        active = true;
        syncMemberships();
        announce();
        announceTimer = setInterval(() => {
          syncMemberships();
          announce();
        }, 5000);
        if (announceTimer.unref) announceTimer.unref();
        console.log(`[ECOLISA mDNS] Domaine local actif : ${getDomains().join(', ')} -> ${getPrimaryIp()}`);
      } catch (err) {
        console.warn('[ECOLISA mDNS] Impossible de rejoindre le groupe multicast:', err.message);
      }
    });
  } catch (err) {
    console.warn('[ECOLISA mDNS] Initialisation impossible:', err.message);
  }

  return {
    isActive: () => active,
    announceNow: announce,
    stop: () => {
      if (announceTimer) clearInterval(announceTimer);
      try {
        if (socket) socket.close();
      } catch {}
      active = false;
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
//  RÉPONDEUR UDP DÉCOUVERTE INSTANTANÉE (PORT 47822) — MOBILE APK + POSTES DESKTOP
//  1. Répond < 20ms à "ECOLISA_DISCOVER" (APK Android)
//  2. Diffuse & découvre automatiquement les autres PC Ecolisa Desktop sur le LAN
// ─────────────────────────────────────────────────────────────────────────────
function startUdpDiscoveryResponder({ getAllIps, getSchoolName, getSchoolCode, port = DEFAULT_LAN_PORT, nodeId, onPeersChange }) {
  let udpSock = null;
  let active = false;
  let peerTimer = null;
  const peers = new Map(); // nodeId -> { nodeId, hostname, ip, port, schoolName, schoolCode, lastSeen }

  const broadcastPeerHello = () => {
    if (!udpSock || !active) return;
    const ips = getAllIps();
    if (!ips.length) return;
    const msg = Buffer.from(
      JSON.stringify({
        app: 'ECOLISA_PEER_HELLO',
        nodeId,
        hostname: os.hostname(),
        schoolName: getSchoolName(),
        schoolCode: getSchoolCode ? getSchoolCode() : '',
        port,
        ip: ips[0].address,
      }),
      'utf8'
    );
    const targets = new Set(['255.255.255.255']);
    for (const ipObj of ips) {
      const parts = ipObj.address.split('.');
      if (parts.length === 4) targets.add(`${parts[0]}.${parts[1]}.${parts[2]}.255`);
    }
    for (const t of targets) {
      try {
        udpSock.send(msg, 0, msg.length, DISCOVERY_UDP_PORT, t);
      } catch {}
    }
    // Nettoyer les postes inactifs (> 45s)
    const now = Date.now();
    let changed = false;
    for (const [id, p] of peers.entries()) {
      if (now - p.lastSeen > 45000) {
        peers.delete(id);
        changed = true;
      }
    }
    if (changed && typeof onPeersChange === 'function') onPeersChange();
  };

  try {
    udpSock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    udpSock.on('error', (err) => {
      console.warn('[ECOLISA UDP Discovery] Erreur:', err.message);
      active = false;
    });

    udpSock.on('message', (msg, rinfo) => {
      const text = msg.toString('utf8').trim();
      const ips = getAllIps();
      if (!ips.length) return;

      // 1. Découverte Mobile APK
      if (text.startsWith('ECOLISA_DISCOVER')) {
        const remotePrefix = String(rinfo?.address || '').split('.').slice(0, 3).join('.');
        const matchedIp = ips.find((x) => x.address.startsWith(`${remotePrefix}.`))?.address || ips[0].address;
        const payload = JSON.stringify({
          app: 'ECOLISA',
          domain: DEFAULT_DOMAIN,
          ip: matchedIp,
          port,
          baseUrl: `http://${matchedIp}:${port}`,
          schoolName: getSchoolName(),
          hostname: os.hostname(),
        });
        const buf = Buffer.from(payload, 'utf8');
        try {
          udpSock.send(buf, 0, buf.length, rinfo.port, rinfo.address);
        } catch {}
        return;
      }

      // 2. Découverte Peer-to-Peer entre postes Ecolisa Desktop
      if (text.startsWith('{') && text.includes('ECOLISA_PEER_HELLO')) {
        const parsed = safeJsonParse(text, null);
        if (!parsed || parsed.app !== 'ECOLISA_PEER_HELLO' || !parsed.nodeId || parsed.nodeId === nodeId) return;
        const remoteIp = String(rinfo?.address || parsed.ip || '').replace(/^::ffff:/, '');
        if (!remoteIp || ips.some((x) => x.address === remoteIp)) return;
        const isNew = !peers.has(parsed.nodeId);
        peers.set(parsed.nodeId, {
          nodeId: parsed.nodeId,
          hostname: String(parsed.hostname || 'Poste Ecolisa'),
          ip: remoteIp,
          port: Number(parsed.port || DEFAULT_LAN_PORT),
          schoolName: String(parsed.schoolName || 'Ecolisa'),
          schoolCode: String(parsed.schoolCode || ''),
          lastSeen: Date.now(),
        });
        if (isNew && typeof onPeersChange === 'function') {
          onPeersChange({ joined: parsed.hostname || remoteIp, ip: remoteIp });
        }
      }
    });

    udpSock.bind(DISCOVERY_UDP_PORT, '0.0.0.0', () => {
      try {
        udpSock.setBroadcast(true);
      } catch {}
      active = true;
      console.log(`[ECOLISA UDP Discovery] Écoute permanente active sur UDP :${DISCOVERY_UDP_PORT} (Mobile + Postes Desktop)`);
      setTimeout(broadcastPeerHello, 1500);
      peerTimer = setInterval(broadcastPeerHello, 12000);
      if (peerTimer.unref) peerTimer.unref();
    });
  } catch (err) {
    console.warn('[ECOLISA UDP Discovery] Impossible de démarrer:', err.message);
  }

  return {
    isActive: () => active,
    getPeers: () =>
      Array.from(peers.values()).map((p) => ({
        ...p,
        lastSeenIso: new Date(p.lastSeen).toISOString(),
        online: Date.now() - p.lastSeen < 45000,
      })),
    broadcastNow: broadcastPeerHello,
    stop: () => {
      if (peerTimer) clearInterval(peerTimer);
      try { if (udpSock) udpSock.close(); } catch {}
      active = false;
    },
  };
}

function getLocalIPv4Addresses() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push({
          address: iface.address,
          interface: name,
          isHotspot:
            iface.address.startsWith('192.168.43.') ||
            iface.address.startsWith('192.168.137.') ||
            iface.address.startsWith('172.20.10.'),
        });
      }
    }
  }
  // Prioriser Wi-Fi / Hotspot LAN classique (192.168.* puis 10.* puis 172.*)
  ips.sort((a, b) => {
    const score = (ip) => {
      if (ip.isHotspot) return 0;
      if (ip.address.startsWith('192.168.')) return 1;
      if (ip.address.startsWith('10.')) return 2;
      return 3;
    };
    return score(a) - score(b);
  });
  return ips;
}

function getClientIp(req) {
  const raw = req.socket?.remoteAddress || 'unknown';
  return raw.replace(/^::ffff:/, '');
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Ecolisa-Device, X-Ecolisa-Device-Id, X-Ecolisa-Device-Key');
  res.setHeader('Access-Control-Max-Age', '600');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cache-Control', 'no-store');
}

function sendJson(req, res, statusCode, payload) {
  setCorsHeaders(req, res);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function writeAudit(db, { userId, userNom, userRole, action, module, entite, entiteId, details, ip }) {
  if (!db) return;
  try {
    const id = `aud_lan_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    db.prepare(`
      INSERT INTO audit_log (id, user_id, user_nom, user_role, action, module, entite, entite_id, details_json, ip_info, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now','localtime'))
    `).run(
      id,
      userId || null,
      userNom || 'Mobile LAN',
      userRole || null,
      action,
      module || 'MOBILE_LAN',
      entite || null,
      entiteId || null,
      JSON.stringify(details || {}),
      ip || null
    );
  } catch (err) {
    console.warn('[ECOLISA LAN] Audit write error:', err.message);
  }
}

function readAppConfigJson(db, key, fallback = null) {
  if (!db) return fallback;
  try {
    const row = db.prepare('SELECT value FROM app_config WHERE key = ?').get(key);
    return row ? safeJsonParse(row.value, fallback) : fallback;
  } catch {
    return fallback;
  }
}

function startLanServer({ getDb, verifyPassword, port = DEFAULT_LAN_PORT, mobileDistDir = null, onDataChange = null }) {
  const emitSync = (entity, action, meta = {}) => {
    if (typeof onDataChange === 'function') {
      try {
        onDataChange({ entity, action, timestamp: Date.now(), ...meta });
      } catch {}
    }
  };
  // Secret éphémère régénéré à chaque démarrage du PC : impose une ré-authentification propre
  const hmacSecret = crypto.randomBytes(32);

  // Sessions actives en mémoire : tokenHash -> { user, createdAt, lastSeen, ip, deviceName }
  const activeSessions = new Map();

  // Rate limiting anti brute-force par IP : ip -> { count, resetAt }
  const failedAttempts = new Map();

  // Jetons d'appairage QR temporaires (5 min) pour enrôler un nouvel appareil mobile
  const PAIRING_TTL_MS = 5 * 60 * 1000;
  let activePairing = null; // { token, code, createdAt, expiresAt }

  function hashSecret(str) {
    return crypto.createHash('sha256').update(String(str || '')).digest('hex');
  }

  function readPairedDevices(db) {
    const list = readAppConfigJson(db, 'lan_paired_devices', []);
    return Array.isArray(list) ? list : [];
  }

  function writePairedDevices(db, list) {
    if (!db) return;
    db.prepare(`
      INSERT INTO app_config (key, value) VALUES ('lan_paired_devices', ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(JSON.stringify(list));
  }

  function createPairingToken() {
    const token = crypto.randomBytes(18).toString('hex');
    const codeNum = String(crypto.randomInt(100000, 999999));
    const code = `${codeNum.slice(0, 3)}-${codeNum.slice(3)}`;
    const now = Date.now();
    activePairing = {
      token,
      code,
      createdAt: new Date(now).toISOString(),
      expiresAt: now + PAIRING_TTL_MS,
    };
    emitSync('lan', 'pairing_created', { code, expiresAt: activePairing.expiresAt });
    return getPairingSnapshot();
  }

  function getPairingSnapshot() {
    if (!activePairing || Date.now() > activePairing.expiresAt) {
      activePairing = null;
      return null;
    }
    const db = getDb ? getDb() : null;
    const summary = getSchoolSummary(db);
    const ips = getLocalIPv4Addresses();
    const primaryIp = ips[0]?.address || '127.0.0.1';
    const primaryUrl = `http://${primaryIp}:${port}`;
    const codeClean = activePairing.code.replace(/-/g, '');
    return {
      token: activePairing.token,
      code: activePairing.code,
      expiresAt: new Date(activePairing.expiresAt).toISOString(),
      // Format ultra-compact (~52 caractères) -> QR Version 3 très lisible par toute caméra mobile
      qrPayload: `ECP|${primaryUrl}|${codeClean}|${activePairing.token.slice(0, 12)}`,
    };
  }

  function verifyPairedDevice(db, req, touchUserName = null) {
    const deviceId = String(req.headers['x-ecolisa-device-id'] || '').trim();
    const deviceKey = String(req.headers['x-ecolisa-device-key'] || '').trim();
    if (!deviceId || !deviceKey) {
      return { ok: false, reason: 'MISSING_DEVICE_AUTH' };
    }
    const devices = readPairedDevices(db);
    const idx = devices.findIndex((d) => d && d.deviceId === deviceId);
    if (idx === -1) {
      return { ok: false, reason: 'UNKNOWN_DEVICE' };
    }
    const dev = devices[idx];
    if (dev.status !== 'ACTIVE') {
      return { ok: false, reason: 'REVOKED_DEVICE' };
    }
    // Autorisation hebdomadaire (7 jours) sauf appareil réservé à l'Administration (persistant)
    if (!dev.isAdminDevice && dev.authorizedUntil) {
      const exp = new Date(dev.authorizedUntil).getTime();
      if (!Number.isNaN(exp) && Date.now() > exp) {
        return { ok: false, reason: 'EXPIRED_DEVICE' };
      }
    }
    const expectedHash = String(dev.secretHash || '');
    const actualHash = hashSecret(deviceKey);
    const a = Buffer.from(actualHash, 'utf8');
    const b = Buffer.from(expectedHash, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { ok: false, reason: 'INVALID_DEVICE_KEY' };
    }
    // Mettre à jour discrètement la dernière activité (+ marquer persistant si Administration)
    const nowIso = new Date().toISOString();
    const markAdmin = Boolean(touchUserName && typeof touchUserName === 'object' && touchUserName.isAdmin === true);
    const displayName =
      touchUserName && typeof touchUserName === 'object'
        ? String(touchUserName.nom || '')
        : String(touchUserName || '');
    const changed =
      !dev.lastSeen ||
      Date.now() - new Date(dev.lastSeen).getTime() > 60 * 1000 ||
      (displayName && dev.lastUser !== displayName) ||
      (markAdmin && !dev.isAdminDevice);
    if (changed) {
      devices[idx] = {
        ...dev,
        lastSeen: nowIso,
        lastIp: getClientIp(req),
        lastUser: displayName || dev.lastUser || '',
        isAdminDevice: Boolean(dev.isAdminDevice || markAdmin),
      };
      try {
        writePairedDevices(db, devices);
      } catch {}
    }
    return { ok: true, device: devices[idx] };
  }

  let isListening = false;
  let startedAt = null;
  let lastError = null;
  let lastNetworkSig = getLocalIPv4Addresses().map((x) => x.address).sort().join(',');

  const getDomainNames = () => {
    const db = getDb ? getDb() : null;
    const summary = getSchoolSummary(db);
    const schoolSlug = slugifyDomain(summary.schoolName);
    return schoolSlug === DEFAULT_DOMAIN ? [DEFAULT_DOMAIN] : [DEFAULT_DOMAIN, schoolSlug];
  };

  const nodeId = crypto.randomBytes(8).toString('hex');

  // ── SYSTÈME DE NOTIFICATIONS EN TEMPS RÉEL (DESKTOP + MOBILE LÉGER) ────────
  function readNotifications(db) {
    const list = readAppConfigJson(db, 'lan_notifications_v1', []);
    return Array.isArray(list) ? list : [];
  }

  function pushNotification(db, { severity = 'info', category = 'NETWORK', title, message, targetRoles = 'ALL', targetUserId = null, actorNom = '', needsApproval = false, details = null }) {
    if (!db || !title) return null;
    try {
      const list = readNotifications(db);
      const item = {
        id: `ntf_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        createdAt: new Date().toISOString(),
        severity,
        category,
        title: String(title).slice(0, 120),
        message: String(message || '').slice(0, 260),
        targetRoles,
        targetUserId: targetUserId || undefined,
        actorNom: actorNom || undefined,
        needsApproval: Boolean(needsApproval),
        details: details || undefined,
        readBy: [],
      };
      list.unshift(item);
      const trimmed = list.slice(0, 80);
      db.prepare(`
        INSERT INTO app_config (key, value) VALUES ('lan_notifications_v1', ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `).run(JSON.stringify(trimmed));
      emitSync('notifications', 'new', { notification: item });
      return item;
    } catch {
      return null;
    }
  }

  function handleEvaluationPeriodDecision(db, evaluationId, approved, deciderNom = 'Direction', deciderId = null, deciderRole = 'PROMOTEUR_ADMIN', note = '', ip = 'DESKTOP') {
    if (!db || !evaluationId) return { ok: false, error: 'evaluationId requis.' };
    const row = db.prepare('SELECT * FROM epreuves WHERE id = ?').get(evaluationId);
    if (!row) return { ok: false, error: 'Évaluation introuvable.' };

    const d = safeJsonParse(row.data_json, {});
    const targetPeriod = String(row.periode || d.periode || 'P1').toUpperCase();
    const nowIso = new Date().toISOString();

    d.validationStatut = approved ? 'VALIDEE' : 'REFUSEE';
    d.integreeRegistre = Boolean(approved);
    d.valideParNom = deciderNom;
    d.valideLe = nowIso;
    if (!approved && note) d.refusMotif = note;

    db.prepare('UPDATE epreuves SET data_json = ? WHERE id = ?').run(JSON.stringify(d), evaluationId);

    // Si approuvée et déjà corrigée, attribuer automatiquement les notes dans les cellules encore vides de la période
    let attributedCount = 0;
    let skippedExisting = 0;
    if (approved) {
      const notesObj = d.notes && typeof d.notes === 'object' ? d.notes : {};
      const noteEntries = Object.entries(notesObj).filter(([, v]) => v !== '' && v !== null && !Number.isNaN(Number(v)));
      if (noteEntries.length > 0) {
        const subRow = db.prepare('SELECT max_score, data_json FROM subjects WHERE id = ?').get(row.matiere_id);
        const subData = safeJsonParse(subRow?.data_json, {});
        const baseMax = Number(subRow?.max_score || subData.maxScore || 20);
        const isExamPeriod = targetPeriod.startsWith('EX');
        const periodMax = isExamPeriod ? Number(subData.maxExamen || baseMax * 2) : baseMax;
        const evalMax = Math.max(1, Number(d.maxPoints || periodMax));
        const todayDate = nowIso.slice(0, 10);

        const existingPeriodRows = db
          .prepare('SELECT eleve_id, data_json FROM cotes WHERE matiere_id = ? AND periode = ?')
          .all(row.matiere_id, targetPeriod);
        const alreadyFilled = new Set();
        for (const r of existingPeriodRows) {
          const rd = safeJsonParse(r.data_json, {});
          if (!rd.evaluationId) alreadyFilled.add(r.eleve_id);
        }

        const insertStmt = db.prepare(`
          INSERT INTO cotes (id, eleve_id, matiere_id, classe_id, periode, type, score, max_score, date_cote, data_json)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const tx = db.transaction(() => {
          for (const [elId, rawVal] of noteEntries) {
            if (alreadyFilled.has(elId)) {
              skippedExisting += 1;
              continue;
            }
            const scaled = Math.min(periodMax, Math.max(0, Math.round((Number(rawVal) / evalMax) * periodMax * 10) / 10));
            const cid = `cote_auto_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
            insertStmt.run(
              cid,
              elId,
              row.matiere_id,
              row.classe_id,
              targetPeriod,
              isExamPeriod ? 'EXAMEN' : 'INTERROGATION',
              scaled,
              periodMax,
              todayDate,
              JSON.stringify({
                source: 'AUTO_EVALUATION',
                fromEvaluationId: row.id,
                fromEvaluationTitre: d.titre || 'Évaluation',
                approvedBy: deciderNom,
                createdAt: nowIso,
              })
            );
            attributedCount += 1;
          }
        });
        tx();
      }
    }

    // Marquer les notifications en attente liées à cette évaluation comme traitées
    try {
      const notifs = readNotifications(db);
      let changed = false;
      for (const n of notifs) {
        if (n?.needsApproval && n?.details?.evaluationId === evaluationId) {
          n.needsApproval = false;
          changed = true;
        }
      }
      if (changed) {
        db.prepare(`
          INSERT INTO app_config (key, value) VALUES ('lan_notifications_v1', ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value
        `).run(JSON.stringify(notifs));
      }
    } catch {}

    writeAudit(db, {
      userId: deciderId,
      userNom: deciderNom,
      userRole: deciderRole,
      action: approved ? 'APPROBATION_EVALUATION_PERIODE' : 'REJET_EVALUATION_PERIODE',
      module: 'PEDAGOGIE',
      entite: 'EpreuveScolaire',
      entiteId: evaluationId,
      details: { titre: d.titre, periode: targetPeriod, approved, attributedCount, skippedExisting, note },
      ip,
    });

    pushNotification(db, {
      severity: approved ? 'success' : 'warning',
      category: 'PEDAGOGIE',
      title: approved ? `Évaluation approuvée pour ${targetPeriod}` : `Évaluation refusée pour ${targetPeriod}`,
      message: approved
        ? `${deciderNom} a approuvé « ${d.titre || 'Évaluation'} » pour ${targetPeriod}${attributedCount > 0 ? ` (${attributedCount} note(s) attribuée(s) automatiquement)` : ''}.`
        : `${deciderNom} a refusé l’intégration de « ${d.titre || 'Évaluation'} » en ${targetPeriod}${note ? ` — ${note}` : ''}.`,
      targetRoles: ['ENSEIGNANT', 'TITULAIRE'],
      targetUserId: row.professeur_id || null,
      actorNom: deciderNom,
    });

    emitSync('epreuves', 'period_decided', { id: evaluationId, approved, attributedCount });
    if (attributedCount > 0) emitSync('cotes', 'auto_attributed', { classId: row.classe_id, periode: targetPeriod, attributedCount });
    return { ok: true, evaluationId, validationStatut: d.validationStatut, attributedCount, skippedExisting };
  }

  function markNotificationsRead(db, userId, ids = null) {
    if (!db) return;
    try {
      const list = readNotifications(db);
      const idSet = Array.isArray(ids) ? new Set(ids) : null;
      const uid = String(userId || 'DESKTOP');
      let changed = false;
      for (const n of list) {
        if (!n) continue;
        if (idSet && !idSet.has(n.id)) continue;
        if (!Array.isArray(n.readBy)) n.readBy = [];
        if (!n.readBy.includes(uid)) {
          n.readBy.push(uid);
          changed = true;
        }
      }
      if (changed) {
        db.prepare(`
          INSERT INTO app_config (key, value) VALUES ('lan_notifications_v1', ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value
        `).run(JSON.stringify(list));
        emitSync('notifications', 'read', { userId: uid });
      }
    } catch {}
  }

  const mdns = startMdnsResponder(getDomainNames, getLocalIPv4Addresses);
  const udpDiscovery = startUdpDiscoveryResponder({
    getAllIps: getLocalIPv4Addresses,
    getSchoolName: () => getSchoolSummary(getDb ? getDb() : null).schoolName,
    getSchoolCode: () => getSchoolSummary(getDb ? getDb() : null).schoolCode || '',
    port,
    nodeId,
    onPeersChange: (info) => {
      const db = getDb ? getDb() : null;
      if (info?.joined && db) {
        pushNotification(db, {
          severity: 'info',
          category: 'NETWORK',
          title: 'Poste Ecolisa Desktop détecté',
          message: `${info.joined} (${info.ip}) est disponible sur le réseau local pour synchronisation.`,
          targetRoles: ['PROMOTEUR_ADMIN', 'PREFET_DIRECTEUR', 'DIRECTEUR_ECOLE'],
        });
      }
      emitSync('lan', 'peers_updated', info || {});
    },
  });

  // Surveillance automatique des changements de réseau (Wi-Fi / Hotspot / DHCP) toutes les 4s
  const networkWatchTimer = setInterval(() => {
    try {
      const ips = getLocalIPv4Addresses();
      const sig = ips.map((x) => x.address).sort().join(',');
      if (sig !== lastNetworkSig) {
        lastNetworkSig = sig;
        const primary = ips[0]?.address || '127.0.0.1';
        console.log(`[ECOLISA LAN] Changement de réseau détecté -> http://${primary}:${port} (${ips.length} interface(s))`);
        emitSync('lan', 'network_changed', {
          primaryUrl: `http://${primary}:${port}`,
          ips,
        });
      }
    } catch {}
  }, 4000);
  if (networkWatchTimer.unref) networkWatchTimer.unref();

  function pruneExpiredSessions() {
    const now = Date.now();
    for (const [key, sess] of activeSessions.entries()) {
      // Les sessions Administration restent persistantes
      if (PROMOTER_ROLES.has(sess?.user?.role)) continue;
      if (now - sess.lastSeen > SESSION_TTL_MS) {
        activeSessions.delete(key);
      }
    }
    for (const [ip, rec] of failedAttempts.entries()) {
      if (now > rec.resetAt) failedAttempts.delete(ip);
    }
  }

  const pruneTimer = setInterval(pruneExpiredSessions, 60 * 1000);
  if (pruneTimer.unref) pruneTimer.unref();

  function signToken(sessionId) {
    const sig = crypto.createHmac('sha256', hmacSecret).update(sessionId).digest('hex');
    return `${sessionId}.${sig}`;
  }

  function verifyAndGetSession(req) {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) return null;
    const rawToken = authHeader.slice(7).trim();
    const parts = rawToken.split('.');
    if (parts.length !== 2) return null;
    const [sessionId, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', hmacSecret).update(sessionId).digest('hex');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const sess = activeSessions.get(sessionId);
    if (!sess) return null;
    if (!PROMOTER_ROLES.has(sess?.user?.role) && Date.now() - sess.lastSeen > SESSION_TTL_MS) {
      activeSessions.delete(sessionId);
      return null;
    }
    sess.lastSeen = Date.now();
    return { sessionId, ...sess };
  }

  function isRateLimited(ip) {
    const rec = failedAttempts.get(ip);
    if (!rec) return false;
    if (Date.now() > rec.resetAt) {
      failedAttempts.delete(ip);
      return false;
    }
    return rec.count >= RATE_LIMIT_MAX_FAILS;
  }

  function recordFailedAttempt(ip) {
    const now = Date.now();
    const rec = failedAttempts.get(ip);
    if (!rec || now > rec.resetAt) {
      failedAttempts.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    } else {
      rec.count += 1;
    }
  }

  function getActiveYear(db) {
    if (!db) return null;
    try {
      return (
        db.prepare("SELECT * FROM school_years WHERE statut = 'EN_COURS' LIMIT 1").get() ||
        db.prepare('SELECT * FROM school_years ORDER BY debut DESC LIMIT 1').get() ||
        null
      );
    } catch {
      return null;
    }
  }

  function getSchoolSummary(db) {
    const cfg = readAppConfigJson(db, 'school_config', {}) || {};
    const activeYear = getActiveYear(db);
    return {
      schoolName: cfg.schoolName || cfg.nom || 'Ecolisa',
      schoolCode: cfg.schoolCode || cfg.code || '',
      devise: cfg.currency || cfg.devise || 'USD',
      tauxChangeCdf: Number(cfg.tauxChangeCdf || cfg.exchangeRate || 2850),
      activeSchoolYear: activeYear ? { id: activeYear.id, nom: activeYear.nom } : null,
      accentColor: cfg.accentColor || '#4f46e5',
    };
  }

  function serveStaticMobile(req, res, pathname) {
    if (!mobileDistDir || !fs.existsSync(mobileDistDir)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Ecolisa LAN API active. Interface mobile non compilee (executez npm run build:mobile).');
      return;
    }
    let relPath = pathname === '/' ? '/mobile.html' : pathname;
    if (relPath === '/index.html') relPath = '/mobile.html';
    const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
    let fullPath = path.join(mobileDistDir, safePath);
    if (!fullPath.startsWith(path.resolve(mobileDistDir))) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      fullPath = path.join(mobileDistDir, 'mobile.html');
      if (!fs.existsSync(fullPath)) {
        fullPath = path.join(mobileDistDir, 'index.html');
      }
    }
    if (!fs.existsSync(fullPath)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    fs.createReadStream(fullPath).pipe(res);
  }

  const server = http.createServer(async (req, res) => {
    const ip = getClientIp(req);
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = urlObj.pathname;

    if (req.method === 'OPTIONS') {
      setCorsHeaders(req, res);
      res.writeHead(204);
      res.end();
      return;
    }

    // Fichiers statiques du client mobile (hors /api/lan/*)
    if (!pathname.startsWith('/api/lan/')) {
      return serveStaticMobile(req, res, pathname);
    }

    const db = getDb ? getDb() : null;
    if (!db) {
      return sendJson(req, res, 503, { ok: false, error: 'Base de données centrale non prête.' });
    }

    try {
      // ── 1. DÉCOUVERTE AUTOMATIQUE LAN (PUBLIC, ZERO DONNÉE SENSIBLE) ───────
      if (req.method === 'GET' && pathname === '/api/lan/discover') {
        const summary = getSchoolSummary(db);
        const ips = getLocalIPv4Addresses();
        const domains = getDomainNames();
        return sendJson(req, res, 200, {
          ok: true,
          app: 'ECOLISA',
          version: '1.0.0',
          port,
          domain: DEFAULT_DOMAIN,
          domains,
          domainUrl: `http://${DEFAULT_DOMAIN}:${port}`,
          mdnsActive: mdns.isActive(),
          hostname: os.hostname(),
          schoolName: summary.schoolName,
          activeSchoolYear: summary.activeSchoolYear,
          devise: summary.devise,
          accentColor: summary.accentColor,
          ips: ips.map((x) => x.address),
          requiresAuth: true,
          timestamp: new Date().toISOString(),
        });
      }

      // ── 1b. ENRÔLEMENT SÉCURISÉ D'UN NOUVEL APPAREIL VIA QR CODE / CODE 6 CHIFFRES ──
      if (req.method === 'POST' && pathname === '/api/lan/pair/enroll') {
        if (isRateLimited(ip)) {
          return sendJson(req, res, 429, {
            ok: false,
            error: 'Trop de tentatives. Veuillez patienter quelques minutes.',
          });
        }
        const body = await readJsonBody(req);
        const rawToken = String(body.pairingToken || '').trim();
        const rawCode = String(body.pairingCode || '').replace(/\s+/g, '').replace(/-/g, '').trim();
        const deviceName = String(body.deviceName || req.headers['x-ecolisa-device'] || 'Appareil Mobile').slice(0, 80);
        const platform = String(body.platform || 'Android').slice(0, 40);

        if (!activePairing || Date.now() > activePairing.expiresAt) {
          activePairing = null;
          return sendJson(req, res, 403, {
            ok: false,
            error: 'Code d’appairage expiré ou absent. Générez un nouveau QR code sur Ecolisa Desktop.',
          });
        }

        const expectedCodeClean = activePairing.code.replace(/-/g, '');
        const tokenMatches = Boolean(
          rawToken && (rawToken === activePairing.token || rawToken === activePairing.token.slice(0, 12))
        );
        const codeMatches = Boolean(rawCode && rawCode === expectedCodeClean);
        if (!tokenMatches && !codeMatches) {
          recordFailedAttempt(ip);
          writeAudit(db, {
            userNom: deviceName,
            action: 'ECHEC_APPAIRAGE_APPAREIL',
            module: 'MOBILE_LAN',
            details: { deviceName, platform, raison: 'Jeton ou code QR invalide' },
            ip,
          });
          return sendJson(req, res, 403, {
            ok: false,
            error: 'QR code ou code d’appairage invalide.',
          });
        }

        const deviceId = `dev_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
        const deviceSecret = crypto.randomBytes(24).toString('hex');
        const nowIso = new Date().toISOString();
        const authorizedUntil = new Date(Date.now() + DEVICE_AUTH_TTL_MS).toISOString();

        const devices = readPairedDevices(db);
        devices.unshift({
          deviceId,
          deviceName,
          platform,
          pairedAt: nowIso,
          authorizedUntil,
          isAdminDevice: false,
          lastSeen: nowIso,
          lastIp: ip,
          lastUser: '',
          status: 'ACTIVE',
          secretHash: hashSecret(deviceSecret),
        });
        writePairedDevices(db, devices);

        const summary = getSchoolSummary(db);
        const ips = getLocalIPv4Addresses();
        const primaryUrl = `http://${ips[0]?.address || '127.0.0.1'}:${port}`;

        writeAudit(db, {
          userNom: deviceName,
          action: 'ENROLEMENT_APPAREIL_MOBILE',
          module: 'MOBILE_LAN',
          entite: 'PairedDevice',
          entiteId: deviceId,
          details: { deviceName, platform, ip },
          ip,
        });

        emitSync('lan', 'device_paired', { deviceId, deviceName });
        pushNotification(db, {
          severity: 'success',
          category: 'SECURITY',
          title: 'Nouvel appareil mobile autorisé',
          message: `${deviceName} (${platform}) vient d’être enrôlé via QR code.`,
          targetRoles: ['PROMOTEUR_ADMIN', 'PREFET_DIRECTEUR', 'DIRECTEUR_ECOLE'],
          actorNom: deviceName,
        });
        return sendJson(req, res, 200, {
          ok: true,
          deviceId,
          deviceSecret,
          schoolName: summary.schoolName,
          serverUrl: primaryUrl,
          pairedAt: nowIso,
        });
      }

      // ── 1c. SYNCHRONISATION DESKTOP ↔ DESKTOP (SNAPSHOT SÉCURISÉ LAN) ──────
      if (req.method === 'GET' && pathname === '/api/lan/peer/snapshot') {
        const peerKey = String(req.headers['x-ecolisa-peer-key'] || '');
        const summary = getSchoolSummary(db);
        const expectedKey = summary.schoolCode || 'ECOLISA_LAN_SYNC';
        if (peerKey !== expectedKey && peerKey !== 'ECOLISA_LAN_SYNC') {
          return sendJson(req, res, 403, { ok: false, error: 'Clé de synchronisation inter-postes invalide.' });
        }
        const safeAll = (sql) => {
          try { return db.prepare(sql).all(); } catch { return []; }
        };
        return sendJson(req, res, 200, {
          ok: true,
          nodeId,
          hostname: os.hostname(),
          schoolName: summary.schoolName,
          exportedAt: new Date().toISOString(),
          tables: {
            classes: safeAll('SELECT * FROM classes'),
            subjects: safeAll('SELECT * FROM subjects'),
            eleves: safeAll('SELECT * FROM eleves'),
            cotes: safeAll('SELECT * FROM cotes'),
            epreuves: safeAll('SELECT * FROM epreuves'),
            presences: safeAll('SELECT * FROM presences'),
            invoices: safeAll('SELECT * FROM invoices'),
            payments: safeAll('SELECT * FROM payments'),
          },
        });
      }

      // ── 2. AUTHENTIFICATION OBLIGATOIRE + CONTRÔLE STRICT DE L'APPAREIL ───
      if (req.method === 'POST' && pathname === '/api/lan/auth/login') {
        if (isRateLimited(ip)) {
          return sendJson(req, res, 429, {
            ok: false,
            error: 'Trop de tentatives échouées. Veuillez patienter 5 minutes.',
          });
        }

        const devCheck = verifyPairedDevice(db, req);
        if (!devCheck.ok) {
          return sendJson(req, res, 403, {
            ok: false,
            code: 'DEVICE_NOT_AUTHORIZED',
            error:
              devCheck.reason === 'EXPIRED_DEVICE'
                ? 'Autorisation hebdomadaire expirée (7 jours). Scannez un nouveau QR code sur Ecolisa Desktop pour ré-autoriser cet appareil.'
                : devCheck.reason === 'REVOKED_DEVICE'
                ? 'Cet appareil a été révoqué par la Direction. Scannez un nouveau QR code d’autorisation.'
                : 'Appareil non reconnu. Scannez le QR code d’appairage depuis Ecolisa Desktop pour autoriser cet appareil.',
          });
        }

        const body = await readJsonBody(req);
        const identifier = String(body.identifier || body.email || '').trim().toLowerCase();
        const secret = String(body.password || body.pin || '').trim();
        const deviceName = String(body.deviceName || req.headers['x-ecolisa-device'] || 'Appareil Mobile').slice(0, 80);

        if (!identifier || !secret) {
          return sendJson(req, res, 400, {
            ok: false,
            error: 'Identifiant et mot de passe (ou PIN) requis.',
          });
        }

        const users = db.prepare('SELECT * FROM users').all();
        const user = users.find((u) => {
          const email = (u.email || '').toLowerCase();
          const nom = (u.nom || '').toLowerCase();
          const full = `${u.prenom || ''} ${u.nom || ''}`.trim().toLowerCase();
          const phone = (u.telephone || '').replace(/\s+/g, '');
          return (
            email === identifier ||
            nom === identifier ||
            full === identifier ||
            (phone && phone === identifier.replace(/\s+/g, ''))
          );
        });

        if (!user) {
          recordFailedAttempt(ip);
          writeAudit(db, {
            userNom: identifier,
            action: 'ECHEC_CONNEXION',
            module: 'MOBILE_LAN',
            details: { raison: 'Compte introuvable', deviceName },
            ip,
          });
          return sendJson(req, res, 401, { ok: false, error: 'Identifiants invalides.' });
        }

        if (user.statut === 'SUSPENDU' || user.statut === 'INACTIF') {
          writeAudit(db, {
            userId: user.id,
            userNom: `${user.prenom || ''} ${user.nom || ''}`.trim(),
            userRole: user.role,
            action: 'ECHEC_CONNEXION',
            module: 'MOBILE_LAN',
            details: { raison: `Compte ${user.statut}`, deviceName },
            ip,
          });
          return sendJson(req, res, 403, {
            ok: false,
            error: 'Ce compte est suspendu ou désactivé. Contactez la direction.',
          });
        }

        let valid = false;
        if (user.password_hash && typeof verifyPassword === 'function') {
          valid = verifyPassword(secret, user.password_hash);
        }
        if (!valid && user.pin_code && String(user.pin_code) === secret) {
          valid = true;
        }

        if (!valid) {
          recordFailedAttempt(ip);
          writeAudit(db, {
            userId: user.id,
            userNom: `${user.prenom || ''} ${user.nom || ''}`.trim(),
            userRole: user.role,
            action: 'ECHEC_CONNEXION',
            module: 'MOBILE_LAN',
            details: { raison: 'Mot de passe ou PIN incorrect', deviceName },
            ip,
          });
          return sendJson(req, res, 401, { ok: false, error: 'Mot de passe ou PIN incorrect.' });
        }

        // Succès : créer une session éphémère signée HMAC
        failedAttempts.delete(ip);
        const sessionId = crypto.randomBytes(24).toString('hex');
        const token = signToken(sessionId);

        const safeUser = {
          id: user.id,
          email: user.email,
          nom: user.nom,
          prenom: user.prenom || '',
          role: user.role,
          telephone: user.telephone || '',
        };

        activeSessions.set(sessionId, {
          user: safeUser,
          deviceId: devCheck.device.deviceId,
          createdAt: Date.now(),
          lastSeen: Date.now(),
          ip,
          deviceName: devCheck.device.deviceName || deviceName,
        });

        // Enregistrer le dernier utilisateur connecté sur l'appareil autorisé (+ persistant si Administration)
        const isAdminLogin = PROMOTER_ROLES.has(safeUser.role);
        verifyPairedDevice(db, req, {
          nom: `${safeUser.prenom || ''} ${safeUser.nom || ''}`.trim() || safeUser.nom,
          isAdmin: isAdminLogin,
        });
        emitSync('lan', 'session_started', { deviceId: devCheck.device.deviceId });

        try {
          db.prepare("UPDATE users SET derniere_connexion = datetime('now','localtime') WHERE id = ?").run(user.id);
        } catch {}

        writeAudit(db, {
          userId: user.id,
          userNom: `${user.prenom || ''} ${user.nom || ''}`.trim() || user.nom,
          userRole: user.role,
          action: 'CONNEXION',
          module: 'MOBILE_LAN',
          entite: 'SessionMobile',
          entiteId: sessionId.slice(0, 12),
          details: { deviceName, canal: 'LAN_MOBILE' },
          ip,
        });

        const summary = getSchoolSummary(db);
        return sendJson(req, res, 200, {
          ok: true,
          token,
          expiresInMs: SESSION_TTL_MS,
          user: safeUser,
          school: summary,
        });
      }

      // ── MIDDLEWARE AUTH + CONTRÔLE APPAREIL POUR TOUTES LES AUTRES ROUTES ──
      const session = verifyAndGetSession(req);
      if (!session) {
        return sendJson(req, res, 401, {
          ok: false,
          code: 'AUTH_REQUIRED',
          error: 'Session expirée ou non authentifiée. Veuillez vous reconnecter.',
        });
      }

      const devCheck = verifyPairedDevice(db, req);
      if (!devCheck.ok) {
        activeSessions.delete(session.sessionId);
        return sendJson(req, res, 403, {
          ok: false,
          code: 'DEVICE_NOT_AUTHORIZED',
          error: 'Appareil révoqué ou non autorisé. Contactez la Direction.',
        });
      }

      const { user } = session;
      const userDisplayName = `${user.prenom || ''} ${user.nom || ''}`.trim() || user.nom;

      // ── 3. DÉCONNEXION ─────────────────────────────────────────────────────
      if (req.method === 'POST' && pathname === '/api/lan/auth/logout') {
        activeSessions.delete(session.sessionId);
        writeAudit(db, {
          userId: user.id,
          userNom: userDisplayName,
          userRole: user.role,
          action: 'DECONNEXION',
          module: 'MOBILE_LAN',
          details: { deviceName: session.deviceName },
          ip,
        });
        return sendJson(req, res, 200, { ok: true });
      }

      // ── 3b. NOTIFICATIONS LÉGÈRES EN TEMPS RÉEL POUR MOBILE ────────────────
      if (req.method === 'GET' && pathname === '/api/lan/notifications') {
        const since = urlObj.searchParams.get('since') || '';
        const list = readNotifications(db).filter((n) => {
          if (!n) return false;
          if (since && n.createdAt <= since) return false;
          if (n.targetUserId && n.targetUserId === user.id) return true;
          if (n.targetRoles === 'ALL') return true;
          if (Array.isArray(n.targetRoles) && n.targetRoles.includes(user.role)) return true;
          return false;
        });
        const items = list.slice(0, 25).map((n) => ({
          id: n.id,
          createdAt: n.createdAt,
          severity: n.severity,
          category: n.category,
          title: n.title,
          message: n.message,
          actorNom: n.actorNom || '',
          read: Array.isArray(n.readBy) && n.readBy.includes(user.id),
        }));
        return sendJson(req, res, 200, {
          ok: true,
          unreadCount: items.filter((i) => !i.read).length,
          notifications: items,
        });
      }

      if (req.method === 'POST' && pathname === '/api/lan/notifications/read') {
        const body = await readJsonBody(req);
        markNotificationsRead(db, user.id, Array.isArray(body.ids) ? body.ids : null);
        return sendJson(req, res, 200, { ok: true });
      }

      // ── 4. VERIFICATION SESSION ACTIVE ─────────────────────────────────────
      if (req.method === 'GET' && pathname === '/api/lan/me') {
        return sendJson(req, res, 200, {
          ok: true,
          user,
          school: getSchoolSummary(db),
        });
      }

      // ── 5. DASHBOARD PROMOTEUR / DIRECTION ─────────────────────────────────
      if (req.method === 'GET' && pathname === '/api/lan/promoter/dashboard') {
        if (!PROMOTER_ROLES.has(user.role)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès réservé à la Direction / Promoteur.' });
        }

        const activeYear = getActiveYear(db);
        const yearId = activeYear?.id || null;
        const today = new Date().toISOString().slice(0, 10);
        const monthPrefix = today.slice(0, 7);

        const eleves = yearId
          ? db.prepare("SELECT id, class_id, sexe, statut, data_json FROM eleves WHERE school_year_id = ?").all(yearId)
          : db.prepare("SELECT id, class_id, sexe, statut, data_json FROM eleves").all();

        const activeEleves = eleves.filter((e) => (e.statut || 'ACTIF') === 'ACTIF');
        const classes = yearId
          ? db.prepare('SELECT id, nom, cycle_id, option_code FROM classes WHERE school_year_id = ?').all(yearId)
          : db.prepare('SELECT id, nom, cycle_id, option_code FROM classes').all();

        const classMap = new Map(classes.map((c) => [c.id, c]));

        const invoices = yearId
          ? db.prepare('SELECT id, eleve_id, montant_total, montant_paye, statut, data_json FROM invoices WHERE school_year_id = ?').all(yearId)
          : db.prepare('SELECT id, eleve_id, montant_total, montant_paye, statut, data_json FROM invoices').all();

        const payments = db.prepare('SELECT id, eleve_id, montant, methode, date_paiement, recu_numero, encaisse_par, data_json FROM payments ORDER BY date_paiement DESC LIMIT 300').all();

        const expenses = db.prepare('SELECT id, montant, devise, date_depense FROM expenses').all();

        let totalExpected = 0;
        let totalCollected = 0;
        let unpaidCount = 0;
        const cycleFinance = {};

        const eleveCycleMap = new Map();
        for (const e of activeEleves) {
          const cls = classMap.get(e.class_id);
          const cycle = (cls?.cycle_id || 'AUTRE').toUpperCase();
          eleveCycleMap.set(e.id, cycle);
          if (!cycleFinance[cycle]) {
            cycleFinance[cycle] = { cycle, eleves: 0, attendu: 0, encaisse: 0, reste: 0 };
          }
          cycleFinance[cycle].eleves += 1;
        }

        for (const inv of invoices) {
          const tot = Number(inv.montant_total || 0);
          const paid = Number(inv.montant_paye || 0);
          totalExpected += tot;
          totalCollected += paid;
          if (tot > paid) unpaidCount += 1;
          const cycle = eleveCycleMap.get(inv.eleve_id) || 'AUTRE';
          if (!cycleFinance[cycle]) {
            cycleFinance[cycle] = { cycle, eleves: 0, attendu: 0, encaisse: 0, reste: 0 };
          }
          cycleFinance[cycle].attendu += tot;
          cycleFinance[cycle].encaisse += paid;
          cycleFinance[cycle].reste += Math.max(0, tot - paid);
        }

        const todayRevenue = payments
          .filter((p) => String(p.date_paiement || '').startsWith(today))
          .reduce((s, p) => s + Number(p.montant || 0), 0);

        const monthRevenue = payments
          .filter((p) => String(p.date_paiement || '').startsWith(monthPrefix))
          .reduce((s, p) => s + Number(p.montant || 0), 0);

        const monthExpenses = expenses
          .filter((ex) => String(ex.date_depense || '').startsWith(monthPrefix))
          .reduce((s, ex) => s + Number(ex.montant || 0), 0);

        // Assiduité du jour
        const todayPresences = db.prepare('SELECT statut FROM presences WHERE date_jour = ?').all(today);
        const presentCount = todayPresences.filter((p) => p.statut === 'PRESENT' || p.statut === 'RETARD').length;
        const attendanceRate = todayPresences.length > 0
          ? Math.round((presentCount / todayPresences.length) * 100)
          : null;

        // Derniers journaux d'audit
        const recentAudit = db.prepare(`
          SELECT id, user_nom, user_role, action, module, entite, details_json, created_at
          FROM audit_log
          ORDER BY created_at DESC
          LIMIT 25
        `).all().map((a) => ({
          ...a,
          details: safeJsonParse(a.details_json, {}),
        }));

        // Demandes d'approbation de modification de cotes en attente (format Desktop + Mobile)
        const unlockRequests = (readAppConfigJson(db, 'grade_unlock_requests', []) || [])
          .filter((r) => r && (r.statut === 'EN_ATTENTE' || r.status === 'PENDING'));

        const recoveryRate = totalExpected > 0 ? Math.round((totalCollected / totalExpected) * 100) : 0;

        return sendJson(req, res, 200, {
          ok: true,
          school: getSchoolSummary(db),
          kpis: {
            totalStudents: activeEleves.length,
            boys: activeEleves.filter((e) => e.sexe === 'M').length,
            girls: activeEleves.filter((e) => e.sexe === 'F').length,
            totalClasses: classes.length,
            totalExpected,
            totalCollected,
            totalRemaining: Math.max(0, totalExpected - totalCollected),
            recoveryRate,
            unpaidInvoices: unpaidCount,
            todayRevenue,
            monthRevenue,
            monthExpenses,
            attendanceRate,
            todayPresenceCount: todayPresences.length,
          },
          cycleBreakdown: Object.values(cycleFinance),
          pendingUnlockRequests: unlockRequests,
          recentPayments: payments.slice(0, 12),
          recentAudit,
        });
      }

      // ── 5b. APPROBATION / REJET MODIFICATION DE COTE PAR DIRECTION ─────────
      if (req.method === 'POST' && pathname === '/api/lan/promoter/unlock-decision') {
        if (!PROMOTER_ROLES.has(user.role)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }
        const body = await readJsonBody(req);
        const requestId = String(body.requestId || '');
        const isApproved = body.decision === 'APPROVED' || body.decision === 'AUTORISEE';
        const decisionStatut = isApproved ? 'AUTORISEE' : 'REFUSEE';
        const note = String(body.note || '').trim();

        const requests = readAppConfigJson(db, 'grade_unlock_requests', []) || [];
        const idx = requests.findIndex((r) => r && r.id === requestId);
        if (idx === -1) {
          return sendJson(req, res, 404, { ok: false, error: 'Demande introuvable.' });
        }

        const reqItem = requests[idx];
        const nowIso = new Date().toISOString();
        requests[idx] = {
          ...reqItem,
          statut: decisionStatut,
          status: isApproved ? 'APPROVED' : 'REJECTED',
          decidedByNom: userDisplayName,
          decidedAt: nowIso,
          reviewedBy: userDisplayName,
          reviewedByRole: user.role,
          reviewedAt: nowIso,
          reviewNote: note || undefined,
        };

        // Si approuvé, appliquer les modifications proposées (proposedChanges ou draftScore) en SQLite
        if (isApproved) {
          const changes = Array.isArray(reqItem.proposedChanges) && reqItem.proposedChanges.length > 0
            ? reqItem.proposedChanges
            : (reqItem.draftScore !== undefined && reqItem.coteId
                ? [{ coteId: reqItem.coteId, newScore: Number(reqItem.draftScore), oldScore: reqItem.currentScore }]
                : []);

          const tx = db.transaction(() => {
            for (const ch of changes) {
              if (!ch.coteId || ch.newScore === undefined) continue;
              const existing = db.prepare('SELECT * FROM cotes WHERE id = ?').get(ch.coteId);
              if (!existing) continue;
              const parsed = safeJsonParse(existing.data_json, {});
              const history = Array.isArray(parsed.historique) ? parsed.historique : [];
              history.push({
                date: nowIso,
                parId: user.id,
                parNom: userDisplayName,
                ancien: Number(existing.score),
                nouveau: Number(ch.newScore),
                motif: reqItem.motif || reqItem.reason || 'Modification approuvée',
              });
              parsed.score = Number(ch.newScore);
              parsed.historique = history;
              parsed.approvedBy = userDisplayName;
              parsed.approvedAt = nowIso;
              db.prepare('UPDATE cotes SET score = ?, data_json = ? WHERE id = ?').run(
                Number(ch.newScore),
                JSON.stringify(parsed),
                ch.coteId
              );
            }
          });
          tx();
        }

        db.prepare(`
          INSERT INTO app_config (key, value) VALUES ('grade_unlock_requests', ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value
        `).run(JSON.stringify(requests));

        writeAudit(db, {
          userId: user.id,
          userNom: userDisplayName,
          userRole: user.role,
          action: isApproved ? 'APPROBATION_COTE' : 'REJET_COTE',
          module: 'COTATION',
          entite: 'GradeUnlockRequest',
          entiteId: requestId,
          details: {
            decision: decisionStatut,
            note,
            classe: reqItem.classeNom || '',
            matiere: reqItem.matiereNom || reqItem.subjectName || '',
            modifications: Array.isArray(reqItem.proposedChanges) ? reqItem.proposedChanges.length : 1,
          },
          ip,
        });

        return sendJson(req, res, 200, { ok: true, request: requests[idx] });
      }

      // ── HELPER : PÉRIMÈTRE STRICT ENSEIGNANT (EXACT PAR SALLE & MATIÈRE) ───
      function normalizeExact(str) {
        return String(str || '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/\s+/g, ' ')
          .trim();
      }

      function stripCivility(str) {
        return normalizeExact(str).replace(/^(mme|m\.|mr\.?|mlle|prof\.?|dr\.?|pere|soeur|frere)\s+/i, '').trim();
      }

      function resolveTeacherScope(database, activeUser) {
        const activeYear = getActiveYear(database);
        const yearId = activeYear?.id || null;
        const allClasses = yearId
          ? database.prepare('SELECT id, nom, cycle_id, option_code, salle, professeur_titulaire FROM classes WHERE school_year_id = ? ORDER BY nom ASC').all(yearId)
          : database.prepare('SELECT id, nom, cycle_id, option_code, salle, professeur_titulaire FROM classes ORDER BY nom ASC').all();

        const allSubjects = database.prepare('SELECT id, code, nom, coefficient, max_score, categorie, data_json FROM subjects ORDER BY nom ASC').all()
          .map((s) => {
            const d = safeJsonParse(s.data_json, {});
            const baseMax = Number(s.max_score || d.maxScore || 20);
            return {
              id: s.id,
              code: s.code,
              nom: s.nom,
              categorie: s.categorie || d.categorie || 'GENERAL',
              ordre: Number(d.ordre || 999),
              coefficient: s.coefficient || 1,
              maxScore: baseMax,
              maxExamen: Number(d.maxExamen || baseMax * 2),
              cycleCode: d.cycleCode || '',
              optionCode: d.optionCode || '',
              enseignantId: d.enseignantId || '',
            };
          })
          .sort((a, b) => (a.ordre - b.ordre) || a.nom.localeCompare(b.nom));

        const isDirection = PROMOTER_ROLES.has(activeUser.role);
        if (isDirection) {
          const decorated = allClasses.map((c) => ({ ...c, isTitulaire: true }));
          return {
            activeYear,
            isDirection: true,
            classes: decorated,
            subjects: allSubjects,
            allowedClassIds: new Set(allClasses.map((c) => c.id)),
            titulaireClassIds: new Set(allClasses.map((c) => c.id)),
            teacherProfile: {
              id: activeUser.id,
              nomComplet: `${activeUser.prenom || ''} ${activeUser.nom || ''}`.trim() || activeUser.nom,
              email: activeUser.email || '',
              telephone: activeUser.telephone || '',
              role: activeUser.role,
              matricule: '',
              specialite: 'Direction / Supervision',
              classesAttribuees: allClasses.map((c) => c.nom),
              matieresAttribuees: [],
            },
          };
        }

        const fullNameNorm = normalizeExact(`${activeUser.prenom || ''} ${activeUser.nom || ''}`);
        const revNameNorm = normalizeExact(`${activeUser.nom || ''} ${activeUser.prenom || ''}`);
        const lastNameNorm = normalizeExact(activeUser.nom || '');
        const emailLower = (activeUser.email || '').trim().toLowerCase();
        const userIdLower = String(activeUser.id || '').toLowerCase();

        // Trouver la fiche staff correspondante
        let staffRec = null;
        let staffData = {};
        try {
          const staffList = database.prepare('SELECT * FROM staff').all();
          staffRec = staffList.find((st) => {
            const sid = String(st.id || '').toLowerCase();
            const semail = String(st.email || '').trim().toLowerCase();
            const sfull = normalizeExact(`${st.prenom || ''} ${st.nom || ''}`);
            const srev = normalizeExact(`${st.nom || ''} ${st.prenom || ''}`);
            return (
              sid === userIdLower ||
              (emailLower && semail === emailLower) ||
              (fullNameNorm && (sfull === fullNameNorm || srev === fullNameNorm)) ||
              (revNameNorm && (sfull === revNameNorm || srev === revNameNorm))
            );
          });
          if (staffRec) staffData = safeJsonParse(staffRec.data_json, {});
        } catch {}

        const staffIdLower = staffRec ? String(staffRec.id).toLowerCase() : '';
        const assignedClassIds = new Set();
        const titulaireClassIds = new Set();
        const assignedSubjectIds = new Set();
        const assignedClassNamesExact = new Set();
        const titulaireClassNamesExact = new Set();
        const assignedSubjectNamesExact = new Set();

        // 1. Emplois du temps (schedules)
        try {
          const schedRows = database.prepare('SELECT class_id, matiere_id, teacher_id FROM schedules').all();
          for (const row of schedRows) {
            const tid = normalizeExact(row.teacher_id);
            if (
              tid === userIdLower ||
              (staffIdLower && tid === staffIdLower) ||
              (fullNameNorm && tid === fullNameNorm) ||
              (revNameNorm && tid === revNameNorm)
            ) {
              if (row.class_id) assignedClassIds.add(row.class_id);
              if (row.matiere_id) assignedSubjectIds.add(row.matiere_id);
            }
          }
        } catch {}

        // 2. Professeur titulaire sur la table classes (correspondance stricte sans civilité)
        for (const cls of allClasses) {
          const titRaw = normalizeExact(cls.professeur_titulaire);
          const tit = stripCivility(cls.professeur_titulaire);
          if (
            tit &&
            (titRaw === userIdLower ||
              (staffIdLower && titRaw === staffIdLower) ||
              (fullNameNorm && tit === fullNameNorm) ||
              (revNameNorm && tit === revNameNorm))
          ) {
            assignedClassIds.add(cls.id);
            titulaireClassIds.add(cls.id);
          }
        }

        // 3. Affectations dans staff.data_json (tous les champs réels de MembrePersonnel)
        const titulaireRawList = [
          staffData.classeTitulaire,
          staffData.classeTitulaireId,
          staffData.salleUniqueId,
          ...(Array.isArray(staffData.classesTitularisees) ? staffData.classesTitularisees : []),
        ].filter(Boolean);

        for (const tCls of titulaireRawList) {
          const norm = normalizeExact(tCls);
          if (norm) {
            assignedClassNamesExact.add(norm);
            titulaireClassNamesExact.add(norm);
          }
        }

        const assignedRawList = [
          ...(Array.isArray(staffData.classesAssignees) ? staffData.classesAssignees : []),
          ...(Array.isArray(staffData.classesAttribuees) ? staffData.classesAttribuees : []),
        ].filter(Boolean);

        for (const c of assignedRawList) {
          const norm = normalizeExact(c);
          if (norm) assignedClassNamesExact.add(norm);
        }

        // Parser le DERNIER groupe (...) pour supporter "Expression Orale (Langues Congolaises) (1ère Année Primaire A)"
        for (const cours of staffData.coursAttribues || []) {
          const str = String(cours).trim();
          const m = str.match(/^(.+?)\s*\(([^()]+)\)$/);
          if (m) {
            assignedSubjectNamesExact.add(normalizeExact(m[1]));
            assignedClassNamesExact.add(normalizeExact(m[2]));
          } else if (str) {
            assignedSubjectNamesExact.add(normalizeExact(str));
          }
        }
        for (const disc of staffData.disciplines || []) {
          const str = String(disc).trim();
          const m = str.match(/^(.+?)\s*\(([^()]+)\)$/);
          if (m) {
            assignedSubjectNamesExact.add(normalizeExact(m[1]));
            assignedClassNamesExact.add(normalizeExact(m[2]));
          } else if (str) {
            assignedSubjectNamesExact.add(normalizeExact(str));
          }
        }

        // Correspondance EXACTE sur classes (id, nom, ou "nom salle", ou salle) — JAMAIS de substring lâche !
        for (const cls of allClasses) {
          const cid = cls.id.toLowerCase();
          const cname = normalizeExact(cls.nom);
          const csalle = normalizeExact(cls.salle);
          const cfull = normalizeExact(`${cls.nom} ${cls.salle || ''}`);
          const matchesAssigned =
            assignedClassNamesExact.has(cid) ||
            assignedClassNamesExact.has(cname) ||
            (csalle && assignedClassNamesExact.has(csalle)) ||
            assignedClassNamesExact.has(cfull);
          const matchesTitulaire =
            titulaireClassNamesExact.has(cid) ||
            titulaireClassNamesExact.has(cname) ||
            (csalle && titulaireClassNamesExact.has(csalle)) ||
            titulaireClassNamesExact.has(cfull);
          if (matchesAssigned) assignedClassIds.add(cls.id);
          if (matchesTitulaire) {
            assignedClassIds.add(cls.id);
            titulaireClassIds.add(cls.id);
          }
        }

        for (const sub of allSubjects) {
          const sname = normalizeExact(sub.nom);
          const scode = normalizeExact(sub.code);
          if (
            (sub.enseignantId && (sub.enseignantId.toLowerCase() === userIdLower || (staffIdLower && sub.enseignantId.toLowerCase() === staffIdLower))) ||
            assignedSubjectNamesExact.has(sname) ||
            (scode && assignedSubjectNamesExact.has(scode))
          ) {
            assignedSubjectIds.add(sub.id);
          }
        }

        const classes = allClasses
          .filter((c) => assignedClassIds.has(c.id))
          .map((c) => ({ ...c, isTitulaire: titulaireClassIds.has(c.id) }));

        // Matières : si des matières spécifiques sont attribuées, filtrer strictement dessus.
        // Sinon (ex: Titulaire Primaire/Maternelle qui enseigne toutes les matières de sa classe),
        // on filtrera par le cycle + option de la classe sélectionnée.
        const hasExplicitSubjects = assignedSubjectIds.size > 0;
        const subjects = hasExplicitSubjects
          ? allSubjects.filter((s) => assignedSubjectIds.has(s.id))
          : allSubjects;

        return {
          activeYear,
          isDirection: false,
          staffId: staffRec ? String(staffRec.id) : '',
          hasExplicitSubjects,
          classes,
          subjects,
          allowedClassIds: assignedClassIds,
          titulaireClassIds,
          teacherProfile: {
            id: activeUser.id,
            nomComplet: `${activeUser.prenom || ''} ${activeUser.nom || ''}`.trim() || activeUser.nom,
            email: activeUser.email || staffRec?.email || '',
            telephone: activeUser.telephone || staffRec?.telephone || '',
            role: activeUser.role,
            matricule: staffData.matricule || '',
            specialite: staffData.specialite || staffData.qualification || (titulaireClassIds.size > 0 ? 'Titulaire de classe' : 'Enseignant'),
            classesAttribuees: classes.map((c) => (c.isTitulaire ? `${c.nom} (Titulaire)` : c.nom)),
            matieresAttribuees: hasExplicitSubjects ? subjects.map((s) => s.nom) : [],
          },
        };
      }

      // Helper : horaire de l'enseignant + vérification stricte de la plage de cours pour le pointage
      function getTeacherScheduleAndWindow(database, scope, activeUser, effectiveClassId) {
        const DAY_NAMES = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
        const DAY_ORDER = { lundi: 1, mardi: 2, mercredi: 3, jeudi: 4, vendredi: 5, samedi: 6, dimanche: 7 };
        const toMin = (hhmm) => {
          const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})/);
          return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
        };

        const now = new Date();
        const todayDayName = DAY_NAMES[now.getDay()];
        const todayKey = todayDayName.toLowerCase();
        const nowMin = now.getHours() * 60 + now.getMinutes();

        const userIdLower = String(activeUser.id || '').toLowerCase();
        const userIdStripped = userIdLower.replace(/^usr_/, '');
        const staffIdLower = String(scope.staffId || '').toLowerCase();
        const fullNameNorm = normalizeExact(`${activeUser.prenom || ''} ${activeUser.nom || ''}`);
        const revNameNorm = normalizeExact(`${activeUser.nom || ''} ${activeUser.prenom || ''}`);
        const classMap = new Map(scope.classes.map((c) => [c.id, c]));
        const subjMap = new Map(scope.subjects.map((s) => [s.id, s]));
        const titulaireClassNames = new Set(
          scope.classes.filter((c) => c.isTitulaire).map((c) => normalizeExact(c.nom))
        );
        const allowedClassNames = new Set(scope.classes.map((c) => normalizeExact(c.nom)));

        const canonicalDay = (raw) => {
          const k = normalizeExact(raw);
          if (k.startsWith('lun') || k.startsWith('mon')) return 'Lundi';
          if (k.startsWith('mar') || k.startsWith('tue')) return 'Mardi';
          if (k.startsWith('mer') || k.startsWith('wed')) return 'Mercredi';
          if (k.startsWith('jeu') || k.startsWith('thu')) return 'Jeudi';
          if (k.startsWith('ven') || k.startsWith('fri')) return 'Vendredi';
          if (k.startsWith('sam') || k.startsWith('sat')) return 'Samedi';
          if (k.startsWith('dim') || k.startsWith('sun')) return 'Dimanche';
          return String(raw || '').trim();
        };

        let rawRows = [];
        try {
          rawRows = database.prepare('SELECT * FROM schedules').all();
        } catch {}

        const slots = [];
        for (const r of rawRows) {
          const d = safeJsonParse(r.data_json, {});
          const tid = normalizeExact(r.teacher_id || d.professeurId || '');
          const tnom = stripCivility(d.nomProfesseur || '');
          const rowClassNameNorm = normalizeExact(d.nomClasse || classMap.get(r.class_id)?.nom || '');
          const isMyTeacher =
            (tid && (tid === userIdLower || tid === userIdStripped || (staffIdLower && tid === staffIdLower) || tid === fullNameNorm || tid === revNameNorm)) ||
            (tnom && (tnom === fullNameNorm || tnom === revNameNorm));
          const isMyTitulaireClass =
            scope.titulaireClassIds.has(r.class_id) ||
            (rowClassNameNorm && titulaireClassNames.has(rowClassNameNorm));
          const isUnassignedMyCourse =
            !tid &&
            (scope.allowedClassIds.has(r.class_id) || (rowClassNameNorm && allowedClassNames.has(rowClassNameNorm))) &&
            scope.hasExplicitSubjects &&
            subjMap.has(r.matiere_id);

          const isAllowed = scope.isDirection
            ? !effectiveClassId || r.class_id === effectiveClassId
            : isMyTeacher || isMyTitulaireClass || isUnassignedMyCourse;
          if (!isAllowed) continue;

          const startMin = toMin(r.heure_debut || d.heureDebut);
          const endMin = toMin(r.heure_fin || d.heureFin);
          const jourRaw = canonicalDay(r.jour || d.jour || '');
          const jourKey = jourRaw.toLowerCase();
          const isToday = jourKey === todayKey;
          const isNow = isToday && startMin >= 0 && endMin > startMin && nowMin >= startMin - 10 && nowMin <= endMin + 10;

          slots.push({
            id: r.id,
            classeId: r.class_id,
            classeNom: d.nomClasse || classMap.get(r.class_id)?.nom || '',
            matiereId: r.matiere_id,
            matiereNom: d.nomMatiere || subjMap.get(r.matiere_id)?.nom || 'Cours',
            salle: r.salle || d.salle || classMap.get(r.class_id)?.salle || '',
            jour: jourRaw,
            jourOrder: DAY_ORDER[jourKey] || 9,
            heureDebut: r.heure_debut || d.heureDebut || '',
            heureFin: r.heure_fin || d.heureFin || '',
            vacation: r.vacation || d.vacation || 'MATIN',
            isToday,
            isNow,
            _startMin: startMin,
            _endMin: endMin,
          });
        }

        slots.sort((a, b) => a.jourOrder - b.jourOrder || a._startMin - b._startMin);

        // Évaluer l'autorisation de pointage pour la classe sélectionnée
        if (scope.isDirection) {
          return {
            schedule: slots.map(({ _startMin, _endMin, ...pub }) => pub),
            attendanceWindow: {
              allowed: true,
              reason: 'Supervision Direction active.',
              currentSlot: slots.find((s) => s.classeId === effectiveClassId && s.isNow) || null,
              nextSlot: null,
              todaySlotsCount: slots.filter((s) => s.classeId === effectiveClassId && s.isToday).length,
            },
          };
        }

        const classSlots = slots.filter((s) => s.classeId === effectiveClassId);
        const todayClassSlots = classSlots.filter((s) => s.isToday);
        const activeSlot = todayClassSlots.find((s) => s.isNow) || null;
        const upcomingToday = todayClassSlots.find((s) => s._startMin > nowMin) || null;
        const nextAnySlot =
          upcomingToday ||
          classSlots.find((s) => s.jourOrder > (DAY_ORDER[todayKey] || 0)) ||
          classSlots[0] ||
          null;

        if (activeSlot) {
          return {
            schedule: slots.map(({ _startMin, _endMin, ...pub }) => pub),
            attendanceWindow: {
              allowed: true,
              reason: `Cours en cours : ${activeSlot.matiereNom} (${activeSlot.heureDebut}–${activeSlot.heureFin})`,
              currentSlot: activeSlot,
              nextSlot: upcomingToday,
              todaySlotsCount: todayClassSlots.length,
            },
          };
        }

        // Si l'enseignant est Titulaire et qu'aucun créneau n'a encore été encodé dans schedules pour cette classe,
        // autoriser uniquement pendant les heures de classe officielles (Lun–Sam 07:15–15:30)
        if (classSlots.length === 0 && scope.titulaireClassIds.has(effectiveClassId)) {
          const isSchoolDay = now.getDay() >= 1 && now.getDay() <= 6;
          const isSchoolHours = nowMin >= 7 * 60 + 15 && nowMin <= 15 * 60 + 30;
          if (isSchoolDay && isSchoolHours) {
            return {
              schedule: slots.map(({ _startMin, _endMin, ...pub }) => pub),
              attendanceWindow: {
                allowed: true,
                reason: 'Heures de classe actives (07:15 – 15:30).',
                currentSlot: null,
                nextSlot: null,
                todaySlotsCount: 0,
              },
            };
          }
          return {
            schedule: slots.map(({ _startMin, _endMin, ...pub }) => pub),
            attendanceWindow: {
              allowed: false,
              reason: 'Pointage désactivé hors heures de cours (Lun–Sam, 07:15 – 15:30).',
              currentSlot: null,
              nextSlot: null,
              todaySlotsCount: 0,
            },
          };
        }

        const nextLabel = nextAnySlot
          ? `Prochain cours : ${nextAnySlot.jour} ${nextAnySlot.heureDebut}–${nextAnySlot.heureFin} (${nextAnySlot.matiereNom})`
          : 'Aucun cours programmé dans cette classe.';

        return {
          schedule: slots.map(({ _startMin, _endMin, ...pub }) => pub),
          attendanceWindow: {
            allowed: false,
            reason: `Pointage désactivé hors temps de cours. ${nextLabel}`,
            currentSlot: null,
            nextSlot: nextAnySlot,
            todaySlotsCount: todayClassSlots.length,
          },
        };
      }

      // Helper : déterminer les périodes actuellement ouvertes (EN_COURS) selon l'année active
      function getActivePeriodCodes(database, activeYear, cycleId) {
        const isMat = String(cycleId || '').toUpperCase() === 'MATERNELLE';
        const periodes = safeJsonParse(activeYear?.periodes_json, []);
        if (Array.isArray(periodes) && periodes.length > 0) {
          const explicitOpen = periodes
            .filter((p) => p && (p.statut === 'EN_COURS' || p.active === true || p.ouverte === true))
            .map((p) => String(p.id || p.code || '').toUpperCase())
            .filter(Boolean);
          if (explicitOpen.length > 0) return explicitOpen;

          const todayIso = new Date().toISOString().slice(0, 10);
          const dateOpen = periodes
            .filter((p) => p && p.debut && p.fin && todayIso >= String(p.debut).slice(0, 10) && todayIso <= String(p.fin).slice(0, 10))
            .map((p) => String(p.id || p.code || '').toUpperCase())
            .filter(Boolean);
          if (dateOpen.length > 0) return dateOpen;
        }
        const cfgActive = readAppConfigJson(database, 'active_period', null);
        if (cfgActive && typeof cfgActive === 'string') return [cfgActive.toUpperCase()];
        return isMat ? ['T1'] : ['P1'];
      }

      // Helper pour charger les élèves actifs d'une classe (supporte ACTIF / INSCRIT / REINSCRIT / NULL)
      function getClassStudents(database, classObj) {
        if (!classObj) return [];
        const rows = database.prepare(`
          SELECT id, registration_number, prenom, nom, postnom, sexe, date_naissance, lieu_naissance,
                 statut, nom_parent, contact_parent, adresse, data_json
          FROM eleves
          WHERE (class_id = ? OR class_id = ?)
            AND (statut IS NULL OR UPPER(statut) NOT IN ('ARCHIVE', 'RADIE', 'EXCLU', 'ABANDON', 'INACTIF', 'SUPPRIME'))
          ORDER BY nom ASC, prenom ASC
        `).all(classObj.id, classObj.nom || classObj.id);
        return rows;
      }

      // ── 6. CONTEXTE ENSEIGNANT (STRICTEMENT FILTRÉ PAR AFFECTATION / SALLE) ─
      if (req.method === 'GET' && pathname === '/api/lan/teacher/context') {
        if (!TEACHER_ROLES.has(user.role)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès réservé aux enseignants.' });
        }

        const scope = resolveTeacherScope(db, user);
        const today = urlObj.searchParams.get('date') || new Date().toISOString().slice(0, 10);
        const classId = urlObj.searchParams.get('classId') || '';

        // Enrichir chaque classe attribuée avec son effectif réel
        const classesWithCounts = scope.classes.map((c) => {
          const stRows = getClassStudents(db, c);
          return { ...c, nombre_eleves: stRows.length };
        });

        const effectiveClassId = classId && classesWithCounts.some((c) => c.id === classId)
          ? classId
          : classesWithCounts[0]?.id || '';

        let students = [];
        let todayPresences = [];
        let existingCotes = [];
        let subjects = [];
        const isTitulaireOfClass = scope.isDirection || scope.titulaireClassIds.has(effectiveClassId);
        const activeClass = classesWithCounts.find((c) => c.id === effectiveClassId) || null;

        if (activeClass) {
          const fullStudents = getClassStudents(db, activeClass);
          // Données propres de l'élève uniquement (sans coordonnées parents/tuteurs ni finances)
          students = fullStudents.map((s) => ({
            id: s.id,
            registration_number: s.registration_number || '',
            prenom: s.prenom || '',
            nom: s.nom || '',
            postnom: s.postnom || '',
            sexe: s.sexe || 'M',
            statut: s.statut || 'ACTIF',
            ...(isTitulaireOfClass
              ? {
                  date_naissance: s.date_naissance || '',
                  lieu_naissance: s.lieu_naissance || '',
                }
              : {}),
          }));

          todayPresences = db.prepare(`
            SELECT id, eleve_id, statut, motif, heure_arrivee
            FROM presences
            WHERE classe_id = ? AND date_jour = ?
          `).all(effectiveClassId, today);

          // Filtrage STRICT des matières selon le cycle et l'option de la classe active
          const classCycle = String(activeClass.cycle_id || '').toUpperCase();
          const classOption = String(activeClass.option_code || 'TRONC_COMMUN').toUpperCase();

          subjects = scope.subjects.filter((s) => {
            const sc = String(s.cycleCode || '').toUpperCase();
            const so = String(s.optionCode || 'TRONC_COMMUN').toUpperCase();
            if (classCycle && sc && sc !== classCycle) return false;
            if (classCycle === 'HUMANITES' && classOption && classOption !== 'TRONC_COMMUN') {
              if (so && so !== 'TRONC_COMMUN' && so !== classOption) return false;
            }
            return true;
          });

          const allowedSubjectIds = new Set(subjects.map((s) => s.id));

          // Charger les cotes des élèves de cette salle avec respect de la hiérarchie de validation
          if (fullStudents.length > 0) {
            const stPh = fullStudents.map(() => '?').join(',');
            const rawCotes = db.prepare(`
              SELECT id, eleve_id, matiere_id, classe_id, periode, type, score, max_score, date_cote, data_json
              FROM cotes
              WHERE eleve_id IN (${stPh})
              ORDER BY COALESCE(date_cote, '') ASC, rowid ASC
            `).all(...fullStudents.map((s) => s.id));

            existingCotes = rawCotes
              .filter((c) => {
                if (scope.isDirection) return true;
                // Toujours visible si c'est une matière attribuée à cet enseignant
                if (allowedSubjectIds.has(c.matiere_id)) return true;
                // Pour un titulaire (ex: Secondaire multi-profs), seules les notes validées/transmises par la Direction sont visibles
                if (isTitulaireOfClass) {
                  const d = safeJsonParse(c.data_json, {});
                  const st = String(d.statut || '').toUpperCase();
                  return st === 'VALIDE_DE' || st === 'TRANSMIS_TITULAIRE' || st === 'VALIDE' || st === 'APPROUVE';
                }
                return false;
              })
              .map(({ data_json, ...rest }) => rest);
          } else {
            existingCotes = [];
          }
        }

        const activePeriodCodes = getActivePeriodCodes(db, scope.activeYear, activeClass?.cycle_id);

        const allUnlockReqs = readAppConfigJson(db, 'grade_unlock_requests', []) || [];
        const myPendingUnlocks = allUnlockReqs.filter(
          (r) =>
            r &&
            (r.statut === 'EN_ATTENTE' || r.status === 'PENDING') &&
            (r.teacherId === user.id || r.requestedById === user.id)
        );

        const { schedule: teacherSchedule, attendanceWindow } = getTeacherScheduleAndWindow(
          db,
          scope,
          user,
          effectiveClassId
        );

        // Charger les pointages / justifications de cours du jour pour cet enseignant
        const allCheckins = readAppConfigJson(db, 'teacher_schedule_checkins_v1', {}) || {};
        const todayCheckins = {};
        for (const sl of teacherSchedule) {
          const ck = allCheckins[`${today}::${sl.id}`];
          if (ck) todayCheckins[sl.id] = ck;
        }

        const permissions = [
          { key: 'scope', label: scope.isDirection ? 'Supervision de l’ensemble des salles' : 'Gestion de vos salles et élèves affectés', allowed: true },
          { key: 'schedule', label: 'Consultation de votre horaire de cours (lecture seule) & justificatifs', allowed: true },
          { key: 'attendance', label: 'Pointage du registre de présence (pendant vos heures de cours)', allowed: true },
          { key: 'evaluations', label: 'Création, programmation et suivi des évaluations', allowed: true },
          { key: 'grades_create', label: `Saisie des cotes sur la période en cours (${activePeriodCodes.join(', ')})`, allowed: true },
          { key: 'grades_unlock', label: 'Demande motivée de modification auprès de la Direction', allowed: true },
          ...(isTitulaireOfClass ? [{ key: 'student_sheet', label: 'Consultation de la fiche élève de votre salle', allowed: true }] : []),
        ];

        return sendJson(req, res, 200, {
          ok: true,
          activeSchoolYear: scope.activeYear ? { id: scope.activeYear.id, nom: scope.activeYear.nom } : null,
          today,
          assignedOnly: !scope.isDirection,
          isTitulaireOfClass,
          activePeriodCodes,
          selectedClassId: effectiveClassId,
          teacherProfile: scope.teacherProfile,
          teacherSchedule,
          todayCheckins,
          attendanceWindow,
          classes: classesWithCounts,
          subjects,
          students,
          todayPresences,
          existingCotes,
          pendingUnlocksCount: myPendingUnlocks.length,
          myPendingUnlocks,
          permissions,
        });
      }

      // ── 6f-ter. ENDPOINT DÉDIÉ HORAIRES ENSEIGNANT (RAFRAÎCHISSEMENT DIRECT) ──
      if (req.method === 'GET' && pathname === '/api/lan/teacher/schedule') {
        if (!TEACHER_ROLES.has(user.role)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }
        const classId = urlObj.searchParams.get('classId') || '';
        const today = urlObj.searchParams.get('date') || new Date().toISOString().slice(0, 10);
        const scope = resolveTeacherScope(db, user);
        const effectiveClassId = classId || scope.classes[0]?.id || '';
        const { schedule, attendanceWindow } = getTeacherScheduleAndWindow(db, scope, user, effectiveClassId);
        const allCheckins = readAppConfigJson(db, 'teacher_schedule_checkins_v1', {}) || {};
        const todayCheckins = {};
        for (const sl of schedule) {
          const ck = allCheckins[`${today}::${sl.id}`];
          if (ck) todayCheckins[sl.id] = ck;
        }
        return sendJson(req, res, 200, {
          ok: true,
          teacherSchedule: schedule,
          todayCheckins,
          attendanceWindow,
        });
      }

      // ── 6f-bis. POINTAGE / JUSTIFICATION DE RETARD OU EMPÊCHEMENT SUR UN COURS ──
      if (req.method === 'POST' && pathname === '/api/lan/teacher/schedule/checkin') {
        if (!TEACHER_ROLES.has(user.role)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }
        const body = await readJsonBody(req);
        const slotId = String(body.slotId || '');
        const statut = ['PRESENT', 'RETARD', 'JUSTIFIE_RETARD', 'EMPECHEMENT'].includes(String(body.statut || '').toUpperCase())
          ? String(body.statut).toUpperCase()
          : 'PRESENT';
        const motif = String(body.motif || '').trim();
        const dateJour = String(body.date || new Date().toISOString().slice(0, 10));
        const matiereNom = String(body.matiereNom || 'Cours');
        const classeNom = String(body.classeNom || '');
        const heureDebut = String(body.heureDebut || '');
        const delayMinutes = Math.max(0, Number(body.delayMinutes || 0));

        if (!slotId) return sendJson(req, res, 400, { ok: false, error: 'slotId requis.' });
        if ((statut === 'JUSTIFIE_RETARD' || statut === 'EMPECHEMENT') && !motif) {
          return sendJson(req, res, 400, { ok: false, error: 'Veuillez indiquer un motif justificatif.' });
        }

        const allCheckins = readAppConfigJson(db, 'teacher_schedule_checkins_v1', {}) || {};
        const key = `${dateJour}::${slotId}`;
        const rec = {
          slotId,
          date: dateJour,
          teacherId: user.id,
          teacherNom: userDisplayName,
          statut,
          motif: motif || undefined,
          delayMinutes,
          matiereNom,
          classeNom,
          heureDebut,
          checkedAt: new Date().toISOString(),
        };
        allCheckins[key] = rec;

        db.prepare(`
          INSERT INTO app_config (key, value) VALUES ('teacher_schedule_checkins_v1', ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value
        `).run(JSON.stringify(allCheckins));

        const isIssue = statut === 'RETARD' || statut === 'JUSTIFIE_RETARD' || statut === 'EMPECHEMENT';
        writeAudit(db, {
          userId: user.id,
          userNom: userDisplayName,
          userRole: user.role,
          action: statut === 'EMPECHEMENT' ? 'JUSTIFICATION_EMPECHEMENT_COURS' : isIssue ? 'JUSTIFICATION_RETARD_COURS' : 'PRESENCE_COURS_ENSEIGNANT',
          module: 'HORAIRES',
          entite: 'CreneauCours',
          entiteId: slotId,
          details: { dateJour, matiereNom, classeNom, heureDebut, statut, delayMinutes, motif, canal: 'MOBILE_LAN' },
          ip,
        });

        pushNotification(db, {
          severity: statut === 'EMPECHEMENT' ? 'danger' : isIssue ? 'warning' : 'success',
          category: 'HORAIRES',
          title:
            statut === 'EMPECHEMENT'
              ? `Empêchement enseignant : ${matiereNom}`
              : isIssue
              ? `Retard justifié (+${delayMinutes} min) : ${matiereNom}`
              : `Début de cours confirmé : ${matiereNom}`,
          message:
            motif
              ? `${userDisplayName} (${classeNom}, ${heureDebut}) — Motif : ${motif}`
              : `${userDisplayName} a confirmé sa présence en ${classeNom} (${heureDebut}).`,
          targetRoles: ['PROMOTEUR_ADMIN', 'PREFET_DIRECTEUR', 'DIRECTEUR_ECOLE', 'DIRECTEUR_ETUDES', 'DIRECTEUR_DISCIPLINE'],
          actorNom: userDisplayName,
          needsApproval: statut === 'EMPECHEMENT',
          details: { slotId, classeNom, matiereNom, heureDebut, statut, delayMinutes, motif },
        });

        emitSync('lan', 'teacher_checkin', rec);
        return sendJson(req, res, 200, { ok: true, checkin: rec });
      }

      // ── 6g. FICHE ÉLÈVE (TITULAIRE PRINCIPAL — IDENTITÉ & SCOLARITÉ UNIQUEMENT)
      if (req.method === 'GET' && pathname === '/api/lan/teacher/student-sheet') {
        if (!TEACHER_ROLES.has(user.role)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }
        const classId = urlObj.searchParams.get('classId') || '';
        const eleveId = urlObj.searchParams.get('eleveId') || '';
        if (!classId || !eleveId) {
          return sendJson(req, res, 400, { ok: false, error: 'classId et eleveId requis.' });
        }

        const scope = resolveTeacherScope(db, user);
        if (!scope.isDirection && !scope.titulaireClassIds.has(classId)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }

        const cls = db.prepare('SELECT id, nom, cycle_id, option_code, salle FROM classes WHERE id = ?').get(classId);
        const eleve = db.prepare(`
          SELECT id, registration_number, prenom, nom, postnom, sexe, date_naissance, lieu_naissance, statut
          FROM eleves
          WHERE id = ? AND (class_id = ? OR class_id = ?)
        `).get(eleveId, classId, cls?.nom || classId);

        if (!eleve) {
          return sendJson(req, res, 404, { ok: false, error: 'Élève introuvable dans cette salle.' });
        }

        const presRows = db.prepare('SELECT statut FROM presences WHERE eleve_id = ?').all(eleveId);
        const attendanceSummary = {
          total: presRows.length,
          presents: presRows.filter((p) => p.statut === 'PRESENT').length,
          absents: presRows.filter((p) => p.statut === 'ABSENT').length,
          retards: presRows.filter((p) => p.statut === 'RETARD').length,
          excuses: presRows.filter((p) => p.statut === 'EXCUSE').length,
        };

        const cotes = db.prepare('SELECT matiere_id, periode, score, max_score FROM cotes WHERE eleve_id = ?').all(eleveId);
        const totObtenu = cotes.reduce((s, c) => s + Number(c.score || 0), 0);
        const totMax = cotes.reduce((s, c) => s + Number(c.max_score || 20), 0);
        const avgPct = totMax > 0 ? Math.round((totObtenu / totMax) * 1000) / 10 : null;

        return sendJson(req, res, 200, {
          ok: true,
          classe: cls || { id: classId, nom: 'Classe' },
          eleve: {
            id: eleve.id,
            matricule: eleve.registration_number || '—',
            nomComplet: `${eleve.nom} ${eleve.postnom || ''} ${eleve.prenom}`.replace(/\s+/g, ' ').trim(),
            sexe: eleve.sexe || 'M',
            dateNaissance: eleve.date_naissance || '—',
            lieuNaissance: eleve.lieu_naissance || '—',
            statut: eleve.statut || 'ACTIF',
          },
          attendanceSummary,
          academicSummary: {
            gradesCount: cotes.length,
            totObtenu,
            totMax,
            avgPct,
          },
        });
      }

      // ── 6h. GESTION DES ÉVALUATIONS PAR CATÉGORIE (EPREUVES — SYNCHRO DESKTOP 1:1) ──
      const ALLOWED_EVAL_TYPES = new Set([
        'INTERROGATION',
        'EXERCICE_CONTROLE',
        'DEVOIR',
        'TRAVAIL_PRATIQUE',
        'PRATIQUE',
        'EXAMEN',
        'EXAMEN_BLANC',
        'PROJET',
        'COMPOSITION',
      ]);
      const normalizeEvalTypeForStorage = (raw) => {
        const t = String(raw || 'INTERROGATION').toUpperCase();
        if (t === 'PRATIQUE' || t === 'TP_PRATIQUE' || t === 'TP') return 'TRAVAIL_PRATIQUE';
        return ALLOWED_EVAL_TYPES.has(t) ? t : 'INTERROGATION';
      };
      const normalizeEvalTypeForUi = (raw) => {
        const t = String(raw || 'INTERROGATION').toUpperCase();
        if (t === 'TRAVAIL_PRATIQUE' || t === 'TP_PRATIQUE' || t === 'TP') return 'PRATIQUE';
        return ALLOWED_EVAL_TYPES.has(t) ? t : 'INTERROGATION';
      };
      const normalizeEvalStatusForStorage = (raw) => {
        const s = String(raw || 'PLANIFIEE').toUpperCase();
        if (s === 'PLANIFIEE' || s === 'PROGRAMMEE') return 'PROGRAMMEE';
        if (['EN_COURS', 'CORRIGEE', 'PUBLIEE'].includes(s)) return s;
        return 'PROGRAMMEE';
      };
      const normalizeEvalStatusForUi = (raw) => {
        const s = String(raw || 'PROGRAMMEE').toUpperCase();
        if (s === 'PROGRAMMEE') return 'PLANIFIEE';
        if (['PLANIFIEE', 'EN_COURS', 'CORRIGEE', 'PUBLIEE'].includes(s)) return s;
        return 'PLANIFIEE';
      };

      if (req.method === 'GET' && pathname === '/api/lan/teacher/evaluations') {
        if (!TEACHER_ROLES.has(user.role)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }
        const classId = urlObj.searchParams.get('classId') || '';
        if (!classId) return sendJson(req, res, 400, { ok: false, error: 'classId requis.' });

        const scope = resolveTeacherScope(db, user);
        if (!scope.isDirection && !scope.allowedClassIds.has(classId)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }

        const rows = db.prepare('SELECT * FROM epreuves WHERE classe_id = ? ORDER BY date_epreuve DESC, rowid DESC').all(classId);
        const subjectsMap = new Map(scope.subjects.map((s) => [s.id, s]));

        // Charger aussi les cotes liées par evaluationId dans la table cotes (compatibilité 100% Desktop)
        const cotesByEval = new Map();
        try {
          const coteRows = db.prepare('SELECT eleve_id, score, data_json FROM cotes WHERE classe_id = ?').all(classId);
          for (const cr of coteRows) {
            const cd = safeJsonParse(cr.data_json, {});
            if (cd.evaluationId) {
              if (!cotesByEval.has(cd.evaluationId)) cotesByEval.set(cd.evaluationId, {});
              cotesByEval.get(cd.evaluationId)[cr.eleve_id] = Number(cr.score);
            }
          }
        } catch {}

        const evaluations = rows
          .filter((r) => scope.isDirection || subjectsMap.has(r.matiere_id))
          .map((r) => {
            const d = safeJsonParse(r.data_json, {});
            const mergedNotes = {
              ...(d.notes && typeof d.notes === 'object' ? d.notes : {}),
              ...(cotesByEval.get(r.id) || {}),
            };
            const maxPoints = Number(d.maxPoints || subjectsMap.get(r.matiere_id)?.maxScore || 10);
            const vals = Object.values(mergedNotes).filter((v) => v !== '' && v !== null && !Number.isNaN(Number(v))).map(Number);
            const passCount = vals.filter((v) => v >= maxPoints / 2).length;
            const avgScore = vals.length > 0 ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null;
            return {
              id: r.id,
              classeId: r.classe_id,
              matiereId: r.matiere_id,
              nomMatiere: d.nomMatiere || subjectsMap.get(r.matiere_id)?.nom || 'Matière',
              titre: d.titre || 'Évaluation',
              type: normalizeEvalTypeForUi(d.type),
              periode: r.periode || d.periode || 'P1',
              dateEmission: d.dateEmission || r.date_epreuve || d.dateEpreuve || '',
              dateEpreuve: r.date_epreuve || d.dateEpreuve || '',
              dateRemise: d.dateRemise || '',
              dateDerogation: d.dateDerogation || '',
              maxPoints,
              statut: normalizeEvalStatusForUi(r.statut || d.statut),
              integreeRegistre: Boolean(d.integreeRegistre),
              validationStatut: d.validationStatut || null,
              remarques: d.remarques || '',
              notes: mergedNotes,
              stats: {
                gradedCount: vals.length,
                passCount,
                passRate: vals.length > 0 ? Math.round((passCount / vals.length) * 100) : null,
                avgScore,
              },
            };
          });

        return sendJson(req, res, 200, { ok: true, evaluations });
      }

      if (req.method === 'POST' && pathname === '/api/lan/teacher/evaluations') {
        if (!TEACHER_ROLES.has(user.role)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }
        const body = await readJsonBody(req);
        const classId = String(body.classId || '');
        const matiereId = String(body.matiereId || '');
        const titre = String(body.titre || '').trim();
        const storageType = normalizeEvalTypeForStorage(body.type);
        const uiType = normalizeEvalTypeForUi(storageType);
        const todayStr = new Date().toISOString().slice(0, 10);
        const dateEpreuve = String(body.dateEpreuve || todayStr);
        const dateEmission = String(body.dateEmission || dateEpreuve || todayStr);
        const dateRemise = body.dateRemise ? String(body.dateRemise) : undefined;
        const dateDerogation = body.dateDerogation ? String(body.dateDerogation) : undefined;
        const maxPoints = Math.max(1, Number(body.maxPoints || 10));
        const storageStatut = normalizeEvalStatusForStorage(body.statut || 'PLANIFIEE');
        const remarques = String(body.remarques || '').trim();

        if (!classId || !matiereId || !titre) {
          return sendJson(req, res, 400, { ok: false, error: 'Classe, matière et titre requis.' });
        }

        const scope = resolveTeacherScope(db, user);
        if (!scope.isDirection && !scope.allowedClassIds.has(classId)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }

        const cls = scope.classes.find((c) => c.id === classId);
        const sub = scope.subjects.find((s) => s.id === matiereId);
        const activePeriods = getActivePeriodCodes(db, scope.activeYear, cls?.cycle_id);
        const periode = String(body.periode || activePeriods[0] || 'P1').toUpperCase();

        if (!scope.isDirection && !activePeriods.includes(periode)) {
          return sendJson(req, res, 403, { ok: false, error: `Seule la période en cours (${activePeriods.join(', ')}) est ouverte.` });
        }

        const id = `epr_mob_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
        const cible = ['EXAMEN', 'EXAMEN_BLANC', 'COMPOSITION'].includes(uiType) ? 'EXAMEN' : 'PERIODE';
        const dataObj = {
          id,
          titre,
          type: storageType,
          cible,
          periode,
          cycleId: cls?.cycle_id || '',
          classeId: classId,
          nomClasse: cls?.nom || '',
          optionCode: cls?.option_code || undefined,
          matiereId,
          nomMatiere: sub?.nom || '',
          professeurId: user.id,
          nomProfesseur: userDisplayName,
          schoolYearId: scope.activeYear?.id || '',
          dateEmission,
          dateEpreuve,
          dateRemise,
          dateDerogation,
          maxPoints,
          statut: storageStatut,
          validationStatut: 'EN_ATTENTE',
          integreeRegistre: false,
          remarques: remarques || undefined,
          notes: {},
          source: 'MOBILE_LAN',
        };

        db.prepare(`
          INSERT INTO epreuves (id, classe_id, matiere_id, professeur_id, periode, statut, date_epreuve, data_json)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(id, classId, matiereId, user.id, periode, storageStatut, dateEpreuve, JSON.stringify(dataObj));

        writeAudit(db, {
          userId: user.id,
          userNom: userDisplayName,
          userRole: user.role,
          action: 'CREATION_EVALUATION',
          module: 'PEDAGOGIE',
          entite: 'EpreuveScolaire',
          entiteId: id,
          details: {
            titre,
            type: storageType,
            periode,
            nomClasse: cls?.nom,
            nomMatiere: sub?.nom,
            maxPoints,
            dateEmission,
            dateEpreuve,
            dateRemise,
            dateDerogation,
            canal: 'MOBILE_LAN',
          },
          ip,
        });

        emitSync('epreuves', 'created', { id, classId });
        pushNotification(db, {
          severity: 'info',
          category: 'EVALUATIONS',
          title: 'Nouvelle évaluation programmée',
          message: `${userDisplayName} a créé « ${titre} » (${sub?.nom || 'Matière'} · ${cls?.nom || 'Classe'}).`,
          targetRoles: ['PROMOTEUR_ADMIN', 'PREFET_DIRECTEUR', 'DIRECTEUR_ECOLE', 'DIRECTEUR_ETUDES'],
          actorNom: userDisplayName,
        });
        return sendJson(req, res, 200, { ok: true, evaluation: dataObj });
      }

      // Helper : attribuer automatiquement les points d'une évaluation corrigée et retenue dans la grille de la période
      // (UNIQUEMENT pour les élèves dont la cote de la période n'est pas encore remplie)
      const attributeEvaluationToPeriodGrid = (row, d, scope, targetPeriod) => {
        const notesObj = d.notes && typeof d.notes === 'object' ? d.notes : {};
        const noteEntries = Object.entries(notesObj).filter(([, v]) => v !== '' && v !== null && !Number.isNaN(Number(v)));
        if (!d.integreeRegistre || noteEntries.length === 0) {
          return { attributedCount: 0, skippedExisting: 0 };
        }
        const sub = scope.subjects.find((s) => s.id === row.matiere_id);
        const isExamPeriod = String(targetPeriod || '').toUpperCase().startsWith('EX');
        const periodMax = isExamPeriod
          ? Number(sub?.maxExamen || (sub?.maxScore || 20) * 2)
          : Number(sub?.maxScore || 20);
        const evalMax = Math.max(1, Number(d.maxPoints || periodMax));
        const todayDate = new Date().toISOString().slice(0, 10);

        const existingPeriodRows = db
          .prepare('SELECT eleve_id, data_json FROM cotes WHERE matiere_id = ? AND periode = ?')
          .all(row.matiere_id, targetPeriod);
        const alreadyFilledEleves = new Set();
        for (const r of existingPeriodRows) {
          const rd = safeJsonParse(r.data_json, {});
          // Une cote officielle de grille de période n'a pas d'evaluationId
          if (!rd.evaluationId) {
            alreadyFilledEleves.add(r.eleve_id);
          }
        }

        const insertPeriodCote = db.prepare(`
          INSERT INTO cotes (id, eleve_id, matiere_id, classe_id, periode, type, score, max_score, date_cote, data_json)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        let attributedCount = 0;
        let skippedExisting = 0;
        const txAttr = db.transaction(() => {
          for (const [elId, rawVal] of noteEntries) {
            if (alreadyFilledEleves.has(elId)) {
              skippedExisting += 1;
              continue;
            }
            const rawNum = Number(rawVal);
            const scaled = Math.min(periodMax, Math.max(0, Math.round((rawNum / evalMax) * periodMax * 10) / 10));
            const cid = `cote_auto_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
            insertPeriodCote.run(
              cid,
              elId,
              row.matiere_id,
              row.classe_id,
              targetPeriod,
              isExamPeriod ? 'EXAMEN' : 'INTERROGATION',
              scaled,
              periodMax,
              todayDate,
              JSON.stringify({
                source: 'AUTO_EVALUATION',
                fromEvaluationId: row.id,
                fromEvaluationTitre: d.titre || 'Évaluation',
                createdBy: userDisplayName,
                createdAt: new Date().toISOString(),
              })
            );
            attributedCount += 1;
          }
        });
        txAttr();

        if (attributedCount > 0) {
          writeAudit(db, {
            userId: user.id,
            userNom: userDisplayName,
            userRole: user.role,
            action: 'ATTRIBUTION_AUTO_PERIODE',
            module: 'COTATION',
            entite: 'CotesPeriode',
            entiteId: row.id,
            details: {
              titre: d.titre || 'Évaluation',
              matiere: d.nomMatiere || '',
              classe: d.nomClasse || '',
              periode: targetPeriod,
              attributedCount,
              skippedExisting,
            },
            ip,
          });
          emitSync('cotes', 'auto_attributed', { classId: row.classe_id, periode: targetPeriod, attributedCount });
        }

        return { attributedCount, skippedExisting };
      };

      // ── 6h-bis. MODIFIER UNE ÉVALUATION (UNIQUEMENT AVANT CORRECTION) ──────
      if (req.method === 'POST' && pathname === '/api/lan/teacher/evaluations/update') {
        if (!TEACHER_ROLES.has(user.role)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }
        const body = await readJsonBody(req);
        const evaluationId = String(body.evaluationId || '');
        if (!evaluationId) return sendJson(req, res, 400, { ok: false, error: 'evaluationId requis.' });

        const row = db.prepare('SELECT * FROM epreuves WHERE id = ?').get(evaluationId);
        if (!row) return sendJson(req, res, 404, { ok: false, error: 'Évaluation introuvable.' });

        const scope = resolveTeacherScope(db, user);
        if (!scope.isDirection && !scope.allowedClassIds.has(row.classe_id)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }

        const d = safeJsonParse(row.data_json, {});
        const alreadyCorrected =
          ['CORRIGEE', 'PUBLIEE'].includes(String(row.statut || d.statut || '').toUpperCase()) ||
          Object.keys(d.notes || {}).length > 0;
        if (alreadyCorrected && !scope.isDirection) {
          return sendJson(req, res, 403, {
            ok: false,
            error: 'Cette évaluation est déjà corrigée et verrouillée : toute modification est impossible.',
          });
        }

        const titre = String(body.titre || d.titre || '').trim();
        if (!titre) return sendJson(req, res, 400, { ok: false, error: 'Titre requis.' });
        const storageType = normalizeEvalTypeForStorage(body.type || d.type);
        const storageStatut = normalizeEvalStatusForStorage(body.statut || d.statut || 'PLANIFIEE');
        const nextPeriode = String(body.periode || row.periode || d.periode || 'P1').toUpperCase();
        const nextDate = String(body.dateEpreuve || row.date_epreuve || d.dateEpreuve || '');
        const nextMax = Math.max(1, Number(body.maxPoints || d.maxPoints || 10));

        const updatedObj = {
          ...d,
          titre,
          type: storageType,
          periode: nextPeriode,
          statut: storageStatut,
          dateEmission: body.dateEmission !== undefined ? String(body.dateEmission || '') : d.dateEmission,
          dateEpreuve: nextDate,
          dateRemise: body.dateRemise !== undefined ? (String(body.dateRemise || '') || undefined) : d.dateRemise,
          dateDerogation: body.dateDerogation !== undefined ? (String(body.dateDerogation || '') || undefined) : d.dateDerogation,
          maxPoints: nextMax,
          remarques: body.remarques !== undefined ? String(body.remarques || '').trim() : d.remarques,
          updatedAt: new Date().toISOString(),
        };

        db.prepare('UPDATE epreuves SET periode = ?, statut = ?, date_epreuve = ?, data_json = ? WHERE id = ?').run(
          nextPeriode,
          storageStatut,
          nextDate,
          JSON.stringify(updatedObj),
          evaluationId
        );

        writeAudit(db, {
          userId: user.id,
          userNom: userDisplayName,
          userRole: user.role,
          action: 'MODIFICATION_EVALUATION',
          module: 'PEDAGOGIE',
          entite: 'EpreuveScolaire',
          entiteId: evaluationId,
          details: { titre, type: storageType, periode: nextPeriode, maxPoints: nextMax, canal: 'MOBILE_LAN' },
          ip,
        });

        emitSync('epreuves', 'updated', { id: evaluationId, classId: row.classe_id });
        return sendJson(req, res, 200, { ok: true, evaluation: updatedObj });
      }

      if (req.method === 'POST' && pathname === '/api/lan/teacher/evaluations/scores') {
        if (!TEACHER_ROLES.has(user.role)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }
        const body = await readJsonBody(req);
        const evaluationId = String(body.evaluationId || '');
        const incomingNotes = body.notes && typeof body.notes === 'object' ? body.notes : {};
        if (!evaluationId) return sendJson(req, res, 400, { ok: false, error: 'evaluationId requis.' });

        const row = db.prepare('SELECT * FROM epreuves WHERE id = ?').get(evaluationId);
        if (!row) return sendJson(req, res, 404, { ok: false, error: 'Évaluation introuvable.' });

        const scope = resolveTeacherScope(db, user);
        if (!scope.isDirection && !scope.allowedClassIds.has(row.classe_id)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }

        const d = safeJsonParse(row.data_json, {});
        const alreadyCorrected =
          ['CORRIGEE', 'PUBLIEE'].includes(String(row.statut || d.statut || '').toUpperCase()) &&
          Object.keys(d.notes || {}).length > 0;
        if (alreadyCorrected && !scope.isDirection) {
          return sendJson(req, res, 403, {
            ok: false,
            error: 'Cette évaluation est déjà corrigée et verrouillée : modification impossible.',
          });
        }
        const maxPoints = Number(d.maxPoints || 10);
        const cleanNotes = { ...(d.notes || {}) };
        let count = 0;
        for (const [elId, val] of Object.entries(incomingNotes)) {
          if (val === '' || val === null || val === undefined) continue;
          const n = Number(val);
          if (!Number.isNaN(n) && n >= 0 && n <= maxPoints) {
            cleanNotes[elId] = n;
            count++;
          }
        }
        const nextStatut = Object.keys(cleanNotes).length > 0 ? 'CORRIGEE' : row.statut;
        d.notes = cleanNotes;
        d.statut = nextStatut;
        d.validationStatut = d.validationStatut || 'EN_ATTENTE';
        d.updatedAt = new Date().toISOString();

        const evalTypeForCote = normalizeEvalTypeForUi(d.type);
        const evalDate = row.date_epreuve || d.dateEpreuve || new Date().toISOString().slice(0, 10);

        // Synchroniser à la fois dans epreuves ET dans cotes (evaluationId) pour visibilité immédiate sur Desktop
        const tx = db.transaction(() => {
          db.prepare('UPDATE epreuves SET statut = ?, data_json = ? WHERE id = ?').run(nextStatut, JSON.stringify(d), evaluationId);

          const existingEvalCotes = db.prepare('SELECT id, eleve_id, data_json FROM cotes WHERE classe_id = ?').all(row.classe_id);
          const existingByEleve = new Map();
          for (const ec of existingEvalCotes) {
            const ecd = safeJsonParse(ec.data_json, {});
            if (ecd.evaluationId === evaluationId) {
              existingByEleve.set(ec.eleve_id, ec.id);
            }
          }

          const insertCoteStmt = db.prepare(`
            INSERT INTO cotes (id, eleve_id, matiere_id, classe_id, periode, type, score, max_score, date_cote, data_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          const updateCoteStmt = db.prepare(`
            UPDATE cotes SET score = ?, max_score = ?, date_cote = ?, data_json = ? WHERE id = ?
          `);

          for (const [elId, numScore] of Object.entries(cleanNotes)) {
            const coteData = {
              evaluationId,
              eleveId: elId,
              anneeScolaireId: d.schoolYearId || scope.activeYear?.id || '',
              matiereId: row.matiere_id,
              classeId: row.classe_id,
              enseignantId: user.id,
              optionCode: d.optionCode || '',
              periode: row.periode || d.periode || 'P1',
              type: evalTypeForCote,
              score: numScore,
              maxScore: maxPoints,
              dateCote: evalDate,
              titre: d.titre || 'Évaluation',
              libelle: d.titre || 'Évaluation',
              statut: 'SOUMIS',
              source: 'MOBILE_LAN',
            };
            const existingId = existingByEleve.get(elId);
            if (existingId) {
              updateCoteStmt.run(numScore, maxPoints, evalDate, JSON.stringify(coteData), existingId);
            } else {
              const cid = `cote_epr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
              insertCoteStmt.run(
                cid,
                elId,
                row.matiere_id,
                row.classe_id,
                row.periode || d.periode || 'P1',
                evalTypeForCote,
                numScore,
                maxPoints,
                evalDate,
                JSON.stringify(coteData)
              );
            }
          }
        });
        tx();

        writeAudit(db, {
          userId: user.id,
          userNom: userDisplayName,
          userRole: user.role,
          action: 'CORRECTION_EVALUATION',
          module: 'PEDAGOGIE',
          entite: 'EpreuveScolaire',
          entiteId: evaluationId,
          details: { titre: d.titre, count, statut: nextStatut, canal: 'MOBILE_LAN' },
          ip,
        });

        emitSync('epreuves', 'scores_updated', { id: evaluationId, classId: row.classe_id, count });
        // Si l'évaluation est déjà VALIDÉE pour la période, attribuer automatiquement les points dans la grille (cellules vides uniquement)
        const attr =
          d.integreeRegistre && (d.validationStatut === 'VALIDEE' || scope.isDirection)
            ? attributeEvaluationToPeriodGrid(row, d, scope, row.periode || d.periode || 'P1')
            : { attributedCount: 0, skippedExisting: 0 };
        pushNotification(db, {
          severity: 'info',
          category: 'PEDAGOGIE',
          title: 'Évaluation corrigée',
          message: `${userDisplayName} a encodé ${count} note(s) pour « ${d.titre || 'Évaluation'} »${
            attr.attributedCount > 0 ? ` (${attr.attributedCount} attribuée(s) en ${row.periode || d.periode || 'P1'})` : ''
          }.`,
          targetRoles: ['PROMOTEUR_ADMIN', 'PREFET_DIRECTEUR', 'DIRECTEUR_ECOLE', 'DIRECTEUR_ETUDES'],
          actorNom: userDisplayName,
        });
        return sendJson(req, res, 200, {
          ok: true,
          saved: count,
          statut: nextStatut,
          attributedCount: attr.attributedCount,
          skippedExisting: attr.skippedExisting,
        });
      }

      // ── 6i. SÉLECTION DES ÉVALUATIONS COMPTABILISÉES POUR LA PÉRIODE (TRACÉ) ──
      if (req.method === 'POST' && pathname === '/api/lan/teacher/evaluations/toggle-period') {
        if (!TEACHER_ROLES.has(user.role)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }
        const body = await readJsonBody(req);
        const evaluationId = String(body.evaluationId || '');
        const includeInPeriod = Boolean(body.includeInPeriod);
        if (!evaluationId) return sendJson(req, res, 400, { ok: false, error: 'evaluationId requis.' });

        const row = db.prepare('SELECT * FROM epreuves WHERE id = ?').get(evaluationId);
        if (!row) return sendJson(req, res, 404, { ok: false, error: 'Évaluation introuvable.' });

        const scope = resolveTeacherScope(db, user);
        if (!scope.isDirection && !scope.allowedClassIds.has(row.classe_id)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }

        const d = safeJsonParse(row.data_json, {});
        const targetPeriod = String(body.targetPeriod || row.periode || d.periode || 'P1').toUpperCase();
        d.integreeRegistre = includeInPeriod;
        d.periode = targetPeriod;
        d.periodeSelectionneePar = userDisplayName;
        d.periodeSelectionneeLe = new Date().toISOString();
        if (includeInPeriod) {
          d.validationStatut = scope.isDirection ? 'VALIDEE' : 'EN_ATTENTE';
          if (scope.isDirection) {
            d.valideParNom = userDisplayName;
            d.valideLe = new Date().toISOString();
          }
        } else {
          d.validationStatut = null;
        }

        db.prepare('UPDATE epreuves SET periode = ?, data_json = ? WHERE id = ?').run(
          targetPeriod,
          JSON.stringify(d),
          evaluationId
        );

        writeAudit(db, {
          userId: user.id,
          userNom: userDisplayName,
          userRole: user.role,
          action: includeInPeriod ? 'PROPOSITION_EVALUATION_PERIODE' : 'RETRAIT_EVALUATION_PERIODE',
          module: 'PEDAGOGIE',
          entite: 'EpreuveScolaire',
          entiteId: evaluationId,
          details: {
            titre: d.titre || 'Évaluation',
            matiere: d.nomMatiere || '',
            classe: d.nomClasse || '',
            periode: targetPeriod,
            incluse: includeInPeriod,
            validationStatut: d.validationStatut,
            canal: 'MOBILE_LAN',
          },
          ip,
        });

        pushNotification(db, {
          severity: includeInPeriod && !scope.isDirection ? 'warning' : includeInPeriod ? 'success' : 'info',
          category: 'PEDAGOGIE',
          title: includeInPeriod
            ? scope.isDirection
              ? `Évaluation validée pour ${targetPeriod}`
              : `Approbation requise : évaluation pour ${targetPeriod}`
            : `Évaluation retirée de ${targetPeriod}`,
          message: `${userDisplayName} ${
            includeInPeriod
              ? scope.isDirection
                ? `a validé « ${d.titre || 'Évaluation'} » (${d.nomMatiere || ''}) pour la période ${targetPeriod}.`
                : `propose « ${d.titre || 'Évaluation'} » (${d.nomMatiere || ''} · ${d.nomClasse || ''}) pour la période ${targetPeriod}.`
              : `a retiré « ${d.titre || 'Évaluation'} » de la période ${targetPeriod}.`
          }`,
          targetRoles: ['PROMOTEUR_ADMIN', 'PREFET_DIRECTEUR', 'DIRECTEUR_ECOLE', 'DIRECTEUR_ETUDES'],
          actorNom: userDisplayName,
          needsApproval: Boolean(includeInPeriod && !scope.isDirection),
          details: { evaluationId, periode: targetPeriod, classe: d.nomClasse, matiere: d.nomMatiere, titre: d.titre },
        });

        // Attribution automatique immédiate uniquement si déjà validée par la Direction
        const attr =
          includeInPeriod && scope.isDirection
            ? attributeEvaluationToPeriodGrid(row, d, scope, targetPeriod)
            : { attributedCount: 0, skippedExisting: 0 };

        emitSync('epreuves', 'period_toggled', { id: evaluationId, includeInPeriod, targetPeriod, validationStatut: d.validationStatut, ...attr });
        return sendJson(req, res, 200, {
          ok: true,
          evaluationId,
          integreeRegistre: includeInPeriod,
          validationStatut: d.validationStatut,
          periode: targetPeriod,
          attributedCount: attr.attributedCount,
          skippedExisting: attr.skippedExisting,
        });
      }

      // ── 6j. APPROBATION / REFUS DIRECTION D'UNE ÉVALUATION POUR LA PÉRIODE ──
      if (req.method === 'POST' && pathname === '/api/lan/promoter/evaluation-period-decision') {
        if (!PROMOTER_ROLES.has(user.role)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès réservé à la Direction / Préfet.' });
        }
        const body = await readJsonBody(req);
        const evaluationId = String(body.evaluationId || '');
        const approved = body.decision === 'APPROVED' || body.decision === 'VALIDEE' || body.approved === true;
        const note = String(body.note || '').trim();
        const result = handleEvaluationPeriodDecision(db, evaluationId, approved, userDisplayName, user.id, user.role, note, ip);
        return sendJson(req, res, result.ok ? 200 : 400, result);
      }

      // ── 6d. BULLETIN (DÉSACTIVÉ POUR LES ENSEIGNANTS SUR MOBILE — DIRECTION UNIQUEMENT)
      if (req.method === 'GET' && pathname === '/api/lan/teacher/bulletin') {
        if (!PROMOTER_ROLES.has(user.role)) {
          return sendJson(req, res, 403, { ok: false, error: 'La consultation des bulletins n’est pas activée sur l’interface enseignant.' });
        }
        const classId = urlObj.searchParams.get('classId') || '';
        const eleveId = urlObj.searchParams.get('eleveId') || '';
        if (!classId || !eleveId) {
          return sendJson(req, res, 400, { ok: false, error: 'classId et eleveId requis.' });
        }

        const scope = resolveTeacherScope(db, user);
        if (!scope.isDirection && !scope.titulaireClassIds.has(classId)) {
          return sendJson(req, res, 403, {
            ok: false,
            error: 'Accès réservé au titulaire principal de cette salle ou à la Direction.',
          });
        }

        const eleve = db.prepare('SELECT id, registration_number, nom, postnom, prenom, sexe, class_id FROM eleves WHERE id = ? AND class_id = ?').get(eleveId, classId);
        if (!eleve) return sendJson(req, res, 404, { ok: false, error: 'Élève introuvable dans cette classe.' });

        const cls = db.prepare('SELECT id, nom, cycle_id, option_code, salle FROM classes WHERE id = ?').get(classId);
        const cotes = db.prepare('SELECT matiere_id, periode, type, score, max_score FROM cotes WHERE eleve_id = ? AND classe_id = ?').all(eleveId, classId);
        const subjects = db.prepare('SELECT id, code, nom, max_score, coefficient, data_json FROM subjects ORDER BY nom ASC').all();
        const subjMap = new Map(subjects.map((s) => [s.id, s]));

        // Agréger par matière (support P1/P2/EX1/P3/P4/EX2 et T1/T2/T3)
        const bySubject = new Map();
        for (const c of cotes) {
          const sub = subjMap.get(c.matiere_id);
          const key = c.matiere_id || 'autre';
          if (!bySubject.has(key)) {
            bySubject.set(key, {
              matiereId: key,
              nom: sub?.nom || 'Matière',
              code: sub?.code || '',
              p1: null,
              p2: null,
              ex1: null,
              p3: null,
              p4: null,
              ex2: null,
              totalObtenu: 0,
              totalMax: 0,
            });
          }
          const row = bySubject.get(key);
          const sc = Number(c.score || 0);
          const mx = Number(c.max_score || sub?.max_score || 20);
          row.totalObtenu += sc;
          row.totalMax += mx;
          const p = String(c.periode || '').toUpperCase();
          if (p === 'P1' || p === '1ERE_PERIODE' || p === 'T1') row.p1 = sc;
          else if (p === 'P2' || p === '2EME_PERIODE' || p === 'T2') row.p2 = sc;
          else if (p === 'EX1' || p === 'EXAMEN_S1' || p === 'T3') row.ex1 = sc;
          else if (p === 'P3' || p === '3EME_PERIODE') row.p3 = sc;
          else if (p === 'P4' || p === '4EME_PERIODE') row.p4 = sc;
          else if (p === 'EX2' || p === 'EXAMEN_S2') row.ex2 = sc;
        }

        const lines = Array.from(bySubject.values());
        const grandTotal = lines.reduce((s, l) => s + l.totalObtenu, 0);
        const grandMax = lines.reduce((s, l) => s + l.totalMax, 0);
        const percentage = grandMax > 0 ? Math.round((grandTotal / grandMax) * 1000) / 10 : 0;
        const mention =
          percentage >= 90 ? 'Plus Grande Distinction' :
          percentage >= 80 ? 'Grande Distinction' :
          percentage >= 70 ? 'Distinction' :
          percentage >= 60 ? 'Satisfaction' :
          percentage >= 50 ? 'Passable' : 'Ajourné / Insuffisant';

        return sendJson(req, res, 200, {
          ok: true,
          school: getSchoolSummary(db),
          eleve: {
            id: eleve.id,
            matricule: eleve.registration_number || '',
            nomComplet: `${eleve.nom} ${eleve.postnom || ''} ${eleve.prenom}`.replace(/\s+/g, ' ').trim(),
            sexe: eleve.sexe || 'M',
          },
          classe: cls || { id: classId, nom: 'Classe' },
          lines,
          summary: { grandTotal, grandMax, percentage, mention },
        });
      }

      // ── 6e. DOCUMENTS & FICHES DE LA CLASSE ────────────────────────────────
      if (req.method === 'GET' && pathname === '/api/lan/teacher/documents') {
        if (!TEACHER_ROLES.has(user.role)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }
        const classId = urlObj.searchParams.get('classId') || '';
        if (!classId) return sendJson(req, res, 400, { ok: false, error: 'classId requis.' });

        const scope = resolveTeacherScope(db, user);
        if (!scope.isDirection && !scope.allowedClassIds.has(classId)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé : cette classe ne vous est pas attribuée.' });
        }

        const cls = db.prepare('SELECT id, nom, cycle_id, salle FROM classes WHERE id = ?').get(classId);
        const students = getClassStudents(db, cls || { id: classId, nom: classId });
        const isTitulaire = scope.isDirection || scope.titulaireClassIds.has(classId);

        // Pas de dossiers numériques privés ni coordonnées parents côté enseignant
        return sendJson(req, res, 200, {
          ok: true,
          isTitulaire,
          classe: cls || { id: classId, nom: 'Classe' },
          studentsCount: students.length,
          studentsList: students.map((s) => ({
            id: s.id,
            registration_number: s.registration_number || '',
            nom: s.nom || '',
            postnom: s.postnom || '',
            prenom: s.prenom || '',
            sexe: s.sexe || 'M',
          })),
        });
      }

      // ── 6f. DEMANDE DE MODIFICATION DE COTES VERROUILLÉES (FORMAT DESKTOP) ─
      if (req.method === 'POST' && pathname === '/api/lan/teacher/request-unlock') {
        if (!TEACHER_ROLES.has(user.role)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }
        const body = await readJsonBody(req);
        const classeId = String(body.classeId || '');
        const matiereId = String(body.matiereId || '');
        const motif = String(body.motif || body.reason || '').trim();
        const proposedChanges = Array.isArray(body.proposedChanges) ? body.proposedChanges : [];

        if (!motif || proposedChanges.length === 0) {
          return sendJson(req, res, 400, { ok: false, error: 'Motif et au moins une modification proposée requis.' });
        }

        const scope = resolveTeacherScope(db, user);
        if (classeId && !scope.isDirection && !scope.allowedClassIds.has(classeId)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé : cette classe ne vous est pas attribuée.' });
        }

        const cls = classeId ? db.prepare('SELECT nom FROM classes WHERE id = ?').get(classeId) : null;
        const sub = matiereId ? db.prepare('SELECT nom FROM subjects WHERE id = ?').get(matiereId) : null;

        const requests = readAppConfigJson(db, 'grade_unlock_requests', []) || [];
        const newReq = {
          id: `unlk_mob_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          classeId,
          classeNom: cls?.nom || String(body.classeNom || ''),
          matiereId,
          matiereNom: sub?.nom || String(body.matiereNom || 'Matière'),
          teacherId: user.id,
          teacherNom: userDisplayName,
          motif,
          statut: 'EN_ATTENTE',
          status: 'PENDING',
          createdAt: new Date().toISOString(),
          proposedChanges,
          source: 'MOBILE_LAN',
        };
        requests.unshift(newReq);

        db.prepare(`
          INSERT INTO app_config (key, value) VALUES ('grade_unlock_requests', ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value
        `).run(JSON.stringify(requests));

        writeAudit(db, {
          userId: user.id,
          userNom: userDisplayName,
          userRole: user.role,
          action: 'DEMANDE_MODIFICATION_COTE',
          module: 'COTATION',
          entite: 'GradeUnlockRequest',
          entiteId: newReq.id,
          details: { classeNom: newReq.classeNom, matiereNom: newReq.matiereNom, count: proposedChanges.length, motif, canal: 'MOBILE_LAN' },
          ip,
        });

        emitSync('cotes', 'unlock_requested', { id: newReq.id, classId: classeId });
        pushNotification(db, {
          severity: 'warning',
          category: 'GRADES',
          title: 'Approbation requise : modification de cote',
          message: `${userDisplayName} demande ${proposedChanges.length} correction(s) en ${newReq.matiereNom} (${newReq.classeNom}) — Motif : ${motif}.`,
          targetRoles: ['PROMOTEUR_ADMIN', 'PREFET_DIRECTEUR', 'DIRECTEUR_ECOLE', 'DIRECTEUR_ETUDES'],
          actorNom: userDisplayName,
          needsApproval: true,
          details: { requestId: newReq.id, classeNom: newReq.classeNom, matiereNom: newReq.matiereNom, motif, count: proposedChanges.length },
        });
        return sendJson(req, res, 200, { ok: true, request: newReq });
      }

      // ── 6b. ENREGISTRER LES PRÉSENCES (ASSIDUITÉ MOBILE) ───────────────────
      if (req.method === 'POST' && pathname === '/api/lan/teacher/presences') {
        if (!TEACHER_ROLES.has(user.role)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }

        const body = await readJsonBody(req);
        const classId = String(body.classId || '');
        const dateJour = String(body.date || new Date().toISOString().slice(0, 10));
        const items = Array.isArray(body.items) ? body.items : [];

        if (!classId || items.length === 0) {
          return sendJson(req, res, 400, { ok: false, error: 'Classe et liste des présences requises.' });
        }

        const scope = resolveTeacherScope(db, user);
        if (!scope.isDirection && !scope.allowedClassIds.has(classId)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé : cette classe ne vous est pas attribuée.' });
        }

        // Protection stricte : impossible de pointer les présences hors de ses heures de cours
        const { attendanceWindow } = getTeacherScheduleAndWindow(db, scope, user, classId);
        if (!scope.isDirection && !attendanceWindow.allowed) {
          return sendJson(req, res, 403, {
            ok: false,
            error: attendanceWindow.reason || 'Pointage de présence désactivé hors temps de cours.',
          });
        }

        const activeYear = getActiveYear(db);
        const upsertStmt = db.prepare(`
          INSERT INTO presences (id, eleve_id, annee_scolaire_id, classe_id, date_jour, session, heure_arrivee, statut, motif, pointe_par, data_json)
          VALUES (?, ?, ?, ?, ?, 'JOURNEE', ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            statut = excluded.statut,
            motif = excluded.motif,
            pointe_par = excluded.pointe_par,
            data_json = excluded.data_json
        `);

        const nowTime = new Date().toTimeString().slice(0, 5);
        const tx = db.transaction(() => {
          for (const item of items) {
            if (!item.eleveId) continue;
            const id = `pres_${item.eleveId}_${dateJour}`;
            const statut = ['PRESENT', 'ABSENT', 'RETARD', 'EXCUSE'].includes(item.statut)
              ? item.statut
              : 'PRESENT';
            upsertStmt.run(
              id,
              item.eleveId,
              activeYear?.id || null,
              classId,
              dateJour,
              nowTime,
              statut,
              item.motif || null,
              userDisplayName,
              JSON.stringify({ source: 'MOBILE_LAN', pointeParId: user.id, updatedAt: new Date().toISOString() })
            );
          }
        });
        tx();

        const presents = items.filter((i) => i.statut === 'PRESENT').length;
        const absents = items.filter((i) => i.statut === 'ABSENT').length;

        writeAudit(db, {
          userId: user.id,
          userNom: userDisplayName,
          userRole: user.role,
          action: 'POINTAGE_ASSIDUITE',
          module: 'ASSIDUITE',
          entite: 'PresencesClasse',
          entiteId: classId,
          details: { dateJour, total: items.length, presents, absents, canal: 'MOBILE_LAN' },
          ip,
        });

        emitSync('presences', 'saved', { classId, dateJour, presents, absents });
        if (absents > 0) {
          pushNotification(db, {
            severity: 'warning',
            category: 'ATTENDANCE',
            title: 'Appel quotidien enregistré',
            message: `${userDisplayName} : ${presents} présent(s), ${absents} absent(s) le ${dateJour}.`,
            targetRoles: ['PROMOTEUR_ADMIN', 'PREFET_DIRECTEUR', 'DIRECTEUR_DISCIPLINE', 'DIRECTEUR_ECOLE'],
            actorNom: userDisplayName,
          });
        }
        return sendJson(req, res, 200, { ok: true, saved: items.length, presents, absents });
      }

      // ── 6c. ENREGISTRER LES COTES (GRILLE MULTI-PÉRIODES EPST + PROTECTION) ─
      if (req.method === 'POST' && pathname === '/api/lan/teacher/grades') {
        if (!TEACHER_ROLES.has(user.role)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }

        const body = await readJsonBody(req);
        const classId = String(body.classId || '');
        const defaultMatiereId = String(body.matiereId || '');
        const defaultPeriode = String(body.periode || 'P1');
        const defaultMax = Number(body.maxScore || 20);
        const entries = Array.isArray(body.entries) ? body.entries : [];

        if (!classId || entries.length === 0) {
          return sendJson(req, res, 400, { ok: false, error: 'Classe et notes requises.' });
        }

        const scope = resolveTeacherScope(db, user);
        if (!scope.isDirection && !scope.allowedClassIds.has(classId)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé : cette classe ne vous est pas attribuée.' });
        }

        const today = new Date().toISOString().slice(0, 10);
        const findExisting = db.prepare(`
          SELECT id, score, data_json FROM cotes
          WHERE eleve_id = ? AND matiere_id = ? AND periode = ?
          ORDER BY COALESCE(date_cote, '') DESC, rowid DESC
          LIMIT 1
        `);
        const insertCote = db.prepare(`
          INSERT INTO cotes (id, eleve_id, matiere_id, classe_id, periode, type, score, max_score, date_cote, data_json)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const updateCote = db.prepare(`
          UPDATE cotes SET score = ?, max_score = ?, date_cote = ?, data_json = ? WHERE id = ?
        `);

        let savedCount = 0;
        let lockedSkipped = 0;
        let closedPeriodSkipped = 0;
        const canModifyExisting = scope.isDirection;
        const targetClassObj = scope.classes.find((c) => c.id === classId);
        const activePeriods = new Set(getActivePeriodCodes(db, scope.activeYear, targetClassObj?.cycle_id));

        const tx = db.transaction(() => {
          for (const entry of entries) {
            const entryMatiereId = String(entry.matiereId || defaultMatiereId);
            if (!entry.eleveId || !entryMatiereId || entry.score === '' || entry.score === null || entry.score === undefined) continue;
            const periode = String(entry.periode || defaultPeriode).toUpperCase();
            // PROTECTION STRICTE : interdire la saisie sur une période qui n'est pas en cours
            if (!scope.isDirection && !activePeriods.has(periode)) {
              closedPeriodSkipped += 1;
              continue;
            }
            const maxScore = Number(entry.maxScore || defaultMax);
            const type = periode.startsWith('EX') ? 'EXAMEN' : 'INTERROGATION';
            const numScore = Number(entry.score);
            if (Number.isNaN(numScore) || numScore < 0 || numScore > maxScore) continue;

            const existing = findExisting.get(entry.eleveId, entryMatiereId, periode);
            if (existing) {
              if (!canModifyExisting && Number(existing.score) !== numScore) {
                // PROTECTION STRICTE : cote déjà enregistrée verrouillée pour l'enseignant
                lockedSkipped += 1;
                continue;
              }
              if (Number(existing.score) !== numScore) {
                const prevData = safeJsonParse(existing.data_json, {});
                const history = Array.isArray(prevData.historique) ? prevData.historique : [];
                history.push({
                  date: new Date().toISOString(),
                  parId: user.id,
                  parNom: userDisplayName,
                  ancien: Number(existing.score),
                  nouveau: numScore,
                  motif: 'Correction Direction Mobile',
                });
                updateCote.run(
                  numScore,
                  maxScore,
                  today,
                  JSON.stringify({ ...prevData, source: 'MOBILE_LAN', historique: history, updatedBy: userDisplayName, updatedAt: new Date().toISOString() }),
                  existing.id
                );
                savedCount += 1;
              }
            } else {
              const id = `cote_mob_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
              insertCote.run(
                id,
                entry.eleveId,
                entryMatiereId,
                classId,
                periode,
                type,
                numScore,
                maxScore,
                today,
                JSON.stringify({ source: 'MOBILE_LAN', createdBy: userDisplayName, createdAt: new Date().toISOString() })
              );
              savedCount += 1;
            }
          }
        });
        tx();

        writeAudit(db, {
          userId: user.id,
          userNom: userDisplayName,
          userRole: user.role,
          action: 'SAISIE_COTES',
          module: 'COTATION',
          entite: 'CotesClasse',
          entiteId: classId,
          details: { matiereId: defaultMatiereId || 'MULTI', savedCount, lockedSkipped, canal: 'MOBILE_LAN' },
          ip,
        });

        emitSync('cotes', 'saved', { classId, savedCount });
        if (savedCount > 0) {
          pushNotification(db, {
            severity: 'info',
            category: 'GRADES',
            title: 'Cotes encodées depuis mobile',
            message: `${userDisplayName} a enregistré ${savedCount} cote(s) (${targetClassObj?.nom || 'Classe'}).`,
            targetRoles: ['PROMOTEUR_ADMIN', 'PREFET_DIRECTEUR', 'DIRECTEUR_ECOLE', 'DIRECTEUR_ETUDES'],
            actorNom: userDisplayName,
          });
        }
        return sendJson(req, res, 200, {
          ok: true,
          savedCount,
          lockedSkipped,
          closedPeriodSkipped,
        });
      }

      // ── 7. FINANCE MOBILE LÉGÈRE (COMPTABLE / INTENDANT / SECRÉTAIRE) ──────
      if (req.method === 'GET' && pathname === '/api/lan/finance/overview') {
        if (!FINANCE_ROLES.has(user.role)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès réservé à la comptabilité / caisse.' });
        }

        const q = String(urlObj.searchParams.get('q') || '').trim().toLowerCase();
        const activeYear = getActiveYear(db);
        const yearId = activeYear?.id || null;
        const today = new Date().toISOString().slice(0, 10);

        const classes = db.prepare('SELECT id, nom, cycle_id FROM classes').all();
        const classMap = new Map(classes.map((c) => [c.id, c]));

        const eleves = yearId
          ? db.prepare("SELECT id, registration_number, prenom, nom, postnom, class_id, statut FROM eleves WHERE school_year_id = ?").all(yearId)
          : db.prepare("SELECT id, registration_number, prenom, nom, postnom, class_id, statut FROM eleves").all();

        const invoices = yearId
          ? db.prepare('SELECT id, eleve_id, montant_total, montant_paye, statut, date_echeance FROM invoices WHERE school_year_id = ?').all(yearId)
          : db.prepare('SELECT id, eleve_id, montant_total, montant_paye, statut, date_echeance FROM invoices').all();

        const invByEleve = new Map();
        for (const inv of invoices) {
          const list = invByEleve.get(inv.eleve_id) || [];
          list.push(inv);
          invByEleve.set(inv.eleve_id, list);
        }

        const todayPayments = db.prepare(`
          SELECT id, invoice_id, eleve_id, montant, methode, date_paiement, recu_numero, encaisse_par, data_json
          FROM payments
          WHERE date_paiement LIKE ?
          ORDER BY date_paiement DESC
          LIMIT 50
        `).all(`${today}%`);

        const todayTotal = todayPayments.reduce((s, p) => s + Number(p.montant || 0), 0);

        // Filtrer les élèves (recherche rapide nom/matricule)
        let matchedStudents = eleves.map((e) => {
          const cls = classMap.get(e.class_id);
          const list = invByEleve.get(e.id) || [];
          const totalDu = list.reduce((s, i) => s + Number(i.montant_total || 0), 0);
          const totalPaye = list.reduce((s, i) => s + Number(i.montant_paye || 0), 0);
          const solde = Math.max(0, totalDu - totalPaye);
          const openInvoice = list.find((i) => Number(i.montant_total || 0) > Number(i.montant_paye || 0)) || list[0] || null;
          return {
            id: e.id,
            matricule: e.registration_number || '',
            nomComplet: `${e.nom} ${e.postnom || ''} ${e.prenom}`.replace(/\s+/g, ' ').trim(),
            classe: cls?.nom || 'Non affecté',
            cycle: cls?.cycle_id || '',
            totalDu,
            totalPaye,
            solde,
            openInvoiceId: openInvoice?.id || null,
          };
        });

        if (q) {
          matchedStudents = matchedStudents.filter(
            (s) =>
              s.nomComplet.toLowerCase().includes(q) ||
              s.matricule.toLowerCase().includes(q) ||
              s.classe.toLowerCase().includes(q)
          );
        } else {
          // Par défaut, afficher les élèves avec solde restant en priorité
          matchedStudents.sort((a, b) => b.solde - a.solde);
        }

        return sendJson(req, res, 200, {
          ok: true,
          school: getSchoolSummary(db),
          today,
          todayTotal,
          todayCount: todayPayments.length,
          todayPayments: todayPayments.slice(0, 15).map((p) => {
            const d = safeJsonParse(p.data_json, {});
            return {
              id: p.id,
              eleveId: p.eleve_id,
              eleveNom: d.eleveNom || '',
              montant: Number(p.montant || 0),
              methode: p.methode || 'CASH',
              recuNumero: p.recu_numero || '',
              datePaiement: p.date_paiement,
              encaissePar: p.encaisse_par || '',
            };
          }),
          students: matchedStudents.slice(0, 40),
        });
      }

      // ── 7b. ENCAISSER UN PAIEMENT DEPUIS MOBILE (USD / CDF) ────────────────
      if (req.method === 'POST' && pathname === '/api/lan/finance/pay') {
        if (!FINANCE_ROLES.has(user.role)) {
          return sendJson(req, res, 403, { ok: false, error: 'Accès refusé.' });
        }

        const body = await readJsonBody(req);
        const eleveId = String(body.eleveId || '');
        const invoiceId = body.invoiceId ? String(body.invoiceId) : null;
        const montantSaisi = Number(body.montant || 0);
        const deviseSaisie = String(body.devise || 'USD').toUpperCase();
        const methode = String(body.methode || 'CASH').toUpperCase();
        const note = String(body.note || '').trim();

        if (!eleveId || Number.isNaN(montantSaisi) || montantSaisi <= 0) {
          return sendJson(req, res, 400, { ok: false, error: 'Élève et montant valide requis.' });
        }

        const eleve = db.prepare('SELECT id, nom, postnom, prenom FROM eleves WHERE id = ?').get(eleveId);
        if (!eleve) {
          return sendJson(req, res, 404, { ok: false, error: 'Élève introuvable.' });
        }

        const summary = getSchoolSummary(db);
        const taux = summary.tauxChangeCdf || 2850;
        // Convertir en devise de base (USD par défaut)
        let montantBase = montantSaisi;
        if (deviseSaisie === 'CDF' && summary.devise === 'USD') {
          montantBase = Math.round((montantSaisi / taux) * 100) / 100;
        } else if (deviseSaisie === 'USD' && summary.devise === 'CDF') {
          montantBase = Math.round(montantSaisi * taux);
        }

        const activeYear = getActiveYear(db);
        const nowIso = new Date().toISOString();
        const recuNumero = `REC-MOB-${Date.now().toString().slice(-6)}`;
        const paymentId = `pay_mob_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
        const eleveNom = `${eleve.nom} ${eleve.postnom || ''} ${eleve.prenom}`.replace(/\s+/g, ' ').trim();

        let targetInvoice = invoiceId
          ? db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId)
          : db.prepare("SELECT * FROM invoices WHERE eleve_id = ? AND statut != 'PAYEE' ORDER BY date_echeance ASC LIMIT 1").get(eleveId);

        const tx = db.transaction(() => {
          db.prepare(`
            INSERT INTO payments (id, invoice_id, eleve_id, montant, methode, date_paiement, recu_numero, encaisse_par, data_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            paymentId,
            targetInvoice?.id || null,
            eleveId,
            montantBase,
            methode,
            nowIso,
            recuNumero,
            userDisplayName,
            JSON.stringify({
              source: 'MOBILE_LAN',
              eleveNom,
              montantSaisi,
              deviseSaisie,
              tauxChangeCdf: taux,
              note,
              schoolYearId: activeYear?.id || null,
            })
          );

          if (targetInvoice) {
            const newPaid = Math.round((Number(targetInvoice.montant_paye || 0) + montantBase) * 100) / 100;
            const total = Number(targetInvoice.montant_total || 0);
            const newStatut = newPaid >= total && total > 0 ? 'PAYEE' : 'PARTIEL';
            db.prepare('UPDATE invoices SET montant_paye = ?, statut = ? WHERE id = ?').run(
              newPaid,
              newStatut,
              targetInvoice.id
            );
          }
        });
        tx();

        writeAudit(db, {
          userId: user.id,
          userNom: userDisplayName,
          userRole: user.role,
          action: 'PAIEMENT_MOBILE',
          module: 'FINANCE',
          entite: 'Payment',
          entiteId: paymentId,
          details: { eleveNom, montantBase, montantSaisi, deviseSaisie, methode, recuNumero, canal: 'MOBILE_LAN' },
          ip,
        });

        return sendJson(req, res, 200, {
          ok: true,
          receipt: {
            id: paymentId,
            recuNumero,
            eleveNom,
            montantBase,
            deviseBase: summary.devise,
            montantSaisi,
            deviseSaisie,
            methode,
            datePaiement: nowIso,
            encaissePar: userDisplayName,
          },
        });
      }

      return sendJson(req, res, 404, { ok: false, error: 'Route LAN introuvable.' });
    } catch (err) {
      if (err.message === 'PAYLOAD_TOO_LARGE') {
        return sendJson(req, res, 413, { ok: false, error: 'Requête trop volumineuse.' });
      }
      if (err.message === 'INVALID_JSON') {
        return sendJson(req, res, 400, { ok: false, error: 'Corps JSON invalide.' });
      }
      console.error('[ECOLISA LAN] Error:', err);
      return sendJson(req, res, 500, { ok: false, error: 'Erreur interne du serveur LAN.' });
    }
  });

  server.on('error', (err) => {
    lastError = err.message;
    isListening = false;
    console.warn(`[ECOLISA LAN] Impossible de démarrer sur le port ${port}:`, err.message);
  });

  server.listen(port, '0.0.0.0', () => {
    isListening = true;
    startedAt = new Date().toISOString();
    const ips = getLocalIPv4Addresses();
    const primary = ips[0]?.address || '127.0.0.1';
    console.log(`[ECOLISA LAN] Serveur mobile actif sur http://${primary}:${port} (${ips.length} interface(s) détectée(s))`);
  });

  return {
    server,
    getInfo: () => {
      pruneExpiredSessions();
      const db = getDb ? getDb() : null;
      const ips = getLocalIPv4Addresses();
      const primaryIp = ips[0]?.address || '127.0.0.1';
      // Générer automatiquement un QR d'appairage actif si aucun n'est en cours
      if (!activePairing || Date.now() > activePairing.expiresAt) {
        createPairingToken();
      }
      const pairedDevices = readPairedDevices(db).map(({ secretHash, ...pub }) => pub);
      return {
        running: isListening,
        port,
        domain: DEFAULT_DOMAIN,
        domainUrl: `http://${DEFAULT_DOMAIN}:${port}`,
        mdnsActive: mdns.isActive(),
        primaryUrl: `http://${primaryIp}:${port}`,
        ips,
        activeSessionsCount: activeSessions.size,
        activeSessions: Array.from(activeSessions.values()).map((s) => ({
          userNom: `${s.user.prenom || ''} ${s.user.nom || ''}`.trim() || s.user.nom,
          userRole: s.user.role,
          ip: s.ip,
          deviceId: s.deviceId || '',
          deviceName: s.deviceName,
          lastSeen: new Date(s.lastSeen).toISOString(),
        })),
        pairedDevices,
        pairing: getPairingSnapshot(),
        peers: udpDiscovery.getPeers(),
        notifications: readNotifications(db).slice(0, 30),
        startedAt,
        lastError,
      };
    },
    getNotifications: () => {
      const db = getDb ? getDb() : null;
      return readNotifications(db).slice(0, 40);
    },
    markNotificationsRead: (userId, ids) => {
      const db = getDb ? getDb() : null;
      markNotificationsRead(db, userId || 'DESKTOP', ids);
      return { ok: true };
    },
    decideEvaluationPeriod: (evaluationId, approved, deciderNom, note) => {
      const db = getDb ? getDb() : null;
      return handleEvaluationPeriodDecision(db, evaluationId, approved, deciderNom || 'Direction', null, 'PROMOTEUR_ADMIN', note || '', 'DESKTOP');
    },
    syncWithPeer: (peerIp, peerPort = DEFAULT_LAN_PORT) =>
      new Promise((resolve) => {
        const db = getDb ? getDb() : null;
        if (!db || !peerIp) return resolve({ ok: false, error: 'Base de données ou IP du poste cible manquante.' });
        const summary = getSchoolSummary(db);
        const peerKey = summary.schoolCode || 'ECOLISA_LAN_SYNC';
        const reqPeer = http.get(
          {
            hostname: peerIp,
            port: Number(peerPort || DEFAULT_LAN_PORT),
            path: '/api/lan/peer/snapshot',
            headers: { 'X-Ecolisa-Peer-Key': peerKey },
            timeout: 8000,
          },
          (resp) => {
            let raw = '';
            resp.on('data', (chunk) => { raw += chunk; });
            resp.on('end', () => {
              try {
                const parsed = JSON.parse(raw);
                if (!parsed?.ok || !parsed.tables) {
                  return resolve({ ok: false, error: parsed?.error || 'Réponse invalide du poste distant.' });
                }
                const t = parsed.tables;
                let mergedCount = 0;
                const tx = db.transaction(() => {
                  const mergeRows = (tableName, cols, rows) => {
                    if (!Array.isArray(rows) || !rows.length) return;
                    const placeholders = cols.map(() => '?').join(',');
                    const stmt = db.prepare(`INSERT OR IGNORE INTO ${tableName} (${cols.join(',')}) VALUES (${placeholders})`);
                    for (const r of rows) {
                      try {
                        const info = stmt.run(...cols.map((c) => (r[c] === undefined ? null : r[c])));
                        mergedCount += Number(info.changes || 0);
                      } catch {}
                    }
                  };
                  mergeRows('classes', ['id', 'nom', 'cycle_id', 'option_code', 'salle', 'professeur_titulaire', 'school_year_id', 'data_json'], t.classes);
                  mergeRows('subjects', ['id', 'code', 'nom', 'coefficient', 'max_score', 'categorie', 'data_json'], t.subjects);
                  mergeRows('eleves', ['id', 'registration_number', 'prenom', 'nom', 'postnom', 'sexe', 'date_naissance', 'lieu_naissance', 'class_id', 'school_year_id', 'statut', 'data_json'], t.eleves);
                  mergeRows('epreuves', ['id', 'classe_id', 'matiere_id', 'professeur_id', 'periode', 'statut', 'date_epreuve', 'data_json'], t.epreuves);
                  mergeRows('cotes', ['id', 'eleve_id', 'matiere_id', 'classe_id', 'periode', 'type', 'score', 'max_score', 'date_cote', 'data_json'], t.cotes);
                  mergeRows('presences', ['id', 'eleve_id', 'annee_scolaire_id', 'classe_id', 'date_jour', 'session', 'heure_arrivee', 'statut', 'motif', 'pointe_par', 'data_json'], t.presences);
                  mergeRows('invoices', ['id', 'eleve_id', 'school_year_id', 'montant_total', 'montant_paye', 'statut', 'date_echeance', 'data_json'], t.invoices);
                  mergeRows('payments', ['id', 'invoice_id', 'eleve_id', 'montant', 'methode', 'date_paiement', 'recu_numero', 'encaisse_par', 'data_json'], t.payments);
                });
                tx();

                writeAudit(db, {
                  userNom: os.hostname(),
                  action: 'SYNCHRO_POSTE_DESKTOP',
                  module: 'RESEAU_LAN',
                  entite: 'PeerDesktop',
                  entiteId: parsed.hostname || peerIp,
                  details: { peerIp, peerHost: parsed.hostname, mergedCount },
                  ip: peerIp,
                });
                pushNotification(db, {
                  severity: 'success',
                  category: 'SYNC',
                  title: 'Synchronisation inter-postes réussie',
                  message: `${mergedCount} nouvel(s) élément(s) importé(s) depuis ${parsed.hostname || peerIp}.`,
                  targetRoles: ['PROMOTEUR_ADMIN', 'PREFET_DIRECTEUR', 'DIRECTEUR_ECOLE'],
                });
                emitSync('epreuves', 'peer_sync', { mergedCount });
                emitSync('cotes', 'peer_sync', { mergedCount });
                emitSync('lan', 'peer_sync', { peerIp, mergedCount });
                resolve({ ok: true, mergedCount, peerHost: parsed.hostname || peerIp });
              } catch (e) {
                resolve({ ok: false, error: 'Impossible de fusionner les données du poste distant.' });
              }
            });
          }
        );
        reqPeer.on('error', (err) => resolve({ ok: false, error: err.message || 'Poste distant injoignable.' }));
        reqPeer.on('timeout', () => {
          reqPeer.destroy();
          resolve({ ok: false, error: 'Délai dépassé lors de la synchronisation.' });
        });
      }),
    createPairing: () => createPairingToken(),
    revokeDevice: (deviceId) => {
      const db = getDb ? getDb() : null;
      const devices = readPairedDevices(db);
      const next = devices.map((d) =>
        d && d.deviceId === deviceId ? { ...d, status: 'REVOKED', revokedAt: new Date().toISOString() } : d
      );
      writePairedDevices(db, next);
      for (const [sid, sess] of activeSessions.entries()) {
        if (sess.deviceId === deviceId) activeSessions.delete(sid);
      }
      emitSync('lan', 'device_revoked', { deviceId });
      return { ok: true };
    },
    deleteDevice: (deviceId) => {
      const db = getDb ? getDb() : null;
      const devices = readPairedDevices(db).filter((d) => d && d.deviceId !== deviceId);
      writePairedDevices(db, devices);
      for (const [sid, sess] of activeSessions.entries()) {
        if (sess.deviceId === deviceId) activeSessions.delete(sid);
      }
      emitSync('lan', 'device_deleted', { deviceId });
      return { ok: true };
    },
    disconnectAll: () => {
      activeSessions.clear();
      emitSync('lan', 'sessions_cleared', {});
    },
    stop: () => {
      clearInterval(pruneTimer);
      clearInterval(networkWatchTimer);
      mdns.stop();
      udpDiscovery.stop();
      activeSessions.clear();
      try {
        server.close();
      } catch {}
    },
  };
}

module.exports = {
  DEFAULT_LAN_PORT,
  startLanServer,
  getLocalIPv4Addresses,
};
