"""
Kablolama rehberi: kablo yollari, pin noktalari, carpisma kontrolu ve 3B sayfa verisi.

  python kablolama.py          -> kontrol raporu + kablolama.html
  python kablolama.py --check  -> sadece kontrol

Koordinatlar kutu.py / kamera.py ile ayni (mm): x genislik (+x kutuya onden bakinca SOLDA),
y derinlik (arka duvar y=0, on +y), z yukari.
ESP32 pin yerleri 38 pinli ESP32-DevKitC dizilisine gore; kartinin uzerindeki yaziya gore kontrol et.
"""
import base64
import json
import math
import os
import sys

import numpy as np
from manifold3d import Manifold, OpType

import bilesenler as B
import kamera as C
import kutu as K
from gorsel import pack
from kutu import box

HERE = os.path.dirname(os.path.abspath(__file__))
R_WIRE = 0.75          # 24 AWG silikon kablo, dis cap ~1.5 mm
R_ANT = 0.6
SLACK = 30.0           # lehim payi + toparlama (mm)

COL = {
    "p": "#d7263d",    # + (pil, 5 V)
    "sw": "#ff8a9e",   # anahtardan gecen +
    "g": "#25272b",    # GND / pil -
    "v3": "#f28c28",   # 3.3 V
    "d4": "#f2c400",   # GPIO4 (DHT22 veri)
    "a35": "#2f6fde",  # GPIO35 (alev AO)
    "a34": "#24a35a",  # GPIO34 (bolucu cikisi)
    "mq": "#9b59b6",   # MQ-2 AO (0-5 V, bolucuye)
    "ant": "#a7adb3",  # anten pigtail
}


def rounded(pts, r=2.5, n=5):
    """Koseleri sabit yaricapla yuvarlatilmis yogun polyline."""
    p = [np.array(q, float) for q in pts]
    out = [p[0]]
    for i in range(1, len(p) - 1):
        a, b, c = p[i - 1], p[i], p[i + 1]
        d1, d2 = np.linalg.norm(b - a), np.linalg.norm(c - b)
        t = min(r, d1 / 2.2, d2 / 2.2)
        p1, p2 = b + (a - b) / d1 * t, b + (c - b) / d2 * t
        for k in range(n + 1):
            s = k / n
            out.append((1 - s) ** 2 * p1 + 2 * (1 - s) * s * b + s * s * p2)
    out.append(p[-1])
    clean = [out[0]]
    for q in out[1:]:
        if np.linalg.norm(q - clean[-1]) > 1e-6:
            clean.append(q)
    return np.array(clean)


def plen(p):
    return float(np.sum(np.linalg.norm(np.diff(p, axis=0), axis=1)))


def trim(p, d):
    """Polyline'in iki ucundan d mm kes."""
    def cut(p):
        acc = 0.0
        for i in range(1, len(p)):
            s = np.linalg.norm(p[i] - p[i - 1])
            if acc + s >= d:
                q = p[i - 1] + (p[i] - p[i - 1]) * ((d - acc) / s)
                return np.vstack([q, p[i:]])
            acc += s
        return p[-1:]
    return cut(cut(p)[::-1])[::-1]


def capsule(p, r):
    segs = [Manifold.batch_hull([Manifold.sphere(r, 10).translate(tuple(a)),
                                 Manifold.sphere(r, 10).translate(tuple(b))]) for a, b in zip(p[:-1], p[1:])]
    if len(segs) == 1:
        return segs[0]
    return Manifold.compose(segs) if hasattr(Manifold, "compose") else Manifold.batch_boolean(segs, OpType.Add)


def wire(step, col, a, b, pts, r=R_WIRE):
    return {"step": step, "c": COL[col], "net": col, "a": a, "b": b, "raw": pts, "r": r}


