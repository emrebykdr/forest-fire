"""
Kutunun icine yerlesen elektronigin temsili modelleri (gorsellestirme ve sigma kontrolu icin).
Olculer yaygin modullere gore yaklasiktir; kutu.py'deki parametrelerden konum alir.
"""
from manifold3d import Manifold

from kutu import (ESP_H, ESP_LEN, FHDR_H, PB_H, PB_L, TP_DY, esp_carrier, FL_PCB_L, FL_WIN_X, FL_X, FL_Y0, FL_Y1, FL_ZB,
                  H_SENS, ANT_DZ, HOLDER_H, HOLDER_L, HOLDER_W, MT_L, MT_W, SEG, SW_DY, SW_DZ, T_DIV,
                  TP_L, TP_W, W_OUT, XI, Y_COVER_IN, Y_IN0, Z_BATT, Z_DIV2, Z_ELEC, Z_FLOOR,
                  box, cyl_x, cyl_y, cyl_z)

PCB_BLUE, PCB_BLACK, PCB_GREEN = "#1f56b3", "#1b2026", "#2f7d4a"
SILVER, GOLD, BLACK, WHITE = "#b9bec4", "#c9a227", "#18191b", "#eceae4"


def part(name, color, man, metal=False):
    return {"name": name, "color": color, "metal": metal, "man": man}


def esp32():
    n = "ESP32 DevKit (WROOM-32U)"
    nb = "Taşıyıcı pertinaks + dişi header"
    pyb, zpb, zpt = esp_carrier()
    xp0 = -XI + 0.3
    parts = [part(nb, "#c9a46a", box(xp0, xp0 + PB_L, pyb, pyb + 1.6, zpb + 0.2, zpb + PB_H + 0.2))]
    zc = (zpb + zpt) / 2
    x0, x1 = -XI + 1.5, -XI + 1.5 + ESP_LEN
    zb, zt = zc - ESP_H / 2, zc + ESP_H / 2
    yh0 = pyb + 1.6
    for zr in (zb + 1.45, zt - 1.45):                                            # disi header'lar
        parts.append(part(nb, BLACK, box(x0 + 3, x1 - 3, yh0, yh0 + FHDR_H, zr - 1.27, zr + 1.27)))
    py = yh0 + FHDR_H                                                            # ESP32 kart arka yuzu
    parts += [
        part(n, PCB_BLACK, box(x0, x1, py, py + 1.6, zb, zt)),
        part(n, SILVER, box(x1 - 20, x1 - 1.5, py + 1.6, py + 4.8, zc - 9, zc + 9), True),   # modul kapagi
        part(n, SILVER, box(x0 - 0.8, x0 + 5.5, py + 1.6, py + 4.6, zc - 4, zc + 4), True),  # USB
    ]
    return parts


def dht22():
    n = "DHT22 sıcaklık-nem"
    xc, zc = -XI / 2, Z_FLOOR + H_SENS / 2 + 2
    y0 = Y_IN0 + 5
    parts = [part(n, PCB_GREEN, box(xc - 9, xc + 9, y0, y0 + 1.6, Z_FLOOR + 8, Z_FLOOR + H_SENS - 8)),
             part(n, WHITE, box(xc - 7.5, xc + 7.5, y0 + 1.6, y0 + 9.3, zc - 12.5, zc + 12.5))]
    for i in range(5):   # on yuzdeki izgara yariklari
        z = zc - 9 + i * 4
        parts.append(part(n, "#9c9a93", box(xc - 5.5, xc + 5.5, y0 + 9.2, y0 + 9.6, z, z + 1.6)))
    return parts


def mq2():
    n = "MQ-2 gaz sensörü"
    xc, zc = XI / 2, Z_FLOOR + H_SENS / 2
    y0 = Y_IN0 + 5
    return [
        part(n, PCB_BLUE, box(xc - 11, xc + 11, y0, y0 + 1.6, zc - 16, zc + 16)),
        part(n, "#6b3b1f", cyl_y(xc, zc + 4, 20, y0 + 1.6, y0 + 4.6)),              # bakalit taban
        part(n, "#8e959c", cyl_y(xc, zc + 4, 18.5, y0 + 4.6, y0 + 17.6), True),     # celik ag kapak
        part(n, BLACK, box(xc - 6, xc + 6, y0 + 1.6, y0 + 4, zc - 15, zc - 12.5)),
    ]


def divider_board():
    n = "Gerilim bölücü (10k/20k)"
    x0 = T_DIV / 2
    return [part(n, PCB_GREEN, box(x0, x0 + 1.6, Y_IN0 + 22, Y_IN0 + 44, Z_FLOOR + 6, Z_FLOOR + 22)),
            part(n, "#d8c08a", box(x0 + 1.6, x0 + 3.8, Y_IN0 + 26, Y_IN0 + 36, Z_FLOOR + 10, Z_FLOOR + 12.2)),
            part(n, "#d8c08a", box(x0 + 1.6, x0 + 3.8, Y_IN0 + 26, Y_IN0 + 36, Z_FLOOR + 15, Z_FLOOR + 17.2))]


