import type { SQLiteDatabase } from "expo-sqlite";

export async function replaceWithRecovery(db: SQLiteDatabase, payload: string) {
  await db.withExclusiveTransactionAsync(async (tx) => {
    const current = await tx.getFirstAsync<{ payload: string }>(
      "SELECT payload FROM storage WHERE id = 1",
    );
    await tx.runAsync(
      "INSERT OR REPLACE INTO restore_recovery (id, payload) VALUES (1, ?)",
      current?.payload ?? '{"animals":[],"weighings":[]}',
    );
    await tx.runAsync(
      "INSERT OR REPLACE INTO storage (id, payload) VALUES (1, ?)",
      payload,
    );
  });
}
export async function undoRestore(
  db: SQLiteDatabase,
  validate: (payload: string) => void,
): Promise<string> {
  let restored = "";
  await db.withExclusiveTransactionAsync(async (tx) => {
    const previous = await tx.getFirstAsync<{ payload: string }>(
      "SELECT payload FROM restore_recovery WHERE id = 1",
    );
    if (!previous)
      throw new Error("No hay una restauración anterior para deshacer.");
    validate(previous.payload);
    await tx.runAsync(
      "INSERT OR REPLACE INTO storage (id, payload) VALUES (1, ?)",
      previous.payload,
    );
    await tx.runAsync("DELETE FROM restore_recovery WHERE id = 1");
    restored = previous.payload;
  });
  return restored;
}