# =====================================================================
#                          SENSOR DUGUMU
# =====================================================================
P = 2.54
PYB, ZPB, ZPT = K.esp_carrier()                       # pertinaks arka yuzu y, alt/ust z
ESP_X0 = -K.XI + 1.5
ESP_X1 = ESP_X0 + K.ESP_LEN
ESP_ZC = (ZPB + ZPT) / 2
ROW_A = ESP_ZC - K.ESP_H / 2 + 1.45                   # 5V, GND, 35, 34, 3V3 sirasi (altta)
ROW_B = ESP_ZC + K.ESP_H / 2 - 1.45                   # 4, GND sirasi (ustte)
PAD_Y = PYB - 0.4
DROP_Y, LANE_Y = 9.0, 7.0                              # pertinaks arkasi: dikey gecis / yatay serit
# 38 pin DevKitC, USB ucundan (x kucuk) saymaya baslar
PIN_A = {"5V": 0, "GND": 5, "IO35": 13, "IO34": 14, "3V3": 18}
PIN_B = {"IO4": 6, "GND": 12, "GND2": 18}


def px(i):
    return (ESP_X0 + ESP_X1) / 2 - 9 * P + i * P


def pad_a(pin, second=False):
    return (px(PIN_A[pin]) + (P if second else 0), PAD_Y, ROW_A - P)


def pad_b(pin, second=False):
    return (px(PIN_B[pin]) + (P if second else 0), PAD_Y, ROW_B + P)


def from_pad(pad, lane):
    x, y, z = pad
    return [pad, (x, DROP_Y, z), (x, DROP_Y, lane), (x, LANE_Y, lane)]


COLX = {"alev": 34.2, "dht": 36.0, "alt": 37.8}
COLY = (7.2, 9.2, 11.2)


def to_corner(group, k, lane):
    x = COLX[group]
    return [(x, LANE_Y, lane), (x, COLY[k], lane)]


# modul pinleri
DHT_PIN = {"VCC": -24.04, "DATA": -21.5, "GND": -18.96}   # x, y=11.8, uc z=62.4
DHT_Y, DHT_TIP = 11.8, 62.4
FL_PIN = {"AO": 39.69, "GND": 42.23, "VCC": 44.77}         # y; pinler PCB duzleminde yukari bakar
FL_PX = K.FL_X + 0.8                                   # pin ekseni x
FL_TOP = K.FL_ZB + K.FL_PCB_L                          # PCB ust kenari
FL_TIP = FL_TOP + 2.8                                  # pinler 2-3 mm kisaltilir, kablo lehimlenir (dupont sigmaz)
MQ_PIN = {"VCC": 17.69, "GND": 20.23, "DO": 22.77, "AO": 25.31}   # x, y=13.8, uc z=18.3
MQ_Y, MQ_TIP = 13.8, 18.3
DIV = {"IN": (3.6, 46.5, 23.0), "OUT": (3.6, 46.5, 17.6), "GND1": (3.6, 44.5, 12.0), "GND2": (3.6, 48.5, 12.0)}
ZP = K.Z_ELEC + 2.4                                    # TP4056 / MT3608 ped yuksekligi
TP = {"OUT+": (16.6, 27.6, ZP), "B+": (16.6, 31.0, ZP), "B-": (16.6, 38.0, ZP), "OUT-": (16.6, 41.4, ZP)}
MT = {"IN+": (-5.5, 30.0, ZP), "IN-": (-5.5, 43.0, ZP), "OUT+": (-39.5, 30.0, ZP), "OUT-": (-39.5, 43.0, ZP)}
SW_X = 28.2
SW_Z = K.Z_ELEC + K.SW_DZ   # 92.5
SW = {"orta": (SW_X, 34.5, SW_Z), "alt": (SW_X, 34.5, SW_Z - 3.5), "ust": (SW_X, 34.5, SW_Z + 3.5)}
JP, JM = (40.4, 10.2, 153.6), (34.5, 12.4, 153.6)      # pil + / - birlesim noktalari
ZT = 153.6                                             # pil yatagi ustu kablo seviyesi
TAB_Z = K.Z_BATT + K.HOLDER_H + 0.6


