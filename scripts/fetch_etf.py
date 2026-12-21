#!/usr/bin/env python3
"""Aktualisiert data/etf.json (Schlusskurse der letzten 5 Jahre) für den Tab «ETF-Tracker».

Liste der Werte: config/etfs.json. Neue Werte werden beim nächsten Lauf automatisch
mit 5 Jahren Kursverlauf nachgeladen. Mit «source» und «fx» wird ein Kurs umgerechnet
(z. B. Bitcoin in CHF = BTC-USD × USDCHF).
"""
import json
import math
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import yfinance as yf

BASE = Path(__file__).resolve().parent.parent
CONFIG = BASE / "config" / "etfs.json"
OUT = BASE / "data" / "etf.json"
KEEP_DAYS = 365 * 5 + 60


def closes(symbol, period):
    df = yf.Ticker(symbol).history(period=period, auto_adjust=False)
    out = {ts.strftime("%Y-%m-%d"): float(v) for ts, v in df["Close"].items()} if len(df) else {}
    return {d: v for d, v in out.items() if math.isfinite(v)}


def load(etf, period):
    prices = closes(etf.get("source", etf["symbol"]), period)
    if etf.get("fx"):
        # Devisen ruhen am Wochenende, Krypto nicht: letzten verfügbaren Wechselkurs verwenden.
        fx = closes(etf["fx"], "3mo" if period == "1mo" else period)
        days, converted, i, last = sorted(fx), {}, 0, None
        for day in sorted(prices):
            while i < len(days) and days[i] <= day:
                last = fx[days[i]]
                i += 1
            if last is not None:
                converted[day] = prices[day] * last
        prices = converted
    return {d: round(v, 4) for d, v in prices.items()}


def main():
    etfs = json.loads(CONFIG.read_text(encoding="utf-8"))["etfs"]
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {"etfs": []}
    history = {e["symbol"]: e["prices"] for e in old["etfs"]}
    now = datetime.now(timezone.utc)
    cutoff = (now - timedelta(days=KEEP_DAYS)).strftime("%Y-%m-%d")

    result, loaded = [], 0
    for etf in etfs:
        symbol = etf["symbol"]
        prices = dict(history.get(symbol, {}))
        try:
            fresh = load(etf, "1mo" if prices else "5y")
            if not fresh:
                raise ValueError("keine Daten")
            prices.update(fresh)
            loaded += 1
            print(f"{symbol}: {len(fresh)} Kurse geladen")
        except Exception as exc:  # ein fehlender Wert darf die anderen nicht blockieren
            print(f"::warning::{symbol} nicht aktualisiert: {exc}")
        prices = {d: prices[d] for d in sorted(prices) if d >= cutoff}
        if prices:
            result.append({"symbol": symbol, "name": etf["name"], "currency": etf["currency"], "prices": prices})

    if not loaded:
        sys.exit("Keine Kurse geladen, data/etf.json bleibt unverändert.")
    data = {"updated": now.strftime("%Y-%m-%dT%H:%M:%SZ"), "etfs": result}
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
