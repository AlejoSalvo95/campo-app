import type { Herd, Weighing } from "./domain";

function later(a: Weighing, b: Weighing) {
  const first = Date.parse(a.date),
    second = Date.parse(b.date);
  return first > second || (first === second && a.id > b.id);
}
export function weightSeries(herd: Herd, animalId: string) {
  const byDay = new Map<string, Weighing>();
  for (const w of herd.weighings.filter((w) => w.animalId === animalId)) {
    const day = w.date.slice(0, 10),
      previous = byDay.get(day);
    if (!previous || later(w, previous)) byDay.set(day, w);
  }
  return [...byDay]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, w]) => ({ date, kg: w.kg }));
}
export function gainSeries(herd: Herd, animalId: string) {
  const weights = weightSeries(herd, animalId);
  return weights.slice(1).map((w, i) => {
    const previous = weights[i],
      days =
        (Date.parse(`${w.date}T12:00:00Z`) -
          Date.parse(`${previous.date}T12:00:00Z`)) /
        86400000;
    return {
      date: w.date,
      from: previous.date,
      days,
      kgPerDay: (w.kg - previous.kg) / days,
    };
  });
}
export function paddockWeightStats(herd: Herd) {
  const latest = new Map<string, Weighing>();
  for (const w of herd.weighings) {
    const previous = latest.get(w.animalId);
    if (!previous || later(w, previous)) latest.set(w.animalId, w);
  }
  const paddocks = [...new Set(herd.animals.map((a) => a.paddock))].sort(
    (a, b) => a.localeCompare(b),
  );
  return paddocks.map((paddock) => {
    const animals = herd.animals.filter((a) => a.paddock === paddock);
    const weights = animals
      .map((a) => latest.get(a.id))
      .filter((w): w is Weighing => !!w);
    const dates = weights.map((w) => w.date.slice(0, 10)).sort();
    return {
      paddock,
      total: animals.length,
      weighed: weights.length,
      average: weights.length
        ? weights.reduce((sum, w) => sum + w.kg, 0) / weights.length
        : null,
      oldest: dates[0],
      newest: dates.at(-1),
    };
  });
}
