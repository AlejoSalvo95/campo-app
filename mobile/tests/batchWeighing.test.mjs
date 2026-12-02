import test from "node:test";
import assert from "node:assert/strict";
import { createDemoHerd } from "../src/demo.ts";
import { saveWeighingBatch, saveWeighing, history } from "../src/domain.ts";
import { parseBackup, serializeBackup } from "../src/backup.ts";
import { createCsvReport } from "../src/reports.ts";

const ids = ["demo-mother", "demo-calf"];
test("jornada guarda pesos distintos con coma decimal y fecha común", () => {
  const herd = createDemoHerd();
  const next = saveWeighingBatch(
    herd,
    ids,
    { "demo-mother": "450,5", "demo-calf": "62" },
    "2025-12-01",
    "weigh1",
  );
  assert.equal(next.weighings.length, herd.weighings.length + 2);
  assert.equal(history(next, "demo-mother")[0].kg, 450.5);
  assert.equal(history(next, "demo-calf")[0].kg, 62);
  assert.ok(
    next.weighings
      .slice(-2)
      .every(
        (w) => w.date === "2025-12-01T12:00:00.000Z" && w.batchId === "weigh1",
      ),
  );
  assert.equal(herd.weighings.length, 3);
  assert.deepEqual(next.animals, herd.animals);
});
test("falta de peso, dato inválido o fecha incompatible no deja pesajes parciales", () => {
  const herd = createDemoHerd(),
    snapshot = JSON.stringify(herd);
  for (const weight of ["", "0", "-1", "2001", "12kg"]) {
    assert.throws(
      () =>
        saveWeighingBatch(
          herd,
          ids,
          { "demo-mother": "450", "demo-calf": weight },
          "2025-12-01",
          "weigh1",
        ),
      /00521/,
    );
    assert.equal(JSON.stringify(herd), snapshot);
  }
  assert.throws(
    () =>
      saveWeighingBatch(
        herd,
        ids,
        { "demo-mother": "450", "demo-calf": "32" },
        "2025-11-01",
        "weigh1",
      ),
    /00521/,
  );
  assert.throws(
    () =>
      saveWeighingBatch(
        herd,
        ids,
        { "demo-mother": "450", "demo-calf": "32" },
        "2999-01-01",
        "weigh1",
      ),
    /fecha/,
  );
  assert.throws(
    () => saveWeighingBatch(herd, ids, {}, "2025-02-30", "weigh1"),
    /fecha/,
  );
  assert.equal(JSON.stringify(herd), snapshot);
});
test("rechaza selección vacía, repetida, inexistente y reintento duplicado", () => {
  const herd = createDemoHerd();
  assert.throws(
    () => saveWeighingBatch(herd, [], {}, "2025-12-01", "weigh1"),
    /Seleccioná/,
  );
  assert.throws(
    () =>
      saveWeighingBatch(
        herd,
        ["demo-mother", "demo-mother"],
        {},
        "2025-12-01",
        "weigh1",
      ),
    /repetidos/,
  );
  assert.throws(
    () => saveWeighingBatch(herd, ["missing"], {}, "2025-12-01", "weigh1"),
    /disponible/,
  );
  const next = saveWeighingBatch(
    herd,
    ids,
    { "demo-mother": "450", "demo-calf": "62" },
    "2025-12-01",
    "weigh1",
  );
  assert.throws(
    () =>
      saveWeighingBatch(
        next,
        ids,
        { "demo-mother": "450", "demo-calf": "62" },
        "2025-12-01",
        "weigh1",
      ),
    /ya fue registrada/,
  );
});
test("corrección individual preserva la referencia de jornada sin duplicar el peso", () => {
  const herd = saveWeighingBatch(
    createDemoHerd(),
    ids,
    { "demo-mother": "450", "demo-calf": "62" },
    "2025-12-01",
    "weigh1",
  );
  const original = history(herd, "demo-calf")[0];
  const corrected = saveWeighing(
    herd,
    {
      id: original.id,
      animalId: original.animalId,
      date: original.date,
      kg: 65,
    },
    true,
  );
  const record = history(corrected, "demo-calf")[0];
  assert.equal(record.batchId, "weigh1");
  assert.equal(record.kg, 65);
  assert.equal(corrected.weighings.length, herd.weighings.length);
  assert.equal(original.kg, 62);
});
test("backup y CSV conservan pesajes y referencia de jornada", () => {
  const herd = saveWeighingBatch(
    createDemoHerd(),
    ids,
    { "demo-mother": "450", "demo-calf": "62" },
    "2025-12-01",
    "weigh1",
  );
  assert.deepEqual(parseBackup(serializeBackup(herd, true), true).herd, herd);
  const report = createCsvReport(herd, "historial", true, {
    type: "Pesaje",
    from: "2025-12-01",
    until: "2025-12-01",
  });
  assert.equal(report.rows, 2);
  assert.equal(report.text.split('"weigh1"').length - 1, 2);
  const invalid = structuredClone(herd);
  invalid.weighings.at(-1).batchId = 42;
  assert.throws(
    () => parseBackup(serializeBackup(invalid, true), true),
    /jornada/,
  );
});
