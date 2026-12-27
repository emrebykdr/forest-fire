"""
ESP32-CAM kamera kutusu (parametrik) - pilli, disaridan beslenebilir, anahtarli

Parcalar (stl/kamera_*.stl):
  kamera_govde.stl       Iki bolme: sag kamera + elektronik, sol 1x18650 pil yatagi
  kamera_arka_plaka.stl  Agaca/direge baglanan plaka, tek kirlangickuyruk ray
  kamera_on_kapak.stl    Ustten surulen on kapak, konik lens penceresi

Yerlesim (kutuya onden bakinca; +x solda kalir):
  sol bolme : 1x18650 pil yatagi, dik durur
  sag ust   : ESP32-CAM, disi header'li soket pertinaksina takili (MB programlayici kutuda DEGIL;
              yazilim tezgahta MB ile ya da OTA ile yuklenir)
  sag alt   : MT3608 arka duvarda dik, TP4056 tabanda; USB-C ve guc anahtari sag yan duvarda

Guc yolu:
  18650 -> TP4056 B+/B-  ;  TP4056 OUT+ -> anahtar -> MT3608 IN+  ;  MT3608 OUT (5.0 V) -> ESP32-CAM 5V/GND
  Disaridan besleme: USB-C'ye 5 V adaptor takilinca pil sarj olur ve kamera calismaya devam eder.
  Anahtar kapaliyken de USB-C'den sarj olur.

Montaj:
  1) Plakayi agaca bagla (yan yarik ciftleri veya 4 havsali M4).
  2) Govdeyi yukaridan raya sur, ust-ortadaki delikten M3x8 sac vidasiyla kilitle.
  3) Kapagi ustten sur, M3x6 ile kilitle.

Calistirma: python kamera.py   (kutu.py ile ayni klasorde)
"""
import os

from manifold3d import CrossSection, Manifold

from kutu import box, cyl_x, cyl_y, cyl_z, dovetail, on_bed, rounded_rect_prism, slot_y, union, write_stl

SEG = 48

# ---------------- PARAMETRELER ----------------
CAM_W, CAM_H = 27.2, 40.5   # ESP32-CAM PCB (x, z); soket pertinaksi ayni boyda
STACK_GAP = 3.0             # arka duvar ile soket pertinaksi arasi kopuk bant
SOCK_T, HDR, CAM_T = 1.6, 8.5, 1.6
CAM_FRONT = 10.0            # ESP32-CAM PCB onunden lens ucuna
LENS_GAP = 2.0              # lens ucu - kapak ic yuzu
LENS_DZ = 29.0              # kart alt kenarindan lens merkezine (olc ve duzelt)
WIN_IN, WIN_OUT = 16.0, 22.0

# Pin yerleri (AI-Thinker; kart SD yuvasi USTTE, lens bakana donuk): 5V sol sutunun EN USTU, altinda GND
PIN_P, PIN_DX, PIN_TOP = 2.54, 11.43, 35.6   # adim, sutun-eksen mesafesi, 5V pininin alt kenardan yuksekligi

CAM_BAY = CAM_W + 2 * 1.4   # sag bolme genisligi
ELEC_H = 44.0               # sag alt: MT3608 (dik, 37 mm) + TP4056 (tabanda)
BOARD_Z0 = 2.0              # kart alt kenari raf ustunden
TOP_SPACE = 9.0

HOLDER_L, HOLDER_W, HOLDER_D = 80.0, 22.0, 21.0   # 1x18650 yatak (boy z, en x, derinlik y)
BAT_BAY = HOLDER_W + 2.0

TP_L, TP_W = 28.0, 17.0
MT_L, MT_W = 37.0, 17.0
SW_D = 6.2                  # MTS-102 (12 mm buton icin 12.2)

T_SIDE, T_BACK, T_BOT, T_TOP, T_DIV = 3.0, 6.0, 4.0, 3.0, 2.0
R_CORNER = 2.5
COVER_T, CLR, GROOVE_D, FRONT_LIP = 2.0, 0.25, 1.5, 2.0

