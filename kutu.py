"""
Orman yangini sensor dugumu - 3D baski kutu (parametrik)

Parcalar:
  govde.stl       Ana muhafaza: 3 hazne (alt sensor [DHT22 + alev | MQ-2], orta elektronik,
                  ust pil: 2x18650 pil yatagi, PARALEL baglanir -> 3.7 V, TP4056 ile uyumlu)
  arka_plaka.stl  Agaca/direge baglanan plaka, 2 kirlangickuyruk ray
  on_kapak.stl    Izgarali on kapak, govdedeki kanallara yukaridan surulur

Montaj:
  1) Arka plakayi agaca bagla: kelepce/kayis yan kenarlardaki yarik ciftlerinden gecer,
     plakanin onunde govdenin yolunu kesmez. Istersen orta eksendeki 2 havsali delikten
     M4 vidayla da sabitle (vida basi gomulu, govde ustunden kayar).
  2) Govdeyi yukaridan plakanin raylarina sur; raylarin ucu govdeyi tasir.
  3) Pil haznesinin arka duvarindaki 2 delikten M3x8 sac vidasiyla govdeyi raya kilitle.
  4) On kapagi ustten kanallara sur, ust flanstaki delikten M3x6 vidayla kilitle.
Guc anahtari: pil(+) -> anahtar -> TP4056 B+ degil, TP4056 OUT+ -> anahtar -> MT3608 IN+.
  (Boylece anahtar kapaliyken de pil USB-C'den sarj olur.)

Calistirma:
  pip install manifold3d numpy matplotlib
  python kutu.py
Olculer mm. Parcalarini kumpasla olcup asagidaki parametreleri degistir.
"""
import os
import struct

import numpy as np
from manifold3d import CrossSection, Manifold, OpType

SEG = 48  # silindir cozunurlugu

# ---------------- PARAMETRELER ----------------
W = 86.0        # ic genislik (x): 2x18650 yatagi (84 mm'ye kadar) belirliyor
D = 50.0        # ic derinlik: arka duvar ic yuzu -> kapak ic yuzu (y)
H_SENS = 64.0   # sensor haznesi ic yukseklik (alev sensoru + kablolari icin 48 -> 60)
H_ELEC = 56.0   # elektronik haznesi ic yukseklik
H_BATT = 26.0   # pil haznesi ic yukseklik (2x18650 yatak 23 mm'ye kadar)

T_SIDE = 3.5    # yan duvar (kapak kanali 2 mm, arkasinda 1.5 mm kalir)
T_BACK = 6.0    # arka duvar (kirlangickuyruk kanali bunun icine aciliyor)
BACK_POCKET = 2.5  # arka yuzde kanallar disinda kalan bosaltma derinligi (duvar 3.5 mm kalir)
T_BOT = 4.0     # taban
T_TOP = 4.0     # tavan
T_DIV = 2.5     # hazne ara duvarlari
R_CORNER = 3.0  # dis dikey kenar yuvarlatma

COVER_T = 2.4   # on kapak kalinligi
CLR = 0.25      # surgu boslugu (her yan)
GROOVE_D = 2.0  # kapak kanalinin yan duvara giris derinligi
FRONT_LIP = 2.5 # kanalin onundeki dudak

# Kirlangickuyruk ray (arka plaka uzerinde, govdede disi kanal)
DT_BASE = 8.0   # ray tabani genisligi
DT_TOP = 12.0   # ray ust genisligi
DT_H = 3.5      # ray yuksekligi
DT_X = 22.0     # raylarin merkezden uzakligi
DT_CLR = 0.3    # ray-kanal boslugu
DT_STOP = 5.0   # kanalin govde ustunde kapali kalan kismi (govde burada raya oturur)

# Arka plaka
BP_T = 4.0
BP_MARGIN = 8.0    # govdenin ustunde/altinda kalan plaka
STRAP_W, STRAP_T = 22.0, 3.5   # kelepce/kayis yarigi (boy x en), yan kenarlarda cift

