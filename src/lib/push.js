import { supabase } from "./supabase.js";

const KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY;

function keyBytes(b64) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isInstalled = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;

// État actuel des notifications sur ce téléphone
export async function pushStatus() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return isIos() && !isInstalled() ? "ios-install" : "unsupported";
  }
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub ? "on" : "off";
}

// Demande la permission et enregistre ce téléphone pour recevoir les notifications
export async function enablePush() {
  const status = await pushStatus();
  if (status === "ios-install") throw new Error("Sur iPhone, ajoutez d'abord l'application à l'écran d'accueil (Partager → Sur l'écran d'accueil), puis ouvrez-la depuis l'icône.");
  if (status === "unsupported") throw new Error("Ce navigateur ne permet pas les notifications. Utilisez Safari (iPhone) ou Chrome (Android).");
  if (!KEY) throw new Error("Clé de notification manquante dans la configuration.");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Notifications refusées. Autorisez-les dans les réglages du téléphone pour cette application.");
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) });
  const j = sub.toJSON();
  const { error } = await supabase.rpc("save_subscription", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
  if (error) throw error;
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await supabase.rpc("remove_subscription", { p_endpoint: sub.endpoint });
  await sub.unsubscribe();
}

// Affiche une notification d'essai sur ce téléphone
export async function testNotification(title, body) {
  if (!("Notification" in window) || Notification.permission !== "granted") {
    throw new Error("Activez d'abord les notifications dans Réglages.");
  }
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification(title, { body, icon: "/icon-192.png", badge: "/icon-192.png", vibrate: [200, 100, 200] });
}
