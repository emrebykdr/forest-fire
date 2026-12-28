"""
forest_ai_v2_int8.tflite -> kamera_yapay_zeka/model.h
Modeli numpy ile bagimsiz hesaplar; ayni deneme girdisi kartta da calistirilip sonuc karsilastirilir.
  python model_h_uret.py [goruntu.jpg ...]     # goruntu verilirse sadece sonucunu yazar
"""
import io
import os
import struct
import sys

import numpy as np
from PIL import Image

BURASI = os.path.dirname(os.path.abspath(__file__))
b = open(os.path.join(BURASI, "forest_ai_v2_int8.tflite"), "rb").read()
TIP = {0: np.float32, 2: np.int32, 9: np.int8}


def u(f, o): return struct.unpack_from("<" + f, b, o)[0]


def alan(t, i):
    v = t - u("i", t)
    if 4 + 2 * i >= u("H", v):
        return 0
    x = u("H", v + 4 + 2 * i)
    return t + x if x else 0


def git(p): return p + u("I", p)


def vek(t, i):
    p = alan(t, i)
    return (0, 0) if not p else (u("I", git(p)), git(p) + 4)


def dizi(t, i, tip):
    n, p = vek(t, i)
    return np.frombuffer(b, tip, n, p) if n else np.array([], tip)


def tablolar(t, i):
    n, p = vek(t, i)
    return [git(p + 4 * k) for k in range(n)]


M = u("I", 0)
KOD = [max(u("b", alan(t, 0)) if alan(t, 0) else 0, u("i", alan(t, 3)) if alan(t, 3) else 0) for t in tablolar(M, 1)]
SG = tablolar(M, 2)[0]
TAMPON = tablolar(M, 4)


class Tensor:
    def __init__(self, t):
        self.sekil = [int(x) for x in dizi(t, 0, np.int32)]
        tip = TIP[u("b", alan(t, 1)) if alan(t, 1) else 0]
        ham = dizi(TAMPON[u("I", alan(t, 2)) if alan(t, 2) else 0], 0, np.uint8)
        q = git(alan(t, 4)) if alan(t, 4) else 0
        self.s = dizi(q, 2, np.float32).astype(np.float64) if q else np.array([])
        self.z = dizi(q, 3, np.int64) if q else np.array([])
        self.v = np.frombuffer(ham.tobytes(), tip).reshape(self.sekil) if len(ham) else None


TN = [Tensor(t) for t in tablolar(SG, 0)]
GIRDI, CIKTI = int(dizi(SG, 1, np.int32)[0]), int(dizi(SG, 2, np.int32)[0])


def calistir(x):
    """x: int8 (1,96,96,3) -> int8 cikis"""
    d = {GIRDI: x}
    for op in tablolar(SG, 3):
        kod = KOD[u("I", alan(op, 0)) if alan(op, 0) else 0]
        gi, ci = dizi(op, 1, np.int32), int(dizi(op, 2, np.int32)[0])
        a, o = TN[gi[0]], TN[ci]
        ayar = git(alan(op, 4)) if alan(op, 4) else 0
        g = (d[gi[0]].astype(np.int64) - a.z[0])
        if kod in (3, 4):
            w, bi = TN[gi[1]].v.astype(np.int64), TN[gi[2]].v.astype(np.int64)
            sw, sh = u("i", alan(ayar, 1)), u("i", alan(ayar, 2))
            ayni = not alan(ayar, 0) or u("b", alan(ayar, 0)) == 0
            assert ayni or (w.shape[1:3] == (1, 1) and sh == sw == 1), "SAME ya da 1x1 bekleniyordu"
            _, H, W, C = g.shape
            kh, kw = w.shape[1:3]
            oh, ow = o.sekil[1:3]
            ph, pw = max((oh - 1) * sh + kh - H, 0), max((ow - 1) * sw + kw - W, 0)
            p = np.pad(g[0], ((ph // 2, ph - ph // 2), (pw // 2, pw - pw // 2), (0, 0)))
            y = np.zeros(o.sekil[1:], np.int64)
            for r in range(kh):
                for c in range(kw):
                    dl = p[r:r + oh * sh:sh, c:c + ow * sw:sw][:oh, :ow]
                    y += dl @ w[:, r, c, :].T if kod == 3 else dl * w[0, r, c]
            y = (y + bi)[None] * (a.s[0] * TN[gi[1]].s / o.s[0])
        elif kod == 40:
            y = g.mean(axis=(1, 2)) * a.s[0] / o.s[0]
        elif kod == 9:
            y = (g.reshape(1, -1) @ TN[gi[1]].v.astype(np.int64).T + TN[gi[2]].v) * (a.s[0] * TN[gi[1]].s / o.s[0])
        elif kod == 14:
            y = 1 / (1 + np.exp(-g * a.s[0])) / o.s[0]
        else:
            raise SystemExit(f"bilinmeyen islem {kod}")
        d[ci] = np.clip(np.round(y) + o.z[0], -128, 127).astype(np.int8)
    return d[CIKTI][0]


def olasilik(c): return [(int(v) + 128) / 256 for v in c]


def goruntu(yol):
    im = Image.open(yol).convert("RGB").resize((96, 96), Image.BOX)
    return (np.asarray(im).astype(np.int16) - 128).astype(np.int8)[None]


def deneme(k):
    """Kartta da ayni formulle uretilir: y,x,kanal ve k'ya bagli yumusak desen."""
    y, x, c = np.meshgrid(np.arange(96), np.arange(96), np.arange(3), indexing="ij")
    return (90 + (y * k + x * (3 - c)) // 8 - 128).astype(np.int8)[None]


if __name__ == "__main__":
    if len(sys.argv) > 1:
        for f in sys.argv[1:]:
            print(os.path.basename(f), [f"{p:.2f}" for p in olasilik(calistir(goruntu(f)))])
        sys.exit()
    adaylar = [(k, calistir(deneme(k))) for k in range(8)]
    for k, c in adaylar:
        print("desen", k, c, olasilik(c))
    k, c = min(adaylar, key=lambda t: sum(abs(int(v)) for v in t[1]))     # doymamis olan en iyi sinav
    kir = io.BytesIO()
    Image.new("RGB", (16, 16), (255, 0, 0)).save(kir, "JPEG", quality=90)
    kirmizi = kir.getvalue()
    hx = lambda v: ",\n".join("  " + ",".join(str(t) for t in v[i:i + 32]) for i in range(0, len(v), 32))
    with open(os.path.join(BURASI, "..", "kamera_yapay_zeka", "model.h"), "w", encoding="utf8", newline="\n") as f:
        f.write("// model_h_uret.py uretti, elle degistirme\n#pragma once\n#include <stdint.h>\n"
                f"const int DENEME_K = {k};\nconst int8_t DENEME_BEKLENEN[2] = {{{int(c[0])}, {int(c[1])}}};\n"
                f"const uint8_t KIRMIZI_JPG[] = {{\n{hx(kirmizi)}}};\n"
                f"alignas(16) const uint8_t MODEL[] = {{\n{hx(b)}}};\n")
    print("secilen desen", k, "beklenen", c, "model", len(b), "bayt")