DT_BASE, DT_TOP, DT_H, DT_CLR, DT_STOP = 8.0, 12.0, 3.5, 0.3, 5.0
RAIL_X = -2.0
BP_T, BP_MARGIN = 4.0, 8.0
STRAP_W, STRAP_T = 22.0, 3.5

# ---------------- TURETILEN ----------------
W = CAM_BAY + T_DIV + BAT_BAY
XI = W / 2
X_CAM0, X_CAM1 = -XI, -XI + CAM_BAY          # sag bolme
X_DIV1 = X_CAM1 + T_DIV
XC = (X_CAM0 + X_CAM1) / 2                   # kamera ekseni
XB = (X_DIV1 + XI) / 2                       # pil ekseni
D = STACK_GAP + SOCK_T + HDR + CAM_T + CAM_FRONT + LENS_GAP
Z_FLOOR = T_BOT
Z_SHELF = Z_FLOOR + ELEC_H
Z_B0 = Z_SHELF + T_DIV + BOARD_Z0
Z_B1 = Z_B0 + CAM_H
Z_TOPIN = Z_B1 + TOP_SPACE
H_BODY = Z_TOPIN + T_TOP
Y_IN0 = T_BACK
Y_SOCK = Y_IN0 + STACK_GAP
Y_CAM = Y_SOCK + SOCK_T + HDR
Y_COVER_IN = Y_IN0 + D
GW = COVER_T + 2 * CLR
Y_GROOVE1 = Y_COVER_IN + GW
D_BODY = Y_GROOVE1 + FRONT_LIP
W_OUT = W + 2 * T_SIDE
LENS_Z = Z_B0 + LENS_DZ
LOCK_Z = Z_TOPIN - 3.5
BP_W = W_OUT + 2 * (3.5 + STRAP_T + 4.0 + STRAP_T + 3.0)
# elektronik yerlesimi
MT_Y0 = Y_IN0 + 2.0                          # MT3608 PCB arka yuzu (kopuk bant)
MT_Z0 = Z_FLOOR + 6.0
TP_Y0 = Y_IN0 + 7.0                          # TP4056 tabanda (MT3608 PCB alt ucunun altindan gecer)
TP_YC = TP_Y0 + TP_W / 2
SW_Y, SW_Z = Y_IN0 + 19.0, Z_FLOOR + 28.0


