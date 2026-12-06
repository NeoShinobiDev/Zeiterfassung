# Stunden & Urlaub (PWA)

Lokale, offline-fähige Progressive Web App zur Erfassung von Arbeitszeiten, Urlaub, Schließtagen, Notizen und Erinnerungen.

Alles bleibt auf den eigenen Geräten: **keine Cloud, kein externer Server, keine Analyse, keine externen Laufzeit-Abhängigkeiten**. Die App ist eine statische PWA ohne Build-System.

---

## Projektstatus (Version 1.0 – ehrlich)

**Umgesetzt und automatisiert getestet:**
- Zeiterfassung (Arbeitstage) mit Monats- und Jahresübersicht
- Urlaub (Jahr/Zusatzurlaub) inklusive Resturlaubs- und Austritts-Rechenhilfe
- Schließtage mit Nacharbeits-Berechnung
- Kalender, Notizen, Erinnerungen (offen/erledigt)
- Dashboard mit verknüpften Übersichten auf demselben Datenstand
- Lokales Benutzerkonto pro Gerät (Ersteinrichtung, Login, Logout, Passwort ändern)
- Lokale Speicherung in IndexedDB
- JSON-Sicherung/Wiederherstellung und CSV-Export
- PWA/Offline-Betrieb (Service Worker + Manifest) inklusive Offline-Start
- Warmes Standarddesign und dunkles Mokka-Design
- Geräteverwaltung: dieses Gerät plus gekoppelte Geräte, Umbenennen/Entfernen
- Einmalige Kopplung per **QR-Code oder Code-Text** (signiert, 15 Minuten gültig, ohne Passwörter oder private Schlüssel im Code)
- **Verschlüsselter und signierter Abgleich per Datei**: bidirektional, Tombstones für Löschungen, neuere Änderung gewinnt, Konfliktkopie bei gleichem Zeitstempel
- Optionaler **lokaler WLAN-Helfer** (Node.js, nur im eigenen Netzwerk) für Abgleich beim Öffnen
- Ehrliche Gerätestatus: gekoppelt, zuletzt gesehen, letzter Abgleich, Fehler – ohne erfundene Live-Verbindungen

**Technische Grenzen, die bewusst nicht als „automatisch“ verkauft werden:**
- Keine Cloud und kein externer Server.
- Keine vollautomatische Hintergrund-Geräteerkennung oder Hintergrund-Synchronisierung auf iOS/iPadOS-PWAs. Safari beendet Web-Apps im Hintergrund; eine geschlossene App kann nicht pollen.
- Ein dauerhafter Live-Kontakt zwischen Geräten ist ohne geöffnete App nicht möglich. Der WLAN-Helfer arbeitet deshalb mit Postfächern und Best-Effort-Abgleich beim Öffnen.
- Eine über HTTPS ausgelieferte App (z. B. GitHub Pages) darf keine unverschlüsselte `http://`-LAN-Adresse aufrufen. Dann gilt: Abgleich-Datei nutzen oder den Helfer über HTTPS mit vertrauenswürdigem Zertifikat betreiben.
- Die echte Mehrgeräte-Prüfung auf iPhone/iPad/Fedora ist weiterhin ein manueller Test (siehe `MANUAL_TEST.md`). Die Browser-Automatisierung deckt zwei getrennte Chromium-Profile, Kopplung, Abgleich, Löschungen, Status und Offline-Start ab, ersetzt aber keinen echten iOS-Test.

---

## Schnellstart

### Variante A: GitHub Pages / HTTPS
Die App wird statisch ausgeliefert, z. B. unter  
`https://neoshinobidev.github.io/Zeiterfassung/`

1. Seite öffnen.
2. Lokales Konto anlegen.
3. Auf iPhone/iPad: Teilen → „Zum Home-Bildschirm“.
4. Auf Fedora/Chromium: Installationssymbol in der Adressleiste bzw. Browsermenü → „Installieren“.

### Variante B: Lokal im Browser
```bash
cd Zeiterfassung
python3 -m http.server 8000
# dann http://localhost:8000/index.html öffnen
```
Für den optionalen HTTP-WLAN-Helfer ist diese lokale HTTP-Variante der einfachste Weg (kein Mixed-Content-Problem).

---

## Datenhaltung und Sicherheit

