'use strict';

/*
 * Automatischer Test für den lokalen WLAN-Helfer.
 * Startet einen echten HTTP-Server auf einem freien Port und prüft
 * Speichern, Abholen, Bestätigen, Deduplizierung und Status.
 *
 * Aufruf: node test-helper.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp } = require('./sync-helper/server.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lf-helper-test-'));

function pkg(id, from, to) {
  return {
    type: 'stunden-sync-secure',
    v: 2,
    body: {
      packageId: id,
      fromDevice: { id: from },
      toDevice: { id: to },
      iv: 'AAAAAAAAAAAAAAAA',
      data: 'BBBBBBBBBBBBBBBB',
      sentAt: new Date().toISOString(),
    },
    sig: 'CCCCCCCCCCCCCCCC',
  };
}

async function main() {
  const { server, store } = createApp({ dataDir: tmp, maxPerInbox: 5 });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    let res = await fetch(base + '/health');
    assert.equal(res.status, 200);
    let data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.service, 'stunden-sync-helper');
    console.log('OK  Helfer: /health antwortet');

    res = await fetch(base + '/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pkg('p1', 'A', 'B')),
    });
    assert.equal(res.status, 200);
    data = await res.json();
    assert.equal(data.packageId, 'p1');
    console.log('OK  Helfer: Paket wird angenommen');

    res = await fetch(base + '/sync?deviceId=B');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-package-id'), 'p1');
    data = await res.json();
    assert.equal(data.body.packageId, 'p1');
    console.log('OK  Helfer: Paket wird für das Zielgerät bereitgestellt');

    res = await fetch(base + '/sync?deviceId=B');
    assert.equal(res.status, 200, 'Paket bleibt bis zur Bestätigung liegen');
    await res.json();

    res = await fetch(base + '/sync?deviceId=C');
    assert.equal(res.status, 204);
    console.log('OK  Helfer: fremdes Gerät erhält kein Paket');

    res = await fetch(base + '/status');
    data = await res.json();
    assert.equal(data.inboxes.B.count, 1);
    assert.ok(data.inboxes.B.lastPostAt);
    assert.ok(data.devices.B, 'Status enthält Geräte-Aktivität');
    assert.ok(data.devices.B.lastSeenAt);
    console.log('OK  Helfer: Status zeigt Postfach und Geräte-Aktivität');

    res = await fetch(base + '/sync/ack', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId: 'B', packageId: 'p1' }),
    });
    data = await res.json();
    assert.equal(data.removed, true);
    res = await fetch(base + '/sync?deviceId=B');
    assert.equal(res.status, 204);
    console.log('OK  Helfer: Bestätigung entfernt das Paket');

    await fetch(base + '/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pkg('p2', 'A', 'B')),
    });
    await fetch(base + '/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pkg('p2', 'A', 'B')),
    });
    res = await fetch(base + '/status');
    data = await res.json();
    assert.equal(data.inboxes.B.count, 1, 'gleiche packageId wird nicht doppelt gespeichert');
    console.log('OK  Helfer: idempotentes Speichern (keine Duplikate)');

    res = await fetch(base + '/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'falsch' }),
    });
    assert.equal(res.status, 400);
    console.log('OK  Helfer: ungültige Pakete werden abgelehnt');

    res = await fetch(base + '/sync', { method: 'OPTIONS' });
    assert.equal(res.status, 204);
    assert.equal(res.headers.get('access-control-allow-origin'), '*');
    console.log('OK  Helfer: CORS für die PWA');

    assert.equal(store.packages.length, 1);
    console.log('Alle Helfer-Tests OK');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
