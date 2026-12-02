import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { Herd } from "./domain";
import { displayEventDate } from "./domain";
import { gainSeries, paddockWeightStats, weightSeries } from "./weightStats";

function Bars({
  points,
  unit,
}: {
  points: { date: string; value: number; description?: string }[];
  unit: string;
}) {
  const lower = Math.min(0, ...points.map((p) => p.value)),
    upper = Math.max(0, ...points.map((p) => p.value));
  const min = lower === upper ? -1 : lower,
    max = lower === upper ? 1 : upper;
  const span = max - min || 1;
  const y = (value: number) => ((max - value) / span) * 140;
  const zero = y(0);
  return (
    <View>
      <Text style={s.muted}>
        Deslizá horizontalmente para recorrer las fechas.
      </Text>
      <Text style={s.muted}>
        Escala: {min.toFixed(2)} a {max.toFixed(2)} {unit}
      </Text>
      <ScrollView
        horizontal
        contentContainerStyle={s.plot}
        showsHorizontalScrollIndicator
      >
        {points.map((p) => (
          <View
            key={p.date}
            accessible
            accessibilityLabel={`${displayEventDate(p.date)}: ${p.value.toFixed(2)} ${unit}${p.description ? `. ${p.description}` : ""}`}
            style={s.column}
          >
            <Text style={s.value}>
              {p.value.toFixed(unit === "kg" ? 1 : 2)}
            </Text>
            <View style={s.barArea}>
              <View style={[s.zero, { top: zero }]} />
              <View
                style={[
                  s.bar,
                  {
                    top: Math.min(y(p.value), zero),
                    height: Math.max(Math.abs(y(p.value) - zero), 1),
                    backgroundColor: p.value < 0 ? "#888892" : "#e5e5eb",
                  },
                ]}
              />
            </View>
            <Text style={s.date}>{displayEventDate(p.date)}</Text>
            {p.description && <Text style={s.interval}>{p.description}</Text>}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
export function AnimalWeightChart({
  herd,
  animalId,
}: {
  herd: Herd;
  animalId: string;
}) {
  const [gain, setGain] = useState(false),
    [all, setAll] = useState(false);
  const weights = weightSeries(herd, animalId),
    gains = gainSeries(herd, animalId);
  const points = gain
    ? gains.map((w) => ({
        date: w.date,
        value: w.kgPerDay,
        description: `${w.days} días desde ${displayEventDate(w.from)}`,
      }))
    : weights.map((w) => ({ date: w.date, value: w.kg }));
  const visible = all ? points : points.slice(-6);
  return (
    <View style={s.card}>
      <Text style={s.title}>Evolución del animal</Text>
      <View style={s.choices}>
        {[false, true].map((v) => (
          <Pressable
            key={String(v)}
            accessibilityRole="tab"
            accessibilityState={{ selected: gain === v }}
            onPress={() => setGain(v)}
            style={[s.button, gain === v && s.active]}
          >
            <Text style={gain === v ? s.dark : s.text}>
              {v ? "Ganancia diaria" : "Peso"}
            </Text>
          </Pressable>
        ))}
      </View>
      {visible.length ? (
        <Bars points={visible} unit={gain ? "kg/día" : "kg"} />
      ) : (
        <Text style={s.muted}>
          {gain
            ? "Necesitás pesajes en al menos dos fechas distintas para calcular la ganancia."
            : "Registrá el primer pesaje para ver su evolución."}
        </Text>
      )}
      <Text style={s.muted}>
        {gain
          ? "Diferencia de peso dividida por los días entre cada par de fechas; puede ser negativa."
          : "Una barra por fecha. Si hay varios pesajes el mismo día se usa el último."}{" "}
        {points.length > 6 && !all ? "Se muestran las últimas 6 fechas." : ""}
      </Text>
      {points.length > 6 && (
        <Pressable
          accessibilityRole="button"
          onPress={() => setAll((v) => !v)}
          style={s.button}
        >
          <Text style={s.text}>
            {all ? "Ver últimas 6 fechas" : "Ver toda la evolución"}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
export function PaddockWeightChart({ herd }: { herd: Herd }) {
  const [all, setAll] = useState(false);
  const groups = paddockWeightStats(herd),
    max = Math.max(1, ...groups.map((g) => g.average ?? 0));
  return (
    <View style={s.card}>
      <Text style={s.title}>Peso por potrero</Text>
      <Text style={s.muted}>
        Promedio del último peso disponible de cada animal, agrupado por su
        potrero actual. Las fechas pueden ser distintas; no es una comparación
        ajustada por edad o categoría.
      </Text>
      {!groups.length && (
        <Text style={s.muted}>
          Agregá animales y pesajes para comparar potreros.
        </Text>
      )}
      {(all ? groups : groups.slice(0, 5)).map((g) => (
        <View key={g.paddock} style={s.group}>
          <Text style={s.text}>
            {g.paddock || "Sin asignar"} ·{" "}
            {g.average === null ? "Sin pesajes" : `${g.average.toFixed(1)} kg`}
          </Text>
          <Text style={s.muted}>
            {g.weighed} de {g.total} animales con peso
          </Text>
          {g.average !== null && (
            <>
              <View
                accessibilityLabel={`Promedio ${g.average.toFixed(1)} kg`}
                style={s.track}
              >
                <View
                  style={[s.fill, { width: `${(g.average / max) * 100}%` }]}
                />
              </View>
              <Text style={s.muted}>
                Pesajes del {displayEventDate(g.oldest)} al{" "}
                {displayEventDate(g.newest!)}
              </Text>
            </>
          )}
        </View>
      ))}
      {groups.length > 5 && (
        <Pressable
          accessibilityRole="button"
          onPress={() => setAll((v) => !v)}
          style={s.button}
        >
          <Text style={s.text}>
            {all ? "Mostrar menos" : `Ver los ${groups.length} potreros`}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  card: {
    padding: 20,
    borderWidth: 1,
    borderColor: "#303035",
    borderRadius: 18,
    backgroundColor: "#17171a",
    gap: 14,
    marginVertical: 16,
  },
  title: { fontSize: 23, fontWeight: "700", color: "#f5f5f5" },
  text: { color: "#eeeef2", fontSize: 15, lineHeight: 23 },
  muted: { color: "#aaaab1", fontSize: 13, lineHeight: 21 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  button: {
    borderWidth: 1,
    borderColor: "#45454d",
    borderRadius: 12,
    padding: 13,
    alignItems: "center",
  },
  active: { backgroundColor: "#f1f1f3" },
  dark: { color: "#111114", fontSize: 15, fontWeight: "700" },
  plot: { paddingTop: 14, paddingBottom: 8, gap: 10 },
  column: { width: 84, alignItems: "center", gap: 8 },
  barArea: { height: 141, width: 64 },
  bar: {
    position: "absolute",
    width: 36,
    left: 14,
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
  },
  zero: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: "#5a5a65",
  },
  value: { color: "#f1f1f3", fontSize: 14, fontWeight: "700" },
  date: { color: "#bdbdc5", fontSize: 10 },
  interval: { color: "#aaaab1", fontSize: 10, textAlign: "center" },
  group: { gap: 6, borderTopWidth: 1, borderColor: "#303035", paddingTop: 12 },
  track: {
    height: 12,
    backgroundColor: "#303035",
    borderRadius: 6,
    overflow: "hidden",
  },
  fill: { height: 12, backgroundColor: "#d9d9e0", borderRadius: 6 },
});
