import test from "node:test";
import assert from "node:assert/strict";
import { createDemoHerd } from "../src/demo.ts";
import { csvCell, createCsvReport, parseReportDate } from "../src/reports.ts";
import {
  moveAnimals,
  saveHealthEvent,
  setHealthReminderDone,
} from "../src/domain.ts";

test("planilla del rodeo conserva identificación, familia, ubicación y último peso", () => {
  const herd = createDemoHerd(),
    original = JSON.stringify(herd);
  const report = createCsvReport(herd, "rodeo", true);
  assert.equal(report.rows, 3);
  assert.ok(report.text.startsWith('\uFEFF"Modo";'));
  assert.ok(
    report.text.includes(
      '"00482";"858000000000482";"Hembra";"Hereford";"Norte"',
    ),
  );
  assert.ok(report.text.includes('"438";"2025-10-31"'));
  assert.ok(report.text.includes('"2025-11-05";"00482";"Toro 18"'));
  assert.equal(JSON.stringify(herd), original);
});
test("historial incluye todos los módulos y estado de recordatorios", () => {
  let herd = moveAnimals(
    createDemoHerd(),
    ["demo-mother"],
    "Sur",
    "2025-12-01",
    "Rotación",
    "move1",
  );
  herd = saveHealthEvent(herd, {
    id: "health1",
    animalId: "demo-mother",
    kind: "Vacuna",
    date: "2025-11-15",
    product: "Producto anotado",
    dose: "Dosis anotada",
    notes: "Registro sanitario",
    withdrawalUntil: "2025-11-20",
    nextCheckDate: "2025-12-02",
  });
  herd = setHealthReminderDone(herd, "health1", true);
  const report = createCsvReport(herd, "historial", false);
  assert.equal(report.rows, 8);
  for (const value of [
    "Pesaje",
    "Servicio",
    "Diagnóstico de preñez",
    "Parto",
    "Vacuna",
    "Movimiento de potrero",
    "Producto anotado",
    "2025-12-02",
    "move1",
    "Rodeo real",
  ])
    assert.ok(report.text.includes(value), value);
  assert.ok(report.text.includes(herd.health[0].followUpDoneAt));
  const moved = createCsvReport(herd, "rodeo", false);
  assert.ok(moved.text.includes('"Hereford";"Sur"'));
});
test("escapa comillas, separadores y saltos de línea y neutraliza fórmulas", () => {
  assert.equal(csvCell('Producto; "A"\nDetalle'), '"Producto; ""A""\nDetalle"');
  assert.equal(csvCell("=1+1"), '"\'=1+1"');
  assert.equal(csvCell("  @SUM(A1)"), '"\'  @SUM(A1)"');
  assert.equal(csvCell("\t123"), '"\'\t123"');
  assert.equal(csvCell("00482"), '"00482"');
  assert.equal(csvCell(undefined), '""');
  assert.equal(csvCell(425.5), '"425.5"');
});
test("reportes vacíos y respaldos antiguos conservan encabezados válidos", () => {
  const herd = { animals: [], weighings: [] };
  for (const kind of ["rodeo", "historial"]) {
    const report = createCsvReport(herd, kind, false);
    assert.equal(report.rows, 0);
    assert.ok(report.text.endsWith("\r\n"));
    assert.equal(report.text.split("\r\n").length, 2);
  }
});
test("la demostración marca todas sus filas y el historial ordena por fecha", () => {
  const herd = createDemoHerd();
  const report = createCsvReport(herd, "historial", true);
  const rows = report.text.split("\r\n").slice(1, -1);
  assert.ok(rows.every((row) => row.startsWith('"Demostración";')));
  const dates = rows.map((row) => row.split(";")[1]);
  assert.deepEqual(dates, [...dates].sort().reverse());
});

test("filtro de potrero usa ubicación actual y conserva familia fuera de la selección", () => {
  const herd = moveAnimals(
    createDemoHerd(),
    ["demo-calf"],
    "Sur",
    "2025-12-01",
    "",
    "batch1",
  );
  const summary = createCsvReport(herd, "rodeo", true, { paddock: "Sur" });
  assert.equal(summary.rows, 2);
  assert.ok(summary.text.includes('"2025-11-05";"00482";"Toro 18"'));
  const history = createCsvReport(herd, "historial", true, {
    paddock: "Sur",
    type: "Pesaje",
  });
  assert.equal(history.rows, 1);
  assert.ok(history.text.includes('"00521"'));
  const unassigned = {
    ...herd,
    animals: herd.animals.map((a) =>
      a.id === "demo-cow2" ? { ...a, paddock: "" } : a,
    ),
  };
  assert.equal(
    createCsvReport(unassigned, "rodeo", false, { paddock: "" }).rows,
    1,
  );
  assert.equal(
    createCsvReport(herd, "rodeo", true, { paddock: "Inexistente" }).rows,
    0,
  );
});
test("fechas inclusivas y tipo se combinan sin modificar los datos", () => {
  const herd = createDemoHerd(),
    snapshot = JSON.stringify(herd);
  assert.equal(
    createCsvReport(herd, "historial", true, {
      from: "2025-10-01",
      until: "2025-10-31",
      type: "Pesaje",
    }).rows,
    2,
  );
  assert.equal(
    createCsvReport(herd, "historial", true, {
      from: "2025-10-31",
      until: "2025-10-31",
    }).rows,
    1,
  );
  assert.equal(
    createCsvReport(herd, "historial", true, { until: "2025-01-25" }).rows,
    1,
  );
  assert.equal(
    createCsvReport(herd, "historial", true, { from: "2025-11-06" }).rows,
    0,
  );
  const report = createCsvReport(herd, "historial", true, {
    from: "2025-01-01",
    type: "Parto",
    paddock: "Norte",
  });
  assert.equal(report.rows, 1);
  assert.ok(report.text.includes("Filtro: potrero actual"));
  assert.ok(report.text.includes('"Norte";"2025-01-01";"";"Parto"'));
  assert.equal(JSON.stringify(herd), snapshot);
});
test("rechaza rangos inválidos y filtros de evento en el reporte de ubicación actual", () => {
  const herd = createDemoHerd();
  assert.throws(
    () =>
      createCsvReport(herd, "historial", true, {
        from: "2025-12-01",
        until: "2025-01-01",
      }),
    /Desde/,
  );
  assert.throws(
    () => createCsvReport(herd, "historial", true, { from: "2025-02-30" }),
    /inválida/,
  );
  assert.throws(
    () => createCsvReport(herd, "historial", true, { from: "01/01/2025" }),
    /fechas/,
  );
  assert.throws(
    () => createCsvReport(herd, "historial", true, { type: "Inventado" }),
    /tipo/,
  );
  assert.throws(
    () => createCsvReport(herd, "rodeo", true, { from: "2025-01-01" }),
    /historial/,
  );
});
test("entrada de fechas valida calendario sin desplazamiento de zona horaria", () => {
  assert.equal(parseReportDate("29/02/2024"), "2024-02-29");
  assert.equal(parseReportDate(" 01/11/2025 "), "2025-11-01");
  for (const date of ["29/02/2025", "31/04/2025", "1/1/2025", "2025-01-01", ""])
    assert.equal(parseReportDate(date), null);
});
