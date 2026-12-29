"""
Kamera goruntusu, model skorlari ve SANAL itfaiye bildirimi.

Kamera (yazilim/kamera_yapay_zeka) Wi-Fi ile ya da kamera_koprusu.py USB uzerinden POST /api/kamera ile yollar.
Asamalar: 1) bir dugum algilar, panel uyarir. 2) ikinci dugum de algilar, panel kamera goruntusunu acar.
3) kamera da yangin tespit ederse bildirim kaydi acilir. Kamera ya da tek dugum tek basina bildirim acmaz.
Bildirim hicbir kuruma gonderilmez, yalnizca panelin Itfaiye sayfasinda gosterilir.
"""
import base64
import binascii
import json
import os
import threading
import time

from fastapi import Header, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import Response
from pydantic import BaseModel, Field, ValidationError

from alici import utc_ms
from uzak import esit

EN_COK_BAYT = 300_000
SESSIZ_SN = 30
ALGILAMA_MS = 120_000     # dugumun algilamasi bu kadar sure gecerli sayilir
EN_AZ_DUGUM = 2           # bildirim icin algilamasi gereken dugum sayisi
GORUNTU_MS = 60_000       # kameranin dogrulamasi bu kadar sure gecerli sayilir
TEKRAR_MS = 600_000       # ayni olay icin ikinci bildirim acilmaz
KAYNAK = "kamera"
IZLENIYOR_SN = 10          # son bu surede panelden goruntu istendiyse kamera hizli gonderir
HIZLI_MS, YAVAS_MS = 200, 3000
KIME = ["Bitlis Belediyesi İtfaiyesi"]

SEMA = """
CREATE TABLE IF NOT EXISTS bildirim (
  id INTEGER PRIMARY KEY, zaman INTEGER NOT NULL, deneme INTEGER NOT NULL,
  dugum TEXT, sensor TEXT NOT NULL, kamera TEXT NOT NULL, konum TEXT, kime TEXT NOT NULL,
  foto INTEGER NOT NULL, teslim INTEGER
)"""


def algilayanlar(db, simdi: int) -> list[dict]:
    """Son ALGILAMA_MS icinde yangin suphesi (DUSUK ve ustu duzey) ya da alarm bildiren dugumler, ilk algilayan basta."""
    alt, d = simdi - ALGILAMA_MS, {}
    for r in db.sorgu("""SELECT dugum, MIN(alis) ilk, MAX(alis) zaman, MAX(CASE duzey WHEN 'YUKSEK' THEN 3 WHEN 'ORTA' THEN 2 ELSE 1 END) en
                         FROM olcum WHERE alis > ? AND alis <= ? AND duzey IN ('DUSUK','ORTA','YUKSEK') GROUP BY dugum""", (alt, simdi)):
        d[r["dugum"]] = {"dugum": r["dugum"], "ilk": r["ilk"], "zaman": r["zaman"], "neden": "", "deneme": False,
                         "duzey": ("DUSUK", "ORTA", "YUKSEK")[r["en"] - 1]}
    for r in db.sorgu("SELECT dugum, alis, ayrinti FROM olay WHERE tur='alarm' AND alis > ? AND alis <= ? ORDER BY alis", (alt, simdi)):
        a = json.loads(r["ayrinti"] or "{}")
        al = a.get("alarm") if isinstance(a.get("alarm"), dict) else a
        kaynak = str(a.get("kaynak") or "")
        ad = al.get("id") or (kaynak if kaynak.startswith("N") else r["dugum"])     # panel_sunucu.son_alarm ile ayni
        if not ad:
            continue
        neden = str(al.get("neden") or "")
        x = d.setdefault(ad, {"dugum": ad, "ilk": r["alis"], "zaman": 0, "neden": "", "deneme": True, "duzey": al.get("duzey")})
        x["ilk"], x["zaman"] = min(x["ilk"], r["alis"]), max(x["zaman"], r["alis"])
        if neden != "deneme":
            x["deneme"], x["neden"] = False, neden
        elif x["deneme"]:
            x["neden"] = neden
    return sorted(d.values(), key=lambda x: (x["ilk"], x["dugum"]))