def node_wires():
    W = []
    # 1) pil yataklari paralel
    W += [
        wire(1, "p", "Pil 1 (+)", "+ birleşim", [(40.8, 41.5, TAB_Z), (40.8, 41.5, ZT), (38.6, 39.0, ZT), (38.6, 13.0, ZT), JP]),
        wire(1, "p", "Pil 2 (+)", "+ birleşim", [(40.8, 19.5, TAB_Z), (40.8, 19.5, ZT), (41.6, 17.0, ZT), (41.6, 12.0, ZT), JP]),
        wire(1, "g", "Pil 1 (−)", "− birleşim", [(-40.8, 41.5, TAB_Z), (-40.8, 41.5, ZT), (-38.4, 37.5, ZT), (-38.4, 14.0, ZT), (33.0, 14.0, ZT), JM]),
        wire(1, "g", "Pil 2 (−)", "− birleşim", [(-40.8, 19.5, TAB_Z), (-40.8, 19.5, ZT), (-40.8, 11.6, ZT), (33.0, 11.6, ZT), JM]),
    ]
    # 2) pil -> TP4056 (sag arka koseden iner)
    W += [
        wire(2, "p", "+ birleşim", "TP4056 B+", [JP, (41.6, 7.4, 153.4), (41.6, 7.2, 151.0), (41.6, 7.2, 77.5), (41.6, 16.0, 77.0),
                                                 (31.0, 23.0, 76.4), (18.8, 31.0, 76.0), TP["B+"]]),
        wire(2, "g", "− birleşim", "TP4056 B−", [JM, (39.8, 7.4, 153.4), (39.8, 7.2, 151.0), (39.8, 7.2, 79.2), (39.8, 14.0, 79.0),
                                                 (29.0, 20.5, 79.0), (18.8, 38.0, 77.6), TP["B-"]]),
    ]
    # 3) anahtar ve yukseltici girisi
    W += [
        wire(3, "p", "TP4056 OUT+", "Anahtar orta bacak", [TP["OUT+"], (16.6, 27.6, 75.2), (22.5, 31.5, 85.5), (25.8, 34.5, SW_Z), SW["orta"]]),
        wire(3, "sw", "Anahtar alt bacak", "MT3608 IN+", [SW["alt"], (24.5, 35.5, SW_Z - 6.5), (2.0, 33.5, 79.0), (-3.5, 30.0, 75.5), MT["IN+"]]),
        wire(3, "g", "TP4056 OUT−", "MT3608 IN−", [TP["OUT-"], (15.0, 42.2, 75.6), (-3.5, 43.0, 75.6), MT["IN-"]]),
    ]
    # 4) yukseltici cikisi -> ESP32 5V / GND (pertinaks arkasi, sag uctan cikar)
    W += [
        wire(4, "p", "ESP32 5V", "MT3608 OUT+", from_pad(pad_a("5V"), 86) + [(21.8, LANE_Y, 86), (21.8, 25.5, 77.0),
                                                                           (-38.0, 25.5, 77.0), MT["OUT+"]]),
        wire(4, "g", "ESP32 GND", "MT3608 OUT−", from_pad(pad_a("GND"), 84) + [(20.0, LANE_Y, 84), (20.0, 23.5, 78.5),
                                                                             (-38.0, 23.5, 78.5), (-41.5, 27.0, 77.5),
                                                                             (-41.5, 40.0, 75.0), MT["OUT-"]]),
    ]
    # 5) DHT22 (sag arka koseden iner, ara duvar centiginden sola gecer, z=64)
    def dht(pin, pad, lane, k, col, a):
        x = DHT_PIN[pin]
        return wire(5, col, a, f"DHT22 {pin}", from_pad(pad, lane) + to_corner("dht", k, lane) +
                    [(COLX["dht"], COLY[k], 64.0), (x, COLY[k], 64.0), (x, DHT_Y, 64.0), (x, DHT_Y, DHT_TIP)])
    W += [dht("VCC", pad_a("3V3"), 94, 0, "v3", "ESP32 3V3"),
          dht("DATA", pad_b("IO4"), 96, 1, "d4", "ESP32 GPIO4"),
          dht("GND", pad_b("GND2"), 98, 2, "g", "ESP32 GND")]

    # 6) alev sensoru (z=66.6, sonra one ve asagi)
    FZ = {"VCC": 66.6, "GND": 64.4, "AO": 62.4}         # duvar dibinde one giderken her kablo kendi katinda

    def fl(pin, pad, lane, k, col, a):
        y, z = FL_PIN[pin], FZ[pin]
        return wire(6, col, a, f"Alev {pin}", from_pad(pad, lane) + to_corner("alev", k, lane) +
                    [(COLX["alev"], COLY[k], 66.6), (-31.0, COLY[k], 66.6), (-34.0, COLY[k], z), (FL_PX, COLY[k], z),
                     (FL_PX, y, z), (FL_PX, y, FL_TIP)])
    W += [fl("VCC", pad_a("3V3", True), 88, 0, "v3", "ESP32 3V3"),
          fl("GND", pad_b("GND2", True), 90, 1, "g", "ESP32 GND"),
          fl("AO", pad_a("IO35"), 92, 2, "a35", "ESP32 GPIO35")]

    # 7) MQ-2 + gerilim bolucu
    W += [
        wire(7, "p", "ESP32 5V", "MQ-2 VCC", from_pad(pad_a("5V", True), 104) + to_corner("alt", 2, 104) +
             [(37.8, 11.2, 16.0), (33.5, 12.6, 16.0), (19.6, 12.6, 16.0), (MQ_PIN["VCC"], MQ_Y, 16.6), (MQ_PIN["VCC"], MQ_Y, MQ_TIP)]),
        wire(7, "g", "ESP32 GND", "Bölücü GND", from_pad(pad_b("GND"), 102) + to_corner("alt", 1, 102) +
             [(37.8, 9.2, 7.6), (7.6, 44.5, 7.6), (7.6, 44.5, 12.0), DIV["GND1"]]),
        wire(7, "a34", "ESP32 GPIO34", "Bölücü orta nokta", from_pad(pad_a("IO34"), 100) + to_corner("alt", 0, 100) +
             [(37.8, 7.2, 5.8), (9.8, 46.5, 5.8), (9.8, 46.5, 17.6), DIV["OUT"]]),
        wire(7, "mq", "MQ-2 AO", "Bölücü giriş (10k)", [(MQ_PIN["AO"], MQ_Y, MQ_TIP), (MQ_PIN["AO"], 16.5, 16.2),
                                                         (12.0, 46.5, 23.0), DIV["IN"]]),
        wire(7, "g", "MQ-2 GND", "Bölücü GND", [(MQ_PIN["GND"], MQ_Y, MQ_TIP), (MQ_PIN["GND"], 16.5, 14.5),
                                                 (11.5, 49.5, 10.5), (6.0, 49.0, 12.0), DIV["GND2"]]),
    ]
    # 8) anten pigtail
    W += [wire(8, "ant", "ESP32 U.FL", "RP-SMA (iç somun)", [(10.5, 25.6, 101.0), (12.5, 28.5, 106.0), (24.0, 34.0, 113.5),
                                                             (36.0, 38.0, 116.5), (40.0, 38.0, 116.5)], r=R_ANT)]
    return W


