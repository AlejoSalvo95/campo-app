import type { Herd, Weighing } from "./domain";

export type ReportKind = "rodeo" | "historial";
export const reportEventTypes = [
  "Pesaje",
  "Servicio",
  "Diagnóstico de preñez",
  "Parto",
  "Vacuna",
  "Tratamiento",
  "Observación",
  "Movimiento de potrero",
] as const;
export type ReportFilters = {
  paddock?: string;
  from?: string;
  until?: string;
  type?: (typeof reportEventTypes)[number];
};
export function parseReportDate(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  const date = new Date(`${iso}T12:00:00Z`);
  return iso >= "1900-01-01" &&
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === iso
    ? iso
    : null;
}
function validateFilters(kind: ReportKind, filters: ReportFilters) {
  if (kind === "rodeo" && (filters.from || filters.until || filters.type))
    throw new Error(
      "El rango de fechas y el tipo se aplican al historial, no a la ubicación actual del rodeo.",
    );
  for (const date of [filters.from, filters.until])
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date))
      throw new Error("Revisá las fechas del filtro.");
  for (const date of [filters.from, filters.until])
    if (date && parseReportDate(date.split("-").reverse().join("/")) !== date)
      throw new Error("El filtro contiene una fecha inválida.");
  if (filters.from && filters.until && filters.from > filters.until)
    throw new Error("La fecha Desde no puede ser posterior a Hasta.");
  if (filters.type && !reportEventTypes.includes(filters.type))
    throw new Error("Seleccioná un tipo de registro válido.");
}
// Semicolons suit decimal-comma locales; quote every cell and neutralize formula-like text.
export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[\t\r\n]/.test(text) || /^\s*[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
function csv(rows: unknown[][]) {
  return (
    "\uFEFF" +
    rows.map((row) => row.map(csvCell).join(";")).join("\r\n") +
    "\r\n"
  );
}

export function createCsvReport(
  herd: Herd,
  kind: ReportKind,
  demonstration: boolean,
  filters: ReportFilters = {},
): { text: string; rows: number } {
  validateFilters(kind, filters);
  const metadata = [
    filters.paddock === undefined ? "Todos" : filters.paddock || "Sin asignar",
    filters.from ?? "",
    filters.until ?? "",
    filters.type ?? "Todos",
  ];
  const filterHeaders = [
    "Filtro: potrero actual",
    "Filtro: fecha desde",
    "Filtro: fecha hasta",
    "Filtro: tipo de registro",
  ];
  const mode = demonstration ? "Demostración" : "Rodeo real";
  if (kind === "rodeo") {
    const latest = new Map<string, Weighing>();
    for (const w of herd.weighings) {
      const previous = latest.get(w.animalId);
      if (
        !previous ||
        w.date > previous.date ||
        (w.date === previous.date && w.id > previous.id)
      )
        latest.set(w.animalId, w);
    }
    const byId = new Map(herd.animals.map((a) => [a.id, a]));
    const rows = herd.animals
      .filter(
        (a) => filters.paddock === undefined || a.paddock === filters.paddock,
      )
      .map((a) => {
        const w = latest.get(a.id);
        return [
          mode,
          a.tag,
          a.eid,
          a.sex,
          a.breed,
          a.paddock,
          a.birthDate,
          byId.get(a.motherId ?? "")?.tag,
          a.father,
          w?.kg,
          w?.date.slice(0, 10),
          ...metadata,
        ];
      });
    return {
      text: csv([
        [
          "Modo",
          "Caravana visual",
          "Caravana electrónica",
          "Sexo",
          "Raza",
          "Potrero actual",
          "Nacimiento (AAAA-MM-DD)",
          "Madre (caravana)",
          "Padre confirmado",
          "Último peso (kg)",
          "Fecha de último peso (AAAA-MM-DD)",
          ...filterHeaders,
        ],
        ...rows,
      ]),
      rows: rows.length,
    };
  }
  const byId = new Map(herd.animals.map((a) => [a.id, a]));
  type Entry = {
    date: string;
    id: string;
    animalId: string;
    type: string;
    weight?: number;
    from?: string;
    to?: string;
    product?: string;
    dose?: string;
    sire?: string;
    result?: string;
    conception?: string;
    calf?: string;
    calfSex?: string;
    withdrawal?: string;
    next?: string;
    done?: string;
    notes?: string;
    batch?: string;
    method?: string;
  };
  const labels = {
    service: "Servicio",
    pregnancy: "Diagnóstico de preñez",
    birth: "Parto",
  };
  const entries: Entry[] = [
    ...herd.weighings.map((w) => ({
      date: w.date.slice(0, 10),
      id: w.id,
      animalId: w.animalId,
      type: "Pesaje",
      batch: w.batchId,
      weight: w.kg,
    })),
    ...(herd.reproduction ?? []).map((e) => ({
      date: e.date,
      id: e.id,
      animalId: e.animalId,
      type: labels[e.kind],
      sire: e.sire,
      result: e.result,
      conception: e.conceptionDate,
      calf: e.calfId ? (byId.get(e.calfId)?.tag ?? e.calfTag) : e.calfTag,
      calfSex: e.calfSex,
      notes: e.notes,
      method: e.method,
    })),
    ...(herd.health ?? []).map((e) => ({
      date: e.date,
      id: e.id,
      animalId: e.animalId,
      type: e.kind,
      product: e.product,
      dose: e.dose,
      withdrawal: e.withdrawalUntil,
      next: e.nextCheckDate,
      done: e.followUpDoneAt,
      notes: e.notes,
      batch: e.batchId,
    })),
    ...(herd.movements ?? []).map((m) => ({
      date: m.date,
      id: m.id,
      animalId: m.animalId,
      type: "Movimiento de potrero",
      from: m.from,
      to: m.to,
      notes: m.notes,
      batch: m.batchId,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  const rows = entries
    .filter(
      (e) =>
        (!filters.from || e.date >= filters.from) &&
        (!filters.until || e.date <= filters.until) &&
        (!filters.type || e.type === filters.type) &&
        (filters.paddock === undefined ||
          byId.get(e.animalId)?.paddock === filters.paddock),
    )
    .map((e) => {
      const a = byId.get(e.animalId);
      return [
        mode,
        e.date,
        a?.tag ?? e.animalId,
        a?.eid,
        e.type,
        e.weight,
        e.from,
        e.to,
        e.product,
        e.dose,
        e.method,
        e.sire,
        e.result,
        e.conception,
        e.calf,
        e.calfSex,
        e.withdrawal,
        e.next,
        e.done,
        e.notes,
        e.batch,
        ...metadata,
      ];
    });
  return {
    text: csv([
      [
        "Modo",
        "Fecha (AAAA-MM-DD)",
        "Caravana visual",
        "Caravana electrónica",
        "Tipo de registro",
        "Peso (kg)",
        "Potrero origen",
        "Potrero destino",
        "Producto",
        "Dosis registrada",
        "Método",
        "Toro / semen / grupo / padre",
        "Resultado",
        "Concepción estimada",
        "Cría (caravana)",
        "Sexo de la cría",
        "Fin de retiro registrado",
        "Próximo control",
        "Recordatorio realizado el",
        "Observaciones",
        "Referencia de operación por lote",
        ...filterHeaders,
      ],
      ...rows,
    ]),
    rows: rows.length,
  };
}
