'use strict';

/*
 * Echter Browser-Integrationstest für Version 1.0.
 *
 * Voraussetzungen:
 *   - Chromium oder Google Chrome ist installiert
 *   - Node.js 22+ (globales fetch/WebSocket)
 *
 * Aufruf:
 *   node test-e2e.js
 *
 * Der Test startet zwei getrennte Browser-Profile (zwei „Geräte“), einen
 * lokalen WLAN-Helfer und prüft: Konto, Kopplung, bidirektionalen Abgleich,
 * Löschmarkierungen, Statusanzeige und Offline-Start der PWA.
 */

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const ROOT = __dirname;
const APP_PORT = 8766;
const HELPER_PORT = 8765;
const APP_URL = `http://127.0.0.1:${APP_PORT}/index.html`;
const CHROME = process.env.CHROME_BIN || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : '/usr/bin/google-chrome-stable');

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function waitFor(fn, timeout, label) {
  const end = Date.now() + (timeout || 15000);
  let last;
  while (Date.now() < end) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (err) {
      last = err;
    }
    await sleep(150);
  }
  throw new Error('Zeitüberschreitung: ' + (label || 'Bedingung') + (last ? ' (' + last.message + ')' : ''));
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.handlers = new Map();
    this.errors = [];
    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message || 'CDP-Fehler'));
        else p.resolve(msg.result);
      } else if (msg.method) {
        const list = this.handlers.get(msg.method) || [];
        for (const fn of list) fn(msg.params);
      }
    };
  }
  static async connect(wsUrl) {
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = () => reject(new Error('WebSocket-Verbindung fehlgeschlagen'));
    });
    return new CDP(ws);
  }
  on(method, fn) {
    const list = this.handlers.get(method) || [];
    list.push(fn);
    this.handlers.set(method, list);
  }
  send(method, params) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params: params || {} }));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error('CDP-Zeitüberschreitung: ' + method));
        }
      }, 20000);
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (res.exceptionDetails) {
      const text = res.exceptionDetails.exception && res.exceptionDetails.exception.description
        ? res.exceptionDetails.exception.description
        : res.exceptionDetails.text;
      throw new Error(text || 'JavaScript-Fehler');
    }
    return res.result.value;
  }
  close() { try { this.ws.close(); } catch (err) {} }
}

async function launchBrowser(profile) {
  const port = 9400 + Math.floor(Math.random() * 400);
  const proc = spawn(CHROME, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=' + port,
    '--user-data-dir=' + profile,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  proc.stderr.on('data', (d) => { stderr += String(d); });
  await waitFor(async () => {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      return r.ok;
    } catch (err) { return false; }
  }, 15000, 'Chromium starten');
  const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
  const page = list.find((t) => t.type === 'page');
  if (!page) throw new Error('Keine Browser-Seite gefunden. ' + stderr);
  const cdp = await CDP.connect(page.webSocketDebuggerUrl);
  cdp.on('Runtime.exceptionThrown', (p) => {
    const d = p.exceptionDetails || {};
    cdp.errors.push((d.exception && d.exception.description) || d.text || 'Unbekannter Browserfehler');
  });
  cdp.on('Log.entryAdded', (p) => {
    if (p.entry && p.entry.level === 'error') cdp.errors.push(p.entry.text);
  });
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  return { proc, cdp, port, stderr: () => stderr };
}

async function openApp(browser) {
  await browser.cdp.send('Page.navigate', { url: APP_URL });
  await waitFor(() => browser.cdp.eval('document.readyState==="complete"'), 15000, 'Seite laden');
  await waitFor(() => browser.cdp.eval('!!document.getElementById("au_name") || !!document.querySelector(".greeting h1")'), 15000, 'App starten');
  await browser.cdp.eval('window.__alerts=[]; window.alert=(m)=>{window.__alerts.push(String(m));}; window.confirm=()=>true; true');
}

