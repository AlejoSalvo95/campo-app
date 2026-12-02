import { useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Herd } from "./domain";
import Health from "./Health";
import MovementForm from "./MovementForm";
import BatchWeighing from "./BatchWeighing";

export default function BulkHealth({
  herd,
  operation = "health",
  onSave,
  onSaved,
}: {
  herd: Herd;
  operation?: "health" | "movement" | "weighing";
  onSave: (herd: Herd) => Promise<void>;
  onSaved: (message: string) => void;
}) {
  const [selecting, setSelecting] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [paddock, setPaddock] = useState("");
  const animals = herd.animals.filter((a) => selectedIds.includes(a.id));
  const filtered = herd.animals.filter(
    (a) =>
      (!paddock || a.paddock === paddock) &&
      `${a.tag} ${a.eid} ${a.breed} ${a.paddock}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const paddocks = [
    ...new Set(herd.animals.map((a) => a.paddock).filter(Boolean)),
  ];
  function toggle(id: string) {
    setSelectedIds((ids) =>
      ids.includes(id) ? ids.filter((v) => v !== id) : [...ids, id],
    );
  }
  const button = (label: string, onPress: () => void, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[s.button, disabled && { opacity: 0.5 }]}
    >
      <Text style={s.text}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={s.card}>
      <Text style={s.title}>
        {operation === "movement"
          ? "Mover animales de potrero"
          : operation === "weighing"
            ? "Pesajes por lote"
            : "Sanidad por lote"}
      </Text>
      <Text style={s.muted}>
        {herd.animals.length
          ? "Una carga para varios animales. Seleccioná, revisá y registrá."
          : "Agregá al menos un animal para trabajar por lote."}
      </Text>
      {button(
        reviewing ? "Cambiar selección" : "Elegir animales",
        () => setSelecting(true),
        !herd.animals.length,
      )}
      {reviewing && animals.length > 0 && (
        <>
          <Text style={s.text}>
            {animals.length} seleccionados:{" "}
            {animals.map((a) => a.tag).join(", ")}
          </Text>
          {operation === "movement" ? (
            <MovementForm
              key={animals.map((a) => a.id).join("|")}
              animals={animals}
              herd={herd}
              onSave={onSave}
              onSaved={(message) => {
                setReviewing(false);
                setSelectedIds([]);
                onSaved(message);
              }}
            />
          ) : operation === "weighing" ? (
            <BatchWeighing
              key={animals.map((a) => a.id).join("|")}
              animals={animals}
              herd={herd}
              onSave={onSave}
              onSaved={(message) => {
                setReviewing(false);
                setSelectedIds([]);
                onSaved(message);
              }}
            />
          ) : (
            <Health
              key={animals.map((a) => a.id).join("|")}
              animal={animals[0]}
              animals={animals}
              herd={herd}
              onSave={onSave}
              onSaved={(message) => {
                setReviewing(false);
                setSelectedIds([]);
                onSaved(message);
              }}
            />
          )}
          {button("Cancelar operación", () => {
            setReviewing(false);
            setSelectedIds([]);
          })}
        </>
      )}
      <Modal
        visible={selecting}
        animationType="slide"
        onRequestClose={() => setSelecting(false)}
      >
        <SafeAreaView style={s.safe}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={s.content}
          >
            <Text style={s.title}>Elegir animales</Text>
            <Text style={s.muted}>
              {animals.length} seleccionados en total · {filtered.length}{" "}
              resultados visibles
            </Text>
            <TextInput
              accessibilityLabel="Buscar animales para el lote"
              placeholder="Caravana, raza o potrero"
              value={query}
              onChangeText={setQuery}
              placeholderTextColor="#92929d"
              keyboardAppearance="dark"
              style={s.input}
            />
            <View style={s.choices}>
              {["", ...paddocks].map((p) => (
                <Pressable
                  key={p}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: p === paddock }}
                  onPress={() => setPaddock(p)}
                  style={[s.button, p === paddock && s.active]}
                >
                  <Text style={p === paddock ? s.dark : s.text}>
                    {p || "Todos los potreros"}
                  </Text>
                </Pressable>
              ))}
            </View>
            {button(
              `Seleccionar resultados (${filtered.length})`,
              () =>
                setSelectedIds((ids) => [
                  ...new Set([...ids, ...filtered.map((a) => a.id)]),
                ]),
              !filtered.length,
            )}
            {button(
              "Limpiar toda la selección",
              () => setSelectedIds([]),
              !animals.length,
            )}
            <Text style={s.muted}>
              Los animales elegidos se mantienen seleccionados aunque cambies la
              búsqueda o el potrero.
            </Text>
            {filtered.map((a) => (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selectedIds.includes(a.id) }}
                key={a.id}
                onPress={() => toggle(a.id)}
                style={s.row}
              >
                <Text style={s.text}>
                  {selectedIds.includes(a.id) ? "☑" : "☐"} {a.tag}
                </Text>
                <Text style={s.muted}>
                  {a.paddock || "Sin potrero"} · {a.sex}
                </Text>
              </Pressable>
            ))}
            {!filtered.length && (
              <Text style={s.muted}>
                No hay animales que coincidan con estos filtros.
              </Text>
            )}
            {button(
              `Revisar selección (${animals.length})`,
              () => {
                setReviewing(true);
                setSelecting(false);
              },
              !animals.length,
            )}
            {button("Volver al rodeo", () => setSelecting(false))}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#0b0b0c" },
  content: { padding: 24, paddingBottom: 48, gap: 12 },
  card: {
    borderWidth: 1,
    borderColor: "#303035",
    borderRadius: 18,
    padding: 18,
    gap: 10,
    marginVertical: 16,
    backgroundColor: "#17171a",
  },
  title: { fontSize: 23, fontWeight: "700", color: "#f5f5f5" },
  text: { color: "#eeeef2", fontSize: 15, lineHeight: 23 },
  muted: { color: "#aaaab1", fontSize: 14, lineHeight: 22 },
  button: {
    borderWidth: 1,
    borderColor: "#45454d",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  active: { backgroundColor: "#f1f1f3" },
  dark: { color: "#111114", fontSize: 15, fontWeight: "700" },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: {
    backgroundColor: "#17171a",
    borderWidth: 1,
    borderColor: "#45454d",
    borderRadius: 12,
    padding: 15,
    color: "#f1f1f3",
    fontSize: 16,
  },
  row: {
    borderBottomWidth: 1,
    borderColor: "#303035",
    paddingVertical: 16,
    gap: 6,
  },
});
