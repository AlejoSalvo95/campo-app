import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  localDateFromInput,
  inputFromLocalDate,
  calendarBounds,
} from "../src/calendarDates.ts";

test("convierte fechas locales y rechaza días inexistentes", () => {
  const leap = localDateFromInput("29/02/2024");
  assert.equal(inputFromLocalDate(leap), "29/02/2024");
  assert.equal(leap.getHours(), 12);
  for (const invalid of [
    "29/02/2025",
    "31/04/2026",
    "00/01/2026",
    "1/1/2026",
    "2026-11-25",
    "",
  ])
    assert.equal(localDateFromInput(invalid), null);
});
test("fecha elegida no cambia de día al usar distintas zonas horarias", () => {
  const url = new URL("../src/calendarDates.ts", import.meta.url).href;
  const script = `import {localDateFromInput,inputFromLocalDate} from ${JSON.stringify(url)}; console.log(inputFromLocalDate(localDateFromInput('25/11/2026')));`;
  for (const TZ of [
    "America/Montevideo",
    "Pacific/Auckland",
    "America/Los_Angeles",
  ]) {
    const value = execFileSync(
      process.execPath,
      ["--input-type=module", "-e", script],
      {
        env: { ...process.env, TZ },
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    assert.equal(value.trim(), "25/11/2026");
  }
});
test("eventos realizados se limitan a hoy y concepción al diagnóstico", () => {
  const today = new Date(2026, 10, 25, 23, 40);
  const event = calendarBounds("30/11/2026", today, true);
  assert.equal(inputFromLocalDate(event.initial), "25/11/2026");
  assert.equal(inputFromLocalDate(event.maximum), "25/11/2026");
  const conception = calendarBounds("20/11/2026", today, true, "15/11/2026");
  assert.equal(inputFromLocalDate(conception.initial), "15/11/2026");
  assert.equal(today.getHours(), 23);
});
test("campos opcionales permiten futuro y el calendario no altera el texto inválido", () => {
  const today = new Date(2026, 10, 25);
  const future = calendarBounds("01/03/2027", today, false);
  assert.equal(inputFromLocalDate(future.initial), "01/03/2027");
  assert.equal(future.maximum, undefined);
  const invalid = "31/02/2026";
  const fallback = calendarBounds(invalid, today, false);
  assert.equal(inputFromLocalDate(fallback.initial), "25/11/2026");
  assert.equal(invalid, "31/02/2026");
});
