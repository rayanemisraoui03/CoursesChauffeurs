// Carte (MapLibre + fonds de carte gratuits OpenFreeMap / OpenStreetMap)
import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { CENTER, boundsOf } from "../lib/geo.js";

const STYLE = "https://tiles.openfreemap.org/styles/liberty";
const FONT = ["Noto Sans Regular"];
const empty = { type: "FeatureCollection", features: [] };

function zoneFeatures(zones, selected, faint) {
  return {
    type: "FeatureCollection",
    features: zones.map((z) => ({
      type: "Feature",
      geometry: z.geom,
      properties: { id: z.id, name: z.name, color: z.color, sel: z.id === selected ? 1 : 0, faint: faint ? 1 : 0 },
    })),
  };
}

/**
 * zones      : zones affichées (cliquables)
 * refZones   : zones affichées en pointillés (repère, non cliquables)
 * cars       : [{ id, name, lng, lat, lost }]
 * me         : [lng, lat] position du téléphone
 * route      : [[lng, lat], …] trajet calculé
 * drawPts    : points d'une zone en cours de dessin
 * selected   : id de la zone sélectionnée
 * onZone(id) / onMapClick([lng, lat])
 * fitKey     : change → recadrer sur les zones
 * follow     : garder la position centrée (guidage)
 */
