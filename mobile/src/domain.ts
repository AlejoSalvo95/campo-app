export type Animal = {
  id: string;
  eid: string;
  tag: string;
  breed: string;
  sex: string;
  paddock: string;
  motherId?: string;
  father?: string;
  birthDate?: string;
};
export type Weighing = {
  id: string;
  animalId: string;
  date: string;
  kg: number;
  batchId?: string;
};
export type ReproductionEvent = {
  id: string;
  animalId: string;
  kind: "service" | "pregnancy" | "birth";
  date: string;
  notes: string;
  method?: string;
  sire?: string;
  result?: "Preñada" | "Vacía" | "Dudosa";
  conceptionDate?: string;
  calfId?: string;
  calfTag?: string;
  calfSex?: string;
};
export type HealthEvent = {
  id: string;
  animalId: string;
  kind: "Vacuna" | "Tratamiento" | "Observación";
  date: string;
  product: string;
  dose: string;
  notes: string;
  withdrawalUntil?: string;
  batchId?: string;
  nextCheckDate?: string;
  followUpDoneAt?: string;
};
export type Herd = {
  animals: Animal[];
  weighings: Weighing[];
  reproduction?: ReproductionEvent[];
  health?: HealthEvent[];
  movements?: Movement[];
};
export type Movement = {
  id: string;
  batchId: string;
  animalId: string;
  date: string;
  from: string;
  to: string;
  notes: string;
};
export const emptyHerd: Herd = { animals: [], weighings: [] };

function validateMovement(
  herd: Herd,
  animal: Animal,
  date: string,
  to: string,
) {
  if (!to.trim()) throw new Error("Ingresá el potrero de destino.");
  if (to.trim().toLowerCase() === animal.paddock.trim().toLowerCase())
    throw new Error(`Caravana ${animal.tag}: ya está en ese potrero.`);
  if (
    !parseEventDate(displayEventDate(date)) ||
    date > todayDate() ||
    (animal.birthDate && date < animal.birthDate)
  )
    throw new Error(
      `Caravana ${animal.tag}: la fecha no puede ser futura ni anterior al nacimiento.`,
    );
  const last = (herd.movements ?? [])
    .filter((m) => m.animalId === animal.id)
    .at(-1);
  if (last && date < last.date)
    throw new Error(
      `Caravana ${animal.tag}: la fecha es anterior a su último movimiento. Registrá los movimientos en orden.`,
    );
}
export function moveAnimals(
  herd: Herd,
  animalIds: string[],
  to: string,
  date: string,
  notes: string,
  batchId: string,
): Herd {
  if (!animalIds.length) throw new Error("Seleccioná al menos un animal.");
  if (new Set(animalIds).size !== animalIds.length)
    throw new Error("Hay animales repetidos en la selección.");
  if (!batchId || (herd.movements ?? []).some((m) => m.batchId === batchId))
    throw new Error("Esta operación ya fue registrada.");
  const destination =
    herd.animals.find(
      (a) => a.paddock.toLowerCase() === to.trim().toLowerCase(),
    )?.paddock ?? to.trim();
  const records = animalIds.map((animalId) => {
    const animal = herd.animals.find((a) => a.id === animalId);
    if (!animal)
      throw new Error("Un animal seleccionado ya no está disponible.");
    validateMovement(herd, animal, date, destination);
    return {
      id: `${batchId}:${animalId}`,
      batchId,
      animalId,
      date,
      from: animal.paddock,
      to: destination,
      notes: notes.trim(),
    };
  });
  return {
    ...herd,
    animals: herd.animals.map((a) =>
      animalIds.includes(a.id) ? { ...a, paddock: destination } : a,
    ),
    movements: [...(herd.movements ?? []), ...records],
  };
}
export function correctMovement(
  herd: Herd,
  id: string,
  to: string,
  date: string,
  notes: string,
): Herd {
  const original = herd.movements?.find((m) => m.id === id);
  if (!original) throw new Error("No se encontró el movimiento.");
  if (
    herd.movements!.filter((m) => m.animalId === original.animalId).at(-1)
      ?.id !== id
  )
    throw new Error(
      "Solo se puede corregir el último movimiento de este animal.",
    );
  const animal = herd.animals.find((a) => a.id === original.animalId);
  if (!animal) throw new Error("No se encontró el animal.");
  const working = {
    ...herd,
    movements: herd.movements!.filter((m) => m.id !== id),
  };
  const destination =
    herd.animals.find(
      (a) => a.paddock.toLowerCase() === to.trim().toLowerCase(),
    )?.paddock ?? to.trim();
  validateMovement(
    working,
    { ...animal, paddock: original.from },
    date,
    destination,
  );
  return {
    ...herd,
    animals: herd.animals.map((a) =>
      a.id === animal.id ? { ...a, paddock: destination } : a,
    ),
    movements: herd.movements!.map((m) =>
      m.id === id ? { ...m, to: destination, date, notes: notes.trim() } : m,
    ),
  };
}