def node_pins():
    """Gorsellestirme icin modul pinleri / bacaklar (bilesen adiyla)."""
    gold = "#d4af37"
    out = []
    for x in DHT_PIN.values():
        out.append(B.part("DHT22 sıcaklık-nem", gold, box(x - 0.32, x + 0.32, DHT_Y - 0.32, DHT_Y + 0.32, 60.0, 62.2), True))
    for y in list(FL_PIN.values()) + [47.31]:
        out.append(B.part("Alev sensörü (LM393, IR)", gold, box(FL_PX - 0.32, FL_PX + 0.32, y - 0.32, y + 0.32, FL_TOP, FL_TIP - 0.4), True))
    for x in MQ_PIN.values():
        out.append(B.part("MQ-2 gaz sensörü", gold, box(x - 0.32, x + 0.32, MQ_Y - 0.32, MQ_Y + 0.32, 18.6, 21.0), True))
    for z in (SW_Z - 3.5, SW_Z, SW_Z + 3.5):
        out.append(B.part("Güç anahtarı (MTS-102)", "#c9ced4", box(28.6, 30.0, 34.5 - 1.0, 34.5 + 1.0, z - 0.4, z + 0.4), True))
    for x in (40.8, -40.8):
        for y in (19.5, 41.5):
            out.append(B.part("2×18650 pil yatağı (paralel)", "#c9ced4", box(x - 1, x + 1, y - 2, y + 2, TAB_Z - 1.1, TAB_Z - 0.5), True))
    return out


