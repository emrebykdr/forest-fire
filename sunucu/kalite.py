"""
Veri kalitesi: her olcume bayrak koyar, hicbir veriyi silmez.
Kurallar yazilim_mimarisi.md Bolum 2'deki tablolardan gelir. Esikler baslangic degeridir.
"""
from dataclasses import dataclass, field

ISLEME_SURUMU = 1

GEC_MS = 30_000            # alis - ts bundan buyukse GEC
SIKISMIS_MS = 10 * 60_000  # DHT22 bu kadar sure ayni degerde kaldiysa SIKISMIS
KABLO_MS = 60_000          # ADC sinirda bu kadar sure kaldiysa KABLO_SUPHESI
ADC_ALT, ADC_UST = 30, 3100
SICRAMA_C = 5.0            # iki ardisik olcum arasinda T farki
SICRAMA_MS = 15_000
T_ARALIK = (-40.0, 80.0)
H_ARALIK = (0.0, 100.0)


@dataclass
class DugumIz:
    boot: int = -1
    seq: int = -1
    fark: int | None = None          # ts - ms, bu acilista ilk saatli mesajdan
    son_T: float | None = None
    son_T_ms: int = 0
    T_degisim_ms: int = 0            # T'nin son degistigi an (ms)
    H_son: float | None = None
    adc_sinir_bas: dict = field(default_factory=dict)  # "gaz"/"alev" -> sinirda kalmaya basladigi ms


class KaliteDenetci:
    def __init__(self):
        self.iz: dict[str, DugumIz] = {}

    def olcum(self, m: dict, alis: int) -> dict:
        """Donus: {'ts_duz', 'bayraklar', 'olaylar', 'geri_doldur'}"""
        d = self.iz.setdefault(m["id"], DugumIz())
        bayrak: list[str] = []
        olaylar: list[tuple[str, dict]] = []
        geri_doldur = None

        # yeniden baslama / sira
        if d.boot != -1 and m["boot"] != d.boot:
            olaylar.append(("YENIDEN_BASLADI", {"onceki_boot": d.boot, "yeni_boot": m["boot"]}))
            d.fark = None
            d.seq = -1
            d.adc_sinir_bas.clear()
            d.son_T = None
        if d.boot == m["boot"] and d.seq >= 0:
            if m["seq"] <= d.seq:
                bayrak.append("TEKRAR")
            elif m["seq"] > d.seq + 1:
                bayrak.append("ARALIK")
        d.boot = m["boot"]
        if "TEKRAR" not in bayrak:
            d.seq = max(d.seq, m["seq"])

        # zaman
        ts = m.get("ts") or 0
        if ts:
            if d.fark is None:
                d.fark = ts - m["ms"]
                geri_doldur = (m["id"], m["boot"], d.fark)   # ayni acilisin saatsiz satirlari duzeltilir
            ts_duz = ts
            if alis - ts > GEC_MS:
                bayrak.append("GEC")
        elif d.fark is not None:
            ts_duz = m["ms"] + d.fark
        else:
            ts_duz = None
            bayrak.append("SAATSIZ")

        # yanlis veri
        T, H = m.get("T"), m.get("H")
        if T is None or H is None:
            bayrak.append("EKSIK")
        else:
            if not (T_ARALIK[0] <= T <= T_ARALIK[1]) or not (H_ARALIK[0] <= H <= H_ARALIK[1]):
                bayrak.append("ARALIK_DISI")
            if d.son_T is not None and m["ms"] - d.son_T_ms <= SICRAMA_MS and abs(T - d.son_T) > SICRAMA_C:
                bayrak.append("SICRAMA")
            if d.son_T is None or T != d.son_T or H != d.H_son:
                d.T_degisim_ms = m["ms"]
            elif m["ms"] - d.T_degisim_ms >= SIKISMIS_MS:
                bayrak.append("SIKISMIS")
            d.son_T, d.son_T_ms, d.H_son = T, m["ms"], H

        for ad, alan in (("gaz", "gaz_mv"), ("alev", "alev_mv")):
            v = m.get(alan)
            if v is None:
                continue
            if v < ADC_ALT or v > ADC_UST:
                bas = d.adc_sinir_bas.setdefault(ad, m["ms"])
                if m["ms"] - bas >= KABLO_MS:
                    bayrak.append("KABLO_SUPHESI")
            else:
                d.adc_sinir_bas.pop(ad, None)

        if m.get("isinma"):
            bayrak.append("ISINMA")

        return {"ts_duz": ts_duz, "bayraklar": sorted(set(bayrak)), "olaylar": olaylar,
                "geri_doldur": geri_doldur}


# Alarm kararina / model egitimine girmeyen bayraklar
BAYAT = {"GEC", "TEKRAR", "SIKISMIS"}
YANLIS = {"EKSIK", "ARALIK_DISI", "KABLO_SUPHESI", "SICRAMA"}
BILGI = {"ARALIK", "SAATSIZ", "ISINMA"}