export function healthReminders(herd: Herd, today: string, completed = false) {
  return (herd.health ?? [])
    .filter(
      (e) =>
        e.nextCheckDate &&
        !!e.followUpDoneAt === completed &&
        herd.animals.some((a) => a.id === e.animalId),
    )
    .map((e) => ({
      event: e,
      animal: herd.animals.find((a) => a.id === e.animalId)!,
      status: e.followUpDoneAt
        ? "Realizado"
        : e.nextCheckDate! < today
          ? "Vencido"
          : e.nextCheckDate === today
            ? "Hoy"
            : "Programado",
    }))
    .sort(
      (a, b) =>
        a.event.nextCheckDate!.localeCompare(b.event.nextCheckDate!) ||
        a.event.id.localeCompare(b.event.id),
    );
}
export function setHealthReminderDone(
  herd: Herd,
  id: string,
  done: boolean,
): Herd {
  const original = herd.health?.find((e) => e.id === id);
  if (!original?.nextCheckDate)
    throw new Error("No se encontró el recordatorio.");
  return {
    ...herd,
    health: herd.health!.map((e) => {
      if (e.id !== id) return e;
      const next = { ...e };
      if (done) next.followUpDoneAt = todayDate();
      else delete next.followUpDoneAt;
      return next;
    }),
  };
}

export function saveHealthBatch(
  herd: Herd,
  animalIds: string[],
  details: Omit<HealthEvent, "id" | "animalId" | "batchId">,
  batchId: string,
): Herd {
  if (!animalIds.length) throw new Error("Seleccioná al menos un animal.");
  if (new Set(animalIds).size !== animalIds.length)
    throw new Error("Hay animales repetidos en la selección.");
  if (!batchId || (herd.health ?? []).some((e) => e.batchId === batchId))
    throw new Error("Esta operación por lote ya fue registrada.");
  let next = herd;
  for (const animalId of animalIds) {
    const animal = herd.animals.find((a) => a.id === animalId);
    if (!animal)
      throw new Error(
        "Un animal seleccionado ya no está disponible. Revisá la selección.",
      );
    try {
      next = saveHealthEvent(next, {
        ...details,
        id: `${batchId}:${animalId}`,
        animalId,
        batchId,
      });
    } catch (e) {
      throw new Error(
        `Caravana ${animal.tag}: ${e instanceof Error ? e.message : "Revisá los datos."}`,
      );
    }
  }
  return next;
}