- **IndexedDB** `lf`, Store `k`
  - `s` = App-Daten (Arbeitszeiten, Urlaub, Schließtage, Notizen, Erinnerungen, Einstellungen, Geräte)
  - `auth_profile` = lokales Konto (Benutzername + Passwort-Hash)
  - `device_keys` = private Geräteschlüssel (ECDSA P-256 und ECDH P-256); **werden nicht synchronisiert**
  - `s_backup_*` = automatische Sicherheitskopien vor Migration, Import und Sync
- **localStorage** `lf-session` = nur Sitzungsstatus, kein Passwort
- **localStorage** `lf-theme`, `lf-last-backup` = Darstellung bzw. Zeitpunkt der letzten Sicherung auf diesem Gerät
- Das Passwort wird nicht im Klartext gespeichert, sondern als PBKDF2-SHA-256-Hash mit Salt und Iterationen (Web Crypto API).
- **Wichtig:** Das lokale Konto schützt den Zugriff in der App auf diesem Gerät. Es verschlüsselt **nicht** die gesamten IndexedDB-Nutzdaten.

### Was passiert bei beschädigten Daten?
- Beschädigte Sitzungen werden verworfen, das Konto und die App-Daten bleiben erhalten.
- Beschädigte Kontodaten führen nicht automatisch zum Anlegen eines neuen Kontos (Schutz vor Datenverlust).
- Vor Schema-Migration, Import und Sync wird eine Sicherheitskopie angelegt; schlägt sie fehl, wird der Vorgang abgebrochen.

---

## Backup und Wiederherstellung

- **Sicherung erstellen:** *Datensicherung* → „Sicherung erstellen (JSON)“.
  - Die JSON-Datei ist die vollständige Sicherung.
- **Sicherung zurückspielen:** *Datensicherung* → Datei auswählen.
  - Vorher wird automatisch eine Sicherheitskopie des aktuellen Stands angelegt.
  - Der Import ersetzt die lokalen Daten erst nach Bestätigung.
  - Die Geräteidentität dieses Geräts bleibt erhalten.
- **CSV-Export:** nur zum Ansehen in Excel/Tabellen, nicht als vollständige Sicherung.
- Auf der Seite wird angezeigt, wann zuletzt auf diesem Gerät eine JSON-Sicherung erstellt wurde.

Empfehlung: mindestens einmal im Monat eine JSON-Sicherung erstellen und zusätzlich aufbewahren.

---

## Geräte verbinden (Kopplung)

Voraussetzung: beide Geräte haben die App geöffnet und jeweils ein lokales Konto.

1. **Gerät A:** *Konto & Geräte* → „Verbindungscode erzeugen“.
2. **Gerät B:** *Konto & Geräte* → „Code eingeben/scannen“ → QR-Code scannen oder Code einfügen.
3. Gerät B zeigt einen **Antwort-Code**.
4. **Gerät A:** „Code eingeben/scannen“ → Antwort-Code einfügen.
5. Beide Geräte zeigen das andere Gerät als **vertrauenswürdig** an.

Der Kopplungscode enthält:
- Geräte-ID, Name, Typ und Betriebssystem
- öffentlichen ECDSA-Identitätsschlüssel und öffentlichen ECDH-Schlüssel
- Nonce, Erstellzeit und Ablaufzeit (15 Minuten)
- ECDSA-Signatur

Er enthält **keine Passwörter und keine privaten Schlüssel**. Nonces werden nach Gebrauch gespeichert und können nicht erneut verwendet werden. Der Antwort-Code muss zur offenen Kopplung passen.

### Was die Status bedeuten
- **Gekoppelt / vertrauenswürdig:** Die Geräte kennen die öffentlichen Schlüssel des anderen und dürfen Pakete austauschen.
- **Erreichbar:** Das Gerät war in den letzten 10 Minuten beim WLAN-Helfer (Paket abgelegt oder abgeholt). Das ist kein dauerhafter Live-Kontakt.
- **Zuletzt gesehen:** Der letzte Kontakt liegt länger zurück. Die App ist eventuell nur gerade geschlossen.
- **Letzter Abgleich:** Zeitpunkt der letzten tatsächlich zusammengeführten Daten.
- **Fehler:** Der letzte Versuch ist fehlgeschlagen; die Meldung steht direkt am Gerät.

---

## Daten abgleichen

### Weg 1: Abgleich-Datei (empfohlen für iPhone/iPad und GitHub Pages)
1. **Gerät A:** *Konto & Geräte* → „Abgleich-Datei senden“ → Zielgerät wählen.
2. Datei über AirDrop, „Dateien“, USB oder einen anderen Weg zu Gerät B bringen.
3. **Gerät B:** „Abgleich-Datei empfangen“ → Datei auswählen.
4. Für Änderungen von B nach A den Vorgang in die andere Richtung wiederholen.