async function createAccount(browser, name) {
  await browser.cdp.eval(`(async()=>{
    document.getElementById('au_name').value=${JSON.stringify(name)};
    document.getElementById('au_pw').value='geheim123';
    document.getElementById('au_pw2').value='geheim123';
    await authCreate();
    return true;
  })()`);
  await waitFor(() => browser.cdp.eval('typeof S!=="undefined" && isLoggedIn() && document.querySelector(".greeting h1")'), 15000, 'Konto anlegen');
  assert.ok(await browser.cdp.eval('document.body.innerText.includes("Arbeitstag")'), 'Startseite nach Kontoanlage');
  console.log('OK  Konto angelegt: ' + name);
}

async function openAccount(browser) {
  await browser.cdp.eval('go("account")');
  await waitFor(() => browser.cdp.eval('!!document.getElementById("devName")'), 10000, 'Konto-Seite');
}

async function pairDevices(a, b) {
  await openAccount(a);
  await openAccount(b);
  const offer = await a.cdp.eval('(async()=>{ await createPairingOffer(); return document.getElementById("pairCodeOut").value; })()');
  assert.ok(offer && offer.length > 40, 'Kopplungscode wurde erzeugt');
  const response = await b.cdp.eval(`(async()=>{
    showPairImport();
    document.getElementById('pairCodeIn').value=${JSON.stringify(offer)};
    await acceptPairCode();
    return document.getElementById('pairCodeOut').value;
  })()`);
  assert.ok(response && response.length > 40, 'Antwort-Code wurde erzeugt');
  await a.cdp.eval(`(async()=>{
    showPairImport();
    document.getElementById('pairCodeIn').value=${JSON.stringify(response)};
    await acceptPairCode();
    return true;
  })()`);
  const aPeers = await a.cdp.eval('trustedPeers().length');
  const bPeers = await b.cdp.eval('trustedPeers().length');
  assert.equal(aPeers, 1, 'Gerät A kennt ein vertrautes Gerät');
  assert.equal(bPeers, 1, 'Gerät B kennt ein vertrautes Gerät');
  console.log('OK  QR-/Code-Kopplung zwischen zwei getrennten Geräteprofilen');
}

async function setHelper(browser, url) {
  await browser.cdp.eval(`(async()=>{ S.sync=S.sync||{}; S.sync.lanHelperUrl=${JSON.stringify(url)}; await save(); go('account'); return true; })()`);
}

async function addDay(browser, date, note, start, end) {
  await browser.cdp.eval(`(async()=>{
    editDayId=null; go('day');
    document.getElementById('d').value=${JSON.stringify(date)};
    document.getElementById('s').value=${JSON.stringify(start)};
    document.getElementById('e').value=${JSON.stringify(end)};
    document.getElementById('p').value='0';
    document.getElementById('n').value=${JSON.stringify(note)};
    await sd();
    return true;
  })()`);
  await waitFor(() => browser.cdp.eval(`S.days.some(d=>d.note===${JSON.stringify(note)} && !d.deleted)`), 10000, 'Tag gespeichert');
}

