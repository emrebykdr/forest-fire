"""
Sensor dugumu ve kamera kutusunu etkilesimli 3B sayfa olarak disa aktarir: onizleme_3d.html
  python gorsel.py
"""
import base64
import json
import os

import numpy as np

import bilesenler
import kamera
import kutu

HERE = os.path.dirname(os.path.abspath(__file__))


def pack(man, h, d):
    """Manifold -> three.js koordinatlari (y yukari), govde merkezli, base64."""
    mesh = man.to_mesh()
    v = np.asarray(mesh.vert_properties)[:, :3].astype(np.float64)
    t = np.asarray(mesh.tri_verts).astype(np.uint32)
    x, y, z = v[:, 0], v[:, 1], v[:, 2]
    tv = np.stack([x, z - h / 2, -(y - d / 2)], axis=1).astype(np.float32)
    idx = t.astype(np.uint16) if len(tv) < 65536 else t
    return {"p": base64.b64encode(tv.tobytes()).decode(),
            "i": base64.b64encode(idx.tobytes()).decode(),
            "w": 16 if idx.dtype == np.uint16 else 32}


def product(mod, comps, explode):
    body, plate, cover = mod.build()
    h, d = mod.H_BODY, mod.D_BODY
    items = [
        dict(n="Gövde", c="#dfe3e6", g="body", **pack(body, h, d)),
        dict(n="Arka plaka", c="#8f989f", g="plate", **pack(plate, h, d)),
        dict(n="Ön kapak", c="#eef1f3", g="cover", **pack(cover, h, d)),
    ]
    for c in comps:
        items.append(dict(n=c["name"], c=c["color"], g="comp", m=c["metal"], **pack(c["man"], h, d)))
    vol = (body.volume() + plate.volume() + cover.volume()) / 1000
    meta = {"w": round(mod.W_OUT, 1), "d": round(d, 1), "h": round(h, 1), "vol": round(vol), "exp": explode}
    return {"meta": meta, "items": items}


def main():
    data = {"node": product(kutu, bilesenler.make_components(), [70, 80]),
            "cam": product(kamera, kamera.make_components(), [30, 38])}
    html = open(os.path.join(HERE, "gorsel_sablon.html"), encoding="utf8").read()
    blob = json.dumps(data, separators=(",", ":")).replace("</", "<\\/")
    html = html.replace("__DATA__", blob)
    out = os.path.join(HERE, "onizleme_3d.html")
    open(out, "w", encoding="utf8").write(html)
    print(out, f"{len(html) / 1024:.0f} KB")


if __name__ == "__main__":
    main()
