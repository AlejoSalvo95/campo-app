import test from "node:test";
import assert from "node:assert/strict";
import { createDemoHerd } from "../src/demo.ts";
import {
  moveAnimals,
  correctMovement,
  animalTimeline,
  updateAnimal,
  updateReproduction,
} from "../src/domain.ts";
import { parseBackup, serializeBackup } from "../src/backup.ts";

test("traslado por lote preserva origen individual y actualiza todos juntos", () => {
  const herd = createDemoHerd();
  const next = moveAnimals(
    herd,
    ["demo-mother", "demo-cow2"],
    "Centro",
    "2025-12-01",
    "Rotación",
    "batch1",
  );
  assert.equal(next.animals[0].paddock, "Centro");
  assert.equal(next.animals[2].paddock, "Centro");
  assert.equal(next.animals[1].paddock, "Norte");
  assert.deepEqual(
    next.movements.map((m) => m.from),
    ["Norte", "Sur"],
  );
  assert.equal(animalTimeline(next, "demo-cow2")[0].movement.to, "Centro");
  assert.equal(herd.movements, undefined);
  assert.deepEqual(next.reproduction, herd.reproduction);
});
test("cualquier error en el lote no altera el estado original", () => {
  const herd = createDemoHerd(),
    original = JSON.stringify(herd);
  assert.throws(
    () =>
      moveAnimals(
        herd,
        ["demo-mother", "demo-cow2"],
        "Sur",
        "2025-12-01",
        "",
        "batch1",
      ),
    /ya está/,
  );
  assert.equal(JSON.stringify(herd), original);
  assert.throws(
    () =>
      moveAnimals(
        herd,
        ["demo-mother", "missing"],
        "Centro",
        "2025-12-01",
        "",
        "batch1",
      ),
    /disponible/,
  );
  assert.throws(
    () => moveAnimals(herd, [], "Centro", "2025-12-01", "", "batch1"),
    /Seleccioná/,
  );
  assert.throws(
    () =>
      moveAnimals(
        herd,
        ["demo-mother", "demo-mother"],
        "Centro",
        "2025-12-01",
        "",
        "batch1",
      ),
    /repetidos/,
  );
});
test("valida destino, fechas y reintentos de una operación guardada", () => {
  const herd = createDemoHerd();
  assert.throws(
    () => moveAnimals(herd, ["demo-mother"], " ", "2025-12-01", "", "batch1"),
    /destino/,
  );
  assert.throws(
    () =>
      moveAnimals(herd, ["demo-mother"], " norte ", "2025-12-01", "", "batch1"),
    /ya está/,
  );
  assert.throws(
    () => moveAnimals(herd, ["demo-calf"], "Sur", "2025-11-01", "", "batch1"),
    /nacimiento/,
  );
  assert.throws(
    () => moveAnimals(herd, ["demo-mother"], "Sur", "2999-01-01", "", "batch1"),
    /futura/,
  );
  const next = moveAnimals(
    herd,
    ["demo-mother"],
    " sur ",
    "2025-12-01",
    "",
    "batch1",
  );
  assert.equal(next.animals[0].paddock, "Sur");
  assert.throws(
    () =>
      moveAnimals(next, ["demo-mother"], "Centro", "2025-12-02", "", "batch1"),
    /ya fue/,
  );
  assert.throws(
    () =>
      moveAnimals(next, ["demo-mother"], "Centro", "2025-11-30", "", "batch2"),
    /anterior/,
  );
});
test("corregir último movimiento conserva identidad y recalcula ubicación actual", () => {
  const herd = moveAnimals(
    createDemoHerd(),
    ["demo-mother"],
    "Sur",
    "2025-12-01",
    "Primero",
    "batch1",
  );
  const id = herd.movements[0].id;
  const corrected = correctMovement(
    herd,
    id,
    "Centro",
    "2025-12-02",
    "Fecha corregida",
  );
  assert.equal(corrected.movements.length, 1);
  assert.equal(corrected.movements[0].id, id);
  assert.equal(corrected.movements[0].from, "Norte");
  assert.equal(corrected.animals[0].paddock, "Centro");
  assert.equal(herd.animals[0].paddock, "Sur");
  const later = moveAnimals(
    herd,
    ["demo-mother"],
    "Centro",
    "2025-12-03",
    "",
    "batch2",
  );
  assert.throws(
    () => correctMovement(later, id, "Otro", "2025-12-02", ""),
    /último movimiento/,
  );
  assert.throws(
    () => updateAnimal(later, { ...later.animals[0], paddock: "Otro" }),
    /Registrar movimiento/,
  );
});
test("respaldo conserva movimientos y rechaza cadenas o ubicación incoherentes", () => {
  const first = moveAnimals(
    createDemoHerd(),
    ["demo-mother"],
    "Sur",
    "2025-12-01",
    "",
    "batch1",
  );
  const herd = moveAnimals(
    first,
    ["demo-mother"],
    "Centro",
    "2025-12-02",
    "",
    "batch2",
  );
  assert.deepEqual(parseBackup(serializeBackup(herd, true), true).herd, herd);
  for (const corrupt of [
    (h) => {
      h.animals[0].paddock = "Otro";
    },
    (h) => {
      h.movements[1].from = "Otro";
    },
    (h) => {
      h.movements[1].date = "2025-11-30";
    },
    (h) => {
      h.movements[0].animalId = "missing";
    },
  ]) {
    const changed = structuredClone(herd);
    corrupt(changed);
    assert.throws(() => parseBackup(serializeBackup(changed, true), true));
  }
  assert.equal(
    parseBackup(serializeBackup(createDemoHerd(), true), true).herd.movements,
    undefined,
  );
});

test("corregir nacimiento no puede dejar un movimiento anterior al nacimiento", () => {
  const original = createDemoHerd();
  const herd = moveAnimals(
    { ...original, weighings: [] },
    ["demo-calf"],
    "Sur",
    "2025-11-06",
    "",
    "batch1",
  );
  const birth = herd.reproduction.find((e) => e.kind === "birth");
  assert.throws(
    () => updateReproduction(herd, { ...birth, date: "2025-11-07" }, "unused"),
    /historial/,
  );
});
