import type { Herd } from "./domain";

// Fechas locales para que la agenda resulte útil el día de la presentación.
function demoDay(offset: number, now: Date): string {
  const day = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + offset,
  );
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
}

export function addDemoExamples(herd: Herd, now = new Date()): Herd {
  const next: Herd = {
    ...herd,
    animals: [...herd.animals],
    weighings: [...herd.weighings],
    reproduction: [...(herd.reproduction ?? [])],
    health: [...(herd.health ?? [])],
    movements: [...(herd.movements ?? [])],
  };
  for (let i = 0; i < 9; i++) {
    const id = `demo-showcase-${i}`;
    const tag = String(610 + i).padStart(5, "0");
    const eid = `858000000000${610 + i}`;
    // No reemplazar pruebas del usuario ni introducir identificaciones duplicadas.
    if (next.animals.some((a) => a.id === id || a.tag === tag || a.eid === eid))
      continue;
    const paddock = ["Norte", "Sur", "Centro"][i % 3];
    next.animals.push({
      id,
      tag,
      eid,
      paddock,
      breed: ["Hereford", "Angus", "Cruza Hereford × Angus"][i % 3],
      sex: i < 6 ? "Hembra" : "Macho",
      birthDate: demoDay(-900 - i * 30, now),
    });
    for (let w = 0; w < 6; w++) {
      next.weighings.push({
        id: `${id}-weight-${w}`,
        animalId: id,
        date: `${demoDay(-150 + w * 28, now)}T12:00:00.000Z`,
        kg: 310 + i * 14 + w * (i === 8 ? 7 : 16),
        batchId: `demo-showcase-weighing-${w}`,
      });
    }
    next.movements!.push({
      id: `${id}-move`,
      animalId: id,
      batchId: "demo-showcase-movement",
      date: demoDay(-45, now),
      from: "Reserva",
      to: paddock,
      notes: "Rotación de pastoreo · ejemplo ficticio.",
    });
    next.health!.push({
      id: `${id}-health`,
      animalId: id,
      batchId: "demo-showcase-health",
      kind: "Observación",
      date: demoDay(-14, now),
      product: "",
      dose: "",
      notes: "Control de condición corporal · ejemplo ficticio.",
      nextCheckDate: demoDay([-2, 0, 7][i % 3], now),
      ...(i === 8 ? { followUpDoneAt: demoDay(-1, now) } : {}),
    });
    if (i < 6) {
      next.reproduction!.push(
        {
          id: `${id}-service`,
          animalId: id,
          kind: "service",
          date: demoDay(-100, now),
          method: "Monta natural",
          sire: "Toro 24",
          notes: "Servicio de ejemplo; paternidad sin confirmar.",
        },
        {
          id: `${id}-pregnancy`,
          animalId: id,
          kind: "pregnancy",
          date: demoDay(-40, now),
          method: "Ecografía",
          result: i === 4 ? "Vacía" : i === 5 ? "Dudosa" : "Preñada",
          ...(i < 4 ? { conceptionDate: demoDay(-100, now) } : {}),
          notes: "Diagnóstico ficticio para demostración.",
        },
      );
    }
  }
  return next;
}

export function createDemoHerd(): Herd {
  return {
    animals: [
      {
        id: "demo-mother",
        tag: "00482",
        eid: "858000000000482",
        breed: "Hereford",
        sex: "Hembra",
        paddock: "Norte",
      },
      {
        id: "demo-calf",
        tag: "00521",
        eid: "",
        breed: "",
        sex: "Macho",
        paddock: "Norte",
        motherId: "demo-mother",
        father: "Toro 18",
        birthDate: "2025-11-05",
      },
      {
        id: "demo-cow2",
        tag: "00315",
        eid: "858000000000315",
        breed: "Angus",
        sex: "Hembra",
        paddock: "Sur",
      },
    ],
    weighings: [
      {
        id: "demo-w1",
        animalId: "demo-mother",
        date: "2025-10-01T12:00:00.000Z",
        kg: 420,
      },
      {
        id: "demo-w2",
        animalId: "demo-mother",
        date: "2025-10-31T12:00:00.000Z",
        kg: 438,
      },
      {
        id: "demo-w3",
        animalId: "demo-calf",
        date: "2025-11-05T12:00:00.000Z",
        kg: 32,
      },
    ],
    reproduction: [
      {
        id: "demo-r1",
        animalId: "demo-mother",
        kind: "service",
        date: "2025-01-25",
        method: "Monta natural",
        sire: "Toro 18",
        notes: "Servicio registrado en el potrero Norte.",
      },
      {
        id: "demo-r2",
        animalId: "demo-mother",
        kind: "pregnancy",
        date: "2025-04-01",
        method: "Ecografía",
        result: "Preñada",
        conceptionDate: "2025-01-25",
        notes: "",
      },
      {
        id: "demo-r3",
        animalId: "demo-mother",
        kind: "birth",
        date: "2025-11-05",
        calfId: "demo-calf",
        calfTag: "00521",
        calfSex: "Macho",
        sire: "Toro 18",
        notes: "Parto sin asistencia.",
      },
    ],
  };
}
