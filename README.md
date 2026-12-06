# Stunden & Urlaub (PWA)

Lokale, offline-fähige Progressive Web App zur Erfassung von Arbeitszeiten, Urlaub, Schließzeiten, Notizen und Erinnerungen.

Die Anwendung ist bewusst **ohne Cloud, ohne Server, ohne externe Abhängigkeiten** umgesetzt. Alle Daten bleiben lokal auf dem jeweiligen Gerät.

## Projektstatus (ehrlich)

**Vorhanden und umgesetzt:**
- Zeiterfassung (Arbeitstage) mit Monats-/Jahresübersicht
- Urlaub (Jahr/Zusatzurlaub) inkl. Resturlaubs-/Austritts-Rechenhilfe
- Schließtage mit Nacharbeits-Berechnung
- Kalender, Notizen, Erinnerungen (mit Datum/Uhrzeit, erledigt/offen)
- Dashboard mit verknüpften Übersichten (gleicher Datenstand)
- Lokales Benutzerkonto pro Gerät (Ersteinrichtung, Login, Logout, Passwort ändern)
- Lokale Datenspeicherung in IndexedDB
- JSON-Backup/Import und CSV-Export
- PWA/Offline-Betrieb (Service Worker + Manifest)
- Hell-/Mokka-Theme

**Nur vorbereitet (noch NICHT umgesetzt/fertig):**
- Geräteverwaltung-Grundstruktur lokal (dieses Gerät wird registriert/angezeigt)
- **Keine** Geräte-Kopplung, **keine** Synchronisierung, **kein** QR-Code-Austausch, **kein** Bluetooth/WebRTC/LAN-Hub

## Technische Architektur

- **Statische PWA ohne Build-System** (kein Framework, keine npm-Abhängigkeiten)
- **Offline-first:** App-Shell wird vom Service Worker gecacht
- **Lokale Datenhaltung:** IndexedDB (`lf`, Store `k`)
  - `s` = App-Daten (Arbeitszeiten/Urlaub/Notizen/Erinnerungen/Einstellungen/Gerätevorbereitung)
  - `auth_profile` = lokales Konto (Benutzername + Passwort-Hash)
  - `s_backup_*` = automatische Sicherheits-Backups (Migration/Import)
- **Lokale Sitzung:** `localStorage` (`lf-session`) enthält nur Sitzungsstatus (kein Passwort)
- **Sicherheit (lokal):** Passwort wird **nicht im Klartext** gespeichert, sondern als PBKDF2-SHA-256-Hash mit Salt/Iterationen (Web Crypto API).  
  **Wichtig:** Das Login schützt den Zugriff in der App auf diesem Gerät, bedeutet aber **keine Verschlüsselung** der gesamten IndexedDB-Daten.

## Dateistruktur

- `index.html` – Einstieg/Markup, lädt CSS/JS
- `style.css` – UI/Theme (hell + Mokka), responsive
- `core.js` – Fachlogik, Berechnungen, Migration, CSV/Export-Helfer, Auth-Krypto-Helfer
- `app.js` – UI, Interaktion, IndexedDB-Speicherung, Login/Sitzung, Gerätevorbereitung
- `sw.js` – Service Worker (Offline-Cache)
- `manifest.json` – PWA-Manifest
- `test.js` – automatisierte Node-Tests (Kernlogik/Migration/Auth-Hash)
- `README.md` – Projektdokumentation
- `MANUAL_TEST.md` – manuelle Testcheckliste

## Benutzerverwaltung (lokal pro Gerät)

- Beim ersten Start ohne Konto: **Konto anlegen** (Benutzername + Passwort).
- Bestehende lokale App-Daten bleiben dabei erhalten.
- Danach: Login/Logout auf demselben Gerät.
- Passwortänderung im Konto-Bereich (altes Passwort erforderlich).
- Passwort-Prüfung über PBKDF2-SHA-256 (Salt + Iterationen), kein Klartextpasswort.
- Ungültige/beschädigte Sitzungen werden sicher behandelt (kein Datenverlust).

**Einschränkung:** Das Konto ist aktuell nur lokal auf diesem Gerät. Es gibt keine geräteübergreifende Anmeldung.

## Backup und Wiederherstellung

- **JSON-Backup exportieren:** Datensicherung → „Backup speichern (JSON)“.
- **JSON importieren:** Datensicherung → Backup-Datei auswählen.
  - Vor Import wird automatisch ein Sicherheits-Backup des aktuellen Stands abgelegt.
  - Import ersetzt den aktuellen lokalen Datenstand erst nach Bestätigung.
  - Import akzeptiert alte/neue Datenstände (Migration erfolgt beim Laden).
- **CSV-Export:** für Excel/Tabellen (inkl. Arbeitstage, Urlaub, Schließtage, Notizen, Erinnerungen).

Empfehlung: regelmäßig JSON-Backups erstellen (besonders vor Gerätewechsel/Reset).

## Offline-Funktion

- Nach dem ersten Laden ist die App offline nutzbar (Service Worker Cache).
- Login, Erfassung, Berechnungen, Kalender/Notizen/Erinnerungen funktionieren lokal.
- Keine externen Serveraufrufe für App-Funktionen.

## Unterstützte Plattformen (Ziel)

- **iPhone (Safari, als PWA zum Home-Bildschirm)** – Zielplattform, manuell zu testen
- **iPad (Safari, als PWA zum Home-Bildschirm)** – Zielplattform, manuell zu testen
- **Fedora Linux (Chromium, als PWA installiert)** – Zielplattform, manuell zu testen
- Moderne Desktop/Mobile-Browser grundsätzlich möglich (lokal/offline je nach Browser/PWA-Support)

## Bekannte Einschränkungen

- Keine Cloud, keine automatische geräteübergreifende Synchronisierung.
- Konto/Login aktuell nur lokal pro Gerät (kein Kontotransfer).
- Login schützt den App-Zugriff, verschlüsselt aber nicht die gesamten IndexedDB-Nutzdaten.
- Erinnerungen sind In-App-Hinweise; **keine zuverlässigen iOS-Hintergrund-Pushs/Wecker** für Web-Apps. Fällige Erinnerungen werden beim Öffnen angezeigt.
- Browser-/Geräte-spezifisches PWA-Verhalten (insb. iOS Safari) muss manuell geprüft werden.
- Geräteliste/Synchronisierung sind noch nicht als fertige Funktion implementiert.

## Entwicklung / Tests

```bash
node --check core.js
node --check app.js
node --check test.js
node test.js
```

Alle Tests müssen mit `Alle Tests OK` enden.
