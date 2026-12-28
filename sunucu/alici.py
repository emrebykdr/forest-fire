"""
Dugumlerden gelen mesajlari alir: USB seri port ve/veya CoAP (kok dugum POST /sens, /olay).
Her mesaj once ham dosyaya, sonra kalite bayraklariyla veritabanina yazilir ve panele yayinlanir.
Saat: seri porta "Z<utc ms>", CoAP ile kok dugume PUT /zaman {"utc":...} (dakikada bir).
"""
import asyncio
import json
import threading
import time

from kalite import ISLEME_SURUMU, KaliteDenetci
from veritabani import HamYazici, Veritabani

SAAT_ARALIK = 60          # sn
KAYIP_MS = 15_000         # dugumler 2 sn'de bir gonderir; bu kadar sessiz kalan dugum KAYIP sayilir


def utc_ms() -> int:
    return int(time.time() * 1000)


class Merkez:
    def __init__(self, veri_klasor: str):
        self.ham = HamYazici(veri_klasor + "/ham")
        self.db = Veritabani(veri_klasor + "/veri.sqlite")
        self.kalite = KaliteDenetci()
        self.dinleyiciler: set[asyncio.Queue] = set()
        self.loop: asyncio.AbstractEventLoop | None = None
        self.kaynaklar: dict[str, dict] = {}   # ad -> {"durum": ..., "ayrinti": ...}
        self.son_hata = None

    # --- yayin ---
    def yayinla(self, mesaj: dict):
        if not self.loop:
            return
        for q in list(self.dinleyiciler):
            self.loop.call_soon_threadsafe(q.put_nowait, mesaj)

    def kaynak_durum(self, ad, durum, ayrinti=""):
        self.kaynaklar[ad] = {"durum": durum, "ayrinti": ayrinti, "zaman": utc_ms()}
        self.yayinla({"tip": "kaynak", "ad": ad, **self.kaynaklar[ad]})

    # --- isleme ---
    def isle(self, tur: str, govde: str, kaynak: str, alis: int | None = None):
        alis = alis or utc_ms()
        ham = self.ham.yaz(alis, tur, govde, kaynak)
        try:
            m = json.loads(govde)
        except json.JSONDecodeError:
            self.db.olay_ekle(None, None, None, None, alis, "BOZUK_MESAJ", {"govde": govde[:300]}, kaynak, ham)
            return None
        if tur == "olay":
            oid = self.db.olay_ekle(m.get("id"), m.get("boot"), m.get("ms"), m.get("ts") or 0, alis,
                                    m.get("tur", "?"), {k: v for k, v in m.items()
                                                        if k not in ("v", "id", "boot", "ms", "ts", "tur")}, kaynak, ham)
            self.yayinla({"tip": "olay", "id": oid, "dugum": m.get("id"), "tur": m.get("tur"), "alis": alis,
                          "ayrinti": m})
            return m
        if not all(k in m for k in ("id", "boot", "seq", "ms")):
            self.db.olay_ekle(m.get("id"), None, None, None, alis, "BOZUK_MESAJ", {"eksik": "id/boot/seq/ms"}, kaynak, ham)
            return None
        k = self.kalite.olcum(m, alis)
        if k["geri_doldur"]:
            self.db.geri_doldur(*k["geri_doldur"])
        kal = ",".join(k["bayraklar"]) or "IYI"
        oid = self.db.olcum_ekle(m, alis, k["ts_duz"], kal, kaynak, ham, ISLEME_SURUMU)
        for ad, ayr in k["olaylar"]:
            self.db.olay_ekle(m["id"], m["boot"], m["ms"], m.get("ts") or 0, alis, ad, ayr, "sunucu", None)
            self.yayinla({"tip": "olay", "dugum": m["id"], "tur": ad, "alis": alis, "ayrinti": ayr})
        self.yayinla({"tip": "olcum", "id": oid, "dugum": m["id"], "alis": alis, "ts_duz": k["ts_duz"],
                      "kalite": kal, **{a: m.get(a) for a in ("boot", "seq", "T", "H", "alev_mv", "gaz_mv",
                                                               "isinma", "rssi", "gazY", "alevY", "olcut", "duzey")}})
        return m

    def satir_isle(self, satir: str, kaynak: str):
        if satir.startswith("VERI "):
            return self.isle("veri", satir[5:], kaynak)
        if satir.startswith("OLAY "):
            return self.isle("olay", satir[5:], kaynak)
        return None


class SeriKaynak(threading.Thread):
    def __init__(self, merkez: Merkez, port: str):
        super().__init__(daemon=True)
        self.m, self.port = merkez, port
        self.ad = "seri:" + port

    def run(self):
        import serial
        while True:
            try:
                s = serial.Serial()
                s.port, s.baudrate, s.timeout = self.port, 115200, 0.5
                s.dtr = False      # port acilirken kart yeniden baslamasin
                s.rts = False
                s.open()
                self.m.kaynak_durum(self.ad, "BAGLI")
                son_saat = 0.0
                while True:
                    if time.time() - son_saat > SAAT_ARALIK:
                        s.write(f"Z{utc_ms()}\n".encode())
                        son_saat = time.time()
                    b = s.readline()
                    if not b:
                        continue
                    satir = b.decode("utf8", "replace").strip()
                    m = self.m.satir_isle(satir, self.ad)
                    # yeni acilan ya da saati olmayan karta hemen saat gonder
                    if m and (m.get("tur") == "acilis" or m.get("ts") == 0) and time.time() - son_saat > 5:
                        s.write(f"Z{utc_ms()}\n".encode())
                        son_saat = time.time()
            except Exception as e:      # port yok / kablo cikti: bekle, yeniden dene
                self.m.kaynak_durum(self.ad, "YOK", str(e)[:120])
                time.sleep(3)


async def coap_baslat(merkez: Merkez, kok_ip: str, port: int = 5683):
    """CoAP sunucusu (POST /sens, /olay) + kok dugume dakikada bir PUT /zaman."""
    import aiocoap
    import aiocoap.resource as resource

    ad = f"coap:{port}"

    class Kaynak(resource.Resource):
        def __init__(self, tur):
            super().__init__()
            self.tur = tur

        async def render_post(self, istek):
            merkez.isle(self.tur, istek.payload.decode("utf8", "replace"), f"coap:{istek.remote.hostinfo}")
            return aiocoap.Message(code=aiocoap.CHANGED)

    kok = resource.Site()
    kok.add_resource(["sens"], Kaynak("veri"))
    kok.add_resource(["olay"], Kaynak("olay"))
    try:
        ctx = await aiocoap.Context.create_server_context(kok, bind=("0.0.0.0", port))
    except OSError as e:
        merkez.kaynak_durum(ad, "YOK", f"port {port} acilamadi: {e}")
        return
    merkez.kaynak_durum(ad, "DINLIYOR", f"kok dugum {kok_ip}")

    while True:
        try:
            istek = aiocoap.Message(code=aiocoap.PUT, mtype=aiocoap.NON, uri=f"coap://{kok_ip}/zaman",
                                    payload=json.dumps({"utc": utc_ms()}).encode())
            ctx.request(istek)      # NON: cevap beklenmez
        except Exception as e:
            merkez.kaynak_durum(ad, "HATA", str(e)[:120])
        await asyncio.sleep(SAAT_ARALIK)
