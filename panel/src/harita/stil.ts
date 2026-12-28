import type { StyleSpecification, LayerSpecification, ExpressionSpecification } from "maplibre-gl"

/** OpenFreeMap (OpenStreetMap verisi, anahtarsiz) uzerine operasyon haritasi stili. */
const VEKTOR = "https://tiles.openfreemap.org/planet"
export const DEM = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
export const DEM_KAYNAK = '<a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noreferrer">Terrain Tiles (SRTM)</a>'

const ACIK = {
  zemin: "#f3f2ea", orman: "#bfd9b0", cayir: "#e2ebd2", tarim: "#efeedd", kaya: "#e6e3da", yerlesim: "#e6e1d8", su: "#9cc9e3",
  bina: "#d8d0c4", kasa: "#b9ac97", ana: "#f7c76b", ikincil: "#fbe3a6", yol: "#ffffff", patika: "#9a6b3c",
  yazi: "#26302b", yaziSoluk: "#5a665f", hale: "#ffffff", suYazi: "#2a6d92", sinir: "#8b8696", golge: "#5b5340", isik: "#ffffff",
}
const KOYU: typeof ACIK = {
  zemin: "#141b18", orman: "#1d3a2a", cayir: "#1a2a20", tarim: "#1b241d", kaya: "#232826", yerlesim: "#242a28", su: "#15384d",
  bina: "#2f3734", kasa: "#0c110f", ana: "#a87b2d", ikincil: "#73602f", yol: "#4b5752", patika: "#b88a55",
  yazi: "#e7ede9", yaziSoluk: "#a9b5af", hale: "#101613", suYazi: "#7fc0e2", sinir: "#7a7688", golge: "#000000", isik: "#5c7568",
}

const ad: ExpressionSpecification = ["coalesce", ["get", "name:tr"], ["get", "name"]]
const g = (...d: number[]): ExpressionSpecification => ["interpolate", ["exponential", 1.5], ["zoom"], ...d] as ExpressionSpecification
const sinif = (...s: string[]): ExpressionSpecification => ["match", ["get", "class"], s, true, false] as ExpressionSpecification