def flame():
    n = "Alev sensörü (LM393, IR)"
    zt = FL_ZB + FL_PCB_L
    yd = FL_Y0 + 6.8
    return [
        part(n, PCB_BLUE, box(FL_X, FL_X + 1.6, FL_Y0, FL_Y1, FL_ZB, zt)),
        part(n, BLACK, box(FL_X + 1.6, FL_X + 3.2, FL_Y0 + 4, FL_Y1 - 4, FL_ZB + 13, FL_ZB + 19)),
        part(n, "#2d63d0", box(FL_X + 1.6, FL_X + 8, FL_Y0 + 3.5, FL_Y0 + 10.5, FL_ZB + 21, FL_ZB + 28)),
        part(n, BLACK, box(FL_X + 1.6, FL_X + 4.1, FL_Y0 + 2, FL_Y1 - 2, zt - 2.5, zt)),
        part(n, SILVER, box(FL_X + 1.6, FL_WIN_X, yd - 0.3, yd + 0.3, FL_ZB - 5, FL_ZB), True),  # bukulu bacak
        part(n, "#2a2a30", cyl_y(FL_WIN_X, FL_ZB - 5, 5, yd, Y_COVER_IN - 2.5)),                  # IR diyot
    ]


def battery():
    n = "2×18650 pil yatağı (paralel)"
    y0 = Y_IN0 + 2.5
    x0, x1 = -HOLDER_L / 2, HOLDER_L / 2
    zc = Z_BATT + 2 + 9.3
    parts = [part(n, BLACK, box(x0, x1, y0, y0 + HOLDER_W, Z_BATT, Z_BATT + 2)),
             part(n, BLACK, box(x0, x0 + 2.5, y0, y0 + HOLDER_W, Z_BATT, Z_BATT + HOLDER_H)),
             part(n, BLACK, box(x1 - 2.5, x1, y0, y0 + HOLDER_W, Z_BATT, Z_BATT + HOLDER_H)),
             part(n, BLACK, box(x0, x1, y0 + HOLDER_W / 2 - 0.8, y0 + HOLDER_W / 2 + 0.8, Z_BATT, Z_BATT + 8))]
    for yc in (y0 + HOLDER_W / 4, y0 + 3 * HOLDER_W / 4):
        parts.append(part(n, "#1d7f73", cyl_x(yc, zc, 18.5, -32.5, 32.5)))           # hucre
        parts.append(part(n, SILVER, cyl_x(yc, zc, 8, 32.5, 34), True))              # + kutup
        parts.append(part(n, SILVER, box(x0 + 2.5, x0 + 5.5, yc - 4, yc + 4, zc - 4, zc + 4), True))  # yay
    return parts


def tp4056():
    n = "TP4056 USB-C şarj"
    y0 = Y_IN0 + TP_DY
    yc = y0 + TP_W / 2
    return [part(n, PCB_BLUE, box(XI - TP_L, XI - 0.3, y0, y0 + TP_W, Z_ELEC + 0.4, Z_ELEC + 2)),
            part(n, SILVER, box(XI - 7.5, XI - 0.3, yc - 4.5, yc + 4.5, Z_ELEC + 2, Z_ELEC + 5.2), True),
            part(n, BLACK, box(XI - 18, XI - 13, yc - 3, yc + 3, Z_ELEC + 2, Z_ELEC + 3.2))]


def mt3608():
    n = "MT3608 5 V yükseltici"
    x0, y0 = -XI + 2, Y_IN0 + 22
    return [part(n, PCB_BLUE, box(x0, x0 + MT_L, y0, y0 + MT_W, Z_ELEC + 0.4, Z_ELEC + 2)),
            part(n, "#2d63d0", box(x0 + 22, x0 + 32, y0 + 4, y0 + 13, Z_ELEC + 2, Z_ELEC + 7)),
            part(n, BLACK, box(x0 + 8, x0 + 16, y0 + 4.5, y0 + 12.5, Z_ELEC + 2, Z_ELEC + 6))]


def switch():
    n = "Güç anahtarı (MTS-102)"
    ys, zs = Y_IN0 + SW_DY, Z_ELEC + SW_DZ
    xo = W_OUT / 2
    nut = Manifold.cylinder(2, 4.6, 4.6, 6).rotate((0, 90, 0)).translate((xo, ys, zs))
    lever = Manifold.cylinder(11, 1.6, 1.0, SEG).rotate((0, 70, 0)).translate((xo + 6, ys, zs))
    return [part(n, "#3a3d42", box(XI - 13, XI, ys - 4, ys + 4, zs - 6.5, zs + 6.5)),
            part(n, SILVER, cyl_x(ys, zs, 6, xo, xo + 6), True),
            part(n, SILVER, nut, True),
            part(n, SILVER, lever, True)]


def antenna():
    n = "2.4 GHz anten (RP-SMA)"
    ya, za = Y_IN0 + 32, Z_DIV2 - ANT_DZ
    xo = W_OUT / 2
    nut_in = Manifold.cylinder(2.5, 5, 5, 6).rotate((0, 90, 0)).translate((XI - 2.5, ya, za))
    return [part(n, GOLD, nut_in, True),
            part(n, GOLD, cyl_x(ya, za, 8, xo, xo + 9), True),
            part(n, "#141414", cyl_x(ya, za, 10, xo + 9, xo + 19)),
            part(n, "#141414", cyl_z(xo + 14, ya, 10, za, za + 100)),
            part(n, "#141414", Manifold.sphere(5, SEG).translate((xo + 14, ya, za + 100)))]


def make_components():
    out = []
    for f in (esp32, dht22, mq2, divider_board, flame, battery, tp4056, mt3608, switch, antenna):
        out += f()
    return out
