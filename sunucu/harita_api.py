"""
Harita sayfasinin kalici kayitlari: dugumlerin kayitli koordinatlari ve olaylarin mudahale asamasi.
Koordinat uydurulmaz: elle ya da telefonun GPS'iyle girilene kadar dugumun konumu yoktur.
Dosya: <veri klasoru>/harita.json
"""
import json
import os
import threading
from typing import Literal

from fastapi import HTTPException
from pydantic import BaseModel, Field

from alici import utc_ms

ASAMALAR = ["yeni", "inceleniyor", "dogrulandi", "yonlendirildi", "mudahale", "kontrol", "kapatildi", "yanlis_alarm"]


class Konum(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    kaynak: Literal["elle", "gps"] = "elle"
    dogruluk_m: float | None = Field(default=None, ge=0)


class Asama(BaseModel):
    asama: Literal["yeni", "inceleniyor", "dogrulandi", "yonlendirildi", "mudahale", "kontrol", "kapatildi", "yanlis_alarm"]


class HaritaKayit:
    def __init__(self, merkez, klasor: str):
        self.m = merkez
        self.yol = os.path.join(klasor, "harita.json")
        self.kilit = threading.Lock()
        self.veri = {"konumlar": {}, "asamalar": {}}
        if os.path.exists(self.yol):
            with open(self.yol, encoding="utf8") as f:
                self.veri.update(json.load(f))

    def _kaydet(self):
        with open(self.yol + ".yeni", "w", encoding="utf8") as f:
            json.dump(self.veri, f, ensure_ascii=False, indent=1)
        os.replace(self.yol + ".yeni", self.yol)
        self.m.yayinla({"tip": "harita"})      # acik sayfalar kaydi yeniden okur

    def ekle(self, app):
        @app.get("/api/harita")
        def oku():
            with self.kilit:
                return self.veri

        @app.put("/api/harita/konum/{dugum}")
        def konum_yaz(dugum: str, k: Konum):
            if not self.m.db.sorgu("SELECT 1 FROM olcum WHERE dugum=? LIMIT 1", (dugum,)):
                raise HTTPException(404, "bu dugumden hic olcum gelmemis")
            with self.kilit:
                self.veri["konumlar"][dugum] = {**k.model_dump(), "zaman": utc_ms()}
                self._kaydet()
                return self.veri

        @app.delete("/api/harita/konum/{dugum}")
        def konum_sil(dugum: str):
            with self.kilit:
                self.veri["konumlar"].pop(dugum, None)
                self._kaydet()
                return self.veri

        @app.put("/api/harita/olay/{olay_id}")
        def asama_yaz(olay_id: int, a: Asama):
            if not self.m.db.sorgu("SELECT 1 FROM olay WHERE id=? AND tur='alarm'", (olay_id,)):
                raise HTTPException(404, "alarm kaydi yok")
            with self.kilit:
                self.veri["asamalar"].setdefault(str(olay_id), []).append({"asama": a.asama, "zaman": utc_ms()})
                self._kaydet()
                return self.veri
