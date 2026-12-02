import test from "node:test";
import assert from "node:assert/strict";
import {
  weightSeries,
  gainSeries,
  paddockWeightStats,
} from "../src/weightStats.ts";
import { createDemoHerd } from "../src/demo.ts";
import { moveAnimals } from "../src/domain.ts";

test("evolución ordena fechas y usa último pesaje diario sin alterar los registros", () => {
  const herd = createDemoHerd();
  herd.weighings.push({
    id: "later",
    animalId: "demo-mother",
    date: "2025-10-31T15:00:00Z",
    kg: 440,
  });
  const snapshot = JSON.stringify(herd);
  assert.deepEqual(weightSeries(herd, "demo-mother"), [
    { date: "2025-10-01", kg: 420 },
    { date: "2025-10-31", kg: 440 },
  ]);
  assert.equal(JSON.stringify(herd), snapshot);
  assert.equal(weightSeries(herd, "demo-calf").length, 1);
});
test("ganancia usa días reales entre fechas y admite pérdida y cero", () => {
  const herd = {
    animals: [],
    weighings: [
      { id: "1", animalId: "a", date: "2024-02-28T12:00:00Z", kg: 300 },
      { id: "2", animalId: "a", date: "2024-03-01T12:00:00Z", kg: 304 },
      { id: "3", animalId: "a", date: "2024-03-03T12:00:00Z", kg: 302 },
      { id: "4", animalId: "a", date: "2024-03-05T12:00:00Z", kg: 302 },
    ],
  };
  const series = gainSeries(herd, "a");
  assert.deepEqual(
    series.map((p) => p.kgPerDay),
    [2, -1, 0],
  );
  assert.deepEqual(
    series.map((p) => p.days),
    [2, 2, 2],
  );
  assert.equal(series[0].from, "2024-02-28");
});
test("sin dos fechas distintas no inventa una ganancia", () => {
  const herd = createDemoHerd();
  assert.deepEqual(gainSeries(herd, "demo-calf"), []);
  assert.deepEqual(gainSeries(herd, "missing"), []);
  assert.deepEqual(weightSeries(herd, "missing"), []);
  herd.weighings.push({
    id: "second",
    animalId: "demo-calf",
    date: "2025-11-05T15:00:00Z",
    kg: 33,
  });
  assert.deepEqual(gainSeries(herd, "demo-calf"), []);
});
test("potreros promedian un único último peso por animal y muestran cobertura y fechas", () => {
  const herd = createDemoHerd(),
    groups = paddockWeightStats(herd);
  const north = groups.find((g) => g.paddock === "Norte");
  assert.equal(north.total, 2);
  assert.equal(north.weighed, 2);
  assert.equal(north.average, 235);
  assert.equal(north.oldest, "2025-10-31");
  assert.equal(north.newest, "2025-11-05");
  const south = groups.find((g) => g.paddock === "Sur");
  assert.equal(south.total, 1);
  assert.equal(south.weighed, 0);
  assert.equal(south.average, null);
  assert.equal(south.oldest, undefined);
});
test("comparación usa ubicación actual y agrupa animales sin potrero sin imputarles peso cero", () => {
  const original = createDemoHerd();
  const herd = moveAnimals(
    original,
    ["demo-mother"],
    "Sur",
    "2025-12-01",
    "",
    "move1",
  );
  const south = paddockWeightStats(herd).find((g) => g.paddock === "Sur");
  assert.equal(south.total, 2);
  assert.equal(south.weighed, 1);
  assert.equal(south.average, 438);
  const unassigned = {
    ...herd,
    animals: herd.animals.map((a) =>
      a.id === "demo-cow2" ? { ...a, paddock: "" } : a,
    ),
  };
  assert.equal(
    paddockWeightStats(unassigned).find((g) => g.paddock === "").average,
    null,
  );
  assert.deepEqual(paddockWeightStats({ animals: [], weighings: [] }), []);
});