# Elektronik yerlesimi
ESP_LEN, ESP_H = 55.0, 28.5    # ESP32 DevKit PCB (uzunluk x yukseklik)
# ESP32 dogrudan kizaga girmez (kenarlarinda pin basligi ve lehim var): dişi header
# lehimlenmis 4x6 cm pertinaksa takilir, kizak pertinaksin kenarlarini tutar.
PB_L, PB_H = 60.0, 40.0        # tasiyici pertinaks (x uzunluk, z yukseklik)
PB_GAP = 4.0                   # pertinaksin arka duvara uzakligi (lehim uclari icin)
FHDR_H = 8.5                   # disi header yuksekligi
PB_CLR = 1.0                   # pertinaks yukseklik boslugu
USB_HOLE_W, USB_HOLE_H, USB_HOLE_UP = 20.0, 22.0, 5.0   # micro-USB fis deligi (y, z) ve yukari kaydirma
TP_L, TP_W = 28.0, 17.0        # TP4056 USB-C
TP_DY = 20.0                   # TP4056'nin arka duvardan uzakligi (kizak raylarinin onunde)
MT_L, MT_W = 37.0, 17.0        # MT3608
# 2x18650 pil yatagi (piller yan yana). Yan duvarlar x'te, kilit vida baslari arkada,
# kapak onde tutar; alttan cift tarafli kopuk bantla yapistir.
HOLDER_L, HOLDER_W, HOLDER_H = 84.0, 44.0, 23.0
ANT_D = 6.5                    # RP-SMA anten deligi (elektronik haznesi sag-ust, yan duvar)
ANT_DZ = 10.0                  # anten deligi merkezinin ara duvar 2 altindan uzakligi
# TP4056 USB-C deligi: y (kutu derinligi) 15 mm, z 7.5 mm; alt kenari elektronik tabaninin 1 mm ustunde
USBC_W, USBC_H = 15.0, 7.5
# Guc anahtari: elektronik haznesinin sag duvarinda, somunla sabitlenen yuvarlak delik.
# 6.2 = MTS-102 mini toggle (lastik su gecirmez kapagi da ayni deligi kullanir).
# 12 mm kilitli metal buton icin 12.2, 16 mm icin 16.2 yap.
SW_D = 6.2
SW_DY, SW_DZ = 30.0, 22.0       # arka duvar ic yuzunden / elektronik tabanindan uzaklik (USB-C deliginin ustu)
LOCK_DZ = 15.0                 # govde kilit vidasinin pil haznesi tabanindan yuksekligi

# Kizilotesi alev sensoru (LM393 modul). DHT22 ile ayni bolmede (-x tarafi), MQ-2'yi gormez.
# PCB yan duvara paralel, dik durur; ustten kizaga indirilir. IR diyot altta,
# bacaklari ~75 derece one bukulur -> kapaktaki pencereden 15 derece asagi bakar.
FL_PCB_W = 17.0     # PCB genisligi (y yonunde)
FL_PCB_L = 36.0     # PCB boyu (dik)
FL_GAP = 4.0        # PCB arka yuzunun yan duvara uzakligi (lehim icin)
FL_Z0 = 14.0        # PCB alt kenarinin taban ustu yuksekligi
FL_WIN_D = 10.0     # kapaktaki alev penceresi capi
FL_CLR = 0.6        # kizak boslugu (PCB kalinligi ve kenarlari icin, her yan)

# Kapak izgarasi
SENS_SLOT_W = 6.0      # sensor bolgesi dikey yarik genisligi (buyuk delik)
SENS_SLOT_PITCH = 10.0
ELEC_HOLE_D = 6.0      # elektronik bolgesi yuvarlak delik
ELEC_HOLE_PITCH = 10.0
BATT_ZONE_HOLES = False  # pil bolgesi kapali kalsin (yagmur + guvenlik)

# ---------------- TURETILEN OLCULER ----------------
Z_FLOOR = T_BOT
Z_DIV1 = Z_FLOOR + H_SENS
Z_ELEC = Z_DIV1 + T_DIV
Z_DIV2 = Z_ELEC + H_ELEC
Z_BATT = Z_DIV2 + T_DIV
Z_TOPIN = Z_BATT + H_BATT
H_BODY = Z_TOPIN + T_TOP

