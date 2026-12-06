# Lokaler WLAN-Helfer

Optionaler Helfer für den Abgleich zwischen Geräten im **eigenen WLAN**. Er ist kein Cloud-Dienst und keine Voraussetzung für die App: Ohne ihn funktioniert der Abgleich weiterhin über Abgleich-Dateien.

Der Helfer:
- benötigt nur Node.js, **keine npm-Abhängigkeiten**
- speichert ausschließlich bereits verschlüsselte und signierte Abgleich-Pakete
- kann den Inhalt der Pakete nicht lesen
- arbeitet mit Postfächern pro Gerät und Bestätigungen (`ack`)
- ist für den Betrieb im vertrauenswürdigen eigenen Netzwerk gedacht

## Start

```bash
cd sync-helper
node server.js
```

Der Helfer zeigt beim Start seine LAN-Adressen an, zum Beispiel:

```
WLAN-Helfer v1.0.0 läuft auf http://0.0.0.0:8765
  Im WLAN erreichbar: http://192.168.1.20:8765
```

Diese Adresse in der App unter **Konto & Geräte → Automatisch im eigenen WLAN** eintragen und speichern.

### Optionen

```bash
node server.js \
  --port 8765 \
  --host 0.0.0.0 \
  --data ./data \
  --max-per-inbox 50 \
  --ttl-days 30
```

| Option | Bedeutung | Standard |
|---|---|---|
| `--port` | Port | `8765` |
| `--host` | Bind-Adresse | `0.0.0.0` (im LAN erreichbar) |
| `--data` | Datenordner | `sync-helper/data` |
| `--max-per-inbox` | maximale Pakete pro Geräte-Postfach | `50` |
| `--ttl-days` | Aufbewahrung in Tagen | `30` |
| `--cert`, `--key` | HTTPS-Zertifikat und Schlüssel | – |
| `--help` | Hilfe anzeigen | – |

Umgebungsvariablen: `SYNC_HELPER_PORT`, `SYNC_HELPER_HOST`, `SYNC_HELPER_DATA`.

## HTTPS (für eine über HTTPS ausgelieferte PWA)

Eine App auf GitHub Pages läuft über HTTPS. Browser blockieren von dort aus unverschlüsselte `http://`-LAN-Adressen als **Mixed Content**. Dann gibt es zwei ehrliche Wege:

1. **Abgleich-Datei verwenden** (empfohlen für iPhone/iPad mit GitHub Pages).
2. Den Helfer über **HTTPS mit einem vertrauenswürdigen Zertifikat** betreiben.

### Selbstsigniertes Zertifikat erzeugen

```bash
cd sync-helper
./make-cert.sh 192.168.1.20
node server.js --cert cert.pem --key key.pem
```

`make-cert.sh` erzeugt `cert.pem` und `key.pem` mit der angegebenen LAN-IP als Subject Alternative Name. Das Zertifikat muss auf jedem Gerät, das die App nutzt, als vertrauenswürdig installiert werden.

**iPhone/iPad:** Zertifikat übertragen, Profil installieren und anschließend unter *Einstellungen → Allgemein → Info → Zertifikatsvertrauen* vollständig vertrauen. Ohne diesen Schritt lehnt Safari die Verbindung ab. Das ist bewusst kein stiller Standardweg.

**Fedora/Chromium:** Zertifikat in den System-/Browser-Zertifikatsspeicher aufnehmen oder die App lokal über HTTP öffnen.

### Warum nicht einfach HTTP?
- Eine HTTPS-Seite darf keine HTTP-Ressourcen laden (Mixed Content).
- Ein selbstsigniertes Zertifikat ohne Vertrauen führt zu einer Browserwarnung.
- Die App zeigt in diesem Fall eine verständliche Meldung und verweist auf die Abgleich-Datei.

## Protokoll

Alle Antworten sind JSON, außer `204 No Content`.

### `GET /health`
```json
{ "ok": true, "service": "stunden-sync-helper", "version": "1.0.0", "time": "..." }
```

### `GET /status`
```json
{
  "ok": true,
  "version": "1.0.0",
  "time": "...",
  "inboxes": {
    "geraete-id": { "count": 1, "lastPostAt": "..." }
  },
  "devices": {
    "geraete-id": {
      "firstSeenAt": "...",
      "lastSeenAt": "...",
      "lastPostAt": "...",
      "lastGetAt": "...",
      "lastAckAt": "..."
    }
  }
}
```

