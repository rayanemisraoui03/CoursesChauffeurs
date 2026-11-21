import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase.js";
import { niceError } from "../lib/data.js";
import { toast } from "./Shell.jsx";

const when = (d) => new Date(d).toLocaleString("fr-CA", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// Nombre de messages non lus (pour la pastille rouge)
export async function countUnread(driverId) {
  const [{ data: msgs }, { data: reads }] = await Promise.all([
    supabase.from("messages").select("id").order("send_at", { ascending: false }).limit(100),
    supabase.from("message_reads").select("message_id").eq("driver_id", driverId),
  ]);
  const read = new Set((reads || []).map((r) => r.message_id));
  return (msgs || []).filter((m) => !read.has(m.id)).length;
}

export default function MessagesScreen({ profile, onRead }) {
  const [list, setList] = useState(null);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.from("messages").select("id, to_driver, body, send_at")
        .order("send_at", { ascending: false }).limit(100);
      if (error) { toast(niceError(error)); setList([]); return; }
      setList(data);
      const { data: reads } = await supabase.from("message_reads").select("message_id").eq("driver_id", profile.id);
      const read = new Set((reads || []).map((r) => r.message_id));
      const unread = data.filter((m) => !read.has(m.id)).map((m) => ({ message_id: m.id, driver_id: profile.id }));
      // upsert « ignorer les doublons » : un message déjà marqué lu ailleurs ne bloque pas les autres
      if (unread.length) await supabase.from("message_reads").upsert(unread, { onConflict: "message_id,driver_id", ignoreDuplicates: true });
      onRead?.();
    })();
  }, [profile.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (list === null) return <div className="empty">Chargement…</div>;
  if (!list.length) return <div className="empty">Aucun message du gestionnaire pour le moment.</div>;
  return list.map((m) => (
    <div className="msg" key={m.id}>
      <div className="h"><span>{m.to_driver ? "Gestionnaire → vous" : "Gestionnaire → tous les chauffeurs"}</span><span>{when(m.send_at)}</span></div>
      <div>{m.body}</div>
    </div>
  ));
}