GW = COVER_T + 2 * CLR                 # kapak kanali genisligi
Y_IN0 = T_BACK                         # arka duvar ic yuzu
Y_COVER_IN = T_BACK + D                # kanal arka kenari
Y_GROOVE1 = Y_COVER_IN + GW            # kanal on kenari
D_BODY = Y_GROOVE1 + FRONT_LIP
W_OUT = W + 2 * T_SIDE
XI = W / 2                             # ic yari genislik
BP_W = W_OUT + 2 * (3.5 + STRAP_T + 4.0 + STRAP_T + 3.0)   # plaka: govde + iki yanda kayis yarik cifti

# alev sensoru konumlari
FL_X = -XI + FL_GAP                    # PCB arka yuzu
FL_Y1 = Y_COVER_IN - 4                 # PCB on kenari
FL_Y0 = FL_Y1 - FL_PCB_W
FL_ZB = Z_FLOOR + FL_Z0                # PCB alt kenari
FL_RAIL_TOP = Z_FLOOR + H_SENS - FL_PCB_L - 2   # PCB ustten bu kizaga girebilsin
FL_WIN_X = FL_X + 1.6 + 2.5            # IR diyot ekseni (bilesen yuzunde, 5 mm LED)
FL_WIN_Z = FL_ZB - 7                   # bukulmus diyot + 15 derece egim


def box(x0, x1, y0, y1, z0, z1):
    return Manifold.cube((x1 - x0, y1 - y0, z1 - z0)).translate((x0, y0, z0))


def cyl_y(x, z, d, y0, y1):
    return Manifold.cylinder(y1 - y0, d / 2, d / 2, SEG).rotate((-90, 0, 0)).translate((x, y0, z))


def cyl_x(y, z, d, x0, x1):
    return Manifold.cylinder(x1 - x0, d / 2, d / 2, SEG).rotate((0, 90, 0)).translate((x0, y, z))


def cyl_z(x, y, d, z0, z1):
    return Manifold.cylinder(z1 - z0, d / 2, d / 2, SEG).translate((x, y, z0))


def union(parts):
    return Manifold.batch_boolean(parts, OpType.Add) if len(parts) > 1 else parts[0]


def rounded_rect_prism(x0, x1, y0, y1, z0, z1, r):
    c = [CrossSection.circle(r, SEG).translate((x, y))
         for x in (x0 + r, x1 - r) for y in (y0 + r, y1 - r)]
    return Manifold.extrude(CrossSection.batch_hull(c), z1 - z0).translate((0, 0, z0))


def slot_y(x0, x1, z0, z1, y0, y1):
    """y yonunde delen, uclari yuvarlak dikdortgen delik."""
    r = min(x1 - x0, z1 - z0) / 2
    pts = [cyl_y(x, z, 2 * r, y0, y1) for x in (x0 + r, x1 - r) for z in (z0 + r, z1 - r)]
    return Manifold.batch_hull(pts)


def dovetail(half_base, half_top, h, y_base, length, extra_below=0.0):
    pts = [(-half_base, y_base - extra_below), (half_base, y_base - extra_below),
           (half_base, y_base), (half_top, y_base + h),
           (-half_top, y_base + h), (-half_base, y_base)]
    return Manifold.extrude(CrossSection([pts]), length)


def tie_anchor(xc, zc):
    """Kablo bagi koprusu: arka duvarda, x yonunde tunel."""
    blk = box(xc - 15, xc + 15, Y_IN0 - 0.5, Y_IN0 + 5, zc - 3.5, zc + 3.5)   # 30 mm genis
    tun = box(xc - 15.5, xc + 15.5, Y_IN0 + 1.2, Y_IN0 + 3.4, zc - 1.9, zc + 1.9)
    return blk - tun


def esp_carrier():
    """Tasiyici pertinaksin duzlemi (y) ve alt/ust kenari (z)."""
    py = Y_IN0 + PB_GAP
    zb = Z_ELEC + 3.0
    return py, zb, zb + PB_H + PB_CLR


def pocket_rim(x0, x1, y0, y1, z, h=1.6, w=1.2):
    outer = box(x0 - w, x1 + w, y0 - w, y1 + w, z - 0.1, z + h)
    return outer - box(x0, x1, y0, y1, z - 1, z + h + 1)


