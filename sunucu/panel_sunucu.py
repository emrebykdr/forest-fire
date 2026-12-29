"""
Orman yangini izleme paneli: veri alici + REST/WebSocket API + web arayuzu.

  python panel_sunucu.py --demo                       # kart yokken yapay veriyle
  python panel_sunucu.py --seri COM15                 # kok dugum USB'de
  python panel_sunucu.py --coap --kok 192.168.4.1     # bilgisayar YANGIN-TEST agina bagli
  python panel_sunucu.py --seri COM15 --kamera http://192.168.4.20
  python panel_sunucu.py --alici                      # internetteki sunucu, ayarlar uzak.py basinda

Tarayici: http://127.0.0.1:8000  (arayuz once: cd ../panel && npm run build)
Gerekli: pip install fastapi uvicorn websockets pyserial aiocoap
"""
import argparse
import asyncio
import json
import os
import sys
from collections import defaultdict
from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI, Query, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from alici import KAYIP_MS, Merkez, SeriKaynak, coap_baslat, utc_ms
from kalite import BAYAT, BILGI, YANLIS

BURASI = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(BURASI, "..", "panel", "dist")

p = argparse.ArgumentParser(description="Orman yangini izleme paneli")
p.add_argument("--seri", action="append", default=[], help="seri port (birden cok verilebilir)")
p.add_argument("--coap", action="store_true", help="CoAP alicisini ac (5683)")
p.add_argument("--kok", default="192.168.4.1", help="kok dugum IP (saat gonderimi)")
p.add_argument("--demo", action="store_true", help="yapay veri (veri_demo/ klasorune yazar)")
p.add_argument("--alici", action="store_true", help="aktarici.py'den veri al, panele giris iste")
p.add_argument("--kamera", default="", help="ESP32-CAM adresi, ornek http://192.168.4.20")
p.add_argument("--port", type=int, default=8000)
p.add_argument("--host", default="127.0.0.1")
arg = p.parse_args() if __name__ == "__main__" else p.parse_args([])

VERI = os.path.join(BURASI, "veri_demo" if arg.demo else "veri")
merkez = Merkez(VERI)
alici = None


async def alici_izle():
    while True:
        await asyncio.sleep(5)
        alici.durum_denetle()
        kamera.durum_denetle()


@asynccontextmanager
async def omur(app):
    merkez.loop = asyncio.get_running_loop()
    gorevler = []
    for port in arg.seri:
        SeriKaynak(merkez, port).start()
    if arg.coap:
        gorevler.append(asyncio.create_task(coap_baslat(merkez, arg.kok)))
    if alici:
        gorevler.append(asyncio.create_task(alici_izle()))
    if arg.demo:
        from demo import DemoKaynak
        DemoKaynak(merkez).start()
    yield
    for g in gorevler:
        g.cancel()


app = FastAPI(title="Orman yangini paneli", lifespan=omur)
db = merkez.db
if arg.alici:
    from uzak import Alici, GirisKatmani, ayar_oku
    ayar = ayar_oku()
    alici = Alici(merkez, ayar["AKTARIM_ANAHTARI"], VERI, ayar["DUGUM_ANAHTARI"])
    alici.ekle(app)
    app.add_middleware(GirisKatmani, ayar=ayar)


from harita_api import HaritaKayit  # noqa: E402
from kamera_api import KameraKayit, algilayanlar  # noqa: E402
harita = HaritaKayit(merkez, VERI)
harita.ekle(app)
kamera = KameraKayit(merkez, VERI, harita, (ayar["AKTARIM_ANAHTARI"], ayar["DUGUM_ANAHTARI"]) if alici else ())
kamera.ekle(app)


def dugum_durumu(simdi: int):
    son = db.sorgu("""SELECT o.* FROM olcum o JOIN (SELECT dugum, MAX(id) mid FROM olcum GROUP BY dugum) s
                      ON o.id = s.mid ORDER BY o.dugum""")
    gun = simdi - 86_400_000
    sayac = {r["dugum"]: r for r in db.sorgu(
        "SELECT dugum, COUNT(*) n, SUM(kalite='IYI') iyi FROM olcum WHERE alis > ? GROUP BY dugum", (gun,))}
    son_alarm = {r["dugum"]: r["alis"] for r in db.sorgu(
        "SELECT COALESCE(json_extract(ayrinti,'$.alarm.id'), CASE WHEN json_extract(ayrinti,'$.kaynak') LIKE 'N%' "
        "THEN json_extract(ayrinti,'$.kaynak') END, dugum) dugum, MAX(alis) alis FROM olay WHERE tur='alarm' GROUP BY 1")}
    acilis = {r["dugum"]: r["alis"] for r in db.sorgu(
        "SELECT dugum, MAX(alis) alis FROM olay WHERE tur='acilis' GROUP BY dugum")}
    algilama = {x["dugum"]: x["zaman"] for x in algilayanlar(db, simdi) if not x["deneme"]}
    out = []
    for r in son:
        yas = simdi - r["alis"]
        s = sayac.get(r["dugum"], {"n": 0, "iyi": 0})
        out.append({**r, "yas_ms": yas, "baglanti": "CEVRIMICI" if yas < KAYIP_MS else "KAYIP",
                    "saat": bool(r["ts"]), "gun_mesaj": s["n"], "gun_iyi": s["iyi"] or 0,
                    "son_alarm": son_alarm.get(r["dugum"]), "algilama": algilama.get(r["dugum"]), "son_acilis": acilis.get(r["dugum"])})
    return out