def make_body():
    body = rounded_rect_prism(-W_OUT / 2, W_OUT / 2, 0, D_BODY, 0, H_BODY, R_CORNER)
    body = body - box(-XI, XI, Y_IN0, D_BODY + 1, Z_FLOOR, H_BODY + 1)
    body = body + box(-XI, XI, Y_IN0 - 0.1, Y_COVER_IN, Z_TOPIN, H_BODY)          # tavan
    y_end = Y_COVER_IN - 0.3
    # bolme duvari (kamera | pil), alt-arkada kablo centigi
    div = box(X_CAM1, X_DIV1, Y_IN0 - 0.1, y_end, Z_FLOOR - 0.1, Z_TOPIN + 0.1)
    div = div - box(X_CAM1 - 1, X_DIV1 + 1, Y_IN0 - 1, Y_IN0 + 6, Z_FLOOR + 2, Z_FLOOR + 10)
    # kamera rafi (elektronik ile kamera arasi), arka kosede kablo centigi
    shelf = box(X_CAM0, X_CAM1 + 0.1, Y_IN0 - 0.1, y_end, Z_SHELF, Z_SHELF + T_DIV)
    shelf = shelf - box(X_CAM1 - 9, X_CAM1 + 1, Y_IN0 - 1, Y_IN0 + 6, Z_SHELF - 1, Z_SHELF + T_DIV + 1)
    body = union([body, div, shelf])
    # kapak kanallari
    body = body - box(-XI - GROOVE_D, XI + GROOVE_D, Y_COVER_IN, Y_GROOVE1, T_BOT - GROOVE_D, H_BODY + 1)
    body = body - box(-XI, XI, Y_GROOVE1 - 0.1, D_BODY + 1, Z_FLOOR, H_BODY + 1)
    # kart yigini tirnaklari (kamera bolmesinin kenarlarinda, alt ve ust)
    tabs = []
    for x0, x1 in ((X_CAM0 - 0.1, X_CAM0 + 4), (X_CAM1 - 4, X_CAM1 + 0.1)):
        tabs.append(box(x0, x1, Y_IN0 - 0.1, y_end, Z_SHELF + T_DIV - 0.1, Z_B0))
        tabs.append(box(x0, x1, Y_IN0 - 0.1, y_end, Z_B1 + 1.0, Z_TOPIN + 0.1))
    body = union([body] + tabs)
    # disi kirlangickuyruk kanali
    hb = DT_BASE / 2 + DT_CLR
    hdepth = DT_H + DT_CLR
    ht = hb + (DT_TOP - DT_BASE) / 2 / DT_H * hdepth
    body = body - dovetail(hb, ht, hdepth, 0.0, H_BODY - DT_STOP + 1, extra_below=1.0).translate((RAIL_X, 0, -1))
    body = body - cyl_y(RAIL_X, LOCK_Z, 3.4, -1, Y_IN0 + 1)
    # sag yan duvar: TP4056 USB-C (tabanda) + guc anahtari
    body = body - box(-W_OUT / 2 - 1, -XI + 0.5, TP_YC - 6, TP_YC + 6, Z_FLOOR + 0.5, Z_FLOOR + 8.5)
    body = body - cyl_x(SW_Y, SW_Z, SW_D, -W_OUT / 2 - 1, -XI + 0.5)
    # havalandirma: kamera bolmesinde iki yanda alt/ust yariklar (pil bolmesi kapali)
    for z in (Z_B0 + 4, Z_B0 + 10, Z_TOPIN - 12, Z_TOPIN - 6):
        body = body - box(-W_OUT / 2 - 1, -XI + 0.1, Y_IN0 + 6, Y_COVER_IN - 5, z - 1.5, z + 1.5)
    for z in (Z_FLOOR + 13, Z_FLOOR + 20):                                       # elektronik bolumu
        body = body - box(-W_OUT / 2 - 1, -XI + 0.1, Y_IN0 + 3, Y_IN0 + 13, z - 1.5, z + 1.5)
    # kapak kilit vidasi pilotu
    body = body - cyl_z(RAIL_X, Y_COVER_IN - 4, 2.5, Z_TOPIN - 1, H_BODY + 1)
    return body


def make_backplate():
    h = H_BODY + 2 * BP_MARGIN
    plate = Manifold.extrude(
        CrossSection.batch_hull([CrossSection.circle(5, SEG).translate((x, z))
                                 for x in (-BP_W / 2 + 5, BP_W / 2 - 5) for z in (5, h - 5)]),
        BP_T).rotate((90, 0, 0))
    rail = dovetail(DT_BASE / 2, DT_TOP / 2, DT_H, 0.0, H_BODY - DT_STOP, extra_below=0.5)
    rail = rail.translate((RAIL_X, 0, BP_MARGIN)) - cyl_y(RAIL_X, BP_MARGIN + LOCK_Z, 2.5, -3, DT_H + 1)
    plate = plate + rail
    cut = []
    xi_slot = W_OUT / 2 + 3.5
    xo_slot = xi_slot + STRAP_T + 4.0
    for zc in (h * 0.25, h * 0.75):
        for xs in (xi_slot, xo_slot):
            for sgn in (-1, 1):
                x0 = xs if sgn > 0 else -xs - STRAP_T
                cut.append(slot_y(x0, x0 + STRAP_T, zc - STRAP_W / 2, zc + STRAP_W / 2, -BP_T - 1, 1))
    for zc in (16.0, h - 16.0):          # havsali M4, rayin iki yaninda
        for xc in (RAIL_X - 16.0, RAIL_X + 16.0):
            cut.append(cyl_y(xc, zc, 4.5, -BP_T - 1, 1))
            cut.append(Manifold.cylinder(2.3, 2.25, 4.6, SEG).rotate((-90, 0, 0)).translate((xc, -2.25, zc)))
    plate = plate - union(cut)
    return plate.translate((0, 0, -BP_MARGIN))