# ---------------- GOVDE ----------------
def make_body():
    shell = rounded_rect_prism(-W_OUT / 2, W_OUT / 2, 0, D_BODY, 0, H_BODY, R_CORNER)
    body = shell - box(-XI, XI, Y_IN0, D_BODY + 1, Z_FLOOR, H_BODY + 1)

    # tavan: sadece kapak kanalinin arkasina kadar (kapak ustten girer)
    body = body + box(-XI, XI, Y_IN0 - 0.1, Y_COVER_IN, Z_TOPIN, H_BODY)

    # hazne ara duvarlari (one kadar, kapaga 0.45 bosluk)
    y_div_end = Y_COVER_IN - 0.2
    div1 = box(-XI, XI, Y_IN0 - 0.1, y_div_end, Z_DIV1, Z_ELEC)
    div2 = box(-XI, XI, Y_IN0 - 0.1, y_div_end, Z_DIV2, Z_BATT)
    sens_div = box(-T_DIV / 2, T_DIV / 2, Y_IN0 - 0.1, y_div_end, Z_FLOOR - 0.1, Z_DIV1 + 0.1)
    # kablo gecis centikleri (arka koselerde)
    div1 = div1 - box(-XI - 1, -XI + 10, Y_IN0 - 1, Y_IN0 + 7, Z_DIV1 - 1, Z_ELEC + 1)
    div1 = div1 - box(XI - 10, XI + 1, Y_IN0 - 1, Y_IN0 + 7, Z_DIV1 - 1, Z_ELEC + 1)
    # pil tarafi kablo gecisi: rahat kablolama icin arka duvardan kapaga kadar boydan boya acik
    div2 = div2 - box(XI - 12, XI + 1, Y_IN0 - 1, y_div_end + 1, Z_DIV2 - 1, Z_BATT + 1)
    # sensor ara duvarinin ust-arka kosesi: DHT22 ve alev kablolari sag kanaldan sol bolmeye gecer
    # (sol arka centik ESP32 kizaginin altinda kaldigi icin kablolar hep sag arka koseden iner)
    sens_div = sens_div - box(-T_DIV, T_DIV, Y_IN0 - 1, Y_IN0 + 7, Z_DIV1 - 8, Z_DIV1 + 1)
    body = union([body, div1, div2, sens_div])

    # ---- kapak kanallari (yan duvarlar + taban) ----
    g_y0, g_y1 = Y_COVER_IN, Y_GROOVE1
    z_g = T_BOT - GROOVE_D
    body = body - box(-XI - GROOVE_D, XI + GROOVE_D, g_y0, g_y1, z_g, H_BODY + 1)
    # kanalin onundeki acik kisim (ic genislik kadar)
    body = body - box(-XI, XI, g_y1 - 0.1, D_BODY + 1, Z_FLOOR, H_BODY + 1)

    # ---- arka duvar: disi kirlangickuyruk kanallari ----
    hb = DT_BASE / 2 + DT_CLR
    slope = (DT_TOP - DT_BASE) / 2 / DT_H
    hdepth = DT_H + DT_CLR
    ht = hb + slope * hdepth
    for sx in (-DT_X, DT_X):
        ch = dovetail(hb, ht, hdepth, 0.0, H_BODY - DT_STOP + 1, extra_below=1.0)
        body = body - ch.translate((sx, 0, -1))
        # kilit vidasi deligi (pil haznesinden)
        body = body - cyl_y(sx, Z_BATT + LOCK_DZ, 3.4, -1, Y_IN0 + 1)
    # arka yuz bosaltma ceplari (kanallarin arasi ve disi), plaka sadece kanal seritlerine dayanir
    m = 2.5
    for x0, x1 in ((-DT_X + ht + m, DT_X - ht - m),
                   (DT_X + ht + m, XI), (-XI, -DT_X - ht - m)):
        body = body - box(x0, x1, -1, BACK_POCKET, 6, H_BODY - 6)

    # ---- sensor haznesi havalandirma ----
    for z in np.arange(Z_FLOOR + 8, Z_DIV1 - 3, 8):   # yan duvar yariklari
        for x0, x1 in ((-W_OUT / 2 - 1, -XI + 0.1), (XI - 0.1, W_OUT / 2 + 1)):
            body = body - box(x0, x1, Y_IN0 + 8, Y_COVER_IN - 8, z - 2, z + 2)
    for x in (-27, -19, -11, 11, 19, 27):              # taban yariklari (+ su tahliyesi)
        body = body - box(x - 2, x + 2, Y_IN0 + 6, Y_COVER_IN - 6, -1, Z_FLOOR + 1)

    # sensor modulleri icin kablo bagi kopruleri
    body = union([body] + [tie_anchor(xc, zc) for xc in (-17.0, 17.0)   # ara duvar (x +-1.25) ile kose kablo kanali (x>33) arasi
                           for zc in (Z_FLOOR + 12, Z_FLOOR + H_SENS - 12)])

    # alev sensoru kizagi (-x yan duvarinda, DHT22 bolmesi)
    x_out = FL_X + 1.6 + FL_CLR + 1.5
    back_rail = box(-XI - 0.1, x_out, FL_Y0 - 2.0, FL_Y0 + 1.2, Z_FLOOR - 0.1, FL_RAIL_TOP)
    back_rail = back_rail - box(FL_X - FL_CLR, FL_X + 1.6 + FL_CLR, FL_Y0 - FL_CLR, FL_Y0 + 2, FL_ZB, FL_RAIL_TOP + 1)
    # on ray sadece PCB hizasinda: altinda bukulen diyota yer kalsin
    front_rail = box(-XI - 0.1, x_out, FL_Y1 - 1.2, FL_Y1 + 2.0, FL_ZB - 1.5, FL_RAIL_TOP)
    front_rail = front_rail - box(FL_X - FL_CLR, FL_X + 1.6 + FL_CLR, FL_Y1 - 2, FL_Y1 + FL_CLR, FL_ZB, FL_RAIL_TOP + 1)
    body = union([body, back_rail, front_rail])

    # ---- elektronik haznesi ----
    # tasiyici pertinaks kizagi: pertinaks sagdan surulur, ESP32 onundeki disi header'lara takilir
    py, zb, zt = esp_carrier()
    x0, x1 = -XI - 0.1, -XI + PB_L + 1
    rails = []
    for z_edge, sgn in ((zb, -1), (zt, 1)):
        rh = 3.0 if sgn < 0 else min(3.0, Z_DIV2 - z_edge + 0.1)
        zr0, zr1 = (z_edge - rh, z_edge) if sgn < 0 else (z_edge, z_edge + rh)
        rails.append(box(x0, x1, Y_IN0 - 0.1, py + 4, zr0, zr1))
        lip = (z_edge, z_edge + 1.5) if sgn < 0 else (z_edge - 1.5, z_edge)
        rails.append(box(x0, x1, py + 1.6 + 0.4, py + 4, *lip))          # on dudak
        rails.append(box(x0, x1, py - 1.4, py - 0.3, *lip))              # arka dudak
    body = union([body] + rails)
    # ESP32 USB deligi (sol duvar): kart header ustunde, USB ucu sol duvara bakar
    y_usb = py + 1.6 + FHDR_H + 1.6 + 1.5
    z_usb = (zb + zt) / 2
    zu = z_usb + USB_HOLE_UP
    body = body - box(-W_OUT / 2 - 1, -XI + 0.5, y_usb - USB_HOLE_W / 2, y_usb + USB_HOLE_W / 2,
                      zu - USB_HOLE_H / 2, zu + USB_HOLE_H / 2)

    # TP4056 cebi (sag, tabanda) + USB-C deligi sag duvarda
    tp_x0, tp_y0 = XI - TP_L, Y_IN0 + TP_DY
    body = body + pocket_rim(tp_x0, XI + 0.5, tp_y0, tp_y0 + TP_W + 0.5, Z_ELEC)
    y_c = tp_y0 + (TP_W + 0.5) / 2
    body = body - box(XI - 1, W_OUT / 2 + 1, y_c - USBC_W / 2, y_c + USBC_W / 2, Z_ELEC + 1, Z_ELEC + 1 + USBC_H)
    # MT3608 cebi (sol, tabanda)
    mt_x0 = -XI + 2
    body = body + pocket_rim(mt_x0, mt_x0 + MT_L + 0.5, Y_IN0 + 22, Y_IN0 + 22 + MT_W + 0.5, Z_ELEC)

    # ---- pil haznesi: 2x18650 yatagi icin bos hazne ----
    # (yatak tavana yakin oldugu icin anten elektronik haznesinin sag duvarina alindi)
    body = body - cyl_x(Y_IN0 + 32, Z_DIV2 - ANT_DZ, ANT_D, XI - 1, W_OUT / 2 + 1)
    # guc anahtari deligi (sag duvar, TP4056 USB-C deliginin ustu)
    body = body - cyl_x(Y_IN0 + SW_DY, Z_ELEC + SW_DZ, SW_D, XI - 1, W_OUT / 2 + 1)
    # kapak kilit vidasi pilot deligi (tavan on orta)
    body = body - cyl_z(0, Y_COVER_IN - 5, 2.5, Z_TOPIN - 1, H_BODY + 1)
    return body