Die Datei ist:
- mit einem aus ECDH abgeleiteten Schlüssel **AES-GCM-verschlüsselt**
- mit dem Identitätsschlüssel des Senders **ECDSA-signiert**
- an das Zielgerät gebunden (Empfänger-ID und AAD `<von>-><an>`)
- mit einer eindeutigen `packageId` gegen doppeltes Einspielen geschützt

Beim Zusammenführen gilt:
- Löschungen (Tombstones) bleiben erhalten und werden nicht wiederbelebt.
- Bei gleicher ID gewinnt der neuere `updatedAt`-Stand.
- Bei identischem Zeitstempel und unterschiedlichem Inhalt entsteht eine **Konfliktkopie** statt Datenverlust.
- Vor dem Zusammenführen wird automatisch eine Sicherheitskopie angelegt.
- Alte, unverschlüsselte Paketformate werden abgelehnt.

### Weg 2: Lokaler WLAN-Helfer (optional, nur eigenes Netzwerk)
Auf einem Rechner im selben WLAN (z. B. Fedora):

```bash
cd sync-helper
node server.js
```

Es werden **keine npm-Pakete** benötigt (nur Node.js). Der Helfer zeigt seine LAN-Adressen an, z. B. `http://192.168.1.20:8765`.

Dann in der App unter *Konto & Geräte* → „Automatisch im eigenen WLAN“:
1. Adresse eintragen und speichern.
2. „Status prüfen“ testet die echte Erreichbarkeit.
3. „Jetzt abgleichen“ sendet und empfängt Pakete.
4. Beim Öffnen der App wird ein Best-Effort-Abgleich versucht, solange der Helfer erreichbar ist.

Details, HTTPS-Betrieb, Grenzen und Protokoll: [`sync-helper/README.md`](sync-helper/README.md).

**Wichtig:** Eine HTTPS-App (GitHub Pages) blockiert `http://`-LAN-Adressen als Mixed Content. Nutze dann die Abgleich-Datei oder HTTPS mit einem von den Geräten vertrauten Zertifikat. Selbstsignierte Zertifikate müssen auf iPhone/iPad erst als vertrauenswürdig installiert werden – das ist bewusst kein stiller Standardweg.

---

## Offline-Funktion

- Nach dem ersten Laden wird die App-Shell vom Service Worker gecacht.
- Login, Erfassung, Berechnungen, Kalender, Notizen und Erinnerungen funktionieren offline.
- Der Service Worker liefert Dokumente zuerst aus dem Netz (damit Updates ankommen) und fällt offline auf den Cache zurück; statische Dateien werden aus dem Cache bedient und im Hintergrund aktualisiert.
- Es gibt keine externen Serveraufrufe für App-Funktionen.

---

## Darstellung und Bedienung

- Gemeinsame Design-Tokens für Farben, Abstände, Karten, Buttons, Eingaben und Status.
- Große Touch-Ziele (mindestens 48–52 px) und klare Hauptaktionen.
- Toast-Rückmeldungen nach dem Speichern/Löschen, ohne den Bildschirm zu blockieren.
- Aufklappbare Hilfe und technische Details, damit die Oberfläche für den Alltag ruhig bleibt.
- „Zur Startseite“ am Ende langer Seiten.
- Warm-/Mokka-Design (hell/dunkel), auch unter *Ansicht & Funktionen* umschaltbar.
- Leere Zustände erklären den nächsten Schritt; Fehlermeldungen nennen eine konkrete Handlung.

---

## Unterstützte Plattformen (Ziel)

- **iPhone (Safari, als PWA zum Home-Bildschirm)** – Zielplattform, echter Gerätetest offen
- **iPad (Safari, als PWA zum Home-Bildschirm)** – Zielplattform, echter Gerätetest offen
- **Fedora Linux (Chromium, als PWA installiert)** – Zielplattform, echter Gerätetest offen
- Moderne Desktop- und Mobile-Browser grundsätzlich möglich; PWA-/Offline-Verhalten ist browserabhängig.

---

## Entwicklung und Tests

Voraussetzungen:
- Node.js 22 oder neuer (globales `fetch`/`WebSocket` für die E2E-Tests)
- für E2E: Chromium oder Google Chrome
- optional: `CHROME_BIN=/pfad/zu/chrome`