async function sync(browser) {
  const result = await browser.cdp.eval('runLanSync({silent:false})');
  assert.ok(result && result.ok, 'Abgleich fehlgeschlagen: ' + JSON.stringify(result));
  return result;
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lf-e2e-'));
  const profiles = [path.join(tmp, 'a'), path.join(tmp, 'b')];
  const helperData = path.join(tmp, 'helper');
  let httpServer;
  let helper;
  let a;
  let b;

  try {
    httpServer = spawn(process.execPath, ['-e', `
      const http=require('http'),fs=require('fs'),path=require('path');
      const root=${JSON.stringify(ROOT)};
      const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
      http.createServer((req,res)=>{
        let p=decodeURIComponent(req.url.split('?')[0]); if(p==='/')p='/index.html';
        const f=path.join(root,p);
        if(!f.startsWith(root)){res.writeHead(403);return res.end();}
        fs.readFile(f,(err,data)=>{ if(err){res.writeHead(404);return res.end('not found');} res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data); });
      }).listen(${APP_PORT},'127.0.0.1');
    `], { stdio: ['ignore', 'ignore', 'inherit'] });
    await waitFor(async () => { try { const r = await fetch(APP_URL); return r.ok; } catch (e) { return false; } }, 10000, 'App-Server');

    helper = spawn(process.execPath, [path.join(ROOT, 'sync-helper/server.js'), '--port', String(HELPER_PORT), '--host', '127.0.0.1', '--data', helperData], { stdio: ['ignore', 'ignore', 'pipe'] });
    await waitFor(async () => { try { const r = await fetch(`http://127.0.0.1:${HELPER_PORT}/health`); return r.ok; } catch (e) { return false; } }, 10000, 'WLAN-Helfer');
    console.log('OK  Lokaler WLAN-Helfer gestartet');

    a = await launchBrowser(profiles[0]);
    b = await launchBrowser(profiles[1]);
    await openApp(a);
    await openApp(b);
    console.log('OK  PWA in zwei getrennten Browser-Profilen geladen');

    await createAccount(a, 'Anna');
    await createAccount(b, 'Ben');

    await pairDevices(a, b);
    await setHelper(a, `http://127.0.0.1:${HELPER_PORT}`);
    await setHelper(b, `http://127.0.0.1:${HELPER_PORT}`);

    await addDay(a, '2026-07-20', 'E2E-VON-A', '09:00', '12:00');
    await sync(a);
    await sync(b);
    assert.ok(await b.cdp.eval('S.days.some(d=>d.note==="E2E-VON-A" && !d.deleted)'), 'B erhält Änderung von A');
    console.log('OK  Abgleich A → B');

    await addDay(b, '2026-07-21', 'E2E-VON-B', '13:00', '16:30');
    await sync(b);
    await sync(a);
    assert.ok(await a.cdp.eval('S.days.some(d=>d.note==="E2E-VON-B" && !d.deleted)'), 'A erhält Änderung von B');
    console.log('OK  Abgleich B → A');

    await a.cdp.eval(`(async()=>{
      const d=S.days.find(x=>x.note==='E2E-VON-A' && !x.deleted);
      markDeleted(d); await save();
      return true;
    })()`);
    await sync(a);
    await sync(b);
    assert.ok(await b.cdp.eval('S.days.some(d=>d.note==="E2E-VON-A" && d.deleted)'), 'Löschung bleibt als Tombstone erhalten');
    console.log('OK  Löschmarkierung wird übertragen und nicht wiederbelebt');

    await a.cdp.eval('checkSyncStatus()');
    const status = await a.cdp.eval(`(()=>{ const p=S.devices.find(d=>d.id!==S.deviceId); return p ? peerStatus(p.id) : null; })()`);
    assert.ok(status && status.reachable === true, 'Status zeigt erreichbares Gerät');
    console.log('OK  Geräte-Status prüft den echten Helfer');

    // PWA offline: service worker must serve the app after a reload without network.
    await a.cdp.eval('navigator.serviceWorker.ready.then(()=>true)');
    await a.cdp.send('Network.enable');
    await a.cdp.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await a.cdp.send('Page.reload', { ignoreCache: false });
    await waitFor(() => a.cdp.eval('document.readyState==="complete" && (!!document.querySelector(".greeting h1") || !!document.getElementById("al_name"))'), 20000, 'Offline-Start');
    const offlineText = await a.cdp.eval('document.body.innerText');
    assert.ok(/Arbeitstag|Anmelden|Willkommen/.test(offlineText), 'Offline-Start zeigt die App');
    console.log('OK  PWA startet offline aus dem Service-Worker-Cache');
    await a.cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

    const errors = [...a.cdp.errors, ...b.cdp.errors].filter((e) => !/favicon|net::ERR_INTERNET_DISCONNECTED|Failed to load resource/i.test(e));
    assert.deepEqual(errors, [], 'Keine unerwarteten Browserfehler');
    console.log('OK  Keine unerwarteten Browserfehler');
    console.log('Alle E2E-Tests OK');
  } finally {
    for (const x of [a, b]) {
      if (x) {
        x.cdp.close();
        try { x.proc.kill('SIGKILL'); } catch (e) {}
      }
    }
    for (const p of [helper, httpServer]) { try { p && p.kill('SIGKILL'); } catch (e) {} }
    await sleep(300);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('E2E-Test fehlgeschlagen:', err.message);
  console.error(err.stack);
  process.exit(1);
});
