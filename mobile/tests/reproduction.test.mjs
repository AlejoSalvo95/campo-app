import test from "node:test";
import assert from "node:assert/strict";
import {
  parseEventDate,
  displayEventDate,
  recordReproduction,
} from "../src/domain.ts";

const mother = {
  id: "mother",
  tag: "001",
  eid: "",
  breed: "Hereford",
  sex: "Hembra",
  paddock: "Norte",
};
const legacy = { animals: [mother], weighings: [] };
const base = {
  id: "event1",
  animalId: "mother",
  date: "2024-10-01",
  notes: "",
};
const birth = { ...base, kind: "birth", calfTag: "002", calfSex: "Macho" };

test("fechas: valida calendario y conserva día sin conversión de huso horario", () => {
  assert.equal(parseEventDate("29/02/2024"), "2024-02-29");
  for (const date of [
    "29/02/2023",
    "31/04/2024",
    "1/2/2024",
    "00/12/2024",
    "30/13/2024",
  ])
    assert.equal(parseEventDate(date), null);
  assert.equal(displayEventDate("2024-10-01"), "01/10/2024");
});
test("primer evento es compatible con datos antiguos sin historial reproductivo", () => {
  const next = recordReproduction(
    legacy,
    { ...base, kind: "service", method: "Grupo de toros", sire: "Lote 3" },
    "child",
  );
  assert.equal(next.reproduction.length, 1);
  assert.equal(next.reproduction[0].sire, "Lote 3");
  assert.equal(legacy.reproduction, undefined);
  assert.deepEqual(next.weighings, legacy.weighings);
  assert.throws(
    () => recordReproduction(legacy, { ...base, kind: "service" }, "child"),
    /toro/,
  );
});
test("diagnóstico y concepción son fechas distintas; evita estimaciones incoherentes", () => {
  const event = {
    ...base,
    kind: "pregnancy",
    result: "Preñada",
    conceptionDate: "2024-08-01",
  };
  const next = recordReproduction(legacy, event, "child");
  assert.equal(next.reproduction[0].date, "2024-10-01");
  assert.equal(next.reproduction[0].conceptionDate, "2024-08-01");
  assert.throws(
    () =>
      recordReproduction(
        legacy,
        { ...event, conceptionDate: "2024-10-02" },
        "child",
      ),
    /concepción/,
  );
  assert.throws(
    () => recordReproduction(legacy, { ...event, result: "Vacía" }, "child"),
    /concepción/,
  );
});
test("parto crea cría vinculada sin inferir padre desde un servicio previo", () => {
  const served = recordReproduction(
    legacy,
    { ...base, kind: "service", sire: "Toro 5" },
    "child",
  );
  const next = recordReproduction(served, birth, "child");
  const calf = next.animals.find((a) => a.id === "child");
  assert.equal(calf.motherId, "mother");
  assert.equal(calf.birthDate, "2024-10-01");
  assert.equal(calf.father, undefined);
  assert.equal(calf.sex, "Macho");
  assert.equal(next.reproduction[1].calfId, "child");
  assert.equal(JSON.parse(JSON.stringify(next)).animals[1].motherId, "mother");
  assert.throws(
    () => recordReproduction(next, { ...birth, id: "another" }, "new"),
    /Ya existe un parto/,
  );
});
test("vincula una cría existente, preserva RFID y registra padre confirmado", () => {
  const calf = {
    id: "existing",
    tag: "002",
    eid: "085800012345678",
    breed: "Cruza",
    sex: "Macho",
    paddock: "Sur",
  };
  const next = recordReproduction(
    { ...legacy, animals: [mother, calf] },
    { ...birth, sire: "Toro 9" },
    "unused",
  );
  assert.equal(next.animals.length, 2);
  assert.equal(next.animals[1].eid, calf.eid);
  assert.equal(next.animals[1].father, "Toro 9");
  assert.equal(next.animals[1].motherId, "mother");
  assert.equal(next.reproduction[0].calfId, "existing");
  assert.throws(
    () =>
      recordReproduction(
        { ...legacy, animals: [mother, { ...calf, motherId: "other" }] },
        birth,
        "new",
      ),
    /otra madre/,
  );
  assert.throws(
    () =>
      recordReproduction(
        { ...legacy, animals: [mother, { ...calf, sex: "Hembra" }] },
        birth,
        "new",
      ),
    /no coinciden/,
  );
});
test("permite parto sin cría identificada y bloquea madre propia, machos y fechas futuras", () => {
  const next = recordReproduction(legacy, { ...birth, calfTag: "" }, "child");
  assert.equal(next.animals.length, 1);
  assert.equal(next.reproduction.length, 1);
  assert.throws(
    () => recordReproduction(legacy, { ...birth, calfTag: "001" }, "child"),
    /misma caravana/,
  );
  assert.throws(
    () =>
      recordReproduction(
        { ...legacy, animals: [{ ...mother, sex: "Macho" }] },
        birth,
        "child",
      ),
    /hembra/,
  );
  assert.throws(
    () => recordReproduction(legacy, { ...birth, date: "2999-01-01" }, "child"),
    /futura/,
  );
});
