"""
Ham ve islenmis veri.
  ham:      veri/ham/GUN.jsonl  -> gelen her mesaj, degistirilmeden, sadece sona eklenir
  islenmis: veri/veri.sqlite    -> olcum ve olay tablolari (kalite bayrakli, ham satira bagli)
"""
import json
import os
import sqlite3
import threading
from datetime import datetime, timezone

SEMA = """
CREATE TABLE IF NOT EXISTS olcum (
  id INTEGER PRIMARY KEY,
  dugum TEXT NOT NULL, boot INTEGER, seq INTEGER, ms INTEGER,
  ts INTEGER,            -- dugumun gonderdigi olcum ani (UTC ms, 0 = saat yok)
  ts_duz INTEGER,        -- duzeltilmis olcum ani (saatsiz mesajlar sonradan doldurulur)
  alis INTEGER NOT NULL, -- sunucuya varis (UTC ms)
  T REAL, H REAL, alev_mv INTEGER, gaz_mv INTEGER, gaz_modul TEXT, isinma INTEGER,
  rssi INTEGER, gazY INTEGER, alevY INTEGER, olcut INTEGER, duzey TEXT,
  kalite TEXT NOT NULL,  -- IYI ya da virgulle ayrilmis bayraklar
  kaynak TEXT, ham_dosya TEXT, ham_satir INTEGER, isleme_surumu INTEGER
);
CREATE INDEX IF NOT EXISTS olcum_dugum_alis ON olcum(dugum, alis);
CREATE TABLE IF NOT EXISTS olay (
  id INTEGER PRIMARY KEY,
  dugum TEXT, boot INTEGER, ms INTEGER, ts INTEGER, alis INTEGER NOT NULL,
  tur TEXT NOT NULL, ayrinti TEXT, kaynak TEXT, ham_dosya TEXT, ham_satir INTEGER
);
CREATE INDEX IF NOT EXISTS olay_alis ON olay(alis);
"""

OLCUM_ALAN = ["T", "H", "alev_mv", "gaz_mv", "gaz_modul", "isinma", "rssi", "gazY", "alevY", "olcut", "duzey"]


class HamYazici:
    """Gunluk JSONL dosyasina ekler, satir numarasini dondurur."""

    def __init__(self, klasor: str):
        self.klasor = klasor
        os.makedirs(klasor, exist_ok=True)
        self.gun = None
        self.satir = 0
        self.kilit = threading.Lock()

    def yaz(self, alis: int, tur: str, govde: str, kaynak: str) -> tuple[str, int]:
        gun = datetime.fromtimestamp(alis / 1000, timezone.utc).strftime("%Y-%m-%d")
        with self.kilit:
            yol = os.path.join(self.klasor, gun + ".jsonl")
            if gun != self.gun:
                self.gun = gun
                self.satir = 0
                if os.path.exists(yol):
                    with open(yol, encoding="utf8") as f:
                        self.satir = sum(1 for _ in f)
            with open(yol, "a", encoding="utf8") as f:
                f.write(json.dumps({"alis": alis, "tur": tur, "kaynak": kaynak, "satir": govde},
                                   ensure_ascii=False) + "\n")
            self.satir += 1
            return gun + ".jsonl", self.satir


class Veritabani:
    def __init__(self, yol: str):
        os.makedirs(os.path.dirname(yol), exist_ok=True)
        self.db = sqlite3.connect(yol, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.executescript(SEMA)
        self.kilit = threading.Lock()

    def olcum_ekle(self, m, alis, ts_duz, kalite, kaynak, ham, surum) -> int:
        with self.kilit:
            c = self.db.execute(
                "INSERT INTO olcum (dugum,boot,seq,ms,ts,ts_duz,alis," + ",".join(OLCUM_ALAN) +
                ",kalite,kaynak,ham_dosya,ham_satir,isleme_surumu) VALUES (" + ",".join("?" * (7 + len(OLCUM_ALAN) + 5)) + ")",
                [m["id"], m["boot"], m["seq"], m["ms"], m.get("ts") or 0, ts_duz, alis] +
                [m.get(a) for a in OLCUM_ALAN] + [kalite, kaynak, ham[0], ham[1], surum])
            self.db.commit()
            return c.lastrowid

    def geri_doldur(self, dugum, boot, fark):
        with self.kilit:
            self.db.execute("UPDATE olcum SET ts_duz = ms + ?, kalite = REPLACE(REPLACE(REPLACE(kalite, ',SAATSIZ', ''), 'SAATSIZ,', ''), 'SAATSIZ', 'IYI') "
                            "WHERE dugum=? AND boot=? AND ts_duz IS NULL", (fark, dugum, boot))
            self.db.commit()

    def olay_ekle(self, dugum, boot, ms, ts, alis, tur, ayrinti, kaynak, ham) -> int:
        with self.kilit:
            c = self.db.execute(
                "INSERT INTO olay (dugum,boot,ms,ts,alis,tur,ayrinti,kaynak,ham_dosya,ham_satir) VALUES (?,?,?,?,?,?,?,?,?,?)",
                (dugum, boot, ms, ts, alis, tur, json.dumps(ayrinti, ensure_ascii=False), kaynak,
                 ham[0] if ham else None, ham[1] if ham else None))
            self.db.commit()
            return c.lastrowid

    def sorgu(self, sql, arg=()):
        with self.kilit:
            return [dict(r) for r in self.db.execute(sql, arg).fetchall()]