export function saveHealthEvent(
  herd: Herd,
  event: HealthEvent,
  editing = false,
): Herd {
  const animal = herd.animals.find((a) => a.id === event.animalId);
  if (!animal) throw new Error("No se encontró el animal.");
  if (
    !parseEventDate(displayEventDate(event.date)) ||
    event.date > todayDate() ||
    (animal.birthDate && event.date < animal.birthDate)
  )
    throw new Error(
      "Ingresá una fecha válida, no futura ni anterior al nacimiento.",
    );
  if (!["Vacuna", "Tratamiento", "Observación"].includes(event.kind))
    throw new Error("Seleccioná un tipo de registro válido.");
  if (event.kind !== "Observación" && !event.product.trim())
    throw new Error("Ingresá el producto aplicado.");
  if (event.kind === "Observación" && !event.notes.trim())
    throw new Error("Escribí la observación sanitaria.");
  if (
    event.withdrawalUntil &&
    (!parseEventDate(displayEventDate(event.withdrawalUntil)) ||
      event.withdrawalUntil < event.date)
  )
    throw new Error(
      "El fin de retiro debe ser una fecha válida igual o posterior a la aplicación.",
    );
  const original = (herd.health ?? []).find((e) => e.id === event.id);
  if (
    event.nextCheckDate &&
    (!parseEventDate(displayEventDate(event.nextCheckDate)) ||
      event.nextCheckDate < event.date)
  )
    throw new Error(
      "El próximo control debe ser una fecha válida igual o posterior al evento.",
    );
  if (
    event.followUpDoneAt &&
    (!event.nextCheckDate ||
      !parseEventDate(displayEventDate(event.followUpDoneAt)) ||
      event.followUpDoneAt < event.date ||
      event.followUpDoneAt > todayDate())
  )
    throw new Error("La fecha de realización del recordatorio es inválida.");
  if (editing && (!original || original.animalId !== animal.id))
    throw new Error("No se encontró el registro a corregir.");
  if (!editing && original) throw new Error("Ese registro ya existe.");
  const saved = {
    ...event,
    product: event.product.trim(),
    dose: event.dose.trim(),
    notes: event.notes.trim(),
  };
  if (editing) {
    if (
      event.nextCheckDate &&
      event.nextCheckDate === original?.nextCheckDate &&
      original.followUpDoneAt &&
      original.followUpDoneAt >= event.date
    )
      saved.followUpDoneAt = original.followUpDoneAt;
    else delete saved.followUpDoneAt;
  }
  return {
    ...herd,
    health: editing
      ? herd.health!.map((e) => (e.id === event.id ? saved : e))
      : [...(herd.health ?? []), saved],
  };
}

export function updateAnimal(herd: Herd, animal: Animal): Herd {
  const original = herd.animals.find((a) => a.id === animal.id);
  if (!original) throw new Error("No se encontró el animal.");
  if (
    original.paddock !== animal.paddock &&
    (herd.movements ?? []).some((m) => m.animalId === animal.id)
  )
    throw new Error(
      "Para cambiar de potrero usá Registrar movimiento o corregí el último movimiento.",
    );
  const message = validateAnimal(
    animal.eid.trim(),
    animal.tag,
    herd.animals.filter((a) => a.id !== animal.id),
  );
  if (message) throw new Error(message);
  if (
    animal.sex !== "Hembra" &&
    ((herd.reproduction ?? []).some((e) => e.animalId === animal.id) ||
      herd.animals.some((a) => a.motherId === animal.id))
  )
    throw new Error(
      "Esta hembra tiene registros reproductivos o crías vinculadas. No se puede cambiar su sexo.",
    );
  const saved = {
    ...original,
    ...animal,
    tag: animal.tag.trim(),
    eid: animal.eid.trim(),
  };
  return {
    ...herd,
    animals: herd.animals.map((a) => (a.id === animal.id ? saved : a)),
    reproduction: herd.reproduction?.map((e) =>
      e.calfId === animal.id
        ? { ...e, calfTag: saved.tag, calfSex: saved.sex }
        : e,
    ),
  };
}

export function saveWeighing(
  herd: Herd,
  weighing: Weighing,
  editing = false,
): Herd {
  const animal = herd.animals.find((a) => a.id === weighing.animalId);
  const date = weighing.date.slice(0, 10);
  if (
    !animal ||
    parseWeight(String(weighing.kg)) === null ||
    !parseEventDate(displayEventDate(date)) ||
    date > todayDate() ||
    (animal.birthDate && date < animal.birthDate)
  )
    throw new Error("Revisá el peso y la fecha del pesaje.");
  const original = herd.weighings.find((w) => w.id === weighing.id);
  if (editing && (!original || original.animalId !== animal.id))
    throw new Error("No se encontró el pesaje a corregir.");
  if (!editing && original) throw new Error("Ese pesaje ya existe.");
  const saved = { ...(original ?? {}), ...weighing };
  return {
    ...herd,
    weighings: editing
      ? herd.weighings.map((w) => (w.id === weighing.id ? saved : w))
      : [...herd.weighings, weighing],
  };
}

