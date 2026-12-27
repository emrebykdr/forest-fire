"""Rapor icin yazilim katmani olcumleri (donanim gerektirmez).

  python olcum_testleri.py            # T3, T4, T5
  python olcum_testleri.py --ws       # T6: calisan panel sunucusundan WebSocket gecikmesi

T3 CoAP iletimi   : yerel makinede 500 CON + 500 NON POST /sens; teslim orani, gidis-donus suresi
T4 Veri kalitesi  : bilinen hatalar iceren mesaj dizisi; beklenen ve uretilen bayraklar
T5 Alarm iletimi  : POST /olay (alarm) ile Merkez'in yayini arasindaki sure
T6 Panel guncelleme: /ws'den gelen olcumlerde (simdi - alis)
Sonuclar ekrana ve olcum_sonuclari.json dosyasina yazilir.
"""
import argparse
import asyncio
import json
import statistics as st
import sys
import tempfile
import time

from alici import Merkez, utc_ms
from kalite import KaliteDenetci

PORT = 5699  # gercek alicinin 5683'u ile cakismasin


def ozet(liste):
    s = sorted(liste)
    return {"n": len(s), "medyan_ms": round(st.median(s), 2), "p95_ms": round(s[int(len(s) * 0.95) - 1], 2),
            "en_cok_ms": round(s[-1], 2), "ort_ms": round(st.mean(s), 2)}


def olcum(id_, seq, ms, ts, T=24.0, H=40.0, gaz=800, alev=2700, boot=1, isinma=0):
    return {"v": 1, "id": id_, "boot": boot, "seq": seq, "ms": ms, "ts": ts, "T": T, "H": H,
            "alev_mv": alev, "gaz_mv": gaz, "gaz_modul": "mq2", "isinma": isinma, "rssi": -55,
            "gazY": 0, "alevY": 0, "olcut": 0, "duzey": "NORMAL"}


async def coap_testi(merkez):
    import aiocoap
    import aiocoap.resource as resource

    class Kaynak(resource.Resource):
        def __init__(self, tur):
            super().__init__()
            self.tur = tur

        async def render_post(self, istek):
            merkez.isle(self.tur, istek.payload.decode("utf8"), "coap-test")
            return aiocoap.Message(code=aiocoap.CHANGED)

    kok = resource.Site()
    kok.add_resource(["sens"], Kaynak("veri"))
    kok.add_resource(["olay"], Kaynak("olay"))
    sunucu = await aiocoap.Context.create_server_context(kok, bind=("127.0.0.1", PORT))
    istemci = await aiocoap.Context.create_client_context()

    simdi = utc_ms()
    rtt = []
    for i in range(500):
        m = olcum("T1", i, i * 10_000, simdi + i)
        t0 = time.perf_counter()
        y = await istemci.request(aiocoap.Message(code=aiocoap.POST, mtype=aiocoap.CON,
                                                  uri=f"coap://127.0.0.1:{PORT}/sens",
                                                  payload=json.dumps(m).encode())).response
        rtt.append((time.perf_counter() - t0) * 1000)
        assert y.code == aiocoap.CHANGED
    for i in range(500):
        m = olcum("T2", i, i * 10_000, simdi + i)
        istemci.request(aiocoap.Message(code=aiocoap.POST, mtype=aiocoap.NON,
                                        uri=f"coap://127.0.0.1:{PORT}/sens", payload=json.dumps(m).encode()))
        await asyncio.sleep(0.002)
    await asyncio.sleep(1.5)
    say = {d: merkez.db.sorgu("SELECT COUNT(*) c FROM olcum WHERE dugum=?", (d,))[0]["c"] for d in ("T1", "T2")}

    # T5: alarm olayi -> yayin
    q: asyncio.Queue = asyncio.Queue()
    merkez.loop = asyncio.get_running_loop()
    merkez.dinleyiciler.add(q)
    alarm = []
    for i in range(50):
        g = {"v": 1, "id": "T1", "boot": 1, "ms": 1000 + i, "ts": utc_ms(), "tur": "alarm",
             "kaynak": "N2", "duzey": "ORTA", "neden": "komsu onayladi", "olcut": 2}
        t0 = time.perf_counter()
        await istemci.request(aiocoap.Message(code=aiocoap.POST, mtype=aiocoap.CON,
                                              uri=f"coap://127.0.0.1:{PORT}/olay",
                                              payload=json.dumps(g).encode())).response
        while True:
            y = await asyncio.wait_for(q.get(), 2)
            if y.get("tip") == "olay" and y.get("tur") == "alarm":
                break
        alarm.append((time.perf_counter() - t0) * 1000)

    await istemci.shutdown()
    await sunucu.shutdown()
    return {"CON": {"gonderilen": 500, "kaydedilen": say["T1"], **ozet(rtt)},
            "NON": {"gonderilen": 500, "kaydedilen": say["T2"]},
            "alarm_yayin": ozet(alarm)}


