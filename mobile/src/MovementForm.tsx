import DateField from "./DateField";
import { useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  correctMovement,
  displayEventDate,
  moveAnimals,
  parseEventDate,
  todayDate,
} from "./domain";
import type { Animal, Herd, Movement } from "./domain";
import { useDiscardChanges } from "./useDiscardChanges";
const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
export default function MovementForm({
  animals,
  herd,
  event,
  onSave,
  onSaved,
}: {
  animals: Animal[];
  herd: Herd;
  event?: Movement;
  onSave: (next: Herd) => Promise<void>;
  onSaved: (message: string) => void;
}) {
  const [visible, setVisible] = useState(false),
    [to, setTo] = useState(""),
    [date, setDate] = useState(""),
    [notes, setNotes] = useState(""),
    [error, setError] = useState(""),
    [saving, setSaving] = useState(false);
  const lock = useRef(false),
    batch = useRef("");
  const discard = useDiscardChanges([to, date, notes]);
  const close = () => discard.close(saving, () => setVisible(false));
  const canEdit =
    !event ||
    (herd.movements ?? []).filter((m) => m.animalId === event.animalId).at(-1)
      ?.id === event.id;
  const paddocks = [
    ...new Set(herd.animals.map((a) => a.paddock).filter(Boolean)),
  ];
  function open() {
    const initial = [
      event?.to ?? "",
      displayEventDate(event?.date ?? todayDate()),
      event?.notes ?? "",
    ];
    discard.start(initial);
    setTo(initial[0]);
    setDate(initial[1]);
    setNotes(initial[2]);
    setError("");
    batch.current = uid();
    setVisible(true);
  }
  async function save() {
    if (lock.current) return;
    const parsed = parseEventDate(date);
    if (!parsed) {
      setError("Ingresá una fecha válida: DD/MM/AAAA.");
      return;
    }
    let next: Herd;
    try {
      next = event
        ? correctMovement(herd, event.id, to, parsed, notes)
        : moveAnimals(
            herd,
            animals.map((a) => a.id),
            to,
            parsed,
            notes,
            batch.current,
          );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Revisá los datos.");
      return;
    }
    lock.current = true;
    setSaving(true);
    try {
      await onSave(next);
      onSaved(
        event
          ? "Movimiento corregido y potrero actualizado."
          : `Movimiento guardado para ${animals.length} animal${animals.length === 1 ? "" : "es"}.`,
      );
      setVisible(false);
    } catch {
      setError(
        "No se pudo guardar. No se confirmó el movimiento. Intentá de nuevo.",
      );
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }
  const input = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    placeholder: string,
  ) => (
    <View style={s.field}>
      <Text style={s.muted}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor="#92929d"
        keyboardAppearance="dark"
        style={s.input}
      />
    </View>
  );
  return (
    <>
      {event && (
        <View style={s.field}>
          <Text style={s.title}>Movimiento de potrero</Text>
          <Text style={s.muted}>{displayEventDate(event.date)}</Text>
          <Text style={s.text}>
            {event.from || "Sin asignar"} → {event.to}
          </Text>
          {!!event.notes && <Text style={s.muted}>{event.notes}</Text>}
        </View>
      )}
      {canEdit && (
        <Pressable accessibilityRole="button" onPress={open} style={s.button}>
          <Text style={s.text}>
            {event
              ? "Corregir último movimiento"
              : animals.length > 1
                ? `Mover ${animals.length} animales`
                : "+ Registrar movimiento"}
          </Text>
        </Pressable>
      )}
      <Modal visible={visible} animationType="slide" onRequestClose={close}>
        <SafeAreaView style={s.safe}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={s.content}
            >
              <Text style={s.title}>
                {event ? "Corregir movimiento" : "Movimiento de potrero"}
              </Text>
              <Text style={s.muted}>
                Animales seleccionados: {animals.length}
              </Text>
              {animals.map((a) => (
                <Text key={a.id} style={s.text}>
                  {a.tag} · Origen:{" "}
                  {(event?.from ?? a.paddock) || "Sin asignar"}
                </Text>
              ))}
              {input("Potrero de destino *", to, setTo, "Ej. Sur")}
              <View style={s.choices}>
                {paddocks.map((p) => (
                  <Pressable
                    key={p}
                    accessibilityRole="button"
                    onPress={() => setTo(p)}
                    style={s.button}
                  >
                    <Text style={s.text}>{p}</Text>
                  </Pressable>
                ))}
              </View>
              <DateField
                label="Fecha del movimiento *"
                value={date}
                onChange={setDate}
                disabled={saving}
                maximumToday
              />
              {input(
                "Observaciones",
                notes,
                setNotes,
                "Motivo o detalle del traslado",
              )}
              <Text style={s.muted}>
                Actualiza el potrero de todos los seleccionados. Registrá los
                movimientos de cada animal en orden de fecha.
              </Text>
              {!!error && (
                <Text accessibilityRole="alert" style={s.error}>
                  {error}
                </Text>
              )}
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={() => void save()}
                style={[s.button, s.active, saving && { opacity: 0.5 }]}
              >
                <Text style={s.dark}>
                  {saving
                    ? "Guardando…"
                    : event
                      ? "Guardar corrección"
                      : `Guardar movimiento (${animals.length})`}
                </Text>
              </Pressable>
              {!saving && (
                <Pressable
                  accessibilityRole="button"
                  onPress={close}
                  style={s.button}
                >
                  <Text style={s.text}>Cancelar</Text>
                </Pressable>
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </>
  );
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#0b0b0c" },
  content: {
    padding: 24,
    paddingBottom: 48,
    gap: 16,
    width: "100%",
    maxWidth: 700,
    alignSelf: "center",
  },
  title: { fontSize: 23, fontWeight: "700", color: "#f5f5f5" },
  text: { color: "#eeeef2", fontSize: 15, lineHeight: 23 },
  muted: { color: "#aaaab1", fontSize: 14, lineHeight: 22 },
  field: { gap: 8 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: {
    borderWidth: 1,
    borderColor: "#45454d",
    borderRadius: 12,
    padding: 15,
    color: "#f1f1f3",
    backgroundColor: "#17171a",
    fontSize: 16,
  },
  button: {
    borderWidth: 1,
    borderColor: "#45454d",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
    marginVertical: 4,
  },
  active: { backgroundColor: "#f1f1f3" },
  dark: { color: "#111114", fontSize: 15, fontWeight: "700" },
  error: { color: "#ffaaaa", fontSize: 14, lineHeight: 22 },
});