# =====================================================================
#                          KAMERA KUTUSU
# =====================================================================
CZP = C.Z_FLOOR + 2.5
CTP = {"OUT+": (-1.8, 14.5, CZP), "B+": (-1.8, 18.0, CZP), "B-": (-1.8, 25.0, CZP), "OUT-": (-1.8, 28.5, CZP)}
CMT = {"IN+": (-6.5, 10.3, 11.5), "IN-": (-18.6, 10.3, 11.5), "OUT+": (-6.0, 10.3, 45.0), "OUT-": (-19.5, 10.3, 45.0)}
CSW = {"orta": (-13.4, 23.0, 32.0), "alt": (-13.4, 23.0, 28.5), "ust": (-13.4, 23.0, 35.5)}
CAM_PX = C.XC + C.PIN_DX                              # ESP32-CAM 5V/GND sutunu (+x, pil tarafi)
CAM_5V = (CAM_PX, C.Y_SOCK - 0.4, C.Z_B0 + C.PIN_TOP)        # sutunun en ustu
CAM_GND = (CAM_PX, C.Y_SOCK - 0.4, C.Z_B0 + C.PIN_TOP - P)   # hemen altinda
CH_Z0 = C.Z_FLOOR + (C.Z_TOPIN - C.Z_FLOOR - C.HOLDER_L) / 2
CH_TOP = (C.XB, C.Y_IN0 + 2 + 10.5, CH_Z0 + C.HOLDER_L + 0.6)
CH_BOT = (C.XB, C.Y_IN0 + 2 + 10.5, CH_Z0 - 0.6)


def cam_wires():
    yb = 30.9
    W = [
        wire(1, "p", "Pil (+) üst uç", "TP4056 B+", [CH_TOP, (C.XB, CH_TOP[1], 95.5), (24.6, yb, 95.5), (24.6, yb, 9.6),
                                                    (8.0, 11.0, 9.6), (2.6, 9.0, 9.6), (0.0, 9.6, 9.4), (-0.8, 16.0, 7.6), CTP["B+"]]),
        wire(1, "g", "Pil (−) alt uç", "TP4056 B−", [CH_BOT, (C.XB, 15.0, 8.0), (6.0, 10.8, 7.4), (2.6, 11.0, 7.4), (0.0, 11.0, 7.4),
                                                    (-0.8, 22.0, 7.4), CTP["B-"]]),
        wire(2, "p", "TP4056 OUT+", "Anahtar orta bacak", [CTP["OUT+"], (-2.6, 15.0, 9.5), (-8.0, 20.0, 22.0),
                                                           (-11.6, 23.0, 32.0), CSW["orta"]]),
        wire(2, "sw", "Anahtar alt bacak", "MT3608 IN+", [CSW["alt"], (-11.0, 21.0, 24.0), (-7.2, 15.0, 14.0), CMT["IN+"]]),
        wire(2, "g", "TP4056 OUT−", "MT3608 IN−", [CTP["OUT-"], (-3.0, 29.5, 9.6), (-18.6, 18.0, 10.2), CMT["IN-"]]),
        wire(3, "p", "MT3608 OUT+", "ESP32-CAM 5V", [CMT["OUT+"], (-5.6, 10.8, 46.6), (-5.7, 9.8, 48.2), (-5.9, 8.2, 50.5), (-5.9, 7.5, 53.5),
                                                     (-6.8, 7.5, 60.0), (-6.8, 7.5, CAM_5V[2]), CAM_5V]),
        wire(3, "g", "MT3608 OUT−", "ESP32-CAM GND", [CMT["OUT-"], (-18.5, 12.8, 46.4), (-5.0, 12.8, 46.4), (-3.2, 10.8, 47.0),
                                                      (-3.2, 8.6, 50.0), (-3.2, 7.5, 53.5), (-4.4, 7.5, 60.0),
                                                      (-4.4, 7.5, CAM_GND[2]), CAM_GND]),
    ]
    return W


def cam_pins():
    out = []
    for z in (28.5, 32.0, 35.5):
        out.append(B.part("Güç anahtarı (MTS-102)", "#c9ced4", box(-15.0, -13.6, 22.0, 24.0, z - 0.4, z + 0.4), True))
    for p in (CH_TOP, CH_BOT):
        out.append(B.part("1×18650 pil yatağı", "#c9ced4", box(p[0] - 2, p[0] + 2, p[1] - 1, p[1] + 1, p[2] - 0.6, p[2]), True))
    return out


# =====================================================================
#                          KONTROL + DISA AKTARIM
# =====================================================================
def finish(W):
    for w in W:
        w["pts"] = rounded(w["raw"])
        L = plen(w["pts"]) + SLACK
        w["len"] = int(math.ceil(L / 10.0) * 10)        # mm, 1 cm'ye yuvarla
    return W


