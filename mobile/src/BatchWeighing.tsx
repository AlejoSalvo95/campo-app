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
import type { Animal, Herd } from "./domain";
import {
  displayEventDate,
  history,
  parseEventDate,
  parseWeight,
  saveWeighingBatch,
  todayDate,
} from "./domain";
import { useDiscardChanges } from "./useDiscardChanges";
const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
export default function BatchWeighing({
  animals,
  herd,
  onSave,
  onSaved,
}: {
  animals: Animal[];
  herd: Herd;
  onSave: (next: Herd) => Promise<void>;
  onSaved: (message: string) => void;
}) {
  const [visible, setVisible] = useState(false),
    [date, setDate] = useState(""),
    [weights, setWeights] = useState<Record<string, string>>({}),
    [error, setError] = useState(""),
    [saving, setSaving] = useState(false);
  const lock = useRef(false),
    batch = useRef("");
  const discard = useDiscardChanges([
    date,
    ...animals.map((a) => weights[a.id] ?? ""),
  ]);
  const close = () => discard.close(saving, () => setVisible(false));
  const complete = animals.filter(
    (a) => parseWeight(weights[a.id] ?? "") !== null,
  ).length;
  function open() {
    const initial = displayEventDate(todayDate());
    discard.start([initial, ...animals.map(() => "")]);
    setDate(initial);
    setWeights({});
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
      next = saveWeighingBatch(
        herd,
        animals.map((a) => a.id),
        weights,
        parsed,
        batch.current,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Revisá los pesos.");
      return;
    }
    lock.current = true;
    setSaving(true);
    try {
      await onSave(next);
      onSaved(`Jornada guardada: ${animals.length} pesajes.`);
      setVisible(false);
    } catch {
      setError(
        "No se pudo guardar la jornada. No se confirmaron los pesajes. Intentá de nuevo.",
      );
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }
  return (
    <>
      <Pressable accessibilityRole="button" onPress={open} style={s.button}>
        <Text style={s.text}>Cargar {animals.length} pesajes</Text>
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
              <Text style={s.title}>Jornada de pesaje</Text>
              <Text style={s.muted}>
                Una fecha común y un peso nuevo para cada animal. No se copian
                pesos anteriores.
              </Text>
              <DateField
                label="Fecha de la jornada *"
                value={date}
                onChange={setDate}
                disabled={saving}
                maximumToday
              />
              <Text accessibilityLiveRegion="polite" style={s.text}>
                {complete} de {animals.length} pesos completos
              </Text>
              {animals.map((a) => {
                const previous = history(herd, a.id)[0];
                return (
                  <View key={a.id} style={s.row}>
                    <Text style={s.text}>
                      Caravana {a.tag} · {a.paddock || "Sin potrero"}
                    </Text>
                    <Text style={s.muted}>
                      {previous
                        ? `Último registro: ${previous.kg} kg · ${displayEventDate(previous.date.slice(0, 10))}`
                        : "Sin pesajes anteriores"}
                    </Text>
                    <TextInput
                      accessibilityLabel={`Peso en kg para caravana ${a.tag}`}
                      editable={!saving}
                      keyboardType="decimal-pad"
                      keyboardAppearance="dark"
                      value={weights[a.id] ?? ""}
                      onChangeText={(value) =>
                        setWeights((values) => ({ ...values, [a.id]: value }))
                      }
                      placeholder="Peso nuevo en kg"
                      placeholderTextColor="#92929d"
                      style={s.input}
                    />
                  </View>
                );
              })}
              {!!error && (
                <Text accessibilityRole="alert" style={s.error}>
                  {error}
                </Text>
              )}
              <Text style={s.muted}>
                Se guardan todos juntos. Si falta un peso o la fecha no es
                válida para algún animal, no se registra la jornada.
              </Text>
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={() => void save()}
                style={[s.button, s.active, saving && { opacity: 0.5 }]}
              >
                <Text style={s.dark}>
                  {saving ? "Guardando…" : `Guardar ${animals.length} pesajes`}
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
  input: {
    borderWidth: 1,
    borderColor: "#45454d",
    borderRadius: 12,
    padding: 15,
    color: "#f1f1f3",
    fontSize: 16,
    backgroundColor: "#17171a",
  },
  row: { borderTopWidth: 1, borderColor: "#303035", paddingTop: 16, gap: 10 },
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