class Kare(BaseModel):
    durum: int                                  # kameranin hata kodu, 0 = calisiyor
    ates: int = Field(ge=0, le=100)             # yuzde
    duman: int = Field(ge=0, le=100)
    skor: int = Field(ge=0, le=100)
    dogrulandi: bool                            # karari kameradaki yazilim verir
    foto: str | None = Field(default=None, max_length=EN_COK_BAYT)   # base64 JPEG


class KameraKayit:
    def __init__(self, merkez, klasor: str, harita, anahtarlar=()):
        self.m, self.harita = merkez, harita
        self.anahtarlar = [a for a in anahtarlar if a]     # bilgisayardaki kopru ya da kameranin kendisi
        self.klasor = os.path.join(klasor, "kamera")
        os.makedirs(self.klasor, exist_ok=True)
        self.kilit = threading.Lock()
        self.son: dict | None = None
        self.foto, self.foto_zaman = b"", 0
        self.dogru: dict | None = None          # kameranin son dogrulamasi
        self.dogru_foto = b""
        self.canli, self.acik = 0.0, False
        self.izlenme = float("-inf")
        with merkez.db.kilit:
            merkez.db.db.execute(SEMA)
            merkez.db.db.commit()

    def durum_denetle(self):
        if self.acik and time.monotonic() - self.canli > SESSIZ_SN:
            self.acik = False
            self.m.kaynak_durum(KAYNAK, "YOK", "kameradan haber yok")

    def _bildir(self, simdi: int):
        if not self.dogru or simdi - self.dogru["zaman"] > GORUNTU_MS:
            return
        d = algilayanlar(self.m.db, simdi)
        if len(d) < EN_AZ_DUGUM:
            return
        # deneme alarmi, arkasindan gelen gercek alarmin bildirimini engellemesin
        deneme = int(sum(not x["deneme"] for x in d) < EN_AZ_DUGUM)
        if self.m.db.sorgu("SELECT 1 FROM bildirim WHERE zaman > ? AND deneme <= ? LIMIT 1", (simdi - TEKRAR_MS, deneme)):
            return
        for x in d:
            o = self.m.db.sorgu("SELECT T, H, gaz_mv, alev_mv FROM olcum WHERE dugum=? ORDER BY id DESC LIMIT 1", (x["dugum"],))
            x.update(o[0] if o else {})
        with self.harita.kilit:
            konum = next((k for x in d if (k := self.harita.veri["konumlar"].get(x["dugum"]))), None)
        dugum = d[0]["dugum"]       # ilk algilayan
        with self.m.db.kilit:
            bid = self.m.db.db.execute(
                "INSERT INTO bildirim (zaman,deneme,dugum,sensor,kamera,konum,kime,foto) VALUES (?,?,?,?,?,?,?,?)",
                (simdi, deneme, dugum, json.dumps({"dugumler": d}, ensure_ascii=False), json.dumps(self.dogru),
                 json.dumps(konum) if konum else None, json.dumps(KIME, ensure_ascii=False), int(bool(self.dogru_foto)))).lastrowid
            self.m.db.db.commit()
        if self.dogru_foto:
            with open(os.path.join(self.klasor, f"{bid}.jpg"), "wb") as f:
                f.write(self.dogru_foto)
        ayr = {"bildirim": bid, "sensor": ", ".join(x["dugum"] for x in d), "deneme": bool(deneme)}
        oid = self.m.db.olay_ekle(dugum, None, None, None, simdi, "itfaiye_sanal", ayr, "sunucu", None)
        self.m.yayinla({"tip": "olay", "id": oid, "dugum": dugum, "tur": "itfaiye_sanal", "alis": simdi, "ayrinti": ayr})
        self.m.yayinla({"tip": "bildirim"})

    def _isle(self, k: Kare, foto: bytes = b""):
        if k.foto:
            try:
                foto = base64.b64decode(k.foto, validate=True)
            except (binascii.Error, ValueError):
                raise HTTPException(400, "foto okunamadi")
        if foto:
            if not (foto.startswith(b"\xff\xd8") and foto.endswith(b"\xff\xd9")):
                raise HTTPException(400, "foto JPEG degil")
        with self.kilit:
            simdi = utc_ms()
            self.canli = time.monotonic()
            if not self.acik:
                self.acik = True
                self.m.kaynak_durum(KAYNAK, "BAGLI")
            if foto:
                self.foto, self.foto_zaman = foto, simdi
            self.son = {**k.model_dump(exclude={"foto"}), "zaman": simdi, "foto_zaman": self.foto_zaman}
            if k.dogrulandi and k.durum == 0:
                self.dogru, self.dogru_foto = self.son, self.foto
            self.m.yayinla({"tip": "kamera", **self.son})
            self._bildir(simdi)

    def ekle(self, app):
        @app.get("/api/kamera/durum")
        def kamera_durum():
            return {"simdi": utc_ms(), "son": self.son}

        @app.get("/api/kamera/foto")
        def kamera_foto():
            self.izlenme = time.monotonic()
            if not self.foto:
                raise HTTPException(404, "goruntu yok")
            return Response(self.foto, media_type="image/jpeg", headers={"Cache-Control": "no-store"})

        @app.get("/api/bildirimler")
        def bildirimler():
            out = self.m.db.sorgu("SELECT * FROM bildirim ORDER BY id DESC LIMIT 100")
            for r in out:
                for a in ("sensor", "kamera", "konum", "kime"):
                    r[a] = json.loads(r[a]) if r[a] else None
                if "dugumler" not in r["sensor"]:       # 29.12.2026 oncesi kayit: tek dugum ya da yalniz kamera
                    r["sensor"] = {"dugumler": [r["sensor"]] if r["sensor"].get("dugum") else []}
            return out

        @app.get("/api/bildirim/{bid}/foto")
        def bildirim_foto(bid: int):
            yol = os.path.join(self.klasor, f"{bid}.jpg")
            if not os.path.isfile(yol):
                raise HTTPException(404, "goruntu yok")
            with open(yol, "rb") as f:
                return Response(f.read(), media_type="image/jpeg", headers={"Cache-Control": "private, max-age=86400"})

        @app.put("/api/bildirim/{bid}/teslim")
        def teslim(bid: int):
            with self.m.db.kilit:
                c = self.m.db.db.execute("UPDATE bildirim SET teslim=COALESCE(teslim, ?) WHERE id=?", (utc_ms(), bid))
                self.m.db.db.commit()
            if not c.rowcount:
                raise HTTPException(404, "bildirim yok")
            self.m.yayinla({"tip": "bildirim"})
            return {"tamam": True}

        if not self.anahtarlar:
            return

        @app.post("/api/kamera")
        async def kamera_al(istek: Request, authorization: str = Header(""), x_kamera: str = Header("", max_length=300)):
            """Govde ya fotografi da iceren JSON (USB koprusu) ya da ham JPEG; ham JPEG'de skorlar X-Kamera basligindadir."""
            if not any([esit(authorization, "Bearer " + a) for a in self.anahtarlar]):
                raise HTTPException(401, "anahtar yanlis")
            govde = b""
            async for parca in istek.stream():
                govde += parca
                if len(govde) > EN_COK_BAYT:
                    raise HTTPException(413, "paket buyuk")
            try:
                k = Kare.model_validate_json(x_kamera or govde)
            except ValidationError:
                raise HTTPException(422, "paket okunamadi")
            await run_in_threadpool(self._isle, k, govde if x_kamera else b"")
            return {"tamam": True, "aralik": HIZLI_MS if time.monotonic() - self.izlenme < IZLENIYOR_SN else YAVAS_MS}
