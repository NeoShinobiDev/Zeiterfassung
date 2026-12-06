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
- [ ] Theme (Warm/Mokka) bleibt erhalten.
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
- [ ] Warm-/Mokka-Theme umschaltbar und konsistent.
- [ ] Keine blockierenden Fehlerdialoge/Abstürze bei normaler Bedienung.

## 8. Geräte-Kopplung (QR/Code)

- [ ] Gerät A: *Konto & Geräte* → „Verbindungscode erzeugen“ → QR-Code und Text-Code werden angezeigt.
- [ ] Code ist kopierbar und als Datei speicherbar.
- [ ] Gerät B: „Code eingeben/scannen“ → QR-Code mit Kamera scannen **oder** Code einfügen.
- [ ] Gerät B zeigt „Gerät registriert“ und einen Antwort-Code (QR + Text).
- [ ] Antwort-Code auf Gerät A einfügen → „Kopplung abgeschlossen“.
- [ ] Beide Geräte zeigen das andere Gerät als „vertrauenswürdig“.
- [ ] Ein bereits verwendeter Code wird abgelehnt („bereits verwendet“).
- [ ] Ein abgelaufener Code (nach 15 Minuten) wird abgelehnt.
- [ ] Ein veränderter Code wird wegen ungültiger Signatur abgelehnt.
- [ ] Der QR-/Text-Code enthält **kein Passwort und keinen privaten Schlüssel** (nur öffentliche Schlüssel, Geräteinfos, Nonce, Zeiten, Signatur).
- [ ] Ein Code von einem dritten Gerät ohne passende offene Kopplung wird abgelehnt.

## 9. Verschlüsselter Abgleich per Datei

- [ ] Gerät A: „Abgleich-Datei senden“ → Zielgerät wählen → JSON-Datei wird gespeichert.
- [ ] Datei auf Gerät B übertragen und dort über „Abgleich-Datei empfangen“ einspielen.
- [ ] B erhält die Änderungen von A; keine Duplikate.
- [ ] Änderung auf B → Datei senden → auf A einspielen → A erhält die Änderung.
- [ ] Löschung auf einem Gerät → nach Abgleich bleibt der Eintrag auf beiden Geräten gelöscht (Tombstone).
- [ ] Dieselbe Datei zweimal einspielen → „bereits eingespielt“, keine Änderung.
- [ ] Datei für ein anderes Gerät → wird abgelehnt.
- [ ] Veränderte Datei → Signatur-/Entschlüsselungsfehler, keine Datenänderung.
- [ ] Alte unverschlüsselte Sync-Datei → wird abgelehnt.
- [ ] Vor dem Einspielen wird automatisch eine Sicherheitskopie angelegt.
- [ ] Konflikt (gleiche ID, gleicher Zeitstempel, unterschiedlicher Inhalt) → Konfliktkopie statt Datenverlust.
- [ ] Gleiche ID, unterschiedliche Zeitstempel → neuere Änderung gewinnt.

## 10. Optionaler WLAN-Helfer

- [ ] Helfer starten: `node sync-helper/server.js`.
- [ ] `/health` im Browser oder per `curl` erreichbar.
- [ ] Adresse in der App speichern.
- [ ] „Status prüfen“ zeigt den Helfer als erreichbar.
- [ ] „Jetzt abgleichen“ sendet und empfängt Pakete.
- [ ] Gerät A und B abwechselnd abgleichen → Änderungen kommen in beide Richtungen an.
- [ ] Helfer ausgeschaltet → App zeigt verständlichen Fehler, Abgleich-Datei funktioniert weiter.
- [ ] HTTPS-App (GitHub Pages) + HTTP-Helfer → verständlicher Mixed-Content-Hinweis, kein stiller Fehlschlag.
- [ ] HTTPS-Helfer mit vertrauenswürdigem Zertifikat → Status und Abgleich funktionieren.
- [ ] Status „zuletzt gesehen“ erscheint, wenn der letzte Kontakt älter als 10 Minuten ist; die App behauptet keinen Live-Kontakt.
- [ ] Paket im Postfach bleibt bis zur Bestätigung liegen; nach `ack` ist es weg.
- [ ] Gleiche `packageId` wird nicht doppelt gespeichert.

## 11. UI / Alltagstauglichkeit (DAU)

- [ ] Startseite zeigt sofort die wichtigste Aktion „Arbeitstag eintragen“.
- [ ] „Online/Offline“ ist sichtbar, aber die App funktioniert offline weiter.
- [ ] Speichern/Löschen zeigt eine kurze Rückmeldung (Toast), ohne den Bildschirm zu blockieren.
- [ ] Leere Zustände erklären den nächsten Schritt (Monat, Notizen, Erinnerungen, Geräte).
- [ ] Fehlermeldungen nennen eine konkrete Handlung.
- [ ] Aufklappbare Hilfe überfordert die Hauptansicht nicht.
- [ ] Lange Seiten haben am Ende „Zur Startseite“.
- [ ] Touch-Ziele sind mindestens 48 px hoch.
- [ ] Keine rein dekorativen Buttons ohne Funktion.
- [ ] Statusanzeigen sind ehrlich: „gekoppelt“ ≠ „erreichbar“ ≠ „abgeglichen“.
- [ ] Warm-/Mokka-Design ist auf allen Seiten konsistent.

## 12. Bekannte / bewusst nicht getestete Punkte

- [ ] iOS-Hintergrund-Erinnerungen/Push: **nicht als zuverlässig erwartet** (nur In-App-Hinweis).
- [ ] Vollautomatische Hintergrund-P2P-Sync auf iOS-PWA: **nicht zuverlässig möglich** (technische Plattformgrenze). Getestet wird Sync per Datei / beim Öffnen mit lokalem Helfer.
- [ ] Manueller Realtest iPhone+iPad+Fedora gemeinsam: hier dokumentieren, was tatsächlich getestet wurde.
- [ ] Self-signed HTTPS auf iPhone: Profilinstallation und Zertifikatsvertrauen müssen manuell geprüft werden.

## Automatisierte Tests (vor dem manuellen Test ausführen)

```bash
node test.js
node test-helper.js
node test-e2e.js
```

- [ ] `Alle Tests OK`
- [ ] `Alle Helfer-Tests OK`
- [ ] `Alle E2E-Tests OK`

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
