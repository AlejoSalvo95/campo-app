import test from "node:test";
import assert from "node:assert/strict";
import { addDemoExamples, createDemoHerd } from "../src/demo.ts";
import { parseBackup, serializeBackup } from "../src/backup.ts";
import {
  updateAnimal,
  updateReproduction,
  animalTimeline,
  saveWeighing,
  dailyGain,
  history,
} from "../src/domain.ts";

test("ejemplos de presentación se restauran y se agregan sin duplicar ni modificar datos existentes", () => {
  const original = createDemoHerd();
  const now = new Date(2026, 11, 4, 12);
  const demo = addDemoExamples(original, now);
  assert.equal(original.animals.length, 3);
  assert.equal(demo.animals.length, 12);
  assert.equal(demo.weighings.length, 57);
  assert.deepEqual(demo.animals.slice(0, 3), original.animals);
  assert.deepEqual(addDemoExamples(demo, now), demo);
  assert.deepEqual(parseBackup(serializeBackup(demo, true), true).herd, demo);
  assert.deepEqual(
    new Set(demo.health.map((e) => e.nextCheckDate)),
    new Set(["2026-12-02", "2026-12-04", "2026-12-11"]),
  );
  const occupied = {
    ...original,
    animals: [
      ...original.animals,
      {
        id: "custom",
        tag: "00610",
        eid: "",
        breed: "",
        sex: "Hembra",
        paddock: "",
      },
    ],
  };
  assert.equal(
    addDemoExamples(occupied, now).animals.filter((a) => a.tag === "00610")
      .length,
    1,
  );
});


test("demostración genera copias independientes y contiene un recorrido completo", () => {
  const a = createDemoHerd(),
    b = createDemoHerd();
  a.animals[0].tag = "MODIFICADO";
  assert.equal(b.animals[0].tag, "00482");
  assert.equal(
    b.animals.find((c) => c.motherId === "demo-mother").tag,
    "00521",
  );
  assert.deepEqual(
    new Set(animalTimeline(b, "demo-mother").map((e) => e.kind)),
    new Set(["service", "pregnancy", "birth", "weight"]),
  );
});
test("editar ficha conserva vínculos, actualiza caravana de cría en parto y rechaza duplicados", () => {
  const herd = createDemoHerd(),
    calf = herd.animals[1];
  const next = updateAnimal(herd, { ...calf, tag: "00999", paddock: "Sur" });
  assert.equal(next.animals[1].motherId, "demo-mother");
  assert.equal(
    next.reproduction.find((e) => e.kind === "birth").calfTag,
    "00999",
  );
  assert.equal(herd.animals[1].tag, "00521");
  assert.throws(
    () => updateAnimal(herd, { ...calf, tag: "00482" }),
    /Ya existe/,
  );
  assert.throws(
    () => updateAnimal(herd, { ...herd.animals[0], sex: "Macho" }),
    /reproductivos/,
  );
});
test("corregir diagnóstico reemplaza evento sin duplicar ni alterar otros registros", () => {
  const herd = createDemoHerd(),
    event = herd.reproduction.find((e) => e.kind === "pregnancy");
  const { conceptionDate, ...rest } = event;
  const next = updateReproduction(
    herd,
    { ...rest, result: "Vacía", notes: "Corrección" },
    "unused",
  );
  assert.equal(next.reproduction.length, herd.reproduction.length);
  assert.equal(
    next.reproduction.find((e) => e.id === event.id).result,
    "Vacía",
  );
  assert.deepEqual(next.weighings, herd.weighings);
  assert.equal(event.result, "Preñada");
});
test("corregir parto actualiza padre y fecha de la misma cría conservando su identidad", () => {
  const herd = createDemoHerd(),
    event = herd.reproduction.find((e) => e.kind === "birth");
  const next = updateReproduction(
    herd,
    { ...event, date: "2025-11-04", sire: "Toro 22" },
    "unused",
  );
  const calf = next.animals.find((a) => a.id === "demo-calf");
  assert.equal(next.animals.length, herd.animals.length);
  assert.equal(calf.father, "Toro 22");
  assert.equal(calf.birthDate, "2025-11-04");
  assert.equal(
    next.reproduction.find((e) => e.kind === "birth").calfId,
    "demo-calf",
  );
  assert.throws(
    () => updateReproduction(herd, { ...event, date: "2025-11-06" }, "unused"),
    /historial/,
  );
});
test("quitar padre confirmado lo retira de la ficha, sin inferir otro desde servicios", () => {
  const herd = createDemoHerd(),
    event = herd.reproduction.find((e) => e.kind === "birth");
  const next = updateReproduction(herd, { ...event, sire: "" }, "unused");
  assert.equal(
    next.animals.find((a) => a.id === "demo-calf").father,
    undefined,
  );
});
test("cambiar cría en parto desvincula anterior sin borrar ficha ni pesajes", () => {
  const herd = createDemoHerd(),
    event = herd.reproduction.find((e) => e.kind === "birth");
  const next = updateReproduction(
    herd,
    { ...event, calfTag: "01000" },
    "new-calf",
  );
  assert.equal(
    next.animals.find((a) => a.id === "demo-calf").motherId,
    undefined,
  );
  assert.equal(
    next.animals.find((a) => a.id === "new-calf").motherId,
    "demo-mother",
  );
  assert.deepEqual(next.weighings, herd.weighings);
  assert.equal(
    herd.animals.find((a) => a.id === "demo-calf").motherId,
    "demo-mother",
  );
});
test("pesaje corregido mantiene ID y recalcula ganancia sin sumar otro registro", () => {
  const herd = createDemoHerd(),
    original = herd.weighings.find((w) => w.id === "demo-w2");
  const next = saveWeighing(herd, { ...original, kg: 450 }, true);
  assert.equal(next.weighings.length, herd.weighings.length);
  assert.equal(dailyGain(history(next, "demo-mother")), 1);
  assert.equal(original.kg, 438);
  assert.throws(
    () => saveWeighing(herd, { ...original, id: "missing" }, true),
    /No se encontró/,
  );
  assert.throws(
    () =>
      saveWeighing(
        herd,
        { ...herd.weighings[2], date: "2025-11-01T12:00:00Z" },
        true,
      ),
    /fecha/,
  );
});
test("línea de tiempo ordena cronológicamente y filtra otros animales", () => {
  const entries = animalTimeline(createDemoHerd(), "demo-mother");
  assert.equal(entries.length, 5);
  assert.equal(entries[0].kind, "birth");
  assert.equal(entries.at(-1).kind, "service");
  assert.ok(
    entries.every(
      (e) =>
        e.event?.animalId === "demo-mother" ||
        e.weight?.animalId === "demo-mother",
    ),
  );
});
