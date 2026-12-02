import { useEffect, useRef, useState } from "react";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";
import {
  displayEventDate,
  healthReminders,
  setHealthReminderDone,
  todayDate,
} from "./domain";
import type { Animal, Herd } from "./domain";

export default function HealthAgenda({
  herd,
  onSave,
  onAnimal,
  onNotice,
}: {
  herd: Herd;
  onSave: (next: Herd) => Promise<void>;
  onAnimal: (animal: Animal) => void;
  onNotice: (message: string) => void;
}) {
  const [today, setToday] = useState(todayDate);
  const [completed, setCompleted] = useState(false);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") setToday(todayDate());
    });
    const interval = setInterval(() => {
      if (AppState.currentState === "active") setToday(todayDate());
    }, 60000);
    return () => {
      subscription.remove();
      clearInterval(interval);
    };
  }, []);
  const pending = healthReminders(herd, today);
  const done = healthReminders(herd, today, true);
  const entries = completed ? done : pending;
  async function mark(id: string, value: boolean) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await onSave(setHealthReminderDone(herd, id, value));
      onNotice(
        value
          ? "Recordatorio marcado como realizado. Si hubo una aplicación, registrala en la ficha."
          : "El recordatorio volvió a pendientes.",
      );
    } catch {
      setError("No se pudo actualizar el recordatorio. Intentá de nuevo.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <View style={s.card}>
      <Text style={s.title}>Agenda sanitaria</Text>
      <Text style={s.muted}>
        {pending.filter((e) => e.status === "Vencido").length} vencidos ·{" "}
        {pending.filter((e) => e.status === "Hoy").length} para hoy ·{" "}
        {pending.filter((e) => e.status === "Programado").length} programados
      </Text>
      <Text style={s.muted}>
        Fechas que anotaste en Sanidad. Se muestran al abrir la app; no envían
        notificaciones con la app cerrada.
      </Text>
      <View style={s.choices}>
        {[false, true].map((value) => (
          <Pressable
            key={String(value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: completed === value }}
            onPress={() => {
              setCompleted(value);
              setAll(false);
            }}
            style={[s.button, completed === value && s.active]}
          >
            <Text style={completed === value ? s.dark : s.text}>
              {value
                ? `Realizados (${done.length})`
                : `Pendientes (${pending.length})`}
            </Text>
          </Pressable>
        ))}
      </View>
      {entries.length === 0 && (
        <Text style={s.muted}>
          {completed
            ? "Todavía no hay recordatorios realizados."
            : "Sin controles pendientes. Podés agregar una próxima fecha al registrar sanidad."}
        </Text>
      )}
      {(all ? entries : entries.slice(0, 5)).map(
        ({ event, animal, status }) => (
          <View key={event.id} style={s.row}>
            <Text style={s.text}>
              {status} · {displayEventDate(event.nextCheckDate!)}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => onAnimal(animal)}
            >
              <Text style={s.link}>Caravana {animal.tag} →</Text>
            </Pressable>
            <Text style={s.muted}>
              {event.kind}
              {event.product ? ` · ${event.product}` : ""}
            </Text>
            {event.followUpDoneAt && (
              <Text style={s.muted}>
                Marcado como realizado: {displayEventDate(event.followUpDoneAt)}
              </Text>
            )}
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => void mark(event.id, !completed)}
              style={[s.button, busy && { opacity: 0.5 }]}
            >
              <Text style={s.text}>
                {completed ? "Volver a pendiente" : "Marcar como realizado"}
              </Text>
            </Pressable>
          </View>
        ),
      )}
      {entries.length > 5 && (
        <Pressable
          accessibilityRole="button"
          onPress={() => setAll((v) => !v)}
          style={s.button}
        >
          <Text style={s.text}>
            {all ? "Mostrar menos" : `Ver los ${entries.length} recordatorios`}
          </Text>
        </Pressable>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  card: {
    backgroundColor: "#17171a",
    borderWidth: 1,
    borderColor: "#303035",
    borderRadius: 18,
    padding: 20,
    gap: 12,
    marginVertical: 16,
  },
  title: { fontSize: 23, fontWeight: "700", color: "#f5f5f5" },
  text: { color: "#eeeef2", fontSize: 15, lineHeight: 23 },
  muted: { color: "#aaaab1", fontSize: 14, lineHeight: 22 },
  link: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "700",
    paddingVertical: 8,
  },
  button: {
    borderWidth: 1,
    borderColor: "#45454d",
    borderRadius: 12,
    padding: 13,
    alignItems: "center",
  },
  active: { backgroundColor: "#f1f1f3" },
  dark: { color: "#111114", fontSize: 15, fontWeight: "700" },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  row: { borderTopWidth: 1, borderColor: "#303035", paddingTop: 12, gap: 8 },
  error: { color: "#ffaaaa", fontSize: 14, lineHeight: 22 },
});
