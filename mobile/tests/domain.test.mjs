import test from "node:test";
import assert from "node:assert/strict";
import {
  validateAnimal,
  parseWeight,
  history,
  dailyGain,
} from "../src/domain.ts";

test("identificación: conserva ceros iniciales y rechaza duplicados", () => {
  const animals = [{ id: "a", eid: "085800012345678", tag: "A001" }];
  assert.equal(
    validateAnimal("085800012345678", "Otra", animals),
    "Ya existe un animal con esa identificación.",
  );
  assert.equal(
    validateAnimal("", " a001 ", animals),
    "Ya existe un animal con esa identificación.",
  );
  assert.equal(validateAnimal("085800012345679", "002", animals), null);
  assert.ok(validateAnimal("123", "002", animals));
  assert.ok(validateAnimal("", "  ", animals));
});
test("pesos: admite coma decimal y rechaza entradas ambiguas", () => {
  assert.equal(parseWeight("425,5"), 425.5);
  assert.equal(parseWeight(" 320.2 "), 320.2);
  for (const value of [
    "",
    "0",
    "-1",
    "2001",
    "Infinity",
    "1,2,3",
    "12kg",
    "1e3",
  ])
    assert.equal(parseWeight(value), null);
});
test("historial individual y ganancia con fechas reales", () => {
  const herd = {
    animals: [],
    weighings: [
      { id: "1", animalId: "a", kg: 320, date: "2026-10-01T12:00:00.000Z" },
      { id: "2", animalId: "b", kg: 700, date: "2026-11-01T12:00:00.000Z" },
      { id: "3", animalId: "a", kg: 350, date: "2026-10-31T12:00:00.000Z" },
    ],
  };
  const records = history(herd, "a");
  assert.equal(records.length, 2);
  assert.equal(records[0].kg, 350);
  assert.equal(dailyGain(records), 1);
  assert.equal(dailyGain([records[0]]), null);
  assert.equal(dailyGain([records[0], { ...records[0], kg: 340 }]), null);
});