# ---------------- ARKA PLAKA ----------------
def make_backplate():
    h = H_BODY + 2 * BP_MARGIN
    z_body0 = BP_MARGIN   # govde alt kenari plakada bu yukseklikte
    # koseleri yuvarlatilmis plaka (x-z duzleminde)
    plate = Manifold.extrude(
        CrossSection.batch_hull([CrossSection.circle(6, SEG).translate((x, z))
                                 for x in (-BP_W / 2 + 6, BP_W / 2 - 6)
                                 for z in (6, h - 6)]), BP_T
    ).rotate((90, 0, 0))  # x-z duzlemi, y: 0 -> -BP_T
    rails = []
    rail_len = H_BODY - DT_STOP
    for sx in (-DT_X, DT_X):
        r = dovetail(DT_BASE / 2, DT_TOP / 2, DT_H, 0.0, rail_len, extra_below=0.5)
        r = r.translate((sx, 0, z_body0))
        r = r - cyl_y(sx, z_body0 + Z_BATT + LOCK_DZ, 2.5, -3, DT_H + 1)   # kilit vidasi pilotu
        rails.append(r)
    plate = union([plate] + rails)
    cut = []
    # kayis / kelepce: her yan kenarda iki dikey yarik, arasindaki kopruden gecer
    # (govdenin disinda kaldigi icin govde surulurken kayisa takilmaz)
    xi_slot = W_OUT / 2 + 3.5
    xo_slot = xi_slot + STRAP_T + 4.0
    for zc in (h * 0.22, h * 0.78):
        for xs in (xi_slot, xo_slot):
            for sgn in (-1, 1):
                x0 = sgn * xs if sgn > 0 else -xs - STRAP_T
                cut.append(slot_y(x0, x0 + STRAP_T, zc - STRAP_W / 2, zc + STRAP_W / 2, -BP_T - 1, 1))
    # havsali vida delikleri (orta eksen, ust ve alt): M4 gomme bas
    for zc in (14.0, h - 14.0):
        cut.append(cyl_y(0, zc, 4.5, -BP_T - 1, 1))
        cut.append(Manifold.cylinder(2.3, 2.25, 4.6, SEG).rotate((-90, 0, 0)).translate((0, -2.25, zc)))
    # hafifletme pencereleri (raylarin arasi ve disi), aralarinda kaburgalar
    n_win = 3
    z0w, z1w, rib = 24.0, h - 24.0, 6.0
    seg = (z1w - z0w - rib * (n_win - 1)) / n_win
    for i in range(n_win):
        za = z0w + i * (seg + rib)
        for x0, x1 in ((-DT_X + DT_BASE / 2 + 6, DT_X - DT_BASE / 2 - 6),
                       (DT_X + DT_BASE / 2 + 4, xi_slot - 4), (-xi_slot + 4, -DT_X - DT_BASE / 2 - 4)):
            cut.append(slot_y(x0, x1, za, za + seg, -BP_T - 1, 1))
    plate = plate - union(cut)
    return plate.translate((0, 0, -z_body0))  # govde koordinatina hizala