export default function MapView({ zones = [], refZones = [], cars = [], me, route, drawPts, selected, onZone, onMapClick, fitKey, follow, height = 360 }) {
  const box = useRef(null);
  const map = useRef(null);
  const [ready, setReady] = useState(false);
  const cb = useRef({});
  cb.current = { onZone, onMapClick, drawing: !!drawPts };

  useEffect(() => {
    const m = new maplibregl.Map({
      container: box.current, style: STYLE, center: CENTER, zoom: 10.3,
      attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false,
    });
    m.touchZoomRotate.disableRotation();
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    m.on("load", () => {
      for (const id of ["ref", "zones", "route", "draw", "me", "cars"]) m.addSource(id, { type: "geojson", data: empty });
      m.addLayer({ id: "ref-line", type: "line", source: "ref", paint: { "line-color": ["get", "color"], "line-width": 1.5, "line-dasharray": [2, 2], "line-opacity": 0.7 } });
      m.addLayer({ id: "zones-fill", type: "fill", source: "zones", filter: ["==", ["geometry-type"], "Polygon"],
        paint: { "fill-color": ["get", "color"], "fill-opacity": ["case", ["==", ["get", "sel"], 1], 0.45, 0.22] } });
      m.addLayer({ id: "zones-line", type: "line", source: "zones", filter: ["!=", ["geometry-type"], "Point"],
        paint: { "line-color": ["case", ["==", ["get", "sel"], 1], "#13202a", ["get", "color"]], "line-width": ["case", ["==", ["get", "sel"], 1], 3.5, 2] } });
      m.addLayer({ id: "zones-point", type: "circle", source: "zones", filter: ["==", ["geometry-type"], "Point"],
        paint: { "circle-color": ["get", "color"], "circle-radius": 7, "circle-stroke-color": "#fff", "circle-stroke-width": 2 } });
      m.addLayer({ id: "zones-label", type: "symbol", source: "zones",
        layout: { "text-field": ["get", "name"], "text-font": FONT, "text-size": 13, "symbol-placement": "point" },
        paint: { "text-color": "#13202a", "text-halo-color": "#ffffff", "text-halo-width": 2 } });
      m.addLayer({ id: "route-casing", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 9 } });
      m.addLayer({ id: "route-line", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#1a73e8", "line-width": 6 } });
      m.addLayer({ id: "draw-fill", type: "fill", source: "draw", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#f2b705", "fill-opacity": 0.3 } });
      m.addLayer({ id: "draw-line", type: "line", source: "draw", filter: ["!=", ["geometry-type"], "Point"], paint: { "line-color": "#f2b705", "line-width": 3, "line-dasharray": [2, 1] } });
      m.addLayer({ id: "draw-pts", type: "circle", source: "draw", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-color": "#f2b705", "circle-radius": 6, "circle-stroke-color": "#13202a", "circle-stroke-width": 2 } });
      m.addLayer({ id: "me-halo", type: "circle", source: "me", paint: { "circle-color": "#1a73e8", "circle-radius": 18, "circle-opacity": 0.2 } });
      m.addLayer({ id: "me-dot", type: "circle", source: "me", paint: { "circle-color": "#1a73e8", "circle-radius": 8, "circle-stroke-color": "#fff", "circle-stroke-width": 3 } });
      m.addLayer({ id: "cars-dot", type: "circle", source: "cars",
        paint: { "circle-color": ["case", ["==", ["get", "lost"], 1], "#8d9ea9", "#0f3d4c"], "circle-radius": 13, "circle-stroke-color": "#fff", "circle-stroke-width": 3 } });
      m.addLayer({ id: "cars-label", type: "symbol", source: "cars",
        layout: { "text-field": ["get", "name"], "text-font": FONT, "text-size": 13, "text-offset": [0, -1.9], "text-allow-overlap": true },
        paint: { "text-color": "#13202a", "text-halo-color": "#ffffff", "text-halo-width": 2 } });
      setReady(true);
    });
    m.on("click", (e) => {
      if (cb.current.drawing) { cb.current.onMapClick?.([e.lngLat.lng, e.lngLat.lat]); return; }
      const f = m.queryRenderedFeatures(e.point, { layers: ["zones-fill", "zones-line", "zones-point"] });
      if (f.length && cb.current.onZone) {
        // la plus petite zone touchée (celle dessinée par-dessus)
        cb.current.onZone(f[f.length - 1].properties.id);
      } else cb.current.onMapClick?.([e.lngLat.lng, e.lngLat.lat]);
    });
    m.on("mouseenter", "zones-fill", () => { if (cb.current.onZone) m.getCanvas().style.cursor = "pointer"; });
    m.on("mouseleave", "zones-fill", () => { m.getCanvas().style.cursor = ""; });
    map.current = m;
    return () => m.remove();
  }, []);

  const set = (id, data) => map.current?.getSource(id)?.setData(data);

  useEffect(() => { if (ready) set("zones", zoneFeatures(zones, selected)); }, [ready, zones, selected]);
  useEffect(() => { if (ready) set("ref", zoneFeatures(refZones, null, true)); }, [ready, refZones]);
  useEffect(() => {
    if (!ready) return;
    set("me", me ? { type: "Feature", geometry: { type: "Point", coordinates: me }, properties: {} } : empty);
    if (follow && me) map.current.easeTo({ center: me, zoom: Math.max(map.current.getZoom(), 15), duration: 600 });
  }, [ready, me, follow]);
  useEffect(() => {
    if (!ready) return;
    set("route", route?.length ? { type: "Feature", geometry: { type: "LineString", coordinates: route }, properties: {} } : empty);
    if (route?.length && !follow) {
      const xs = route.map((p) => p[0]), ys = route.map((p) => p[1]);
      map.current.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 50, duration: 600 });
    }
  }, [ready, route]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ready) return;
    const pts = drawPts || [];
    const feats = pts.map((p) => ({ type: "Feature", geometry: { type: "Point", coordinates: p }, properties: {} }));
    if (pts.length >= 3) feats.unshift({ type: "Feature", geometry: { type: "Polygon", coordinates: [[...pts, pts[0]]] }, properties: {} });
    else if (pts.length === 2) feats.unshift({ type: "Feature", geometry: { type: "LineString", coordinates: pts }, properties: {} });
    set("draw", { type: "FeatureCollection", features: feats });
  }, [ready, drawPts]);
  useEffect(() => {
    if (!ready) return;
    set("cars", { type: "FeatureCollection", features: cars.map((c) => ({
      type: "Feature", geometry: { type: "Point", coordinates: [c.lng, c.lat] }, properties: { name: c.name, lost: c.lost ? 1 : 0 },
    })) });
  }, [ready, cars]);
  useEffect(() => {
    if (!ready || fitKey === undefined) return;
    const b = boundsOf([...zones, ...refZones]);
    if (b) map.current.fitBounds(b, { padding: 30, duration: 500, maxZoom: 14 });
  }, [ready, fitKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={box} className="mapbox" style={{ height }} />;
}
