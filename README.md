# Stunden & Urlaub (PWA)

Kleine, offline-fähige Web-App für Zeiterfassung, Monatsübersichten und Urlaub.
Die Daten werden **nur lokal auf dem Gerät** gespeichert (IndexedDB). Es gibt keine Anmeldung und keinen Server.

## Nutzung (iPhone)

1. https://neoshinobidev.github.io/Zeiterfassung/ in Safari öffnen.
2. Teilen-Symbol → **„Zum Home-Bildschirm“**.
3. App einmal öffnen (damit sie offline verfügbar ist).
4. Regelmäßig unter **Datensicherung** ein JSON-Backup speichern.

## Funktionen

- Arbeitstage eintragen/bearbeiten/löschen (Beginn, Ende, Pause, Notiz)
- Monats- und Jahresübersicht mit Soll/Ist/Differenz/Saldo
- **Kalender**: zeigt Arbeitstage, Urlaub, Schließtage, Notizen und Erinnerungen pro Tag
- **Notizen**: kurze Gedanken/Infos mit optionalem Datum speichern
- **Erinnerungen**: kleine Merkhilfen mit Datum/Uhrzeit, als erledigt markierbar (offline, ohne Push)
- Urlaub getrennt nach Jahresurlaub und Zusatzurlaub (Schwerbehinderung)
- Schließtage mit Berechnung „noch nachzuarbeiten“
- Resturlaub zum Austritt (15.01.2027) als **vorläufige** reine Rechenhilfe (nicht rechtlich geprüft)
- JSON-Backup/Wiederherstellung und CSV-Export (inkl. Notizen/Erinnerungen)
- Hell (Eierfarben/beige) und warmes Mokka-Theme

## Wichtige Hinweise

- **Keine Doppelzählung:** Gibt es für einen Monat Tageseinträge, zählen nur diese. Sonst wird die historische Monatssumme verwendet.
- **Pausenregel:** Ab 01.09.2026 wird bei mehr als 6 Stunden automatisch eine Pause von 30 Minuten vorgeschlagen (vorher 0). Der Wert kann manuell angepasst werden.
- **Unvollständige Monate** (z. B. Juli) werden im Saldo nicht mitgerechnet.
- **Urlaub vs. Schließtag:** Ein Datum kann nicht gleichzeitig Urlaub und Betriebsschließtag sein.
- **Januar 2027 (01.–15.01.):** Soll ist offen. Die App zeigt nur einen Rechenvorschlag (nicht bestätigt).
- **Austritts-Resturlaub:** Ergebnis ist nur eine Rechenhilfe aus eingegebenen Werten, rechtlich nicht geprüft.

## Daten & Migration

- Speicherort: IndexedDB, Datenbank `lf`, Store `k`, Schlüssel `s`.
- Aktuelles Schema: **v3** (Migration von v1/v2 erfolgt automatisch beim Laden).
- Vor der Migration wird automatisch ein Sicherheits-Backup im IndexedDB abgelegt (`s_backup_schema1_…`).
- Vor einem Import wird ebenfalls automatisch ein Sicherheits-Backup abgelegt.
- JSON-Import akzeptiert Schema v1, v2 und v3.

## Entwicklung / Tests

```bash
node test.js
```

Es müssen alle Tests mit `Alle Tests OK` durchlaufen.

## Dateien

- `index.html` – Einstieg/Markup
- `style.css` – warmes, responsives UI (hell + Mokka)
- `core.js` – Berechnungslogik, Migration, CSV
- `app.js` – UI/Interaktion, Speicherung
- `sw.js` – Offline-Cache (PWA)
- `test.js` – Tests der Kernlogik