# ---------------- ON KAPAK ----------------
def make_cover():
    y0 = Y_COVER_IN + CLR
    y1 = y0 + COVER_T
    xw = XI + GROOVE_D - CLR
    z0 = T_BOT - GROOVE_D + CLR
    plate = box(-xw, xw, y0, y1, z0, H_BODY)
    # ust flans: tavanin ustune oturur, yagmur sapkasi gibi one tasar
    flange = rounded_rect_prism(-W_OUT / 2, W_OUT / 2, Y_COVER_IN - 12, y1, H_BODY, H_BODY + 2.4, 2)
    cover = plate + flange
    cover = cover - cyl_z(0, Y_COVER_IN - 5, 3.4, H_BODY - 1, H_BODY + 5)

    holes = []
    # sensor bolgesi: buyuk dikey yariklar
    n = int((2 * XI - 8) // SENS_SLOT_PITCH)
    xs = (np.arange(n) - (n - 1) / 2) * SENS_SLOT_PITCH
    zs0, zs1 = Z_FLOOR + 5, Z_DIV1 - 5
    for x in xs:
        r = SENS_SLOT_W / 2
        z_start = zs0
        if abs(x - FL_WIN_X) < r + FL_WIN_D / 2 + 2:   # alev penceresinin ustunden basla
            z_start = FL_WIN_Z + FL_WIN_D / 2 + 4
        slot = Manifold.hull(cyl_y(x, z_start + r, SENS_SLOT_W, y0 - 1, y1 + 1)
                             + cyl_y(x, zs1 - r, SENS_SLOT_W, y0 - 1, y1 + 1))
        holes.append(slot)
    # alev sensoru penceresi
    holes.append(cyl_y(FL_WIN_X, FL_WIN_Z, FL_WIN_D, y0 - 1, y1 + 1))
    # elektronik bolgesi: yuvarlak delik izgarasi (sasirtmali)
    p = ELEC_HOLE_PITCH
    zz = np.arange(Z_ELEC + 7, Z_DIV2 - 5, p * 0.866)
    for i, z in enumerate(zz):
        off = 0 if i % 2 == 0 else p / 2
        for x in np.arange(-XI + 7 + off, XI - 6, p):
            holes.append(cyl_y(x, z, ELEC_HOLE_D, y0 - 1, y1 + 1))
    if BATT_ZONE_HOLES:
        for x in np.arange(-XI + 8, XI - 7, p):
            holes.append(cyl_y(x, Z_BATT + H_BATT / 2, ELEC_HOLE_D, y0 - 1, y1 + 1))
    return cover - union(holes)


# ---------------- DISA AKTARIM ----------------
def write_stl(man, path):
    mesh = man.to_mesh()
    v = np.asarray(mesh.vert_properties)[:, :3].astype(np.float32)
    t = np.asarray(mesh.tri_verts)
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    n = np.cross(b - a, c - a)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    with open(path, "wb") as f:
        f.write(b"orman-yangini-kutu".ljust(80, b" "))
        f.write(struct.pack("<I", len(t)))
        data = np.zeros(len(t), dtype=[("n", "<f4", 3), ("a", "<f4", 3), ("b", "<f4", 3),
                                       ("c", "<f4", 3), ("attr", "<u2")])
        data["n"], data["a"], data["b"], data["c"] = n, a, b, c
        f.write(data.tobytes())


def on_bed(man):
    """Parcayi baski tablasina oturt (min z = 0, x-y ortala)."""
    (x0, y0, z0, x1, y1, z1) = man.bounding_box()
    return man.translate((-(x0 + x1) / 2, -(y0 + y1) / 2, -z0))


def build():
    return make_body(), make_backplate(), make_cover()


if __name__ == "__main__":
    here = os.path.dirname(os.path.abspath(__file__))
    out = os.path.join(here, "stl")
    os.makedirs(out, exist_ok=True)
    body, plate, cover = build()
    # baski yonleri: govde arka yuzu tablada, plaka raylari yukarida, kapak dis yuzu tablada
    write_stl(on_bed(body.rotate((90, 0, 0))), os.path.join(out, "govde.stl"))
    write_stl(on_bed(plate.rotate((90, 0, 0))), os.path.join(out, "arka_plaka.stl"))
    write_stl(on_bed(cover.rotate((-90, 0, 0))), os.path.join(out, "on_kapak.stl"))
    print(f"Govde dis olcu: {W_OUT:.1f} x {D_BODY:.1f} x {H_BODY:.1f} mm (G x D x Y)")
    for name, m in (("govde", body), ("arka_plaka", plate), ("on_kapak", cover)):
        print(f"{name}: hacim {m.volume() / 1000:.1f} cm3, ucgen {m.num_tri()}")
