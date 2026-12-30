"""Noticias por RSS, calendario economico y sentimiento. Lo ejecuta GitHub cada media hora."""
import html
import json
import os
import re
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime
from email.utils import parsedate_to_datetime
from pathlib import Path

FUENTES = [("Cointelegraph", "https://cointelegraph.es/rss", "es"),
           ("CriptoNoticias", "https://www.criptonoticias.com/feed/", "es"),
           ("Decrypt", "https://decrypt.co/feed", "en"),
           ("CoinDesk", "https://www.coindesk.com/arc/outboundfeeds/rss/", "en")]
CALENDARIO = "https://nfs.faireconomy.media/ff_calendar_thisweek.json"
MIEDO = "https://api.alternative.me/fng/?limit=30"
UA = {"User-Agent": "Mozilla/5.0 (compatible; ControlTrading/1.0; lector RSS personal)"}

TEMAS = [("Bitcoin", r"\bbitcoin|\bbtc\b"), ("ETF", r"\betfs?\b"),
         ("Macro", r"\bfed\b|reserva federal|federal reserve|inflaci|inflation|\bcpi\b|\bipc\b|tipos de inter|interest rate|rate (cut|hike)|fomc|powell|aranceles|tariff|\bempleo\b|payroll|jobs report"),
         ("Regulación", r"\bsec\b|\bcftc\b|regula|\bley\b|\bmica\b|senado|senate|congres"),
         ("Seguridad", r"hack|exploit|\brob[oó]\b|stole|estafa|vulnerab|breach")]
TRAD = [("Non-Farm Employment Change", "Nóminas no agrícolas (NFP)"), ("Core CPI", "IPC subyacente"), ("CPI", "IPC"),
        ("Core PPI", "Precios de producción subyacentes"), ("PPI", "Precios de producción"),
        ("Core PCE Price Index", "Inflación PCE subyacente"), ("Unemployment Rate", "Tasa de paro"),
        ("Unemployment Claims", "Peticiones de subsidio por desempleo"), ("Federal Funds Rate", "Decisión de tipos de la Fed"),
        ("FOMC Statement", "Comunicado de la Fed"), ("FOMC Press Conference", "Rueda de prensa de la Fed"),
        ("FOMC Meeting Minutes", "Actas de la Fed"), ("FOMC Economic Projections", "Previsiones de la Fed"),
        ("Core Retail Sales", "Ventas minoristas subyacentes"), ("Retail Sales", "Ventas minoristas"), ("GDP", "PIB"),
        ("ISM Manufacturing PMI", "ISM manufacturero"), ("ISM Services PMI", "ISM de servicios"),
        ("JOLTS Job Openings", "Ofertas de empleo JOLTS"), ("ADP Non-Farm Employment Change", "Empleo privado ADP"),
        ("Average Hourly Earnings", "Salario medio por hora"), ("Consumer Confidence", "Confianza del consumidor"),
        ("Fed Chair", "Presidente de la Fed:"), ("Speaks", "habla"), ("Bank Holiday", "Festivo: mercados cerrados")]
TRAD.sort(key=lambda x: -len(x[0]))


def _bajar(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20) as r:
        return r.read(4_000_000)


def _intenta(nombre, f):
    try:
        return f()
    except Exception as e:
        print(f"{nombre}: {e}")
        return None


def limpiar(t, n=220):
    t = html.unescape(html.unescape(t or ""))
    t = re.sub(r"\s+", " ", re.sub(r"<[^>]*>", " ", t)).strip()
    return t if len(t) <= n else t[:n].rsplit(" ", 1)[0] + "…"


def leer_rss(crudo, fuente, idioma):
    if b"<!ENTITY" in crudo[:5000]:
        return []
    sal = []
    for it in ET.fromstring(crudo).iter("item"):
        titulo, enlace = limpiar(it.findtext("title"), 300), (it.findtext("link") or "").strip()
        if not titulo or not re.match(r"https?://", enlace):
            continue
        try:
            t = parsedate_to_datetime(it.findtext("pubDate")).timestamp()
        except Exception:
            continue
        res = limpiar(it.findtext("description"))
        sal.append({"titulo": titulo, "url": enlace, "t": t, "fuente": fuente, "idioma": idioma, "resumen": res,
                    "temas": [k for k, r in TEMAS if re.search(r, titulo + " " + res, re.I)]})
    return sal


def _calendario():
    sal = []
    for e in json.loads(_bajar(CALENDARIO)):
        if e.get("country") != "USD" or e.get("impact") not in ("High", "Medium", "Holiday"):
            continue
        n = e["title"]
        for en, es in TRAD:
            if en in n:
                n = n.replace(en, es)
                if en != "Speaks":
                    break
        n = n.replace(" m/m", " (mensual)").replace(" y/y", " (anual)").replace(" q/q", " (trimestral)").replace("Speaks", "habla")
        sal.append({"titulo": n, "t": datetime.fromisoformat(e["date"]).timestamp(),
                    "impacto": {"High": "alto", "Medium": "medio"}.get(e["impact"], "festivo"),
                    "previsto": e.get("forecast", ""), "anterior": e.get("previous", "")})
    return sorted(sal, key=lambda x: x["t"])


def _miedo():
    return [{"v": int(d["value"]), "t": int(d["timestamp"])} for d in json.loads(_bajar(MIEDO))["data"]][::-1]


def todo(previo):
    listas = {f: _intenta(f, lambda u=u, f=f, i=i: leer_rss(_bajar(u), f, i)) for f, u, i in FUENTES}
    arts, vistos, hace3 = [], set(), time.time() - 3 * 86400
    for f, l in listas.items():
        # si una web falla, se conservan sus titulares anteriores
        for x in l if l is not None else [a for a in previo.get("articulos", []) if a.get("fuente") == f]:
            if x["t"] > hace3 and x["titulo"].lower() not in vistos:
                vistos.add(x["titulo"].lower())
                arts.append(x)
    arts.sort(key=lambda x: -x["t"])
    return {"articulos": arts[:80], "calendario": _intenta("calendario", _calendario) or previo.get("calendario") or [],
            "miedo": _intenta("sentimiento", _miedo) or previo.get("miedo") or [], "t": time.time(),
            "fallan": [f for f, l in listas.items() if l is None]}


if __name__ == "__main__":
    previo = {}
    if os.environ.get("REPO"):
        previo = _intenta("anterior", lambda: json.loads(_bajar(f"https://raw.githubusercontent.com/{os.environ['REPO']}/noticias/noticias.json"))) or {}
    d = todo(previo)
    p = Path(sys.argv[1])
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(d, ensure_ascii=False), encoding="utf-8")
    print(len(d["articulos"]), "titulares;", len(d["calendario"]), "eventos; fallan:", d["fallan"])
