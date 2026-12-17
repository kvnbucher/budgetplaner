# Budgetplaner

Budgetplanung als Web-App (PWA): Lohn und Sozialabzüge, Budgetposten, Steuerschätzung Kanton Luzern (alle Gemeinden) inkl. direkter Bundessteuer, Daueraufträge pro Konto mit Abgleich, ETF-Sparplan und Vermögensprognose.

**App öffnen:** https://kvnbucher.github.io/budgetplaner/

## Datenschutz

- Alle Eingaben bleiben im Browser des jeweiligen Geräts (localStorage). Es gibt keinen Server und kein Tracking.
- Die App lädt nur eigene Dateien. Eine Content-Security-Policy verbietet Verbindungen zu fremden Servern.
- Sicherung und Gerätewechsel per Export/Import (JSON-Datei).

## Hinweise

- Steuerberechnung für Alleinstehende ohne Kinder, Steuerjahre 2026 und 2027. Quellen: Steuergesetz Luzern (SRL 620), Steuereinheiten der Gemeinden (steuern.lu.ch), ESTV-Tarife direkte Bundessteuer. Alle Werte sind Schätzungen; massgebend ist die Veranlagung.
- iPhone: in Safari öffnen → Teilen → «Zum Home-Bildschirm». Daten danach in der installierten App importieren.
- Keine Abhängigkeiten, kein Build-Schritt: statische Dateien (HTML, CSS, JavaScript-Module).
