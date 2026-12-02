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
  displayEventDate,
  parseEventDate,
  saveHealthEvent,
  saveHealthBatch,
  todayDate,
} from "./domain";
import type { Animal, Herd, HealthEvent } from "./domain";
import { useDiscardChanges } from "./useDiscardChanges";

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
function Input({
  label,
  value,
  onChange,
  placeholder = "",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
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
}
export default function Health({
  animal,
  animals,
  herd,
  event,
  onSave,
  onSaved,
}: {
  animal: Animal;
  animals?: Animal[];
  herd: Herd;
  event?: HealthEvent;
  onSave: (herd: Herd) => Promise<void>;
  onSaved: (message: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  const [kind, setKind] = useState<HealthEvent["kind"]>("Vacuna");
  const [date, setDate] = useState("");
  const [product, setProduct] = useState("");
  const [dose, setDose] = useState("");
  const [withdrawal, setWithdrawal] = useState("");
  const [notes, setNotes] = useState("");
  const [nextCheck, setNextCheck] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);
  const batchId = useRef("");
  const discard = useDiscardChanges([
    kind,
    date,
    product,
    dose,
    withdrawal,
    notes,
    nextCheck,
  ]);
  const close = () => discard.close(saving, () => setVisible(false));
  const recentProducts = [
    ...new Set(
      (herd.health ?? [])
        .filter((e) => e.kind === kind)
        .map((e) => e.product)
        .filter(Boolean),
    ),
  ].slice(-4);
  function open() {
    batchId.current = uid();
    const initial = [
      event?.kind ?? "Vacuna",
      event ? displayEventDate(event.date) : displayEventDate(todayDate()),
      event?.product ?? "",
      event?.dose ?? "",
      event?.withdrawalUntil ? displayEventDate(event.withdrawalUntil) : "",
      event?.notes ?? "",
      event?.nextCheckDate ? displayEventDate(event.nextCheckDate) : "",
    ] as const;
    discard.start(initial);
    setKind(initial[0]);
    setDate(initial[1]);
    setProduct(initial[2]);
    setDose(initial[3]);
    setWithdrawal(initial[4]);
    setNotes(initial[5]);
    setNextCheck(initial[6]);
    setError("");
    setVisible(true);
  }
  async function save() {
    if (saving || saveLock.current) return;
    const parsed = parseEventDate(date),
      end = withdrawal.trim() ? parseEventDate(withdrawal) : undefined;
    const nextDate = nextCheck.trim() ? parseEventDate(nextCheck) : undefined;
    if (
      !parsed ||
      (kind !== "Observación" && withdrawal.trim() && !end) ||
      (nextCheck.trim() && !nextDate)
    ) {
      setError("Revisá las fechas. Usá DD/MM/AAAA.");
      return;
    }
    let next: Herd;
    try {
      const details = {
        kind,
        date: parsed,
        product: kind === "Observación" ? "" : product,
        dose: kind === "Observación" ? "" : dose,
        notes,
        ...(nextDate ? { nextCheckDate: nextDate } : {}),
        ...(kind !== "Observación" && end ? { withdrawalUntil: end } : {}),
      };
      next = animals
        ? saveHealthBatch(
            herd,
            animals.map((a) => a.id),
            details,
            batchId.current,
          )
        : saveHealthEvent(
            herd,
            {
              id: event?.id ?? uid(),
              animalId: animal.id,
              kind,
              date: parsed,
              product: kind === "Observación" ? "" : product,
              dose: kind === "Observación" ? "" : dose,
              notes,
              ...(nextDate ? { nextCheckDate: nextDate } : {}),
              ...(event?.batchId ? { batchId: event.batchId } : {}),
              ...(kind !== "Observación" && end
                ? { withdrawalUntil: end }
                : {}),
            },
            !!event,
          );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Revisá los datos.");
      return;
    }
    setSaving(true);
    saveLock.current = true;
    try {
      await onSave(next);
      onSaved(
        animals
          ? `Sanidad guardada en ${animals.length} animales.`
          : event
            ? "Registro sanitario corregido."
            : `Registro sanitario guardado para la caravana ${animal.tag}.`,
      );
      setVisible(false);
    } catch {
      setError(
        "No se pudo guardar. El registro no fue confirmado. Intentá de nuevo.",
      );
    } finally {
      setSaving(false);
      saveLock.current = false;
    }
  }
  return (
    <>
      {event && (
        <View style={{ gap: 8 }}>
          <Text style={s.title}>Sanidad · {event.kind}</Text>
          <Text style={s.muted}>{displayEventDate(event.date)}</Text>
          {event.batchId && (
            <Text style={s.muted}>Registrado en una operación por lote</Text>
          )}
          {!!event.product && (
            <Text style={s.text}>Producto: {event.product}</Text>
          )}
          {!!event.dose && (
            <Text style={s.text}>Dosis registrada: {event.dose}</Text>
          )}
          {event.withdrawalUntil && (
            <Text style={s.text}>
              Fin de retiro registrado:{" "}
              {displayEventDate(event.withdrawalUntil)}
            </Text>
          )}
          {event.nextCheckDate && (
            <Text style={s.text}>
              Próximo control / aplicación:{" "}
              {displayEventDate(event.nextCheckDate)} ·{" "}
              {event.followUpDoneAt
                ? `Realizado el ${displayEventDate(event.followUpDoneAt)}`
                : "Pendiente"}
            </Text>
          )}
          {!!event.notes && <Text style={s.muted}>{event.notes}</Text>}
        </View>
      )}
      <Pressable accessibilityRole="button" onPress={open} style={s.button}>
        <Text style={s.text}>
          {animals
            ? `Cargar sanidad para ${animals.length} animales`
            : event
              ? "Corregir registro sanitario"
              : "+ Registrar sanidad"}
        </Text>
      </Pressable>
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
              <Text style={s.muted}>
                {animals
                  ? `LOTE · ${animals.length} ANIMALES`
                  : `CARAVANA ${animal.tag}`}
              </Text>
              {animals && (
                <View style={s.field}>
                  <Text style={s.text}>
                    Selección revisada: {animals.map((a) => a.tag).join(", ")}
                  </Text>
                  <Text style={s.muted}>
                    Los datos se aplicarán a cada animal de esta selección. La
                    dosis ingresada es por animal.
                  </Text>
                </View>
              )}
              <Text style={s.title}>
                {event ? "Corregir sanidad" : "Registrar sanidad"}
              </Text>
              <View style={s.choices}>
                {(["Vacuna", "Tratamiento", "Observación"] as const).map(
                  (value) => (
                    <Pressable
                      key={value}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: kind === value }}
                      onPress={() => setKind(value)}
                      style={[s.button, kind === value && s.active]}
                    >
                      <Text style={kind === value ? s.dark : s.text}>
                        {value}
                      </Text>
                    </Pressable>
                  ),
                )}
              </View>
              <DateField
                label="Fecha del evento *"
                value={date}
                onChange={setDate}

                disabled={saving}
                maximumToday
              />
              {kind !== "Observación" && (
                <>
                  <Input
                    label="Producto aplicado *"
                    value={product}
                    onChange={setProduct}
                    placeholder="Nombre del producto"
                  />
                  <View style={s.choices}>
                    {recentProducts.map((p) => (
                      <Pressable
                        key={p}
                        accessibilityRole="button"
                        onPress={() => setProduct(p)}
                        style={s.button}
                      >
                        <Text style={s.text}>{p}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <Input
                    label="Dosis y unidad (opcional)"
                    value={dose}
                    onChange={setDose}
                    placeholder="Cantidad y unidad aplicadas"
                  />
                  <DateField
                    label="Fecha de fin de retiro (opcional)"
                    value={withdrawal}
                    onChange={setWithdrawal}

                    disabled={saving}
                    optional
                  />
                  <Text style={s.muted}>
                    Anotá la fecha indicada para el producto y uso realizado. La
                    app no calcula dosis ni plazos de retiro.
                  </Text>
                </>
              )}
              <Input
                label={
                  kind === "Observación"
                    ? "Observación sanitaria *"
                    : "Observaciones"
                }
                value={notes}
                onChange={setNotes}
                placeholder="Qué se observó o realizó"
              />
              <DateField
                label="Próximo control o aplicación (opcional)"
                value={nextCheck}
                onChange={setNextCheck}

                disabled={saving}
                optional
              />
              <Text style={s.muted}>
                La fecha que elijas aparecerá en los recordatorios de Inicio.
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
                    : animals
                      ? `Guardar en ${animals.length} animales`
                      : "Guardar registro"}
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
    maxWidth: 700,
    width: "100%",
    alignSelf: "center",
  },
  title: { fontSize: 23, fontWeight: "700", color: "#f5f5f5" },
  text: { color: "#eeeef2", fontSize: 15, lineHeight: 23 },
  muted: { color: "#aaaab1", fontSize: 14, lineHeight: 22 },
  field: { gap: 8 },
  label: { color: "#bdbdc5", fontSize: 12, fontWeight: "600" },
  input: {
    backgroundColor: "#17171a",
    borderWidth: 1,
    borderColor: "#45454d",
    borderRadius: 12,
    color: "#f1f1f3",
    padding: 15,
    fontSize: 16,
  },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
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
