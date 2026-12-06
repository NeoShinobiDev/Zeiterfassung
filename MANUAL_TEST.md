# Manueller Testplan (PWA – Stunden & Urlaub)

Diese Checkliste ist für manuelle Prüfungen auf den Zielplattformen gedacht.  
**Nicht ausgeführte Tests bleiben als „[ ] ungetestet“ stehen.** Nichts erfinden.

## Zielplattformen

- [ ] Fedora Linux + Chromium (installierte PWA)
- [ ] iPhone + Safari (zum Home-Bildschirm / PWA)
- [ ] iPad + Safari (zum Home-Bildschirm / PWA)

## 0. Vorbereitung / Sicherheit

- [ ] Vor dem Test ein aktuelles JSON-Backup exportieren.
- [ ] Prüfen, dass keine Cloud/kein externer Server benötigt wird.
- [ ] Prüfen, dass bestehende Daten sichtbar sind (keine leeren Beispieldaten).

## 1. Ersteinrichtung / Login / Konto (lokal)

- [ ] App ohne bestehendes Konto öffnen → Ersteinrichtung wird angezeigt.
- [ ] Konto anlegen (Benutzername z. B. „Eveline“, Passwort + Wiederholung).
- [ ] Nach Kontoanlage sind vorhandene App-Daten weiterhin vorhanden.
- [ ] App komplett schließen und neu öffnen → Login wird angezeigt.
- [ ] Login mit richtigem Passwort funktioniert.
- [ ] Login mit falschem Passwort wird verständlich abgelehnt.
- [ ] Abmelden funktioniert (zurück zum Login).
- [ ] Erneut anmelden funktioniert.
- [ ] Passwort ändern: falsches aktuelles Passwort wird abgelehnt.
- [ ] Passwort ändern: neues Passwort speichern funktioniert.
- [ ] Altes Passwort funktioniert danach nicht mehr.
- [ ] Neues Passwort funktioniert.
- [ ] DevTools/Storage-Prüfung: kein Klartextpasswort in IndexedDB/localStorage.

## 2. Datenintegrität (höchste Priorität)

- [ ] Bestehende Arbeitstage bleiben erhalten.
- [ ] Urlaubs-/Zusatzurlaubseinträge bleiben erhalten.
- [ ] Schließtage bleiben erhalten.
- [ ] Notizen bleiben erhalten.
- [ ] Erinnerungen bleiben erhalten.
- [ ] Einstellungen (Kalender/Notizen/Erinnerungen an/aus) bleiben erhalten.
- [ ] Theme (hell/Mokka) bleibt erhalten.
- [ ] Nach Reload sind alle Daten unverändert da.
- [ ] Logout löscht **nicht** die App-Daten.

## 3. Kernfunktionen

- [ ] Dashboard zeigt konsistente Werte (Saldo/Monat/Urlaub/Erinnerungen/Schließtage).
- [ ] Arbeitstag anlegen/bearbeiten/löschen funktioniert.
- [ ] Monatsübersicht stimmt mit Einträgen überein.
- [ ] Jahresübersicht stimmt mit Monatswerten überein.
- [ ] Urlaub anlegen/bearbeiten/löschen funktioniert (Jahr/Zusatzurlaub).
- [ ] Schließtage anlegen/bearbeiten/löschen funktioniert.
- [ ] Austritts-/Resturlaubs-Rechenhilfe zeigt nachvollziehbare Werte.
- [ ] Notiz anlegen/bearbeiten/löschen funktioniert.
- [ ] Erinnerung anlegen/bearbeiten/erledigt/löschen funktioniert.

## 4. Funktionsübergreifende Konsistenz

- [ ] Arbeitstag geändert → Monatsübersicht + Dashboard aktualisiert.
- [ ] Urlaub geändert → Urlaubsübersicht + Kalender + Dashboard aktualisiert.
- [ ] Schließtag geändert → Kalender + Übersicht aktualisiert.
- [ ] Erinnerung erstellt/erledigt → Dashboard/Kalender/Erinnerungsliste aktualisiert.
- [ ] Notiz mit Datum erstellt → Kalender/Notizenübersicht aktualisiert.
- [ ] Eintrag gelöscht → betroffene Ansichten aktualisieren sich sofort.

## 5. Import / Export

- [ ] JSON-Backup exportieren funktioniert.
- [ ] JSON-Import: Warnhinweis erscheint; vor Import wird Sicherheitsbackup angelegt.
- [ ] JSON-Import stellt Daten korrekt wieder her.
- [ ] CSV-Export funktioniert (Arbeitstage/Urlaub/Schließtage/Notizen/Erinnerungen enthalten).

## 6. Offline / PWA

- [ ] App einmal online laden, dann offline neu öffnen (Flugmodus) → funktioniert.
- [ ] Login funktioniert offline (nachdem Konto lokal existiert).
- [ ] Erfassung/Bearbeitung funktioniert offline.
- [ ] Nach Online-Rückkehr weiterhin funktionsfähig (kein Server nötig).
- [ ] Service Worker/Cache-Update lädt neue Version sauber (Reload).
- [ ] PWA installierbar (Chromium „App installieren“ / iOS „Zum Home-Bildschirm“).
- [ ] Start im Standalone-Modus (Icon/Theme/Startverhalten ok).

## 7. UI / Bedienbarkeit

- [ ] iPhone: lesbar, keine überlappenden Buttons, Touch-Ziele bedienbar.
- [ ] iPad: Layout nutzt Fläche sinnvoll, keine abgeschnittenen Inhalte.
- [ ] Desktop: Inhalte lesbar, Navigation klar.
- [ ] Hell/Mokka-Theme umschaltbar und konsistent.
- [ ] Keine blockierenden Fehlerdialoge/Abstürze bei normaler Bedienung.

## 8. Bekannte / bewusst nicht getestete Punkte

- [ ] iOS-Hintergrund-Erinnerungen/Push: **nicht als zuverlässig erwartet** (nur In-App-Hinweis).
- [ ] Geräteübergreifende Synchronisierung/Kopplung: **nicht implementiert** (nur lokale Gerätevorbereitung).
- [ ] Manuelle Geräte-Tests (iPhone/iPad/Fedora): hier dokumentieren, was tatsächlich getestet wurde.

## Ergebnisprotokoll (ausfüllen)

- Datum:
- Tester:
- Gerät/Browser:
- Build/Commit:
- Ergebnis:
  - Bestanden:
  - Fehlgeschlagen:
  - Ungetestet:
- Auffälligkeiten:
