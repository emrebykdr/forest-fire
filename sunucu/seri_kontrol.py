"""
Kok dugumden (ya da herhangi bir dugumden) USB seri porttan gelen veriyi kontrol eder.

  python seri_kontrol.py COM5            # 115200 baud
  python seri_kontrol.py --deneme        # karta baglanmadan kendi kendini test eder

Yaptiklari:
  - Baglaninca dugume saati gonderir ("Z<utc ms>"), sonra her 60 sn'de bir yeniler.
  - "VERI {json}" ve "OLAY {json}" satirlarini ayiklar, mesaj bicimini (v1) denetler.
  - Kayip / tekrar mesaj, yeniden baslama ve saatsiz olcumleri sayar.
  - Gelen her satiri degistirmeden veri/ham/GUN.jsonl dosyasina ekler (alis zamaniyla).
Gerekli: pip install pyserial
"""
import json
import os
import sys
import time
from datetime import datetime, timezone

ZORUNLU = {"v": int, "id": str, "boot": int, "seq": int, "ms": int, "ts": int,
           "alev_mv": int, "gaz_mv": int, "gaz_modul": str, "isinma": int}
SAYI_YA_DA_NULL = ("T", "H")
HAM_KLASOR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "veri", "ham")


def utc_ms():
    return int(time.time() * 1000)


class Kontrol:
    def __init__(self):
        self.son = {}          # id -> (boot, seq)
        self.say = {"veri": 0, "olay": 0, "hata": 0, "kayip": 0, "tekrar": 0, "yeniden": 0, "saatsiz": 0}

    def veri(self, m, alis):
        hatalar = []
        for k, t in ZORUNLU.items():
            if k not in m:
                hatalar.append(f"{k} yok")
            elif not isinstance(m[k], t) or isinstance(m[k], bool):
                hatalar.append(f"{k} tipi yanlis")
        for k in SAYI_YA_DA_NULL:
            if k not in m:
                hatalar.append(f"{k} yok")
            elif m[k] is not None and not isinstance(m[k], (int, float)):
                hatalar.append(f"{k} sayi degil")
        if hatalar:
            self.say["hata"] += 1
            return "HATA: " + ", ".join(hatalar)
        notlar = []
        if m["v"] != 1:
            notlar.append(f"surum {m['v']}")
        onceki = self.son.get(m["id"])
        if onceki:
            boot, seq = onceki
            if m["boot"] != boot:
                self.say["yeniden"] += 1
                notlar.append("YENIDEN BASLADI")
            elif m["seq"] <= seq:
                self.say["tekrar"] += 1
                notlar.append("TEKRAR")
            elif m["seq"] > seq + 1:
                self.say["kayip"] += m["seq"] - seq - 1
                notlar.append(f"{m['seq'] - seq - 1} mesaj kayip")
        self.son[m["id"]] = (m["boot"], max(m["seq"], onceki[1] if onceki and onceki[0] == m["boot"] else -1))
        if m["ts"] == 0:
            self.say["saatsiz"] += 1
            notlar.append("saat yok")
        else:
            gecikme = alis - m["ts"]
            if abs(gecikme) > 30000:
                notlar.append(f"GEC/SAAT KAYMASI {gecikme / 1000:.0f} sn")
        self.say["veri"] += 1
        return "ok" + (" | " + ", ".join(notlar) if notlar else "")

    def ozet(self):
        return " ".join(f"{k}={v}" for k, v in self.say.items())


def satir_isle(k, satir, alis, ham):
    if satir.startswith("VERI "):
        tur = "veri"
    elif satir.startswith("OLAY "):
        tur = "olay"
    else:
        return None
    govde = satir[5:]
    if ham:
        ham.write(json.dumps({"alis": alis, "tur": tur, "satir": govde}, ensure_ascii=False) + "\n")
        ham.flush()
    try:
        m = json.loads(govde)
    except json.JSONDecodeError as e:
        k.say["hata"] += 1
        return f"{tur.upper()} JSON BOZUK: {e}"
    if tur == "olay":
        k.say["olay"] += 1
        return f"OLAY {m.get('id')} {m.get('tur')}"
    return f"VERI {m.get('id')} seq={m.get('seq')} T={m.get('T')} H={m.get('H')} " \
           f"alev={m.get('alev_mv')} gaz={m.get('gaz_mv')} : {k.veri(m, alis)}"


