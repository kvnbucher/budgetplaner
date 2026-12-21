# Budgetplaner

Budgetplanung als Web-App (PWA): Lohn und Sozialabzüge, Budgetposten, Steuerschätzung Kanton Luzern (alle Gemeinden) inkl. direkter Bundessteuer, Daueraufträge pro Konto mit Abgleich, ETF-Sparplan, ETF-Tracker und Vermögensprognose.

**App öffnen:** https://kvnbucher.github.io/budgetplaner/

## Datenschutz

- Alle Eingaben bleiben im Browser des jeweiligen Geräts (localStorage). Es gibt keinen Server und kein Tracking.
- Die App lädt nur eigene Dateien. Eine Content-Security-Policy verbietet Verbindungen zu fremden Servern.
- Sicherung und Gerätewechsel per Export/Import (JSON-Datei).

## Geldfluss-Diagramm

Die Übersicht zeigt alle Einnahmen und Ausgaben als interaktives Sankey-Diagramm, pro Monat oder pro Jahr (inkl. 13. Lohn). Kategorien lassen sich auf- und zuklappen.

## ETF-Tracker

- Der Tab «ETF-Tracker» zeigt Kurse, Veränderungen und Diagramme. Die Kurse stehen in `data/etf.json`; der Browser ruft keine fremden Server auf.
- Der Workflow `.github/workflows/etf-kurse.yml` aktualisiert sie Mo–Fr um 10:00 UTC. Manuell: *Actions → ETF-Kurse aktualisieren → Run workflow*.
- Titel ändern: `config/etfs.json` bearbeiten. Neue Titel werden beim nächsten Lauf mit 5 Jahren Kursverlauf geladen.

## Hinweise

- Steuerberechnung für Alleinstehende ohne Kinder, Steuerjahre 2026 und 2027. Quellen: Steuergesetz Luzern (SRL 620), Steuereinheiten der Gemeinden (steuern.lu.ch), ESTV-Tarife direkte Bundessteuer. Alle Werte sind Schätzungen; massgebend ist die Veranlagung.
- iPhone: in Safari öffnen → Teilen → «Zum Home-Bildschirm». Daten danach in der installierten App importieren.
- Keine Abhängigkeiten, kein Build-Schritt: statische Dateien (HTML, CSS, JavaScript-Module).