def make_cover():
    y0 = Y_COVER_IN + CLR
    y1 = y0 + COVER_T
    xw = XI + GROOVE_D - CLR
    cover = box(-xw, xw, y0, y1, T_BOT - GROOVE_D + CLR, H_BODY)
    cover = cover + rounded_rect_prism(-W_OUT / 2, W_OUT / 2, Y_COVER_IN - 9, y1, H_BODY, H_BODY + 2.0, 2)
    cover = cover - cyl_z(RAIL_X, Y_COVER_IN - 4, 3.4, H_BODY - 1, H_BODY + 5)
    cone = Manifold.cylinder(COVER_T + 0.2, WIN_IN / 2, WIN_OUT / 2, SEG).rotate((-90, 0, 0))
    return cover - cone.translate((XC, y0 - 0.1, LENS_Z))


def build():
    return make_body(), make_backplate(), make_cover()


def make_components():
    """Temsili elektronik (gorsellestirme ve sigma kontrolu icin)."""
    def part(name, color, man, metal=False):
        return {"name": name, "color": color, "metal": metal, "man": man}
    x0, x1 = XC - CAM_W / 2, XC + CAM_W / 2
    ycf = Y_CAM + CAM_T
    lens_tip = ycf + CAM_FRONT
    so, cam, ov = "Soket pertinaks (dişi header)", "ESP32-CAM", "OV2640 kamera"
    bat, tp, mt, sw = "1×18650 pil yatağı", "TP4056 USB-C şarj", "MT3608 5 V yükseltici", "Güç anahtarı (MTS-102)"
    yb0 = Y_IN0 + 2.0
    zb0 = Z_FLOOR + (Z_TOPIN - Z_FLOOR - HOLDER_L) / 2
    zp0, zp1 = Z_B0 + PIN_TOP - 7 * PIN_P - 1.27, Z_B0 + PIN_TOP + 1.27
    xo = -W_OUT / 2
    nut = Manifold.cylinder(2, 4.6, 4.6, 6).rotate((0, -90, 0)).translate((xo, SW_Y, SW_Z))
    lever = Manifold.cylinder(11, 1.6, 1.0, SEG).rotate((0, -110, 0)).translate((xo - 6, SW_Y, SW_Z))
    return [
        part(so, "#c9a46a", box(x0, x1, Y_SOCK, Y_SOCK + SOCK_T, Z_B0, Z_B1)),
        part(so, "#18191b", box(XC - PIN_DX - 1.25, XC - PIN_DX + 1.25, Y_SOCK + SOCK_T, Y_CAM, zp0, zp1)),
        part(so, "#18191b", box(XC + PIN_DX - 1.25, XC + PIN_DX + 1.25, Y_SOCK + SOCK_T, Y_CAM, zp0, zp1)),
        part(cam, "#1b2026", box(x0, x1, Y_CAM, ycf, Z_B0, Z_B1)),
        part(cam, "#b9bec4", box(XC - 9, XC + 9, Y_CAM - 3.1, Y_CAM, Z_B0 + 1, Z_B0 + 26.5), True),    # ESP32-S arkada
        part(cam, "#b9bec4", box(XC - 7, XC + 7, ycf, ycf + 2, Z_B1 - 14.5, Z_B1), True),              # microSD ustte
        part(cam, "#e9e6dc", box(XC - 8.5, XC + 8.5, ycf, ycf + 2, Z_B0 + 11.5, Z_B0 + 17)),            # kamera soketi
        part(cam, "#f2e6b0", box(XC - 12.4, XC - 9.4, ycf, ycf + 1.2, Z_B0 + 8, Z_B0 + 11)),           # flas LED
        part(ov, "#2a2a30", box(XC - 4.5, XC + 4.5, ycf + 3.2, lens_tip - 3, LENS_Z - 4.5, LENS_Z + 4.5)),
        part(ov, "#141414", cyl_y(XC, LENS_Z, 8, lens_tip - 3, lens_tip)),
        part(ov, "#3d5a80", cyl_y(XC, LENS_Z, 4, lens_tip - 0.1, lens_tip + 0.2), True),
        part(bat, "#18191b", box(XB - HOLDER_W / 2, XB + HOLDER_W / 2, yb0, yb0 + 2, zb0, zb0 + HOLDER_L)),
        part(bat, "#18191b", box(XB - HOLDER_W / 2, XB + HOLDER_W / 2, yb0, yb0 + HOLDER_D, zb0, zb0 + 2.5)),
        part(bat, "#18191b", box(XB - HOLDER_W / 2, XB + HOLDER_W / 2, yb0, yb0 + HOLDER_D, zb0 + HOLDER_L - 2.5, zb0 + HOLDER_L)),
        part(bat, "#1d7f73", cyl_z(XB, yb0 + 2 + 9.3, 18.5, zb0 + 6, zb0 + 71)),
        part(bat, "#b9bec4", cyl_z(XB, yb0 + 2 + 9.3, 8, zb0 + 71, zb0 + 72.5), True),
        part(mt, "#1f56b3", box(XC - MT_W / 2, XC + MT_W / 2, MT_Y0, MT_Y0 + 1.6, MT_Z0, MT_Z0 + MT_L)),
        part(mt, "#2d63d0", box(XC - 4.5, XC + 4.5, MT_Y0 + 1.6, MT_Y0 + 6.6, MT_Z0 + 22, MT_Z0 + 32)),
        part(mt, "#18191b", box(XC - 4, XC + 4, MT_Y0 + 1.6, MT_Y0 + 5.6, MT_Z0 + 8, MT_Z0 + 16)),
        part(tp, "#1f56b3", box(-XI + 0.3, -XI + TP_L, TP_Y0, TP_Y0 + TP_W, Z_FLOOR + 0.4, Z_FLOOR + 2)),
        part(tp, "#b9bec4", box(-XI + 0.3, -XI + 7.5, TP_YC - 4.5, TP_YC + 4.5, Z_FLOOR + 2, Z_FLOOR + 5.2), True),
        part(sw, "#3a3d42", box(-XI, -XI + 13, SW_Y - 4, SW_Y + 4, SW_Z - 6.5, SW_Z + 6.5)),
        part(sw, "#b9bec4", cyl_x(SW_Y, SW_Z, 6, xo - 6, xo), True),
        part(sw, "#b9bec4", nut, True),
        part(sw, "#b9bec4", lever, True),
    ]


if __name__ == "__main__":
    here = os.path.dirname(os.path.abspath(__file__))
    out = os.path.join(here, "stl")
    os.makedirs(out, exist_ok=True)
    body, plate, cover = build()
    write_stl(on_bed(body.rotate((90, 0, 0))), os.path.join(out, "kamera_govde.stl"))
    write_stl(on_bed(plate.rotate((90, 0, 0))), os.path.join(out, "kamera_arka_plaka.stl"))
    write_stl(on_bed(cover.rotate((-90, 0, 0))), os.path.join(out, "kamera_on_kapak.stl"))
    print(f"Kamera kutusu dis olcu: {W_OUT:.1f} x {D_BODY:.1f} x {H_BODY:.1f} mm (G x D x Y)")
    print(f"Arka plaka: {BP_W:.0f} x {H_BODY + 2 * BP_MARGIN:.0f} mm")
    for name, m in (("govde", body), ("arka_plaka", plate), ("on_kapak", cover)):
        print(f"{name}: hacim {m.volume() / 1000:.1f} cm3")
