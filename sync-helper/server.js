#!/usr/bin/env node
'use strict';

/*
 * Lokaler WLAN-Helfer für Stunden & Urlaub (Version 1.0)
 *
 * - ausschließlich für das eigene Netzwerk gedacht
 * - keine Cloud, keine externen Dienste, keine Datenanalyse
 * - speichert nur bereits verschlüsselte und signierte Abgleich-Pakete
 * - benötigt ausschließlich Node.js (keine npm-Abhängigkeiten)
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const os = require('os');
const path = require('path');

const VERSION = '1.0.0';
const MAX_BODY = 20 * 1024 * 1024;
const DEFAULT_PORT = 8765;
const DEFAULT_MAX_PER_INBOX = 50;
const DEFAULT_TTL_DAYS = 30;

function nowIso() {
  return new Date().toISOString();
}

function isSafeId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9._:-]{1,160}$/.test(value);
}

function validPackage(pkg) {
  return !!(
    pkg &&
    pkg.type === 'stunden-sync-secure' &&
    pkg.v === 2 &&
    pkg.body &&
    isSafeId(pkg.body.packageId) &&
    pkg.body.toDevice &&
    isSafeId(pkg.body.toDevice.id) &&
    pkg.body.fromDevice &&
    isSafeId(pkg.body.fromDevice.id) &&
    typeof pkg.body.iv === 'string' &&
    typeof pkg.body.data === 'string' &&
    typeof pkg.sig === 'string'
  );
}

class PackageStore {
  constructor(options) {
    const opts = options || {};
    this.dir = opts.dataDir || path.join(__dirname, 'data');
    this.file = path.join(this.dir, 'packages.json');
    this.maxPerInbox = Number(opts.maxPerInbox) > 0 ? Number(opts.maxPerInbox) : DEFAULT_MAX_PER_INBOX;
    this.ttlDays = Number(opts.ttlDays) > 0 ? Number(opts.ttlDays) : DEFAULT_TTL_DAYS;
    this.packages = [];
    // Last contact per device. Needed for honest status display even when the
    // inbox is empty after an acknowledgement.
    this.devices = {};
    this.load();
    this.prune();
  }

  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.packages = Array.isArray(raw.packages) ? raw.packages : [];
      this.devices = raw.devices && typeof raw.devices === 'object' ? raw.devices : {};
    } catch (err) {
      this.packages = [];
      this.devices = {};
    }
  }

  save() {
    fs.mkdirSync(this.dir, { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ version: 2, packages: this.packages, devices: this.devices }), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }

  touch(deviceId, kind) {
    if (!isSafeId(deviceId)) return null;
    const now = nowIso();
    const entry = this.devices[deviceId] || (this.devices[deviceId] = { firstSeenAt: now, lastSeenAt: null, lastPostAt: null, lastGetAt: null, lastAckAt: null });
    entry.lastSeenAt = now;
    if (kind === 'post') entry.lastPostAt = now;
    if (kind === 'get') entry.lastGetAt = now;
    if (kind === 'ack') entry.lastAckAt = now;
    this.save();
    return entry;
  }

  deviceStatus() {
    return this.devices;
  }

  prune() {
    const cutoff = Date.now() - this.ttlDays * 24 * 60 * 60 * 1000;
    this.packages = this.packages.filter((p) => {
      const t = Date.parse(p.receivedAt || '');
      return Number.isFinite(t) && t >= cutoff;
    });
    const byRecipient = new Map();
    for (const p of this.packages) {
      const list = byRecipient.get(p.to) || [];
      list.push(p);
      byRecipient.set(p.to, list);
    }
    const drop = new Set();
    for (const list of byRecipient.values()) {
      list.sort((a, b) => String(a.receivedAt).localeCompare(String(b.receivedAt)));
      for (const p of list.slice(0, Math.max(0, list.length - this.maxPerInbox))) drop.add(p.packageId);
    }
    if (drop.size) this.packages = this.packages.filter((p) => !drop.has(p.packageId));
  }

  put(pkg) {
    const packageId = pkg.body.packageId;
    const rec = {
      packageId,
      to: pkg.body.toDevice.id,
      from: pkg.body.fromDevice.id,
      receivedAt: nowIso(),
      pkg,
    };
    const index = this.packages.findIndex((p) => p.packageId === packageId);
    if (index >= 0) this.packages[index] = rec;
    else this.packages.push(rec);
    this.prune();
    this.save();
    return rec;
  }

  next(deviceId) {
    const list = this.packages
      .filter((p) => p.to === deviceId)
      .sort((a, b) => String(a.receivedAt).localeCompare(String(b.receivedAt)));
    return list[0] || null;
  }

  ack(deviceId, packageId) {
    const before = this.packages.length;
    this.packages = this.packages.filter((p) => !(p.to === deviceId && p.packageId === packageId));
    if (this.packages.length !== before) {
      this.save();
      return true;
    }
    return false;
  }

  status() {
    const inboxes = {};
    for (const p of this.packages) {
      const entry = inboxes[p.to] || (inboxes[p.to] = { count: 0, lastPostAt: null });
      entry.count += 1;
      if (!entry.lastPostAt || p.receivedAt > entry.lastPostAt) entry.lastPostAt = p.receivedAt;
    }
    return inboxes;
  }
}

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '600');
}

function sendJson(res, status, data, extraHeaders) {
  const body = JSON.stringify(data);
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': Buffer.byteLength(body),
  }, extraHeaders || {}));
  res.end(body);
}

function sendEmpty(res, status) {
  res.writeHead(status, { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end();
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Paket ist zu groß.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function handleRequest(store, req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return sendEmpty(res, 204);

  let url;
  try {
    url = new URL(req.url, 'http://localhost');
  } catch (err) {
    return sendJson(res, 400, { ok: false, error: 'Ungültige Adresse.' });
  }

  if (req.method === 'GET' && url.pathname === '/health') {
    return sendJson(res, 200, { ok: true, service: 'stunden-sync-helper', version: VERSION, time: nowIso() });
  }

  if (req.method === 'GET' && url.pathname === '/status') {
    return sendJson(res, 200, { ok: true, version: VERSION, time: nowIso(), inboxes: store.status(), devices: store.deviceStatus() });
  }

  if (req.method === 'GET' && url.pathname === '/sync') {
    const deviceId = url.searchParams.get('deviceId');
    if (!isSafeId(deviceId)) return sendJson(res, 400, { ok: false, error: 'deviceId fehlt oder ist ungültig.' });
    store.touch(deviceId, 'get');
    const rec = store.next(deviceId);
    if (!rec) return sendEmpty(res, 204);
    return sendJson(res, 200, rec.pkg, { 'X-Package-Id': rec.packageId, 'X-Received-At': rec.receivedAt });
  }

  if (req.method === 'POST' && url.pathname === '/sync') {
    return readBody(req, MAX_BODY)
      .then((raw) => {
        let pkg;
        try {
          pkg = JSON.parse(raw);
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: 'Kein gültiges JSON.' });
        }
        if (!validPackage(pkg)) return sendJson(res, 400, { ok: false, error: 'Kein gültiges Abgleich-Paket.' });
        store.touch(pkg.body.fromDevice.id, 'post');
        const rec = store.put(pkg);
        return sendJson(res, 200, { ok: true, packageId: rec.packageId, queuedFor: rec.to });
      })
      .catch((err) => sendJson(res, 413, { ok: false, error: err.message || 'Paket konnte nicht gelesen werden.' }));
  }

  if (req.method === 'POST' && url.pathname === '/sync/ack') {
    return readBody(req, 64 * 1024)
      .then((raw) => {
        let data;
        try {
          data = JSON.parse(raw);
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: 'Kein gültiges JSON.' });
        }
        if (!isSafeId(data.deviceId) || !isSafeId(data.packageId)) {
          return sendJson(res, 400, { ok: false, error: 'deviceId oder packageId fehlt oder ist ungültig.' });
        }
        store.touch(data.deviceId, 'ack');
        const removed = store.ack(data.deviceId, data.packageId);
        return sendJson(res, 200, { ok: true, removed });
      })
      .catch((err) => sendJson(res, 400, { ok: false, error: err.message || 'Bestätigung konnte nicht gelesen werden.' }));
  }

  return sendJson(res, 404, { ok: false, error: 'Nicht gefunden.' });
}

function createApp(options) {
  const opts = options || {};
  const store = new PackageStore(opts);
  const handler = (req, res) => {
    try {
      handleRequest(store, req, res);
    } catch (err) {
      sendJson(res, 500, { ok: false, error: 'Interner Fehler.' });
    }
  };
  let server;
  if (opts.cert && opts.key) {
    server = https.createServer({ cert: fs.readFileSync(opts.cert), key: fs.readFileSync(opts.key) }, handler);
  } else {
    server = http.createServer(handler);
  }
  return { server, store };
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const part = argv[i];
    if (!part.startsWith('--')) continue;
    const key = part.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) args[key] = true;
    else {
      args[key] = next;
      i++;
    }
  }
  return args;
}

function lanAddresses() {
  const out = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) out.push(net.address);
    }
  }
  return out;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(`WLAN-Helfer für Stunden & Urlaub v${VERSION}

Aufruf:
  node sync-helper/server.js [--port 8765] [--host 0.0.0.0] [--data ./sync-helper/data]
                             [--cert cert.pem --key key.pem]

Optionen:
  --port       Port (Standard: 8765)
  --host       Adresse (Standard: 0.0.0.0 = im WLAN erreichbar)
  --data       Datenordner für die Postfächer
  --cert/--key HTTPS-Zertifikat und Schlüssel (für installierte HTTPS-PWAs nötig)
  --max-per-inbox  maximale Pakete pro Gerät (Standard: 50)
  --ttl-days   Aufbewahrung in Tagen (Standard: 30)
`);
    return;
  }
  if ((args.cert && !args.key) || (!args.cert && args.key)) {
    console.error('Bitte --cert und --key gemeinsam angeben.');
    process.exit(1);
  }
  const port = Number(args.port) > 0 ? Number(args.port) : Number(process.env.SYNC_HELPER_PORT) || DEFAULT_PORT;
  const host = args.host || process.env.SYNC_HELPER_HOST || '0.0.0.0';
  const dataDir = args.data || process.env.SYNC_HELPER_DATA || path.join(__dirname, 'data');
  const { server } = createApp({
    dataDir,
    maxPerInbox: args['max-per-inbox'],
    ttlDays: args['ttl-days'],
    cert: args.cert,
    key: args.key,
  });
  server.listen(port, host, () => {
    const scheme = args.cert ? 'https' : 'http';
    console.log(`WLAN-Helfer v${VERSION} läuft auf ${scheme}://${host}:${port}`);
    console.log(`Datenordner: ${dataDir}`);
    for (const ip of lanAddresses()) console.log(`  Im WLAN erreichbar: ${scheme}://${ip}:${port}`);
    console.log('Nur im eigenen Netzwerk verwenden. Keine Cloud, keine externen Dienste.');
    if (!args.cert) console.log('Hinweis: Installierte HTTPS-Apps (z. B. GitHub Pages) dürfen unverschlüsselte LAN-Adressen blockieren. Nutze dann HTTPS oder die Abgleich-Datei.');
  });
}

if (require.main === module) main();

module.exports = { createApp, PackageStore, validPackage, VERSION };
