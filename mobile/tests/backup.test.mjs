import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createDemoHerd } from "../src/demo.ts";
import { parseBackup, serializeBackup } from "../src/backup.ts";
import { replaceWithRecovery, undoRestore } from "../src/restoreStorage.ts";

test("respaldo completo conserva historial, vínculos y ceros iniciales", () => {
  const herd = createDemoHerd();
  const parsed = parseBackup(serializeBackup(herd, true), true);
  assert.deepEqual(parsed.herd, herd);
  assert.equal(parsed.herd.animals[0].tag, "00482");
});
test("admite respaldos antiguos sin reproducción y bloquea mezcla real/demo", () => {
  const old = { format: "appcampo-v1", animals: [], weighings: [] };
  assert.deepEqual(parseBackup(JSON.stringify(old), false).herd, {
    animals: [],
    weighings: [],
    reproduction: [],
  });
  assert.throws(
    () => parseBackup(serializeBackup(createDemoHerd(), true), false),
    /demostración/,
  );
  assert.throws(() => parseBackup(JSON.stringify(old), true), /rodeo real/);
});
test("rechaza archivos desconocidos o dañados sin modificar el original", () => {
  assert.throws(() => parseBackup("no es JSON", false), /JSON/);
  assert.throws(() => parseBackup("{}", false), /compatible/);
  const herd = createDemoHerd(),
    original = JSON.stringify(herd);
  const checks = [
    (h) => h.animals.push({ ...h.animals[0] }),
    (h) => {
      h.animals[1].eid = h.animals[0].eid;
    },
    (h) => {
      h.animals[1].motherId = "inexistente";
    },
    (h) => {
      h.weighings[0].kg = -4;
    },
    (h) => {
      h.weighings[0].animalId = "inexistente";
    },
    (h) => {
      h.weighings[0].date = "2025-02-30T12:00:00Z";
    },
    (h) => {
      h.reproduction[1].conceptionDate = "2025-12-01";
    },
    (h) => {
      h.reproduction[2].calfId = "inexistente";
    },
    (h) => {
      h.animals[1].sex = "Hembra";
      h.animals[0].motherId = "demo-calf";
    },
  ];
  for (const corrupt of checks) {
    const changed = structuredClone(herd);
    corrupt(changed);
    assert.throws(() => parseBackup(serializeBackup(changed, true), true));
  }
  assert.equal(JSON.stringify(herd), original);
});

function database(initial) {
  const native = new DatabaseSync(":memory:");
  native.exec(
    "CREATE TABLE storage (id INTEGER PRIMARY KEY, payload TEXT NOT NULL); CREATE TABLE restore_recovery (id INTEGER PRIMARY KEY, payload TEXT NOT NULL)",
  );
  native.prepare("INSERT INTO storage VALUES (1, ?)").run(initial);
  let fail = false;
  const tx = {
    async getFirstAsync(sql) {
      return native.prepare(sql).get() ?? null;
    },
    async runAsync(sql, ...params) {
      if (fail && sql.includes("INTO storage")) throw Error("Disco lleno");
      return native.prepare(sql).run(...params);
    },
  };
  const db = {
    async withExclusiveTransactionAsync(task) {
      native.exec("BEGIN");
      try {
        await task(tx);
        native.exec("COMMIT");
      } catch (error) {
        native.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return {
    native,
    db,
    setFail: () => {
      fail = true;
    },
    current: () =>
      native.prepare("SELECT payload FROM storage WHERE id=1").get().payload,
    recovery: () =>
      native.prepare("SELECT payload FROM restore_recovery WHERE id=1").get()
        ?.payload,
  };
}
test("restaura y deshace usando la copia almacenada en SQLite", async () => {
  const store = database('{"animals":[],"weighings":[]}');
  try {
    const next = JSON.stringify(createDemoHerd());
    await replaceWithRecovery(store.db, next);
    assert.equal(store.current(), next);
    assert.equal(store.recovery(), '{"animals":[],"weighings":[]}');
    const restored = await undoRestore(store.db, JSON.parse);
    assert.equal(store.current(), restored);
    assert.equal(store.recovery(), undefined);
    await assert.rejects(undoRestore(store.db, JSON.parse), /No hay/);
  } finally {
    store.native.close();
  }
});
test("una escritura fallida revierte tanto el reemplazo como la copia de recuperación", async () => {
  const store = database("original");
  try {
    await replaceWithRecovery(store.db, "primer respaldo");
    store.setFail();
    await assert.rejects(
      replaceWithRecovery(store.db, "segundo respaldo"),
      /Disco lleno/,
    );
    assert.equal(store.current(), "primer respaldo");
    assert.equal(store.recovery(), "original");
  } finally {
    store.native.close();
  }
});
test("una recuperación inválida no reemplaza los datos ni elimina la copia", async () => {
  const store = database("dañado");
  try {
    await replaceWithRecovery(store.db, "actual");
    await assert.rejects(undoRestore(store.db, JSON.parse));
    assert.equal(store.current(), "actual");
    assert.equal(store.recovery(), "dañado");
  } finally {
    store.native.close();
  }
});
