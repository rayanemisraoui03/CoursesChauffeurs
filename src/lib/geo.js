// Outils de géographie : zones, distances, point d'entrée le plus proche, import KML.
// Coordonnées au format GeoJSON : [longitude, latitude].

export const CENTER = [-75.70, 45.48]; // Gatineau / Ottawa

const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;

// Distance à vol d'oiseau en mètres
export function meters(a, b) {
  const dLat = rad(b[1] - a[1]), dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const km = (m) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`);
export const minutes = (s) => (s < 60 ? "moins d'une minute" : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${String(Math.round((s % 3600) / 60)).padStart(2, "0")}`);

function inRing([x, y], ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

function polygons(geom) {
  if (!geom) return [];
  if (geom.type === "Polygon") return [geom.coordinates];
  if (geom.type === "MultiPolygon") return geom.coordinates;
  return [];
}

// Le point est-il dans la zone ? (trous compris)
export function inZone(pt, zone) {
  return polygons(zone.geom).some((poly) => inRing(pt, poly[0]) && !poly.slice(1).some((h) => inRing(pt, h)));
}

// Dernière zone (la plus petite, dessinée par-dessus) qui contient le point
export function zoneAt(pt, zones) {
  const hits = zones.filter((z) => inZone(pt, z));
  if (!hits.length) return null;
  return hits.reduce((a, b) => (area(b) < area(a) ? b : a));
}

function area(zone) {
  let s = 0;
  for (const poly of polygons(zone.geom)) {
    const r = poly[0];
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
  }
  return Math.abs(s / 2);
}

// Point le plus proche sur le bord de la zone, légèrement à l'intérieur :
// c'est l'« entrée » de la zone vers laquelle on calcule le chemin.
export function entryPoint(pt, zone) {
  const geom = zone.geom;
  if (geom.type === "Point") return geom.coordinates;
  const lines = geom.type === "LineString" ? [geom.coordinates]
    : geom.type === "MultiLineString" ? geom.coordinates
    : polygons(geom).map((p) => p[0]);
  const k = Math.cos(rad(pt[1])); // projection locale (longitude rapprochée)
  let best = null, bd = Infinity, center = null;
  for (const line of lines) {
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1];
      const ax = a[0] * k, ay = a[1], bx = b[0] * k, by = b[1], px = pt[0] * k, py = pt[1];
      const dx = bx - ax, dy = by - ay;
      let t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1);
      t = Math.max(0, Math.min(1, t));
      const cx = ax + t * dx, cy = ay + t * dy;
      const d = (cx - px) ** 2 + (cy - py) ** 2;
      if (d < bd) { bd = d; best = [cx / k, cy]; }
    }
  }
  if (!best) return pt;
  if (polygons(geom).length) {
    // Avancer d'environ 40 m vers le centre de la zone, pour être bien dedans
    const ring = polygons(geom)[0][0];
    center = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
    const d = meters(best, center);
    if (d > 80) {
      const f = 40 / d;
      best = [best[0] + (center[0] - best[0]) * f, best[1] + (center[1] - best[1]) * f];
    }
  }
  return best;
}

export function boundsOf(zones) {
  const pts = [];
  const walk = (c) => (typeof c[0] === "number" ? pts.push(c) : c.forEach(walk));
  zones.forEach((z) => walk(z.geom.coordinates));
  if (!pts.length) return null;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]];
}

// ---------- Import du fichier KML exporté de Google My Maps ----------

const PALETTE = ["#3d8fd6", "#d9c22e", "#1fa5a5", "#c2185b", "#6fa83a", "#a0522d", "#66706f", "#174ea6", "#1b7f4a", "#e07a1f"];

// KML : aabbggrr → #rrggbb
function kmlColor(c) {
  const s = (c || "").trim();
  if (!/^[0-9a-f]{8}$/i.test(s)) return null;
  return "#" + s.slice(6, 8) + s.slice(4, 6) + s.slice(2, 4);
}

function coordsOf(text) {
  return (text || "").trim().split(/\s+/).map((t) => t.split(",").slice(0, 2).map(Number))
    .filter((p) => p.length === 2 && p.every(Number.isFinite));
}