def check(name, W, solids, comps):
    print(f"--- {name}: {len(W)} kablo")
    bad = 0
    caps = []
    for w in W:
        cp = capsule(trim(w["pts"], 1.8), w["r"])
        caps.append(cp)
        for sn, s in solids:
            v = (cp ^ s).volume()
            if v > 0.02:
                print(f"  GOVDE {sn}: {w['a']} -> {w['b']}  {v:.2f} mm3"); bad += 1
        for c in comps:
            v = (cp ^ c["man"]).volume()
            if v > 0.02:
                print(f"  BILESEN {c['name']}: {w['a']} -> {w['b']}  {v:.2f} mm3"); bad += 1
    # kablo-kablo: ortak uc / birlesim noktasi disinda en az 2r - 0.05
    ends = [np.array(e) for w in W for e in (w["raw"][0], w["raw"][-1])]
    for i in range(len(W)):
        for j in range(i + 1, len(W)):
            a, b = W[i]["pts"], W[j]["pts"]
            d = np.linalg.norm(a[:, None, :] - b[None, :, :], axis=2)
            lim = W[i]["r"] + W[j]["r"] - 0.05
            mask = d < lim
            if not mask.any():
                continue
            ii, jj = np.nonzero(mask)
            ok = True
            for x, y in zip(ii, jj):
                mid = (a[x] + b[y]) / 2
                if min(np.linalg.norm(mid - e) for e in ends) > 4.0:
                    ok = False; break
            if not ok:
                print(f"  KABLO-KABLO {d.min():.2f} mm: [{W[i]['a']} -> {W[i]['b']}] x [{W[j]['a']} -> {W[j]['b']}]"); bad += 1
    print(f"  sorun: {bad}")
    return bad


def export(mod, comps, pins, W, joints, h, d):
    body, _, cover = mod.build()
    items = [dict(n="Gövde", c="#dfe3e6", g="body", **pack(body, h, d)),
             dict(n="Ön kapak", c="#eef1f3", g="cover", **pack(cover, h, d))]
    for c in comps + pins:
        items.append(dict(n=c["name"], c=c["color"], g="comp", m=c["metal"], **pack(c["man"], h, d)))
    tw = lambda p: [round(float(p[0]), 2), round(float(p[2] - h / 2), 2), round(float(-(p[1] - d / 2)), 2)]
    wires = [{"s": w["step"], "c": w["c"], "net": w["net"], "a": w["a"], "b": w["b"], "r": w["r"], "len": w["len"],
              "p": [tw(q) for q in w["pts"]]} for w in W]
    js = [{"s": s, "p": tw(p)} for s, p in joints]
    return {"meta": {"w": round(mod.W_OUT, 1), "d": round(d, 1), "h": round(h, 1)}, "items": items, "wires": wires,
            "joints": js, "h": h, "d": d}


def main():
    only_check = "--check" in sys.argv
    nW = finish(node_wires())
    cW = finish(cam_wires())
    nb, _, nc = K.build()
    cb, _, cc = C.build()
    ncomp = B.make_components() + node_pins()
    ccomp = C.make_components() + cam_pins()
    bad = check("dugum", nW, [("govde", nb), ("kapak", nc)], ncomp)
    bad += check("kamera", cW, [("govde", cb), ("kapak", cc)], ccomp)
    if only_check:
        return
    data = {"node": export(K, B.make_components(), node_pins(), nW, [(1, JP), (1, JM)], K.H_BODY, K.D_BODY),
            "cam": export(C, C.make_components(), cam_pins(), cW, [], C.H_BODY, C.D_BODY)}
    html = open(os.path.join(HERE, "kablolama_sablon.html"), encoding="utf8").read()
    blob = json.dumps(data, separators=(",", ":"), ensure_ascii=False).replace("</", "<\\/")
    out = os.path.join(HERE, "kablolama.html")
    open(out, "w", encoding="utf8").write(html.replace("__DATA__", blob))
    print(out, f"{os.path.getsize(out) / 1024:.0f} KB")
    for n, W in (("dugum", nW), ("kamera", cW)):
        print(f"{n} toplam kablo: {sum(w['len'] for w in W) / 10:.0f} cm")


if __name__ == "__main__":
    main()