`lastSeenAt` ist der letzte echte Kontakt des Geräts mit dem Helfer. Die App nutzt ihn für den Status **„erreichbar“** (letzte 10 Minuten) bzw. **„zuletzt gesehen“**. Es ist kein dauerhafter Live-Kontakt.

### `POST /sync`
Nimmt ein vollständiges Abgleich-Paket an:

```json
{
  "type": "stunden-sync-secure",
  "v": 2,
  "body": {
    "packageId": "...",
    "fromDevice": { "id": "..." },
    "toDevice": { "id": "..." },
    "iv": "...",
    "data": "...",
    "sentAt": "..."
  },
  "sig": "..."
}
```

Der Helfer prüft nur Form und Pflichtfelder. Die eigentliche Signatur- und Inhaltsprüfung passiert im empfangenden Gerät. Gleiche `packageId` wird nicht doppelt gespeichert.

### `GET /sync?deviceId=...`
Liefert das älteste Paket für dieses Gerät oder `204`, wenn nichts wartet. Das Paket bleibt bis zur Bestätigung liegen.

### `POST /sync/ack`
```json
{ "deviceId": "...", "packageId": "..." }
```
Entfernt das Paket aus dem Postfach. Die App bestätigt auch abgelehnte Pakete, damit ein beschädigtes Paket das Postfach nicht blockiert.

### `OPTIONS`
CORS-Preflight für die PWA.

## Sicherheit und Grenzen

- **Nur eigenes, vertrauenswürdiges WLAN.** Der Helfer hat keine Benutzeranmeldung und darf nicht ins Internet exponiert werden.
- Geräte-IDs, Zeitstempel und Postfachgrößen sind für den Helfer sichtbar.
- Die Paketinhalte sind Ende-zu-Ende verschlüsselt (AES-GCM) und signiert (ECDSA). Der Helfer kann sie nicht entschlüsseln.
- Jeder im LAN kann theoretisch Pakete einliefern oder den Status abrufen. Deshalb: Firewall, vertrauenswürdiges Netz, keine Portfreigabe nach außen.
- Die Datei `data/packages.json` wird mit Modus `0600` geschrieben.
- Pakete werden nach `--ttl-days` sowie pro Postfach nach `--max-per-inbox` bereinigt.
- Keine Hintergrund-Synchronisierung: Der Helfer wartet auf Anfragen der App. Eine geschlossene iPhone-App fragt nicht nach.

## Als systemd-User-Dienst (Fedora, optional)

`~/.config/systemd/user/stunden-sync-helper.service`:

```ini
[Unit]
Description=Stunden & Urlaub WLAN-Helfer
After=network-online.target

[Service]
WorkingDirectory=%h/Downloads/Zeiterfassung/sync-helper
ExecStart=/usr/bin/node %h/Downloads/Zeiterfassung/sync-helper/server.js --host 0.0.0.0 --port 8765
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
```

```bash
systemctl --user daemon-reload
systemctl --user enable --now stunden-sync-helper.service
systemctl --user status stunden-sync-helper.service
```

Pfad und Node-Pfad bei Bedarf anpassen. Für den Start beim Booten ohne Login: `loginctl enable-linger $USER`.

## Test

```bash
node test-helper.js
```

Der Test startet einen echten HTTP-Server auf einem freien Port und prüft Health, Einliefern, Abholen, fremdes Postfach, Status, Bestätigung, Deduplizierung, Ablehnung ungültiger Pakete und CORS.

## Fehlerbehebung

| Problem | Ursache / Lösung |
|---|---|
| App meldet „Mixed Content“ | HTTPS-App + HTTP-Helfer. Abgleich-Datei nutzen oder HTTPS mit vertrauenswürdigem Zertifikat. |
| `EADDRINUSE` | Port belegt. `--port 8766` verwenden und Adresse in der App anpassen. |
| Gerät nicht erreichbar | Gleiches WLAN? IP/Port korrekt? Firewall erlaubt Port 8765? Helfer läuft? |
| Status „zuletzt gesehen“ | Kein Live-Kontakt. Das ist normal, wenn die andere App geschlossen ist. |
| iPhone vertraut Zertifikat nicht | Profil installieren **und** Zertifikatsvertrauen aktivieren; danach App neu öffnen. |