export function saveWeighingBatch(
  herd: Herd,
  animalIds: string[],
  weights: Record<string, string>,
  date: string,
  batchId: string,
): Herd {
  if (!parseEventDate(displayEventDate(date)))
    throw new Error("Ingresá una fecha válida para la jornada.");
  if (!animalIds.length) throw new Error("Seleccioná al menos un animal.");
  if (new Set(animalIds).size !== animalIds.length)
    throw new Error("Hay animales repetidos en la selección.");
  if (!batchId || herd.weighings.some((w) => w.batchId === batchId))
    throw new Error("Esta jornada de pesaje ya fue registrada.");
  let next = herd;
  for (const animalId of animalIds) {
    const animal = herd.animals.find((a) => a.id === animalId);
    if (!animal)
      throw new Error("Un animal seleccionado ya no está disponible.");
    const kg = parseWeight(weights[animalId] ?? "");
    if (kg === null)
      throw new Error(
        `Caravana ${animal.tag}: ingresá un peso mayor que cero y hasta 2000 kg.`,
      );
    try {
      next = saveWeighing(next, {
        id: `${batchId}:${animalId}`,
        animalId,
        kg,
        date: `${date}T12:00:00.000Z`,
        batchId,
      });
    } catch (e) {
      throw new Error(
        `Caravana ${animal.tag}: ${e instanceof Error ? e.message : "Revisá el pesaje."}`,
      );
    }
  }
  return next;
}

export function updateReproduction(
  herd: Herd,
  event: ReproductionEvent,
  newCalfId: string,
): Herd {
  const original = (herd.reproduction ?? []).find((e) => e.id === event.id);
  if (
    !original ||
    original.kind !== event.kind ||
    original.animalId !== event.animalId
  )
    throw new Error("No se encontró el registro a corregir.");
  let working: Herd = {
    ...herd,
    reproduction: herd.reproduction?.filter((e) => e.id !== event.id),
  };
  if (original.kind === "birth" && original.calfId) {
    const calf = herd.animals.find((a) => a.id === original.calfId);
    if (calf) {
      const linked =
        event.calfTag?.trim().toLowerCase() === calf.tag.toLowerCase();
      // Reconcile only parentage fields managed by this birth; never delete the calf or its records.
      const corrected = { ...calf };
      if (corrected.motherId === original.animalId) delete corrected.motherId;
      if (corrected.birthDate === original.date) delete corrected.birthDate;
      if (corrected.father === original.sire) delete corrected.father;
      if (linked) corrected.sex = event.calfSex ?? corrected.sex;
      if (
        linked &&
        ((herd.reproduction ?? []).some(
          (e) =>
            e.animalId === calf.id &&
            (e.date < event.date || corrected.sex !== "Hembra"),
        ) ||
          herd.weighings.some(
            (w) => w.animalId === calf.id && w.date.slice(0, 10) < event.date,
          ) ||
          (herd.health ?? []).some(
            (e) => e.animalId === calf.id && e.date < event.date,
          ) ||
          (herd.movements ?? []).some(
            (m) => m.animalId === calf.id && m.date < event.date,
          ))
      )
        throw new Error("La corrección contradice el historial de la cría.");
      working = {
        ...working,
        animals: working.animals.map((a) => (a.id === calf.id ? corrected : a)),
      };
    }
  }
  return recordReproduction(working, event, newCalfId);
}

