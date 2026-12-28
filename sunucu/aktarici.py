"""
Bu bilgisayardaki olcumleri internetteki panele gonderir.

panel_sunucu.py --seri COMx her mesaji veri/ham/GUN.jsonl dosyasina yazar; bu program o dosyalari izleyip
yeni satirlari yollar. Internet kesilirse satirlar dosyada bekler, gelince kaldigi yerden devam eder.

Ayar: aktarici_ayar.json (depoya girmez)  {"adres": "https://...", "anahtar": "..."}
  python aktarici.py
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from urllib.parse import urlparse

BURASI = os.path.dirname(os.path.abspath(__file__))
HAM = os.environ.get("HAM_KLASOR") or os.path.join(BURASI, "veri", "ham")
AYAR = os.environ.get("AKTARICI_AYAR") or os.path.join(BURASI, "aktarici_ayar.json")
PAKET = 200
ARALIK = 1.0


def istek(ayar, govde=None):
    r = urllib.request.Request(ayar["adres"].rstrip("/") + "/api/al", method="POST" if govde else "GET",
                               data=json.dumps(govde).encode() if govde else None,
                               headers={"Authorization": "Bearer " + ayar["anahtar"], "Content-Type": "application/json"})
    with urllib.request.urlopen(r, timeout=15) as c:
        return json.load(c)


def sonraki(yer):
    """Gonderilecek (dosya, bas, satirlar) ya da None."""
    for ad in sorted(d for d in os.listdir(HAM) if re.fullmatch(r"\d{4}-\d\d-\d\d\.jsonl", d)):
        if ad < yer["dosya"]:
            continue
        bas = yer["satir"] if ad == yer["dosya"] else 0
        with open(os.path.join(HAM, ad), encoding="utf8", newline="\n") as f:
            out = []
            for i, s in enumerate(f):
                if i < bas:
                    continue
                if not s.endswith("\n") or len(out) == PAKET:      # yarim yazilmis satir sonraki tura kalir
                    break
                out.append(s.rstrip("\r\n"))
        if out:
            return ad, bas, out
    return None


def main():
    if not os.path.exists(AYAR):
        sys.exit(f"Ayar dosyasi yok: {AYAR}")
    with open(AYAR, encoding="utf8") as f:
        ayar = json.load(f)
    u = urlparse(ayar["adres"])
    if u.scheme != "https" and u.hostname not in ("127.0.0.1", "localhost"):
        sys.exit("Adres https olmali, yoksa anahtar acik gider")
    yer, hata, son_ses = None, None, 0.0
    while True:
        try:
            if yer is None or time.time() - son_ses > 10:           # veri yokken de "buradayim" de
                yer = istek(ayar)
                son_ses = time.time()
            p = sonraki(yer)
            if p:
                yer = istek(ayar, {"dosya": p[0], "bas": p[1], "satirlar": p[2]})
                son_ses = time.time()
            if hata is not None:
                print("baglandi", flush=True)
                hata = None
            if p and len(p[2]) == PAKET:
                continue                                            # birikmis veri var, bekleme
        except (OSError, ValueError) as e:
            yer = None
            kod = e.code if isinstance(e, urllib.error.HTTPError) else None
            if kod != 409:
                if str(e) != hata:
                    print("gonderilemedi:", e, flush=True)
                    hata = str(e)
                time.sleep(5)
        time.sleep(ARALIK)


if __name__ == "__main__":
    main()
