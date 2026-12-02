import type { Herd } from "./domain";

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