const kids = (el, name) => Array.from(el.getElementsByTagName(name));
const first = (el, name) => el.getElementsByTagName(name)[0] || null;
const text = (el, name) => first(el, name)?.textContent?.trim() || "";

export function parseKml(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  if (first(doc, "parsererror")) throw new Error("Ce fichier n'est pas un KML valide.");

  // Couleurs des styles (Style et StyleMap)
  const styles = {};
  for (const st of kids(doc, "Style")) {
    const id = st.getAttribute("id");
    const poly = first(st, "PolyStyle"), line = first(st, "LineStyle"), icon = first(st, "IconStyle");
    const c = kmlColor(text(poly || st, "color")) || kmlColor(text(line || st, "color")) || kmlColor(text(icon || st, "color"));
    if (id && c) styles[id] = c;
  }
  for (const sm of kids(doc, "StyleMap")) {
    const id = sm.getAttribute("id");
    const normal = kids(sm, "Pair").find((p) => text(p, "key") === "normal");
    const url = normal ? text(normal, "styleUrl").replace(/^#/, "") : "";
    if (id && styles[url]) styles[id] = styles[url];
  }
  const colorFor = (pm, i) => {
    const url = text(pm, "styleUrl").replace(/^#/, "");
    if (styles[url]) return styles[url];
    const m = url.match(/-([0-9A-F]{6})-/i); // ex. poly-0288D1-1200-77-nodesc
    return m ? "#" + m[1].toLowerCase() : PALETTE[i % PALETTE.length];
  };

  const out = [];
  kids(doc, "Placemark").forEach((pm, i) => {
    const name = text(pm, "name") || `Zone ${i + 1}`;
    const color = colorFor(pm, i);
    const polys = kids(pm, "Polygon").map((pg) => {
      const outer = coordsOf(text(first(pg, "outerBoundaryIs") || pg, "coordinates"));
      const holes = kids(pg, "innerBoundaryIs").map((ib) => coordsOf(text(ib, "coordinates")));
      return [outer, ...holes].filter((r) => r.length >= 4);
    }).filter((p) => p.length);
    let geom = null;
    if (polys.length === 1) geom = { type: "Polygon", coordinates: polys[0] };
    else if (polys.length > 1) geom = { type: "MultiPolygon", coordinates: polys };
    else {
      const ls = kids(pm, "LineString").map((l) => coordsOf(text(l, "coordinates"))).filter((l) => l.length >= 2);
      // Une ligne fermée (début = fin) dessinée dans My Maps est une zone : on la remplit
      const closed = (l) => l.length >= 4 && meters(l[0], l[l.length - 1]) < 30;
      if (ls.length === 1 && closed(ls[0])) geom = { type: "Polygon", coordinates: [[...ls[0].slice(0, -1), ls[0][0]]] };
      else if (ls.length === 1) geom = { type: "LineString", coordinates: ls[0] };
      else if (ls.length > 1) geom = { type: "MultiLineString", coordinates: ls };
      else {
        const pt = first(pm, "Point");
        const c = pt ? coordsOf(text(pt, "coordinates"))[0] : null;
        if (c) geom = { type: "Point", coordinates: c };
      }
    }
    if (geom) out.push({ name: name.slice(0, 80), color, geom });
  });
  if (!out.length && first(doc, "NetworkLink")) {
    throw new Error("Ce fichier contient seulement un lien vers la carte, pas les zones. Dans My Maps, exportez de nouveau en DÉCOCHANT « Garder les données à jour avec un lien réseau KML » et en cochant « Exporter au format .KML ».");
  }
  if (!out.length) throw new Error("Aucune zone trouvée dans ce fichier.");
  return out;
}

// Accepte .kml, ou .kmz (zip) : on demande alors le .kml
export async function readKmlFile(file) {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (head[0] === 0x50 && head[1] === 0x4b) {
    throw new Error("C'est un fichier .KMZ. Dans My Maps, cochez « Exporter au format .KML » et décochez « Garder les données à jour avec un lien réseau KML » avant de télécharger.");
  }
  return parseKml(await file.text());
}
