import type {
  Animal,
  Herd,
  ReproductionEvent,
  Weighing,
  HealthEvent,
  Movement,
} from "./domain";

export const MAX_BACKUP_BYTES = 10 * 1024 * 1024;
type Row = Record<string, unknown>;
function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
function row(value: unknown): Row {
  ensure(
    value !== null && typeof value === "object" && !Array.isArray(value),
    "El respaldo contiene un registro inválido.",
  );
  return value as Row;
}
function text(value: unknown, optional = false): value is string {
  return (
    (optional && value === undefined) ||
    (typeof value === "string" && value.length <= 10000)
  );
}
function day(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value < "1900-01-01"
  )
    return false;
  const date = new Date(`${value}T12:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}
function unique(values: string[], label: string) {
  ensure(
    new Set(values).size === values.length,
    `El respaldo contiene ${label} duplicados.`,
  );
}
export function serializeBackup(herd: Herd, demonstration: boolean): string {
  return JSON.stringify(
    {
      format: "appcampo-v1",
      demonstration,
      exportedAt: new Date().toISOString(),
      ...herd,
    },
    null,
    2,
  );
}
export function parseBackup(
  contents: string,
  demonstration: boolean,
): { herd: Herd; exportedAt?: string } {
  ensure(
    contents.length <= MAX_BACKUP_BYTES,
    "El respaldo supera el tamaño máximo de 10 MB.",
  );
  let parsed: unknown;
  try {
    parsed = JSON.parse(contents.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error(
      "No se pudo leer el archivo. Elegí un respaldo JSON de AppCampo.",
    );
  }
  const data = row(parsed);
  ensure(
    data.format === "appcampo-v1",
    "Este archivo no es un respaldo compatible de AppCampo.",
  );
  ensure(
    data.demonstration === undefined || typeof data.demonstration === "boolean",
    "La identificación del modo del respaldo es inválida.",
  );
  ensure(
    (data.demonstration ?? false) === demonstration,
    demonstration
      ? "Este respaldo es del rodeo real. Salí de la demostración para restaurarlo."
      : "Este respaldo es de demostración. No se puede restaurar sobre tus datos reales.",
  );
  ensure(
    Array.isArray(data.animals) && Array.isArray(data.weighings),
    "Faltan los animales o pesajes del respaldo.",
  );
  ensure(
    data.reproduction === undefined || Array.isArray(data.reproduction),
    "El historial reproductivo no es válido.",
  );
  const animals = data.animals.map(row);
  const weights = data.weighings.map(row);
  const events = ((data.reproduction as unknown[] | undefined) ?? []).map(row);
  for (const a of animals) {
    ensure(
      text(a.id) &&
        a.id.trim() &&
        text(a.tag) &&
        a.tag.trim() &&
        text(a.eid) &&
        (!a.eid || /^\d{15}$/.test(a.eid)) &&
        text(a.breed) &&
        text(a.paddock) &&
        ["Hembra", "Macho"].includes(String(a.sex)),
      "Hay un animal con identificación o datos inválidos.",
    );
    ensure(
      text(a.motherId, true) &&
        text(a.father, true) &&
        (a.birthDate === undefined || day(a.birthDate)),
      "Hay un animal con datos familiares inválidos.",
    );
  }
  unique(
    animals.map((a) => a.id as string),
    "identificadores de animales",
  );
  unique(
    animals.map((a) => (a.tag as string).trim().toLowerCase()),
    "caravanas visuales",
  );
  unique(
    animals.map((a) => a.eid as string).filter(Boolean),
    "caravanas electrónicas",
  );
  const byId = new Map(animals.map((a) => [a.id, a]));
  for (const a of animals) {
    if (a.motherId)
      ensure(
        a.motherId !== a.id && byId.get(a.motherId)?.sex === "Hembra",
        "Hay una madre inexistente o inválida.",
      );
    const seen = new Set<unknown>([a.id]);
    let ancestor = byId.get(a.motherId);
    while (ancestor) {
      ensure(
        !seen.has(ancestor.id),
        "Hay un ciclo en los vínculos entre madres y crías.",
      );
      seen.add(ancestor.id);
      ancestor = byId.get(ancestor.motherId);
    }
  }
  for (const w of weights) {
    ensure(
      text(w.batchId, true),
      "Hay un identificador de jornada de pesaje inválido.",
    );
    ensure(
      text(w.id) &&
        w.id.trim() &&
        byId.has(w.animalId) &&
        typeof w.kg === "number" &&
        Number.isFinite(w.kg) &&
        w.kg > 0 &&
        w.kg <= 2000 &&
        typeof w.date === "string" &&
        /^\d{4}-\d{2}-\d{2}T/.test(w.date) &&
        day(w.date.slice(0, 10)) &&
        Number.isFinite(Date.parse(w.date)),
      "Hay un pesaje inválido o sin animal asociado.",
    );
  }
  unique(
    weights.map((w) => w.id as string),
    "identificadores de pesajes",
  );
  for (const e of events) {
    ensure(
      text(e.id) &&
        e.id.trim() &&
        byId.get(e.animalId)?.sex === "Hembra" &&
        ["service", "pregnancy", "birth"].includes(String(e.kind)) &&
        day(e.date) &&
        text(e.notes),
      "Hay un registro reproductivo inválido.",
    );
    for (const key of ["method", "sire", "calfTag", "calfId", "calfSex"])
      ensure(text(e[key], true), "Hay un campo reproductivo inválido.");
    if (e.kind === "service")
      ensure(
        typeof e.sire === "string" && e.sire.trim(),
        "Un servicio no identifica toro, semen o grupo.",
      );
    if (e.kind === "pregnancy") {
      ensure(
        ["Preñada", "Vacía", "Dudosa"].includes(String(e.result)),
        "Un diagnóstico tiene un resultado inválido.",
      );
      if (e.conceptionDate !== undefined)
        ensure(
          e.result === "Preñada" &&
            day(e.conceptionDate) &&
            e.conceptionDate <= (e.date as string),
          "Hay una fecha de concepción inválida.",
        );
    }
    if (e.kind === "birth") {
      ensure(
        ["Hembra", "Macho"].includes(String(e.calfSex)),
        "Un parto tiene un sexo de cría inválido.",
      );
      if (e.calfId) {
        const calf = byId.get(e.calfId);
        ensure(
          calf &&
            calf.motherId === e.animalId &&
            calf.birthDate === e.date &&
            calf.tag === e.calfTag &&
            calf.sex === e.calfSex &&
            (!e.sire || calf.father === e.sire),
          "Un parto no coincide con la ficha de su cría.",
        );
      }
    }
  }
  unique(
    events.map((e) => e.id as string),
    "identificadores reproductivos",
  );
  unique(
    events
      .filter((e) => e.kind === "birth" && e.calfId)
      .map((e) => e.calfId as string),
    "partos para una misma cría",
  );
  ensure(
    data.health === undefined || Array.isArray(data.health),
    "El historial sanitario no es válido.",
  );
  const health = ((data.health as unknown[] | undefined) ?? []).map(row);
  for (const e of health) {
    ensure(
      text(e.batchId, true),
      "Hay un identificador de lote sanitario inválido.",
    );
    ensure(
      text(e.id) &&
        e.id.trim() &&
        byId.has(e.animalId) &&
        ["Vacuna", "Tratamiento", "Observación"].includes(String(e.kind)) &&
        day(e.date) &&
        text(e.product) &&
        text(e.dose) &&
        text(e.notes),
      "Hay un registro sanitario inválido o sin animal asociado.",
    );
    ensure(
      e.kind === "Observación"
        ? (e.notes as string).trim()
        : (e.product as string).trim(),
      "Hay un registro sanitario incompleto.",
    );
    if (e.withdrawalUntil !== undefined)
      ensure(
        day(e.withdrawalUntil) && e.withdrawalUntil >= (e.date as string),
        "Hay una fecha de retiro inválida.",
      );
    if (e.nextCheckDate !== undefined)
      ensure(
        day(e.nextCheckDate) && e.nextCheckDate >= (e.date as string),
        "Hay un próximo control con fecha inválida.",
      );
    if (e.followUpDoneAt !== undefined)
      ensure(
        e.nextCheckDate &&
          day(e.followUpDoneAt) &&
          e.followUpDoneAt >= (e.date as string),
        "Hay un recordatorio realizado con fecha inválida.",
      );
  }
  unique(
    health.map((e) => e.id as string),
    "identificadores sanitarios",
  );
  ensure(
    data.movements === undefined || Array.isArray(data.movements),
    "El historial de movimientos no es válido.",
  );
  const movements = ((data.movements as unknown[] | undefined) ?? []).map(row);
  const lastMovement = new Map<unknown, Row>();
  for (const m of movements) {
    ensure(
      text(m.id) &&
        m.id.trim() &&
        text(m.batchId) &&
        m.batchId.trim() &&
        byId.has(m.animalId) &&
        day(m.date) &&
        text(m.from) &&
        text(m.to) &&
        m.to.trim() &&
        text(m.notes) &&
        m.from.trim().toLowerCase() !== m.to.trim().toLowerCase(),
      "Hay un movimiento inválido.",
    );
    const last = lastMovement.get(m.animalId);
    if (last)
      ensure(
        m.from === last.to && (m.date as string) >= (last.date as string),
        "El historial de potreros está fuera de orden.",
      );
    const animal = byId.get(m.animalId)!;
    if (animal.birthDate)
      ensure(
        (m.date as string) >= (animal.birthDate as string),
        "Hay un movimiento anterior al nacimiento.",
      );
    lastMovement.set(m.animalId, m);
  }
  unique(
    movements.map((m) => m.id as string),
    "identificadores de movimientos",
  );
  for (const [id, m] of lastMovement)
    ensure(
      byId.get(id)?.paddock === m.to,
      "El último movimiento no coincide con el potrero actual.",
    );
  if (data.exportedAt !== undefined)
    ensure(
      typeof data.exportedAt === "string" &&
        Number.isFinite(Date.parse(data.exportedAt)),
      "La fecha del respaldo es inválida.",
    );
  return {
    herd: {
      animals: animals as Animal[],
      weighings: weights as Weighing[],
      reproduction: events as ReproductionEvent[],
      ...(data.movements !== undefined
        ? { movements: movements as Movement[] }
        : {}),
      ...(data.health !== undefined ? { health: health as HealthEvent[] } : {}),
    },
    exportedAt: data.exportedAt as string | undefined,
  };
}