export type TimelineEntry = {
  id: string;
  date: string;
  kind: ReproductionEvent["kind"] | "weight" | "health" | "movement";
  weight?: Weighing;
  event?: ReproductionEvent;
  health?: HealthEvent;
  movement?: Movement;
};
export function animalTimeline(herd: Herd, animalId: string): TimelineEntry[] {
  return [
    ...(herd.movements ?? [])
      .filter((m) => m.animalId === animalId)
      .map((m) => ({
        id: `movement-${m.id}`,
        date: m.date,
        kind: "movement" as const,
        movement: m,
      })),
    ...(herd.health ?? [])
      .filter((e) => e.animalId === animalId)
      .map((e) => ({
        id: `health-${e.id}`,
        date: e.date,
        kind: "health" as const,
        health: e,
      })),
    ...herd.weighings
      .filter((w) => w.animalId === animalId)
      .map((w) => ({
        id: `weight-${w.id}`,
        date: w.date.slice(0, 10),
        kind: "weight" as const,
        weight: w,
      })),
    ...(herd.reproduction ?? [])
      .filter((e) => e.animalId === animalId)
      .map((e) => ({
        id: `event-${e.id}`,
        date: e.date,
        kind: e.kind,
        event: e,
      })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

// Date-only values stay independent of time zones; never parse them as local timestamps.
export function parseEventDate(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const [, day, month, year] = match;
  const iso = `${year}-${month}-${day}`;
  const date = new Date(`${iso}T12:00:00Z`);
  return Number(year) >= 1900 &&
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === iso
    ? iso
    : null;
}
export function todayDate(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function displayEventDate(iso: string): string {
  return iso.split("-").reverse().join("/");
}
export function recordReproduction(
  herd: Herd,
  event: ReproductionEvent,
  calfId: string,
): Herd {
  const mother = herd.animals.find((a) => a.id === event.animalId);
  if (!mother || mother.sex !== "Hembra")
    throw new Error("El registro debe corresponder a una hembra.");
  if (!parseEventDate(displayEventDate(event.date)) || event.date > todayDate())
    throw new Error("Ingresá una fecha válida que no sea futura.");
  if (mother.birthDate && event.date < mother.birthDate)
    throw new Error(
      "El evento no puede ser anterior al nacimiento del animal.",
    );
  if (event.kind === "service" && !event.sire?.trim())
    throw new Error("Ingresá el toro, semen o grupo de toros utilizado.");
  if (event.kind === "pregnancy") {
    if (!event.result)
      throw new Error("Seleccioná el resultado del diagnóstico.");
    if (
      event.conceptionDate &&
      (event.result !== "Preñada" ||
        !parseEventDate(displayEventDate(event.conceptionDate)) ||
        event.conceptionDate > event.date)
    )
      throw new Error(
        "La concepción estimada debe ser una fecha válida anterior o igual al diagnóstico.",
      );
  }
  let animals = herd.animals;
  let saved = { ...event };
  if (event.kind === "birth" && event.calfTag?.trim()) {
    const tag = event.calfTag.trim();
    const existing = animals.find(
      (a) => a.tag.toLowerCase() === tag.toLowerCase(),
    );
    if (existing?.id === mother.id)
      throw new Error("La cría no puede tener la misma caravana que la madre.");
    if (existing?.motherId && existing.motherId !== mother.id)
      throw new Error("Esa cría ya está vinculada a otra madre.");
    if (
      existing &&
      (existing.sex !== event.calfSex ||
        (existing.birthDate && existing.birthDate !== event.date) ||
        (existing.father && event.sire && existing.father !== event.sire))
    )
      throw new Error(
        "Los datos de la cría no coinciden con su ficha existente.",
      );
    if (
      (herd.reproduction ?? []).some(
        (e) =>
          e.kind === "birth" &&
          ((existing !== undefined && e.calfId === existing.id) ||
            e.calfTag?.toLowerCase() === tag.toLowerCase()),
      )
    )
      throw new Error("Ya existe un parto registrado para esa cría.");
    const calf: Animal = {
      ...(existing ?? {
        id: calfId,
        eid: "",
        tag,
        breed: "",
        sex: event.calfSex ?? "Hembra",
        paddock: mother.paddock,
      }),
      motherId: mother.id,
      birthDate: event.date,
      ...(event.sire?.trim() ? { father: event.sire.trim() } : {}),
    };
    animals = existing
      ? animals.map((a) => (a.id === existing.id ? calf : a))
      : [...animals, calf];
    saved = { ...event, calfTag: tag, calfId: calf.id };
  }
  return {
    ...herd,
    animals,
    reproduction: [...(herd.reproduction ?? []), saved],
  };
}
export function validateAnimal(
  eid: string,
  tag: string,
  animals: Animal[],
): string | null {
  if (!tag.trim()) return "Ingresá la caravana visual.";
  if (eid && !/^\d{15}$/.test(eid))
    return "La identificación electrónica debe tener 15 dígitos.";
  if (
    animals.some(
      (a) =>
        a.tag.toLowerCase() === tag.trim().toLowerCase() ||
        (eid && a.eid === eid),
    )
  )
    return "Ya existe un animal con esa identificación.";
  return null;
}
export function parseWeight(value: string): number | null {
  if (!/^\d+(?:[.,]\d+)?$/.test(value.trim())) return null;
  const kg = Number(value.trim().replace(",", "."));
  return kg > 0 && kg <= 2000 ? kg : null;
}
export function history(herd: Herd, animalId: string): Weighing[] {
  return herd.weighings
    .filter((w) => w.animalId === animalId)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}
export function dailyGain(records: Weighing[]): number | null {
  if (records.length < 2) return null;
  const days =
    (Date.parse(records[0].date) - Date.parse(records[1].date)) / 86400000;
  return days >= 1 ? (records[0].kg - records[1].kg) / days : null;
}
