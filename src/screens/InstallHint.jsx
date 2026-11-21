// Guide d'installation affiché quand l'application est ouverte dans le navigateur
// au lieu de l'icône de l'écran d'accueil (indispensable sur iPhone pour les notifications).
import { useState } from "react";

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isAndroid = () => /android/i.test(navigator.userAgent);
export const isInstalled = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;

export default function InstallHint() {
  const [open, setOpen] = useState(true);
  if (isInstalled() || (!isIos() && !isAndroid())) return null;
  if (!open) {
    return <button className="btn sm ghost install-mini" onClick={() => setOpen(true)}>Installer l'application</button>;
  }
  return (
    <div className="install" role="note">
      <div className="row"><b className="grow">Installez l'application sur ce téléphone</b>
        <button className="btn sm ghost" onClick={() => setOpen(false)} aria-label="Masquer">✕</button></div>
      {isIos() ? (
        <ol>
          <li>Ouvrez cette page dans <b>Safari</b> (pas Chrome).</li>
          <li>Touchez <b>Partager</b> <span aria-hidden="true">⎙</span> (carré avec une flèche vers le haut). S'il n'est pas visible, touchez d'abord <b>•••</b>.</li>
          <li>Choisissez <b>Sur l'écran d'accueil</b>. Si « Ouvrir comme app Web » apparaît, laissez-le activé.</li>
          <li>Touchez <b>Ajouter</b>, puis ouvrez l'icône <b>Courses</b> et connectez-vous.</li>
        </ol>
      ) : (
        <ol>
          <li>Dans <b>Chrome</b>, touchez le menu <b>⋮</b> en haut à droite.</li>
          <li>Choisissez <b>Installer l'application</b> (ou <b>Ajouter à l'écran d'accueil</b>).</li>
          <li>Ouvrez l'icône <b>Courses</b>.</li>
        </ol>
      )}
      <p className="small muted">Les notifications ne fonctionnent que dans l'application installée.</p>
    </div>
  );
}
