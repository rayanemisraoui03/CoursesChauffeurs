export const DAYS = [
  [1, "Lun"], [2, "Mar"], [3, "Mer"], [4, "Jeu"], [5, "Ven"], [6, "Sam"], [7, "Dim"],
];

export const REPEATS = [
  ["once", "Une seule fois"],
  ["daily", "Tous les jours"],
  ["weekdays", "Du lundi au vendredi"],
  ["custom", "Choisir les jours"],
];

export function daysFor(repeat, custom) {
  if (repeat === "daily") return [1, 2, 3, 4, 5, 6, 7];
  if (repeat === "weekdays") return [1, 2, 3, 4, 5];
  if (repeat === "custom") return [...custom].sort();
  return null;
}

export function repeatLabel(n) {
  if (!n.days) {
    const d = new Date(n.once_date + "T12:00:00");
    return "Le " + d.toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long" });
  }
  const s = [...n.days].sort().join(",");
  if (s === "1,2,3,4,5,6,7") return "Tous les jours";
  if (s === "1,2,3,4,5") return "Du lundi au vendredi";
  if (s === "6,7") return "La fin de semaine";
  return DAYS.filter(([i]) => n.days.includes(i)).map(([, l]) => l).join(", ");
}

export const hm = (t) => String(t).slice(0, 5).replace(":", " h ");

export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