```bash
node --check core.js
node --check app.js
node --check sw.js
node --check test.js
node test.js            # Kernlogik, Migration, Merge, Krypto, PWA-Dateien
node test-helper.js     # echter HTTP-Test des WLAN-Helfers
node test-e2e.js        # zwei Browser-Profile: Konto, Kopplung, Sync, Status, Offline
```

Erwartete Endzeilen:
- `Alle Tests OK`
- `Alle Helfer-Tests OK`
- `Alle E2E-Tests OK`

Die E2E-Tests starten einen lokalen statischen Server, den echten Helfer und zwei getrennte Chromium-Profile. Sie prüfen unter anderem:
- Kontoanlage in beiden Profilen
- QR-/Code-Kopplung
- Abgleich A → B und B → A
- Löschmarkierungen (Tombstones) werden übertragen und nicht wiederbelebt
- Statusprüfung gegen den echten Helfer
- Offline-Start aus dem Service-Worker-Cache
- keine unerwarteten Browserfehler

---

## Dateistruktur

| Datei | Zweck |
|---|---|
| `index.html` | App-Shell, Meta-Angaben, Skripte |
| `style.css` | Design-Tokens, Komponenten, responsive Darstellung, Themes |
| `core.js` | Fachlogik, Berechnungen, Migration, Merge, Krypto, Pairing-Helfer |
| `app.js` | UI, Interaktion, IndexedDB, Login/Sitzung, Geräte, Sync, QR |
| `sw.js` | Service Worker und Offline-Cache |
| `manifest.json` | PWA-Manifest |
| `qrcode.js` | lokaler QR-Generator (MIT) |
| `jsQR.js` | lokaler QR-Scanner (Apache-2.0) |
| `test.js` | automatisierte Kern-/PWA-Tests |
| `test-helper.js` | automatischer Test des WLAN-Helfers |
| `test-e2e.js` | Browser-Integrationstest mit zwei Geräteprofilen |
| `sync-helper/` | optionaler lokaler WLAN-Helfer inklusive Anleitung |
| `MANUAL_TEST.md` | manuelle Prüfliste für echte Geräte |
| `README.md` | diese Dokumentation |

---

## Bekannte Einschränkungen

- Keine Cloud, kein externer Server, keine Benutzerkonten im Internet.
- Das lokale Konto ist pro Gerät; es gibt keine geräteübergreifende Anmeldung.
- Login schützt den App-Zugriff, verschlüsselt aber nicht die gesamten IndexedDB-Nutzdaten.
- Vollautomatische Hintergrund-Synchronisierung ist auf iOS/iPadOS-PWAs nicht zuverlässig. Der Abgleich läuft beim Öffnen (mit Helfer) oder über Dateien.
- Erinnerungen sind In-App-Hinweise; keine zuverlässigen iOS-Hintergrund-Pushs oder Wecker.
- Der WLAN-Helfer ist optional, nicht Teil der statischen PWA und muss selbst betrieben werden.
- Der Helfer hat keine Benutzeranmeldung. Er gehört ausschließlich in ein vertrauenswürdiges eigenes Netzwerk und darf nicht ins Internet exponiert werden. Er speichert nur verschlüsselte, signierte Pakete; Geräte-IDs und Zeitstempel sind für den Helfer sichtbar.
- Echte iPhone-/iPad-/Fedora-Mehrgerätetests stehen noch aus und sind in `MANUAL_TEST.md` beschrieben.

---

## Datenschutz

- Keine Telemetrie, keine Werbung, keine externen Schriften oder Skripte.
- Keine Datenübertragung an Dritte.
- Abgleich-Pakete sind Ende-zu-Ende verschlüsselt und signiert; der optionale Helfer kann deren Inhalt nicht lesen.
- Sicherungen enthalten die App-Daten im Klartext der JSON-Datei und sollten entsprechend geschützt aufbewahrt werden.

---

## Drittanbieter

- `qrcode.js` – QR-Code-Generator, MIT-Lizenz
- `jsQR.js` – QR-Code-Scanner, Apache-2.0 (Lizenzhinweis in `jsQR.LICENSE.txt`)

---

## Weiterführend

- Manuelle Testcheckliste: [`MANUAL_TEST.md`](MANUAL_TEST.md)
- WLAN-Helfer: [`sync-helper/README.md`](sync-helper/README.md)