export function haritaStili(koyu: boolean): StyleSpecification {
  const r = koyu ? KOYU : ACIK
  const dolgu = (id: string, kaynak: string, filtre: ExpressionSpecification, renk: string, opak = 1): LayerSpecification => ({
    id, type: "fill", source: "omt", "source-layer": kaynak, filter: filtre, paint: { "fill-color": renk, "fill-opacity": opak },
  })
  const yol = (id: string, filtre: ExpressionSpecification, renk: string, en: ExpressionSpecification, minzoom = 5, ek: object = {}): LayerSpecification => ({
    id, type: "line", source: "omt", "source-layer": "transportation", filter: filtre, minzoom,
    layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": renk, "line-width": en, ...ek },
  })
  const yazi = (id: string, kaynak: string, filtre: ExpressionSpecification, boy: ExpressionSpecification, kalin: boolean, renk = r.yazi, minzoom = 0): LayerSpecification => ({
    id, type: "symbol", source: "omt", "source-layer": kaynak, filter: filtre, minzoom,
    layout: { "text-field": ad, "text-font": [kalin ? "Noto Sans Bold" : "Noto Sans Regular"], "text-size": boy, "text-max-width": 8 },
    paint: { "text-color": renk, "text-halo-color": r.hale, "text-halo-width": 1.4 },
  })
  const anaYol = sinif("motorway", "trunk", "primary")
  const ikincil = sinif("secondary", "tertiary")
  const kucuk = sinif("minor", "service")
  return {
    version: 8,
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: {
      omt: { type: "vector", url: VEKTOR },
      dem: { type: "raster-dem", tiles: [DEM], tileSize: 256, encoding: "terrarium", maxzoom: 13, attribution: DEM_KAYNAK },
      demArazi: { type: "raster-dem", tiles: [DEM], tileSize: 256, encoding: "terrarium", maxzoom: 13 },
      egim: { type: "raster", tiles: ["egim://{z}/{x}/{y}"], tileSize: 256, minzoom: 8, maxzoom: 13 },
    },
    layers: [
      { id: "zemin", type: "background", paint: { "background-color": r.zemin } },
      dolgu("cayir", "landcover", sinif("grass"), r.cayir),
      dolgu("tarim", "landcover", sinif("farmland"), r.tarim),
      dolgu("kaya", "landcover", sinif("rock", "ice", "sand"), r.kaya),
      dolgu("yerlesim", "landuse", sinif("residential", "suburb", "neighbourhood", "commercial", "industrial"), r.yerlesim),
      dolgu("orman", "landcover", sinif("wood"), r.orman),
      { id: "kabartma", type: "hillshade", source: "dem", paint: { "hillshade-exaggeration": koyu ? 0.55 : 0.42, "hillshade-shadow-color": r.golge, "hillshade-highlight-color": r.isik, "hillshade-accent-color": r.golge } },
      { id: "egim", type: "raster", source: "egim", layout: { visibility: "none" }, paint: { "raster-opacity": 0.6 } },
      dolgu("su", "water", ["!=", ["get", "brunnel"], "tunnel"], r.su),
      { id: "akarsu", type: "line", source: "omt", "source-layer": "waterway", paint: { "line-color": r.su, "line-width": g(8, 0.6, 14, 2.5) } },
      { id: "sinir", type: "line", source: "omt", "source-layer": "boundary", filter: ["all", ["<=", ["get", "admin_level"], 4], ["!=", ["get", "maritime"], 1]], paint: { "line-color": r.sinir, "line-width": 1, "line-dasharray": [4, 3], "line-opacity": 0.7 } },
      { id: "bina", type: "fill", source: "omt", "source-layer": "building", minzoom: 13, paint: { "fill-color": r.bina } },
      yol("orman-yolu", sinif("track", "path"), r.patika, g(11, 0.7, 14, 1.8, 18, 5), 11, { "line-dasharray": [3, 1.6] }),
      yol("kucuk-kasa", kucuk, r.kasa, g(12, 1, 14, 3.4, 18, 16), 12),
      yol("ikincil-kasa", ikincil, r.kasa, g(9, 1.4, 14, 5.4, 18, 22), 9),
      yol("ana-kasa", anaYol, r.kasa, g(6, 1.4, 14, 7.6, 18, 28), 6),
      yol("kucuk", kucuk, r.yol, g(12, 0.5, 14, 2.4, 18, 14), 12),
      yol("ikincil", ikincil, r.ikincil, g(8, 0.6, 14, 4, 18, 19), 8),
      yol("ana", anaYol, r.ana, g(5, 0.7, 14, 6, 18, 25), 5),
      { id: "yol-adi", type: "symbol", source: "omt", "source-layer": "transportation_name", minzoom: 11, layout: { "symbol-placement": "line", "text-field": ["coalesce", ["get", "name:tr"], ["get", "name"], ["get", "ref"]], "text-font": ["Noto Sans Regular"], "text-size": 11 }, paint: { "text-color": r.yaziSoluk, "text-halo-color": r.hale, "text-halo-width": 1.3 } },
      yazi("su-adi", "water_name", ["has", "name"], g(6, 11, 12, 15), false, r.suYazi),
      { id: "zirve", type: "symbol", source: "omt", "source-layer": "mountain_peak", minzoom: 10, layout: { "text-field": ["concat", "▲ ", ad, ["case", ["has", "ele"], ["concat", "\n", ["to-string", ["get", "ele"]], " m"], ""]], "text-font": ["Noto Sans Regular"], "text-size": 11 }, paint: { "text-color": r.yaziSoluk, "text-halo-color": r.hale, "text-halo-width": 1.3 } },
      yazi("mahalle", "place", sinif("hamlet", "suburb", "quarter", "neighbourhood", "isolated_dwelling"), g(11, 10, 15, 13), false, r.yaziSoluk, 12),
      yazi("koy", "place", sinif("village"), g(9, 10, 14, 15), false, r.yazi, 9.5),
      yazi("ilce", "place", sinif("town"), g(7, 11, 13, 19), true, r.yazi, 7),
      yazi("il", "place", sinif("city"), g(5, 12, 12, 23), true, r.yazi, 4),
      yazi("ulke", "place", sinif("country"), g(2, 11, 6, 18), true, r.yaziSoluk),
    ],
  }
}
