import DateField from "./DateField";
import { useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import type { Herd } from "./domain";
import { createCsvReport, parseReportDate, reportEventTypes } from "./reports";
import type { ReportKind, ReportFilters } from "./reports";

async function shareReport(
  report: { text: string; rows: number },
  kind: ReportKind,
  demo: boolean,
  filtered: boolean,
) {
  if (!(await Sharing.isAvailableAsync()))
    throw new Error(
      "Este dispositivo no permite abrir el menú para compartir.",
    );
  const file = new File(
    Paths.cache,
    `appcampo-${demo ? "DEMO-" : ""}${kind}${filtered ? "-filtrado" : ""}-${Date.now()}.csv`,
  );
  file.create();
  await file.write(report.text);
  await Sharing.shareAsync(file.uri, {
    mimeType: "text/csv",
    UTI: "public.comma-separated-values-text",
    dialogTitle: "Guardar o compartir reporte",
  });
}
export default function CsvReports({
  herd,
  demo,
  onNotice,
}: {
  herd: Herd;
  demo: boolean;
  onNotice: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [kind, setKind] = useState<ReportKind>("rodeo");
  const [paddock, setPaddock] = useState<string | undefined>();
  const [from, setFrom] = useState(""),
    [until, setUntil] = useState("");
  const [type, setType] = useState<ReportFilters["type"]>();
  const lock = useRef(false);
  const paddocks = [
    ...new Set(herd.animals.map((a) => a.paddock).filter(Boolean)),
  ];
  const preview = useMemo(() => {
    try {
      const filters: ReportFilters = {
        ...(paddock !== undefined ? { paddock } : {}),
      };
      if (kind === "historial") {
        if (from.trim()) {
          const parsed = parseReportDate(from);
          if (!parsed)
            throw Error("Desde: ingresá una fecha válida en DD/MM/AAAA.");
          filters.from = parsed;
        }
        if (until.trim()) {
          const parsed = parseReportDate(until);
          if (!parsed)
            throw Error("Hasta: ingresá una fecha válida en DD/MM/AAAA.");
          filters.until = parsed;
        }
        if (type) filters.type = type;
      }
      return { report: createCsvReport(herd, kind, demo, filters), error: "" };
    } catch (e) {
      return {
        report: null,
        error: e instanceof Error ? e.message : "Revisá los filtros.",
      };
    }
  }, [herd, kind, demo, paddock, from, until, type]);
  async function exportReport() {
    if (lock.current || !preview.report?.rows) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await shareReport(
        preview.report,
        kind,
        demo,
        paddock !== undefined ||
          (kind === "historial" && !!(from.trim() || until.trim() || type)),
      );
      onNotice(
        "Planilla preparada. Comprobá que la guardaste o compartiste en el destino elegido.",
      );
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "No se pudo generar la planilla. Tus datos no cambiaron.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const choice = (
    label: string,
    selected: boolean,
    onPress: () => void,
    key = label,
  ) => (
    <Pressable
      key={key}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      disabled={busy}
      onPress={onPress}
      style={[s.button, selected && s.active]}
    >
      <Text style={selected ? s.dark : s.text}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={s.card}>
      <Text style={s.title}>Reportes para compartir</Text>
      <Text style={s.muted}>
        Datos de {demo ? "la demostración" : "tu rodeo real"}. Elegí qué incluir
        antes de exportar.
      </Text>
      <View style={s.choices}>
        {choice("Rodeo actual", kind === "rodeo", () => setKind("rodeo"))}
        {choice("Historial", kind === "historial", () => setKind("historial"))}
      </View>
      <Text style={s.text}>Potrero actual del animal</Text>
      <View style={s.choices}>
        {choice(
          "Todos los potreros",
          paddock === undefined,
          () => setPaddock(undefined),
          "all",
        )}
        {choice(
          "Sin asignar",
          paddock === "",
          () => setPaddock(""),
          "unassigned",
        )}
        {paddocks.map((p) =>
          choice(p, paddock === p, () => setPaddock(p), `paddock-${p}`),
        )}
      </View>
      {kind === "historial" ? (
        <>
          <Text style={s.muted}>
            El potrero corresponde a la ubicación actual del animal, no al lugar
            donde ocurrió cada evento. Las fechas filtran el día del registro e
            incluyen ambos extremos.
          </Text>
          <DateField
            label="Fecha desde del reporte (opcional)"
            value={from}
            onChange={setFrom}
            disabled={busy}
            optional
          />
          <DateField
            label="Fecha hasta del reporte (opcional)"
            value={until}
            onChange={setUntil}
            disabled={busy}
            optional
          />
          <Text style={s.text}>Tipo de registro</Text>
          <View style={s.choices}>
            {choice("Todos los tipos", type === undefined, () =>
              setType(undefined),
            )}
            {reportEventTypes.map((t) =>
              choice(t, type === t, () => setType(t)),
            )}
          </View>
        </>
      ) : (
        <Text style={s.muted}>
          Identificación, familia, potrero actual y último peso con su fecha.
          Las fechas y tipos de evento se filtran en Historial.
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => {
          setPaddock(undefined);
          setFrom("");
          setUntil("");
          setType(undefined);
          setError("");
        }}
        style={s.button}
      >
        <Text style={s.text}>Limpiar filtros</Text>
      </Pressable>
      {preview.error ? (
        <Text accessibilityRole="alert" style={s.error}>
          {preview.error}
        </Text>
      ) : (
        <Text accessibilityLiveRegion="polite" style={s.text}>
          {preview.report?.rows ?? 0}{" "}
          {kind === "rodeo" ? "animales" : "registros"} incluidos
          {preview.report?.rows === 0 ? " · Sin coincidencias" : ""}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={busy || !preview.report?.rows}
        onPress={() => void exportReport()}
        style={[s.button, (busy || !preview.report?.rows) && { opacity: 0.5 }]}
      >
        <Text style={s.text}>
          {busy
            ? "Preparando planilla…"
            : kind === "rodeo"
              ? "Exportar planilla del rodeo"
              : "Exportar historial filtrado"}
        </Text>
      </Pressable>
      <Text style={s.muted}>
        CSV con punto y coma. Al importar en Excel, elegí Texto para las
        columnas de caravana para conservar ceros iniciales. Los filtros usados
        quedan anotados en la planilla. Para restaurar la app, usá el respaldo
        JSON.
      </Text>
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  active: { backgroundColor: "#f1f1f3" },
  dark: { color: "#111114", fontSize: 15, fontWeight: "700" },
  input: {
    backgroundColor: "#17171a",
    borderWidth: 1,
    borderColor: "#45454d",
    borderRadius: 12,
    padding: 15,
    color: "#f1f1f3",
    fontSize: 16,
  },
  card: {
    padding: 20,
    borderWidth: 1,
    borderColor: "#303035",
    borderRadius: 18,
    backgroundColor: "#17171a",
    gap: 12,
    marginVertical: 16,
  },
  title: { fontSize: 23, fontWeight: "700", color: "#f5f5f5" },
  text: { color: "#eeeef2", fontSize: 15, lineHeight: 23 },
  muted: { color: "#aaaab1", fontSize: 14, lineHeight: 22 },
  button: {
    borderWidth: 1,
    borderColor: "#45454d",
    borderRadius: 12,
    padding: 15,
    alignItems: "center",
  },
  error: { color: "#ffaaaa", fontSize: 14, lineHeight: 22 },
});