def deneme():
    k = Kontrol()
    t = utc_ms()
    ornek = [
        'VERI {"v":1,"id":"N1","boot":3,"seq":0,"ms":10012,"ts":0,"T":24.1,"H":40.2,"alev_mv":2870,"gaz_mv":640,"gaz_modul":"mq2","isinma":1,"rssi":0,"gazY":0,"alevY":0,"olcut":0,"duzey":"NORMAL"}',
        f'OLAY {{"v":1,"id":"N1","boot":3,"ms":15000,"ts":{t},"tur":"saat_ayarlandi","kaynak":"seri port"}}',
        f'VERI {{"v":1,"id":"N1","boot":3,"seq":1,"ms":20012,"ts":{t},"T":24.2,"H":40.0,"alev_mv":2866,"gaz_mv":641,"gaz_modul":"mq2","isinma":1,"rssi":0,"gazY":0,"alevY":0,"olcut":0,"duzey":"NORMAL"}}',
        f'VERI {{"v":1,"id":"N1","boot":3,"seq":4,"ms":50012,"ts":{t},"T":null,"H":null,"alev_mv":2866,"gaz_mv":641,"gaz_modul":"mq2","isinma":0,"rssi":0,"gazY":0,"alevY":0,"olcut":0,"duzey":"NORMAL"}}',
        f'VERI {{"v":1,"id":"N1","boot":3,"seq":4,"ms":50012,"ts":{t},"T":24.0,"H":41.0,"alev_mv":2866,"gaz_mv":641,"gaz_modul":"mq2","isinma":0,"rssi":0}}',
        f'VERI {{"v":1,"id":"N1","boot":4,"seq":0,"ms":9000,"ts":{t},"T":24.0,"H":41.0,"alev_mv":2866,"gaz_mv":641,"gaz_modul":"mq2","isinma":1,"rssi":0}}',
        'VERI {"v":1,"id":"N2","seq":0}',
        'VERI {bozuk',
        'N1 | T 24.1 C ...',
    ]
    beklenen = ["saat yok", "OLAY", "ok", "2 mesaj kayip", "TEKRAR", "YENIDEN", "HATA", "BOZUK", None]
    basarili = True
    for s, b in zip(ornek, beklenen):
        r = satir_isle(k, s, t, None)
        iyi = (r is None) if b is None else (r is not None and b in r)
        basarili &= iyi
        print(("  " if iyi else "X ") + str(r))
    print(k.ozet())
    print("DENEME", "GECTI" if basarili else "BASARISIZ")
    return 0 if basarili else 1


def main():
    if "--deneme" in sys.argv:
        sys.exit(deneme())
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    import serial
    port = sys.argv[1]
    s = serial.Serial()            # port acilirken kart yeniden baslamasin
    s.port, s.baudrate, s.timeout = port, 115200, 0.5
    s.dtr = False
    s.rts = False
    s.open()
    os.makedirs(HAM_KLASOR, exist_ok=True)
    k = Kontrol()
    son_saat = 0
    print(f"{port} dinleniyor. Cikis: Ctrl+C")
    try:
        while True:
            if time.time() - son_saat > 60:
                s.write(f"Z{utc_ms()}\n".encode())
                son_saat = time.time()
            ham_satir = s.readline()
            if not ham_satir:
                continue
            satir = ham_satir.decode("utf8", "replace").strip()
            gun = datetime.now(timezone.utc).strftime("%Y-%m-%d")
            with open(os.path.join(HAM_KLASOR, gun + ".jsonl"), "a", encoding="utf8") as ham:
                r = satir_isle(k, satir, utc_ms(), ham)
            print(r if r else "  " + satir)
            # kart yeniden basladiysa ya da saati yoksa hemen gonder (en fazla 5 sn'de bir)
            if ("saat yok" in (r or "") or "acilis" in (r or "")) and time.time() - son_saat > 5:
                s.write(f"Z{utc_ms()}\n".encode())
                son_saat = time.time()
    except KeyboardInterrupt:
        print("\n" + k.ozet())
    finally:
        s.close()


if __name__ == "__main__":
    main()