@app.get("/api/durum")
def durum():
    simdi = utc_ms()
    d = dugum_durumu(simdi)
    aktif = [x for x in d if x["duzey"] in ("ORTA", "YUKSEK") and x["baglanti"] == "CEVRIMICI"]
    return {"simdi": simdi, "demo": arg.demo, "kamera": arg.kamera, "kaynaklar": merkez.kaynaklar,
            "dugumler": d, "aktif_alarm": len(aktif),
            "cevrimici": sum(x["baglanti"] == "CEVRIMICI" for x in d)}


@app.get("/api/olcum")
def olcum(dugum: str, dakika: int = Query(60, ge=1, le=7 * 24 * 60), en_cok: int = 1500):
    alt = utc_ms() - dakika * 60_000
    satir = db.sorgu("""SELECT id, alis, ts_duz, boot, seq, T, H, alev_mv, gaz_mv, isinma, rssi, gazY, alevY,
                        olcut, duzey, kalite FROM olcum WHERE dugum=? AND alis > ? ORDER BY alis""", (dugum, alt))
    if len(satir) > en_cok:   # grafik icin seyrelt (ham veri etkilenmez)
        adim = len(satir) / en_cok
        satir = [satir[int(i * adim)] for i in range(en_cok)]
    return satir


@app.get("/api/olaylar")
def olaylar(limit: int = Query(200, le=2000), dugum: str | None = None, tur: str | None = None):
    sql, a = "SELECT * FROM olay WHERE 1=1", []
    if dugum:
        sql += " AND (dugum=? OR json_extract(ayrinti,'$.alarm.id')=?)"
        a += [dugum, dugum]
    if tur:
        sql += " AND tur=?"
        a.append(tur)
    sql += " ORDER BY alis DESC LIMIT ?"
    a.append(limit)
    out = db.sorgu(sql, a)
    for r in out:
        r["ayrinti"] = json.loads(r["ayrinti"] or "{}")
    return out


@app.get("/api/kalite")
def kalite(saat: int = Query(24, ge=1, le=24 * 30)):
    alt = utc_ms() - saat * 3_600_000
    sonuc = {}
    for dg in db.sorgu("SELECT DISTINCT dugum FROM olcum WHERE alis > ?", (alt,)):
        ad = dg["dugum"]
        satir = db.sorgu("SELECT boot, seq, alis, ts_duz, kalite FROM olcum WHERE dugum=? AND alis > ? ORDER BY id",
                         (ad, alt))
        bayrak = defaultdict(int)
        kayip, son = 0, {}
        gecikme = []
        for r in satir:
            for b in r["kalite"].split(","):
                bayrak[b] += 1
            onceki = son.get(r["boot"])
            if onceki is not None and r["seq"] > onceki + 1:
                kayip += r["seq"] - onceki - 1
            son[r["boot"]] = max(r["seq"], onceki if onceki is not None else -1)
            if r["ts_duz"]:
                gecikme.append(r["alis"] - r["ts_duz"])
        n = len(satir)
        gecikme.sort()
        yeniden = db.sorgu("SELECT COUNT(*) c FROM olay WHERE dugum=? AND tur='YENIDEN_BASLADI' AND alis > ?",
                           (ad, alt))[0]["c"]
        sonuc[ad] = {
            "mesaj": n, "iyi": bayrak.get("IYI", 0), "kayip": kayip,
            "kayip_oran": kayip / (n + kayip) if n + kayip else 0,
            "yeniden_basladi": yeniden, "bayraklar": dict(bayrak),
            "bayat": sum(bayrak.get(b, 0) for b in BAYAT), "yanlis": sum(bayrak.get(b, 0) for b in YANLIS),
            "gecikme_ms": {"medyan": gecikme[len(gecikme) // 2] if gecikme else None,
                           "p95": gecikme[int(len(gecikme) * 0.95)] if gecikme else None,
                           "en_cok": gecikme[-1] if gecikme else None},
        }
    return {"saat": saat, "dugumler": sonuc, "gruplar": {"bayat": sorted(BAYAT), "yanlis": sorted(YANLIS),
                                                        "bilgi": sorted(BILGI)}}


@app.websocket("/ws")
async def ws(sok: WebSocket):
    await sok.accept()
    q: asyncio.Queue = asyncio.Queue()
    merkez.dinleyiciler.add(q)
    try:
        while True:
            await sok.send_text(json.dumps(await q.get(), ensure_ascii=False))
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        merkez.dinleyiciler.discard(q)


if os.path.isdir(DIST):
    app.mount("/assets", StaticFiles(directory=os.path.join(DIST, "assets")), name="assets")

    @app.get("/{yol:path}")
    def arayuz(yol: str):
        kok = os.path.realpath(DIST)
        dosya = os.path.realpath(os.path.join(kok, yol))
        # dist disina cikan yol (../) sunulmaz
        if yol and dosya.startswith(kok + os.sep) and os.path.isfile(dosya):
            return FileResponse(dosya)
        # sayfalar #/ ile secildigi icin tek gecerli adres "/"; digerleri 404 ama arayuz yine acilir
        kod = 200 if yol in ("", "index.html") else 404
        return FileResponse(os.path.join(kok, "index.html"), status_code=kod, headers={"Cache-Control": "no-cache"})
else:
    @app.get("/")
    def arayuz_yok():
        return JSONResponse({"hata": "Arayuz derlenmemis. panel klasorunde: npm run build"})


if __name__ == "__main__":
    if not (arg.seri or arg.coap or arg.demo or arg.alici):
        print("Kaynak verilmedi: --seri COMx, --coap ya da --demo. Sadece kayitli veri gosterilecek.", file=sys.stderr)
    print(f"Veri klasoru: {VERI}")
    print(f"Panel: http://{arg.host}:{arg.port}")
    uvicorn.run(app, host=arg.host, port=arg.port, log_level="warning", timeout_graceful_shutdown=5)
