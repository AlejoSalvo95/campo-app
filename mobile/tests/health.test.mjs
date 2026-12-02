import test from "node:test";
import assert from "node:assert/strict";
import { createDemoHerd } from "../src/demo.ts";
import {
  saveHealthEvent,
  animalTimeline,
  updateReproduction,
  saveHealthBatch,
  healthReminders,
  setHealthReminderDone,
} from "../src/domain.ts";
import { serializeBackup, parseBackup } from "../src/backup.ts";

const event = {
  id: "health1",
  animalId: "demo-mother",
  kind: "Tratamiento",
  date: "2025-11-10",
  product: "Producto registrado",
  dose: "Dosis anotada por el usuario",
  notes: "Aplicación registrada",
  withdrawalUntil: "2025-11-20",
};
test("registra sanidad sin alterar pesajes ni reproducción y la incluye en la historia", () => {
  const herd = createDemoHerd();
  const next = saveHealthEvent(herd, event);
  assert.equal(next.health.length, 1);
  assert.equal(herd.health, undefined);
  assert.deepEqual(next.reproduction, herd.reproduction);
  assert.deepEqual(next.weighings, herd.weighings);
  assert.equal(animalTimeline(next, "demo-mother")[0].health.id, "health1");
  assert.equal(
    animalTimeline(next, "demo-calf").some((e) => e.health),
    false,
  );
});
test("corrige el mismo registro y permite sanidad en machos", () => {
  const herd = saveHealthEvent(createDemoHerd(), {
    ...event,
    animalId: "demo-calf",
  });
  const next = saveHealthEvent(
    herd,
    {
      ...herd.health[0],
      product: "Producto corregido",
      withdrawalUntil: "2025-11-25",
    },
    true,
  );
  assert.equal(next.health.length, 1);
  assert.equal(next.health[0].product, "Producto corregido");
  assert.equal(herd.health[0].product, event.product);
  assert.throws(
    () => saveHealthEvent(herd, { ...event, id: "missing" }, true),
    /No se encontró/,
  );
  assert.throws(
    () => saveHealthEvent(herd, { ...herd.health[0] }),
    /ya existe/,
  );
});
test("valida aplicación, observaciones y fin de retiro sin calcular recomendaciones", () => {
  const herd = createDemoHerd();
  assert.throws(
    () => saveHealthEvent(herd, { ...event, product: " " }),
    /producto/,
  );
  assert.throws(
    () => saveHealthEvent(herd, { ...event, kind: "Observación", notes: "" }),
    /observación/,
  );
  assert.throws(
    () => saveHealthEvent(herd, { ...event, date: "2999-01-01" }),
    /futura/,
  );
  assert.throws(
    () => saveHealthEvent(herd, { ...event, date: "2025-02-30" }),
    /fecha/,
  );
  assert.throws(
    () => saveHealthEvent(herd, { ...event, withdrawalUntil: "2025-11-09" }),
    /retiro/,
  );
  assert.throws(
    () =>
      saveHealthEvent(herd, {
        ...event,
        animalId: "demo-calf",
        date: "2025-11-01",
      }),
    /nacimiento/,
  );
  const observation = saveHealthEvent(herd, {
    ...event,
    kind: "Observación",
    product: "",
    dose: "",
    notes: "Observación de campo",
    withdrawalUntil: undefined,
  });
  assert.equal(observation.health[0].notes, "Observación de campo");
});
test("respaldo restaura sanidad y rechaza referencias, fechas e identificadores inválidos", () => {
  const herd = saveHealthEvent(createDemoHerd(), event);
  assert.deepEqual(parseBackup(serializeBackup(herd, true), true).herd, herd);
  for (const change of [
    (h) => {
      h.health[0].animalId = "inexistente";
    },
    (h) => {
      h.health[0].withdrawalUntil = "2025-11-01";
    },
    (h) => {
      h.health.push({ ...h.health[0] });
    },
    (h) => {
      h.health[0].notes = 42;
    },
  ]) {
    const copy = structuredClone(herd);
    change(copy);
    assert.throws(() => parseBackup(serializeBackup(copy, true), true));
  }
  assert.equal(
    parseBackup(serializeBackup(createDemoHerd(), true), true).herd.health,
    undefined,
  );
});

test("corregir nacimiento no puede dejar tratamientos anteriores al nacimiento de la cría", () => {
  const original = createDemoHerd();
  const herd = saveHealthEvent(
    { ...original, weighings: [] },
    { ...event, animalId: "demo-calf", date: "2025-11-06" },
  );
  const birth = herd.reproduction.find((e) => e.kind === "birth");
  assert.throws(
    () => updateReproduction(herd, { ...birth, date: "2025-11-07" }, "unused"),
    /historial/,
  );
});