def kalite_testi():
    k = KaliteDenetci()
    t = 1_797_000_000_000
    adimlar = [
        ("Saat ayarlanmadan gelen ilk olcum", olcum("K", 0, 10_000, 0), t + 10, {"SAATSIZ"}),
        ("Saat ayarli normal olcum", olcum("K", 1, 20_000, t + 20_000), t + 20_040, set()),
        ("Ayni sira numarasi tekrar", olcum("K", 1, 20_000, t + 20_000), t + 20_050, {"TEKRAR"}),
        ("Iki mesaj atlanmis", olcum("K", 4, 50_000, t + 50_000), t + 50_040, {"ARALIK"}),
        ("40 s gec ulasan olcum", olcum("K", 5, 60_000, t + 60_000), t + 100_000, {"GEC"}),
        ("DHT22 okunamadi (T bos)", olcum("K", 6, 70_000, t + 70_000, T=None, H=None), t + 70_040, {"EKSIK"}),
        ("Aralik disi sicaklik (120 C)", olcum("K", 7, 80_000, t + 80_000, T=120.0), t + 80_040, {"ARALIK_DISI"}),
        ("10 s sonra 120 C -> 24 C (sicrama)", olcum("K", 8, 90_000, t + 90_000, T=24.0), t + 90_040, {"SICRAMA"}),
        ("Gaz girisi 0 mV (1. olcum)", olcum("K", 9, 100_000, t + 100_000, T=24.2, gaz=0), t + 100_040, set()),
        ("Gaz girisi 60 s boyunca 0 mV", olcum("K", 10, 160_000, t + 160_000, T=24.4, gaz=0), t + 160_040, {"KABLO_SUPHESI"}),
        ("Kart yeniden basladi", olcum("K", 0, 5_000, t + 200_000, boot=2), t + 200_040, set()),
    ]
    sonuc = []
    for ad, m, alis, bekle in adimlar:
        r = k.olcum(m, alis)
        bay = set(r["bayraklar"]) - {"ISINMA"}
        olay = [o[0] for o in r["olaylar"]]
        if ad == "Kart yeniden basladi":
            dogru = olay == ["YENIDEN_BASLADI"]
            bay = set(olay)
            bekle = {"YENIDEN_BASLADI"}
        else:
            dogru = bay == bekle
        sonuc.append({"adim": ad, "beklenen": sorted(bekle), "uretilen": sorted(bay), "dogru": dogru})
    return sonuc


async def ws_testi(sure_s=120):
    import websockets
    g = []
    async with websockets.connect("ws://127.0.0.1:8000/ws") as s:
        bitis = time.time() + sure_s
        while time.time() < bitis:
            y = json.loads(await asyncio.wait_for(s.recv(), 30))
            if y.get("tip") == "olcum":
                g.append(utc_ms() - y["alis"])
    return ozet(g)


async def ana():
    a = argparse.ArgumentParser()
    a.add_argument("--ws", action="store_true")
    a = a.parse_args()
    if a.ws:
        sonuc = {"T6_panel_ws": await ws_testi()}
    else:
        with tempfile.TemporaryDirectory() as d:
            merkez = Merkez(d)
            sonuc = {"T3_T5_coap": await coap_testi(merkez), "T4_kalite": kalite_testi()}
            merkez.db.db.close() if hasattr(merkez.db, "db") else None
    print(json.dumps(sonuc, ensure_ascii=False, indent=1))
    ad = "olcum_sonuclari_ws.json" if a.ws else "olcum_sonuclari.json"
    with open(ad, "w", encoding="utf8") as f:
        json.dump(sonuc, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(ana())
