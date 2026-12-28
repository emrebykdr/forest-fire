"""
Kart bagli degilken paneli denemek icin yapay veri. Gercek veriyle karismaz: ayri klasore yazilir (veri_demo/).
Iki dugum (N1 MQ-2, N2 Deneyap), son 3 saatin gecmisi + canli akis.
Gecmiste: bir yeniden baslama, birkac kayip mesaj, N2'de bir duman olayi (DUSUK -> ORTA -> alarm).
Canlida: her 20 dakikanin 12-15. dakikalarinda N2'de duman olayi tekrarlanir.
"""
import json
import math
import random
import threading
import time

from alici import Merkez, utc_ms

RAPOR_MS = 10_000         # yapay veri araligi (gercek dugumler 2 sn)
ARALIK = RAPOR_MS / 1000


class Dugum:
    def __init__(self, no, modul, t0):
        self.id, self.modul = f"N{no}", modul
        self.boot, self.seq, self.acilis = 3 + no, 0, t0
        self.gaz_taban = 640 if no == 1 else 410
        self.alev_taban = 2870 if no == 1 else 2710
        self.duzey = "NORMAL"
        self.T0 = 23.6 + no * 0.4

    def yeniden_baslat(self, t):
        self.boot += 1
        self.seq, self.acilis, self.duzey = 0, t, "NORMAL"

    def olcum(self, t, duman: float, rnd: random.Random):
        ms = t - self.acilis
        gun = math.sin(t / 3_600_000 * 2 * math.pi / 24)
        T = self.T0 + 0.8 * gun + rnd.gauss(0, 0.05) + 3.5 * duman
        H = 41 - 2.5 * gun + rnd.gauss(0, 0.15) - 9 * duman
        gaz = int(self.gaz_taban * (1 + 1.6 * duman) + rnd.gauss(0, 6))
        alev = int(self.alev_taban * (1 - 0.05 * duman) + rnd.gauss(0, 8))
        isinma = 1 if ms < 180_000 else 0
        gazY = max(0, int((gaz - self.gaz_taban) * 100 / self.gaz_taban))
        alevY = max(0, int((self.alev_taban - alev) * 100 / self.alev_taban))
        olcut = int(gazY >= 30) + int(duman > 0.5)
        m = {"v": 1, "id": self.id, "boot": self.boot, "seq": self.seq, "ms": ms,
             "ts": t if ms > 4000 else 0, "T": round(T, 1), "H": round(H, 1),
             "alev_mv": alev, "gaz_mv": gaz, "gaz_modul": self.modul, "isinma": isinma,
             "rssi": -52 - int(rnd.random() * 9) if self.id == "N2" else 0,
             "gazY": gazY, "alevY": alevY, "olcut": olcut, "duzey": self.duzey}
        self.seq += 1
        return m


def duman_egrisi(dk_icinde: float) -> float:
    """Dakika cinsinden olay icindeki konum (0-3) -> 0..1 yogunluk."""
    if dk_icinde < 0 or dk_icinde > 3:
        return 0.0
    return math.sin(dk_icinde / 3 * math.pi) ** 2


class DemoKaynak(threading.Thread):
    def __init__(self, merkez: Merkez, gecmis_saat: float = 3):
        super().__init__(daemon=True)
        self.m = merkez
        self.rnd = random.Random(7)
        simdi = utc_ms()
        self.bas = simdi - int(gecmis_saat * 3_600_000)
        self.dugumler = [Dugum(1, "mq2", self.bas - 600_000), Dugum(2, "deneyap_a0", self.bas - 900_000)]
        self.olay_dk = (simdi - self.bas) / 60_000 - 40   # gecmisteki duman olayi: 40 dk once

    def olay(self, d: Dugum, t, tur, **ek):
        g = {"v": 1, "id": d.id, "boot": d.boot, "ms": t - d.acilis, "ts": t, "tur": tur, **ek}
        self.m.isle("olay", json.dumps(g), "demo", alis=t + 40)

    def adim(self, t, canli: bool):
        dk = (t - self.bas) / 60_000
        if canli:
            dongu = (t / 60_000) % 20
            n2_duman = duman_egrisi(dongu - 12)
        else:
            n2_duman = duman_egrisi(dk - self.olay_dk)
        for d in self.dugumler:
            duman = n2_duman if d.id == "N2" else n2_duman * 0.15
            yeni = "ORTA" if duman > 0.65 else "DUSUK" if duman > 0.3 else "NORMAL"
            if yeni != d.duzey:
                eski, d.duzey = d.duzey, yeni
                self.olay(d, t, "duzey", duzey=yeni, neden="gaz artışı + sıcaklık" if yeni != "NORMAL" else "ölçütler normale döndü")
                if yeni == "ORTA" and eski != "ORTA":
                    self.olay(self.dugumler[0], t + 300, "alarm", kaynak="komsu",
                              alarm={"id": d.id, "boot": d.boot, "ts": t, "duzey": "ORTA", "neden": "gaz artışı", "olcut": 2})
            m = d.olcum(t, duman, self.rnd)
            if not canli and self.rnd.random() < 0.004:   # kayip mesaj (seq atlar, mesaj gonderilmez)
                continue
            gecikme = 15 + int(self.rnd.random() * 40)
            self.m.isle("veri", json.dumps(m), "demo", alis=t + gecikme)

    def run(self):
        self.m.kaynak_durum("demo", "BAGLI", "yapay veri")
        n1 = self.dugumler[0]
        for d in self.dugumler:
            self.olay(d, d.acilis + 4100, "acilis", neden=1, gaz_modul=d.modul)
        t = self.bas
        restart = self.bas + int(70 * 60_000)
        while t < utc_ms():
            if restart <= t < restart + RAPOR_MS:
                n1.yeniden_baslat(t)
                self.olay(n1, t + 4100, "acilis", neden=4, gaz_modul=n1.modul)
                self.olay(n1, t + 4200, "saat_ayarlandi", kaynak="seri port")
            self.adim(t, canli=False)
            t += RAPOR_MS
        while True:
            hedef = t / 1000
            time.sleep(max(0, hedef - time.time()))
            self.adim(t, canli=True)
            t += RAPOR_MS