test("sanidad por lote agrega un registro por animal y conserva agrupación al exportar", () => {
  const herd = createDemoHerd();
  const { id, animalId, ...details } = event;
  const next = saveHealthBatch(
    herd,
    ["demo-mother", "demo-calf"],
    details,
    "batch1",
  );
  assert.equal(next.health.length, 2);
  assert.equal(new Set(next.health.map((e) => e.id)).size, 2);
  assert.ok(
    next.health.every(
      (e) => e.batchId === "batch1" && e.product === event.product,
    ),
  );
  assert.equal(
    animalTimeline(next, "demo-calf").filter((e) => e.health).length,
    1,
  );
  assert.deepEqual(
    parseBackup(serializeBackup(next, true), true).herd.health,
    next.health,
  );
  assert.equal(herd.health, undefined);
});
test("lote inválido no deja registros parciales aunque falle el último animal", () => {
  const herd = createDemoHerd(),
    original = JSON.stringify(herd);
  const { id, animalId, ...details } = event;
  assert.throws(
    () =>
      saveHealthBatch(
        herd,
        ["demo-mother", "demo-calf"],
        { ...details, date: "2025-10-31" },
        "batch1",
      ),
    /Caravana 00521/,
  );
  assert.equal(JSON.stringify(herd), original);
  assert.throws(
    () =>
      saveHealthBatch(herd, ["demo-mother", "inexistente"], details, "batch1"),
    /disponible/,
  );
  assert.equal(JSON.stringify(herd), original);
});
test("bloquea selección vacía, repetida y reintento de un lote ya registrado", () => {
  const herd = createDemoHerd();
  const { id, animalId, ...details } = event;
  assert.throws(
    () => saveHealthBatch(herd, [], details, "batch1"),
    /Seleccioná/,
  );
  assert.throws(
    () =>
      saveHealthBatch(herd, ["demo-mother", "demo-mother"], details, "batch1"),
    /repetidos/,
  );
  const next = saveHealthBatch(herd, ["demo-mother"], details, "batch1");
  assert.throws(
    () => saveHealthBatch(next, ["demo-mother"], details, "batch1"),
    /ya fue registrada/,
  );
  const corrected = saveHealthEvent(
    next,
    { ...next.health[0], notes: "Corregido" },
    true,
  );
  assert.equal(corrected.health[0].batchId, "batch1");
});

test("agenda clasifica por día local y ordena vencidos, hoy y programados", () => {
  let herd = createDemoHerd();
  for (const [id, nextCheckDate] of [
    ["future", "2025-11-13"],
    ["past", "2025-11-11"],
    ["today", "2025-11-12"],
  ])
    herd = saveHealthEvent(herd, { ...event, id, nextCheckDate });
  const agenda = healthReminders(herd, "2025-11-12");
  assert.deepEqual(
    agenda.map((e) => e.status),
    ["Vencido", "Hoy", "Programado"],
  );
  assert.deepEqual(
    agenda.map((e) => e.event.id),
    ["past", "today", "future"],
  );
  assert.equal(healthReminders(createDemoHerd(), "2025-11-12").length, 0);
});
test("marcar realizado y reabrir no crea tratamientos ni cambia fecha de aplicación", () => {
  const herd = saveHealthEvent(createDemoHerd(), {
    ...event,
    nextCheckDate: "2025-12-01",
  });
  const done = setHealthReminderDone(herd, event.id, true);
  assert.equal(healthReminders(done, "2026-01-01").length, 0);
  assert.equal(healthReminders(done, "2026-01-01", true).length, 1);
  assert.equal(done.health.length, 1);
  assert.equal(done.health[0].date, event.date);
  assert.equal(herd.health[0].followUpDoneAt, undefined);
  const reopened = setHealthReminderDone(done, event.id, false);
  assert.equal(healthReminders(reopened, "2026-01-01").length, 1);
  assert.throws(
    () => setHealthReminderDone(herd, "missing", true),
    /No se encontró/,
  );
});
test("editar notas conserva realización y cambiar fecha reabre el recordatorio", () => {
  const herd = setHealthReminderDone(
    saveHealthEvent(createDemoHerd(), {
      ...event,
      nextCheckDate: "2025-12-01",
    }),
    event.id,
    true,
  );
  const { followUpDoneAt, ...draft } = herd.health[0];
  const preserved = saveHealthEvent(
    herd,
    { ...draft, notes: "Nota corregida" },
    true,
  );
  assert.equal(preserved.health[0].followUpDoneAt, followUpDoneAt);
  const changed = saveHealthEvent(
    herd,
    { ...draft, nextCheckDate: "2025-12-02" },
    true,
  );
  assert.equal(changed.health[0].followUpDoneAt, undefined);
  const { nextCheckDate, ...withoutReminder } = draft;
  const cleared = saveHealthEvent(herd, withoutReminder, true);
  assert.equal(healthReminders(cleared, "2026-01-01").length, 0);
  assert.throws(
    () =>
      saveHealthEvent(herd, { ...draft, nextCheckDate: "2025-11-01" }, true),
    /próximo control/,
  );
});
test("recordatorios de lote y realizados sobreviven al respaldo", () => {
  const { id, animalId, ...details } = event;
  let herd = saveHealthBatch(
    createDemoHerd(),
    ["demo-mother", "demo-calf"],
    { ...details, nextCheckDate: "2025-12-01" },
    "reminder-batch",
  );
  herd = setHealthReminderDone(herd, herd.health[0].id, true);
  const restored = parseBackup(serializeBackup(herd, true), true).herd;
  assert.equal(healthReminders(restored, "2026-01-01").length, 1);
  assert.equal(healthReminders(restored, "2026-01-01", true).length, 1);
  const invalid = structuredClone(herd);
  invalid.health[0].nextCheckDate = "2025-11-01";
  assert.throws(
    () => parseBackup(serializeBackup(invalid, true), true),
    /próximo control/,
  );
});
