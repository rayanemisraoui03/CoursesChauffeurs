import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabase.js";

const SEND_EVERY_MS = 15000;

/**
 * Suit la position GPS du téléphone quand `active` est vrai.
 * Si `share` est vrai (chauffeur en service), envoie la position au serveur
 * toutes les 15 secondes. Rien n'est envoyé hors service.
 */
export function useGps(active, share) {
  const [pos, setPos] = useState(null);
  const [error, setError] = useState("");
  const lastSent = useRef(0);
  const shareRef = useRef(share);
  shareRef.current = share;

  useEffect(() => {
    if (!active) return;
    if (!("geolocation" in navigator)) { setError("Ce téléphone ne donne pas sa position."); return; }
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const pt = [p.coords.longitude, p.coords.latitude];
        setPos(pt);
        setError("");
        const now = Date.now();
        if (shareRef.current && now - lastSent.current > SEND_EVERY_MS) {
          lastSent.current = now;
          supabase.rpc("report_location", { p_lat: pt[1], p_lng: pt[0], p_acc: p.coords.accuracy }).then(() => {});
        }
      },
      (e) => setError(e.code === 1
        ? "Position refusée. Autorisez la localisation pour cette application dans les réglages du téléphone."
        : "Position introuvable pour le moment."),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [active]);

  // Quand on passe en service, envoyer tout de suite la prochaine position
  useEffect(() => { if (share) lastSent.current = 0; }, [share]);

  return { pos, error };
}
