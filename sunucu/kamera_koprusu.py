"""
USB'deki ESP32-CAM'in goruntusunu ve model skorlarini internetteki panele iletir.
Kameradaki yazilim degistirilmez; yalnizca onun kendi "capture" komutu kullanilir.

  pip install pyserial
  python kamera_koprusu.py                 # portu kendisi bulur (CH340)
  python kamera_koprusu.py --port COM10

Ayar: aktarici.py ile ayni dosya, aktarici_ayar.json (depoya girmez)
"""
import argparse
import base64
import json
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.request
from urllib.parse import urlparse

import serial
import serial.tools.list_ports

BURASI = os.path.dirname(os.path.abspath(__file__))
AYAR = os.environ.get("AKTARICI_AYAR") or os.path.join(BURASI, "aktarici_ayar.json")
SKOR = re.compile(r"camera: status=(\d+) fire=(\d+) smoke=(\d+) score=(\d+) confirmed=(\d)")
CH340 = 0x1A86


class Gonderici(threading.Thread):
    """Yalnizca en yeni kareyi yollar; internet yavassa eskiler atlanir, birikmez."""

    def __init__(self, ayar):
        super().__init__(daemon=True)
        self.adres, self.anahtar = ayar["adres"].rstrip("/") + "/api/kamera", ayar["anahtar"]
        self.kosul = threading.Condition()
        self.bekleyen, self.giden, self.hata = None, 0, None

    def ver(self, skor, foto):
        with self.kosul:
            eski = self.bekleyen
            if eski:                    # yollanamadan degisen paketteki dogrulama ve foto kaybolmasin
                foto = foto or eski["ham"]
                skor = {**skor, "dogrulandi": skor["dogrulandi"] or eski["dogrulandi"]}
            self.bekleyen = {**skor, "ham": foto}
            self.kosul.notify()

    def run(self):
        while True:
            with self.kosul:
                while not self.bekleyen:
                    self.kosul.wait()
                p, self.bekleyen = self.bekleyen, None
            ham = p.pop("ham")
            p["foto"] = base64.b64encode(ham).decode() if ham else None
            try:
                r = urllib.request.Request(self.adres, data=json.dumps(p).encode(), headers={
                    "Authorization": "Bearer " + self.anahtar, "Content-Type": "application/json"})
                with urllib.request.urlopen(r, timeout=15) as c:
                    c.read()
                self.giden += 1
                if self.giden == 1 or self.hata:
                    print("sunucuya ulasti", flush=True)
                self.hata = None
            except (OSError, ValueError) as e:
                if str(e) != self.hata:
                    print("gonderilemedi:", e, flush=True)
                self.hata = str(e)
                time.sleep(3)


def port_bul():
    for x in serial.tools.list_ports.comports():
        if x.vid == CH340:
            return x.device
    return None


def oku(port, g, aralik):
    s = serial.Serial()
    s.port, s.baudrate, s.timeout = port, 115200, 0.2
    s.dtr = s.rts = False               # port acilirken kamera yeniden baslamasin
    s.open()
    with s:
        print("kamera:", port, flush=True)
        skor, kare, boy, son_istek, son_satir, son_ozet = None, None, 0, 0.0, time.time(), time.time()
        while True:
            simdi = time.time()
            if kare is None and simdi - son_istek > aralik:
                s.write(b"capture\r\n")
                son_istek = simdi
            if kare is not None and simdi - son_istek > 8:
                kare = None             # yarim kalan foto
            if simdi - son_satir > 20:
                raise serial.SerialException("kamera sustu")
            if simdi - son_ozet > 30:
                son_ozet = simdi
                print(time.strftime("%H:%M:%S"), "giden", g.giden, "| son skor", skor, flush=True)
            satir = s.readline().decode("latin1").strip()
            if not satir:
                continue
            son_satir = simdi
            m = SKOR.search(satir)
            if m:
                d, a, u, k, o = map(int, m.groups())
                skor = {"durum": d, "ates": min(a, 100), "duman": min(u, 100), "skor": min(k, 100), "dogrulandi": o == 1}
                g.ver(skor, None)
            elif satir.startswith("@FRAME BEGIN"):
                kare, boy = [], int(satir.split()[-1])
            elif satir.startswith("@FRAME END") and kare is not None:
                try:
                    foto = base64.b64decode("".join(kare), validate=True)
                except ValueError:
                    foto = b""
                kare = None
                if len(foto) == boy and foto[:2] == b"\xff\xd8" and foto[-2:] == b"\xff\xd9" and skor:
                    g.ver(skor, foto)
            elif kare is not None and re.fullmatch(r"[A-Za-z0-9+/=]+", satir):
                kare.append(satir)


def main():
    p = argparse.ArgumentParser(description="USB kamera -> internetteki panel")
    p.add_argument("--port")
    p.add_argument("--aralik", type=float, default=2.0, help="iki foto arasi (sn)")
    arg = p.parse_args()
    if not os.path.exists(AYAR):
        sys.exit(f"Ayar dosyasi yok: {AYAR}")
    with open(AYAR, encoding="utf8") as f:
        ayar = json.load(f)
    u = urlparse(ayar["adres"])
    if u.scheme != "https" and u.hostname not in ("127.0.0.1", "localhost"):
        sys.exit("Adres https olmali, yoksa anahtar acik gider")
    g = Gonderici(ayar)
    g.start()
    hata = None
    while True:
        port = arg.port or port_bul()
        try:
            if not port:
                raise serial.SerialException("kamera USB'de degil")
            oku(port, g, arg.aralik)
        except (serial.SerialException, OSError, ValueError) as e:
            if str(e) != hata:
                print("kamera okunamadi:", e, flush=True)
                hata = str(e)
            time.sleep(3)


if __name__ == "__main__":
    main()
