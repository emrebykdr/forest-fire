"""
Internetteki sunucu icin: anahtarla veri kabulu ve panel girisi (panel_sunucu.py --alici ile acilir).

Ortam degiskenleri (ucu de zorunlu):
  AKTARIM_ANAHTARI   aktarici.py ile ayni gizli anahtar, en az 24 karakter
  PANEL_KULLANICI    panel kullanici adi
  PANEL_SIFRE        panel sifresi, en az 8 karakter
Istege bagli:
  DUGUM_ANAHTARI     kok dugumun (N1) bilgisayarsiz veri gonderme anahtari, en az 24 karakter
Sifre acik gitmesin diye onunde HTTPS (nginx/caddy) olmali.
"""
import base64
import hashlib
import hmac
import json
import os
import sys
import threading
import time
from http.cookies import CookieError, SimpleCookie

from fastapi import Header, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel

from alici import utc_ms

CEREZ = "orman_giris"
SESSIZ_SN = 30
EN_COK_SATIR = 500
DUGUM_EN_COK_BAYT = 32_000        # kutu tek pakette en cok 20 satir yollar
DUGUM_KAYNAK = "N1 internet"
ACIK_YOLLAR = ("/api/al", "/api/dugum", "/api/kamera")   # panel sifresi yerine anahtar isteyen yollar


def ayar_oku() -> dict:
    a = {k: os.environ.get(k, "") for k in ("AKTARIM_ANAHTARI", "PANEL_KULLANICI", "PANEL_SIFRE")}
    if len(a["AKTARIM_ANAHTARI"]) < 24 or not a["PANEL_KULLANICI"] or len(a["PANEL_SIFRE"]) < 8:
        sys.exit("--alici icin AKTARIM_ANAHTARI (en az 24), PANEL_KULLANICI ve PANEL_SIFRE (en az 8 karakter) gerekli")
    a["DUGUM_ANAHTARI"] = os.environ.get("DUGUM_ANAHTARI", "")
    if a["DUGUM_ANAHTARI"] and len(a["DUGUM_ANAHTARI"]) < 24:
        sys.exit("DUGUM_ANAHTARI en az 24 karakter olmali")
    return a


def esit(a: str, b: str) -> bool:
    return hmac.compare_digest(a.encode(), b.encode())


class GirisKatmani:
    """HTTP ve WebSocket icin kullanici adi/sifre. ACIK_YOLLAR haric: orada anahtar aranir."""

    def __init__(self, app, ayar: dict):
        self.app = app
        self.beklenen = f"{ayar['PANEL_KULLANICI']}:{ayar['PANEL_SIFRE']}"
        # tarayicilarin hepsi WebSocket'te sifreyi yollamadigi icin giristen sonra cerez de kabul edilir
        self.cerez = hmac.new(ayar["AKTARIM_ANAHTARI"].encode(), self.beklenen.encode(), hashlib.sha256).hexdigest()

    def girisli(self, scope) -> bool:
        b = {k.decode("latin1").lower(): v.decode("latin1") for k, v in scope["headers"]}
        yetki = b.get("authorization", "")
        if yetki.lower().startswith("basic "):
            try:
                if esit(base64.b64decode(yetki[6:]).decode("utf8"), self.beklenen):
                    return True
            except ValueError:
                pass
        try:
            c = SimpleCookie(b.get("cookie", "")).get(CEREZ)
        except CookieError:
            return False
        return bool(c) and esit(c.value, self.cerez)

    async def __call__(self, scope, receive, send):
        if scope["type"] not in ("http", "websocket") or scope["path"] in ACIK_YOLLAR:
            return await self.app(scope, receive, send)
        if not self.girisli(scope):
            if scope["type"] == "websocket":
                await receive()
                return await send({"type": "websocket.close", "code": 1008})
            await send({"type": "http.response.start", "status": 401, "headers": [
                (b"www-authenticate", b'Basic realm="Orman yangini paneli", charset="UTF-8"'),
                (b"content-type", b"text/plain; charset=utf-8")]})
            return await send({"type": "http.response.body", "body": "Giriş gerekli".encode()})
        if scope["type"] == "websocket":
            return await self.app(scope, receive, send)

        async def cerezli(m):
            if m["type"] == "http.response.start":
                m = {**m, "headers": [*m["headers"], (b"set-cookie", (
                    f"{CEREZ}={self.cerez}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Strict").encode())]}
            await send(m)
        await self.app(scope, receive, cerezli)


class Paket(BaseModel):
    dosya: str
    bas: int               # paketteki ilk satirin sirasi (0'dan baslar)
    satirlar: list[str]


