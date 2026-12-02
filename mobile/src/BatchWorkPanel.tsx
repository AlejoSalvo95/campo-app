import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { Herd } from "./domain";
import BulkHealth from "./BulkHealth";

const operations = {
  weighing: "Pesajes",
  health: "Sanidad",
  movement: "Movimientos",
};
export default function BatchWorkPanel({
  herd,
  onSave,
  onSaved,
}: {
  herd: Herd;
  onSave: (next: Herd) => Promise<void>;
  onSaved: (message: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [operation, setOperation] =
    useState<keyof typeof operations>("weighing");
  return (
    <View style={s.panel}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((v) => !v)}
        style={s.button}
      >
        <Text style={s.text}>
          {expanded ? "Cerrar trabajos por lote ▴" : "Trabajos por lote ▾"}
        </Text>
      </Pressable>
      <View style={!expanded ? { display: "none" } : undefined}>
        <Text style={s.muted}>
          Elegí los animales dentro del trabajo: los filtros del listado no los
          seleccionan automáticamente. La selección se conserva al cambiar de
          opción o cerrar esta sección, mientras permanezcas en Rodeo.
        </Text>
        <View style={s.choices}>
          {(Object.keys(operations) as (keyof typeof operations)[]).map(
            (value) => (
              <Pressable
                key={value}
                accessibilityRole="tab"
                accessibilityState={{ selected: operation === value }}
                onPress={() => setOperation(value)}
                style={[s.button, operation === value && s.active]}
              >
                <Text style={operation === value ? s.dark : s.text}>
                  {operations[value]}
                </Text>
              </Pressable>
            ),
          )}
        </View>
        <BulkHealth
          herd={herd}
          operation={operation}
          onSave={onSave}
          onSaved={onSaved}
        />
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  panel: { marginTop: 16, marginBottom: 8 },
  button: {
    borderWidth: 1,
    borderColor: "#45454d",
    borderRadius: 12,
    padding: 13,
    alignItems: "center",
  },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  text: { color: "#eeeef2", fontSize: 15, lineHeight: 23 },
  muted: { color: "#aaaab1", fontSize: 13, lineHeight: 21, marginTop: 12 },
  active: { backgroundColor: "#f1f1f3" },
  dark: { color: "#111114", fontSize: 15, fontWeight: "700" },
});