class Alici:
    """aktarici.py'nin yolladigi ham satirlari sirayla isler. Nerede kalindigi diskte tutulur."""

    def __init__(self, merkez, anahtar: str, klasor: str, dugum_anahtari: str = ""):
        self.m, self.anahtar, self.dugum_anahtari = merkez, anahtar, dugum_anahtari
        self.yol = os.path.join(klasor, "aktarim.json")
        self.kilit = threading.Lock()
        self.son = 0.0
        self.acik = False
        self.dugum_son, self.dugum_acik, self.son_paket = 0.0, False, ""
        self.yer = {"dosya": "", "satir": 0}
        if os.path.exists(self.yol):
            with open(self.yol, encoding="utf8") as f:
                self.yer = json.load(f)

    def _kaydet(self):
        with open(self.yol + ".yeni", "w", encoding="utf8") as f:
            json.dump(self.yer, f)
        os.replace(self.yol + ".yeni", self.yol)

    def _denetle(self, yetki: str):
        if not esit(yetki, "Bearer " + self.anahtar):
            raise HTTPException(401, "anahtar yanlis")
        self.son = time.monotonic()
        if not self.acik:
            self.acik = True
            self.m.kaynak_durum("aktarici", "BAGLI")

    def durum_denetle(self):
        if self.acik and time.monotonic() - self.son > SESSIZ_SN:
            self.acik = False
            self.m.kaynak_durum("aktarici", "YOK", "sahadaki bilgisayardan haber yok")
        if self.dugum_acik and time.monotonic() - self.dugum_son > SESSIZ_SN:
            self.dugum_acik = False
            self.m.kaynak_durum(DUGUM_KAYNAK, "YOK", "kok dugumden haber yok")

    def _dugum_isle(self, govde: str, paket: str):
        with self.kilit:
            self.dugum_son = time.monotonic()
            if not self.dugum_acik:
                self.dugum_acik = True
                self.m.kaynak_durum(DUGUM_KAYNAK, "BAGLI")
            if paket != self.son_paket:             # cevabi kaybolan paket yeniden gelir, ikinci kez yazilmaz
                for satir in govde.splitlines():
                    try:
                        self.m.satir_isle(satir.strip(), DUGUM_KAYNAK)
                    except (ValueError, KeyError, TypeError, AttributeError) as e:
                        print("atlanan satir", paket, repr(e), file=sys.stderr)
                self.son_paket = paket

    def ekle(self, app):
        @app.get("/api/al")
        def nerede(authorization: str = Header("")):
            self._denetle(authorization)
            return self.yer

        @app.post("/api/al")
        def al(p: Paket, authorization: str = Header("")):
            self._denetle(authorization)
            if len(p.satirlar) > EN_COK_SATIR:
                raise HTTPException(413, "paket buyuk")
            with self.kilit:
                beklenen = self.yer["satir"] if p.dosya == self.yer["dosya"] else 0
                if p.dosya < self.yer["dosya"] or p.bas != beklenen:
                    raise HTTPException(409, "sira uyusmuyor")      # aktarici GET ile yeniden sorar
                for i, ham in enumerate(p.satirlar):
                    try:
                        k = json.loads(ham)
                        self.m.isle(k["tur"], k["satir"], k.get("kaynak", "eski kayit"), int(k["alis"]))
                    except (ValueError, KeyError, TypeError) as e:
                        print("atlanan satir", p.dosya, p.bas + i, repr(e), file=sys.stderr)
                    self.yer = {"dosya": p.dosya, "satir": p.bas + i + 1}
                self._kaydet()
                return self.yer

        if not self.dugum_anahtari:
            return

        @app.post("/api/dugum")
        async def dugum(istek: Request, authorization: str = Header(""), x_paket: str = Header("", max_length=40)):
            """Kok dugumden dogrudan: seri porttaki gibi 'VERI {json}' / 'OLAY {json}' satirlari. Cevaptaki saat dugumu ayarlar."""
            if not esit(authorization, "Bearer " + self.dugum_anahtari):
                raise HTTPException(401, "anahtar yanlis")
            if not x_paket:
                raise HTTPException(400, "X-Paket yok")
            govde = b""
            async for parca in istek.stream():
                govde += parca
                if len(govde) > DUGUM_EN_COK_BAYT:
                    raise HTTPException(413, "paket buyuk")
            await run_in_threadpool(self._dugum_isle, govde.decode("utf8", "replace"), x_paket)
            return {"utc": utc_ms()}
