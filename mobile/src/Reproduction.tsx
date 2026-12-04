import DateField from "./DateField";
import { useState } from "react";
import { useDiscardChanges } from "./useDiscardChanges";
import Health from "./Health";
import MovementForm from "./MovementForm";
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
  Animal,
  Herd,
  ReproductionEvent,
  displayEventDate,
  parseEventDate,
  recordReproduction,
  todayDate,
  updateReproduction,
  animalTimeline,
  Weighing,
  TimelineEntry,
} from "./domain";

const labels = {
  service: "Servicio / inseminación",
  pregnancy: "Diagnóstico de preñez",
  birth: "Parto",
};
const id = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const historyKinds: Record<TimelineEntry["kind"], string> = {
  weight: "Pesajes",
  health: "Sanidad",
  movement: "Movimientos",
  service: "Servicios",
  pregnancy: "Preñez",
  birth: "Partos",
};
const eventColors: Record<
  TimelineEntry["kind"],
  { accent: string; background: string; border: string }
> = {
  weight: { accent: "#b5cfe8", background: "#19232e", border: "#394c60" },
  health: { accent: "#b7d8c3", background: "#1b2822", border: "#3b5547" },
  movement: { accent: "#e2ccaa", background: "#29241c", border: "#584b37" },
  service: { accent: "#cbbfe3", background: "#24202e", border: "#4e435f" },
  pregnancy: { accent: "#b2d7d5", background: "#1a2829", border: "#365456" },
  birth: { accent: "#e6bfc5", background: "#2c2026", border: "#60424c" },
};
const searchable = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
function Input({
  label,
  value,
  onChange,
  placeholder = "",
}: {
  label: string;
  value: string;
  onChange: (s: string) => void;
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
function Choices({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (s: string) => void;
}) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <View style={s.choices}>
        {options.map((option) => (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: option === value }}
            key={option}
            onPress={() => onChange(option)}
            style={[s.choice, option === value && s.active]}
          >
            <Text style={option === value ? s.dark : s.text}>{option}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
export default function Reproduction({
  animal,
  herd,
  onSave,
  onSaved,
  onEditWeight,
}: {
  animal: Animal;
  herd: Herd;
  onSave: (herd: Herd) => Promise<void>;
  onSaved: (message: string) => void;
  onEditWeight: (weight: Weighing) => void;
}) {
  const [kind, setKind] = useState<ReproductionEvent["kind"] | null>(null);
  const [date, setDate] = useState("");
  const [method, setMethod] = useState("Monta natural");
  const [sire, setSire] = useState("");
  const [result, setResult] =
    useState<NonNullable<ReproductionEvent["result"]>>("Preñada");
  const [conception, setConception] = useState("");
  const [calfTag, setCalfTag] = useState("");
  const [calfSex, setCalfSex] = useState("Hembra");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<ReproductionEvent | null>(null);
  const timeline = animalTimeline(herd, animal.id);
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyKind, setHistoryKind] = useState<
    TimelineEntry["kind"] | undefined
  >();
  const [historyFrom, setHistoryFrom] = useState(""),
    [historyUntil, setHistoryUntil] = useState("");
  const [showHistoryFilters, setShowHistoryFilters] = useState(false),
    [showAllHistory, setShowAllHistory] = useState(false);
  const fromDay = historyFrom.trim() ? parseEventDate(historyFrom) : undefined,
    untilDay = historyUntil.trim() ? parseEventDate(historyUntil) : undefined;
  const historyError =
    historyFrom.trim() && !fromDay
      ? "Desde: revisá la fecha (DD/MM/AAAA)."
      : historyUntil.trim() && !untilDay
        ? "Hasta: revisá la fecha (DD/MM/AAAA)."
        : fromDay && untilDay && fromDay > untilDay
          ? "La fecha Desde no puede ser posterior a Hasta."
          : "";
  const query = searchable(historyQuery.trim());
  const matchingHistory = historyError
    ? []
    : timeline.filter((entry) => {
        if (
          (historyKind && entry.kind !== historyKind) ||
          (fromDay && entry.date < fromDay) ||
          (untilDay && entry.date > untilDay)
        )
          return false;
        const e = entry.event,
          h = entry.health,
          m = entry.movement,
          w = entry.weight;
        return (
          !query ||
          searchable(
            [
              historyKinds[entry.kind],
              displayEventDate(entry.date),
              e?.sire,
              e?.method,
              e?.result,
              e?.calfTag,
              e?.calfSex,
              e?.notes,
              e?.conceptionDate ? displayEventDate(e.conceptionDate) : "",
              h?.kind,
              h?.product,
              h?.dose,
              h?.notes,
              h?.withdrawalUntil ? displayEventDate(h.withdrawalUntil) : "",
              h?.nextCheckDate ? displayEventDate(h.nextCheckDate) : "",
              h?.nextCheckDate
                ? h.followUpDoneAt
                  ? "Realizado"
                  : "Pendiente"
                : "",
              m?.from,
              m?.to,
              m?.notes,
              w?.kg,
              w ? String(w.kg).replace(".", ",") : "",
            ].join(" "),
          ).includes(query)
        );
      });
  const visibleHistory = showAllHistory
    ? matchingHistory
    : matchingHistory.slice(0, 20);
  const hasHistoryFilters = !!(
    historyQuery.trim() ||
    historyKind ||
    historyFrom.trim() ||
    historyUntil.trim()
  );
  function clearHistoryFilters() {
    setHistoryQuery("");
    setHistoryKind(undefined);
    setHistoryFrom("");
    setHistoryUntil("");
    setShowAllHistory(false);
  }
  const recentSires = [
    ...new Set(
      (herd.reproduction ?? [])
        .filter((e) => e.kind === "service")
        .map((e) => e.sire)
        .filter((v): v is string => !!v),
    ),
  ].slice(-4);
  const discard = useDiscardChanges([
    kind,
    date,
    method,
    sire,
    result,
    conception,
    calfTag,
    calfSex,
    notes,
  ]);
  const closeForm = () => discard.close(saving, () => setKind(null));
  const events = (herd.reproduction ?? [])
    .filter((e) => e.animalId === animal.id)
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const children = herd.animals.filter((a) => a.motherId === animal.id);
  function open(
    value: ReproductionEvent["kind"],
    event: ReproductionEvent | null = null,
  ) {
    const initialDate = event
      ? displayEventDate(event.date)
      : displayEventDate(todayDate());
    const initialMethod =
      event?.method ?? (value === "pregnancy" ? "Tacto" : "Monta natural");
    const initialSire = event
      ? (event.sire ?? "")
      : value === "service"
        ? (events.find((e) => e.kind === "service")?.sire ?? "")
        : "";
    const initialResult = event?.result ?? "Preñada";
    const initialConception = event?.conceptionDate
      ? displayEventDate(event.conceptionDate)
      : "";
    const initialCalf = event?.calfId
      ? (herd.animals.find((a) => a.id === event.calfId)?.tag ??
        event.calfTag ??
        "")
      : (event?.calfTag ?? "");
    const initialSex = event?.calfSex ?? "Hembra";
    const initialNotes = event?.notes ?? "";
    discard.start([
      value,
      initialDate,
      initialMethod,
      initialSire,
      initialResult,
      initialConception,
      initialCalf,
      initialSex,
      initialNotes,
    ]);
    setEditing(event);
    setKind(value);
    setDate(initialDate);
    setMethod(initialMethod);
    setSire(initialSire);
    setResult(initialResult);
    setConception(initialConception);
    setCalfTag(initialCalf);
    setCalfSex(initialSex);
    setNotes(initialNotes);
    setError("");
  }
  function edit(event: ReproductionEvent) {
    open(event.kind, event);
  }
  async function save() {
    if (saving || !kind) return;
    const parsed = parseEventDate(date);
    if (!parsed) {
      setError("Usá una fecha válida con formato DD/MM/AAAA.");
      return;
    }
    const estimated = conception.trim()
      ? parseEventDate(conception)
      : undefined;
    if (
      kind === "pregnancy" &&
      result === "Preñada" &&
      conception.trim() &&
      !estimated
    ) {
      setError("Revisá la fecha estimada de concepción: DD/MM/AAAA.");
      return;
    }
    let next: Herd;
    try {
      next = (editing ? updateReproduction : recordReproduction)(
        herd,
        {
          id: editing?.id ?? id(),
          animalId: animal.id,
          kind,
          date: parsed,
          notes: notes.trim(),
          ...(kind === "service" ? { method, sire: sire.trim() } : {}),
          ...(kind === "pregnancy"
            ? {
                method,
                result,
                ...(result === "Preñada" && estimated
                  ? { conceptionDate: estimated }
                  : {}),
              }
            : {}),
          ...(kind === "birth"
            ? { calfTag: calfTag.trim(), calfSex, sire: sire.trim() }
            : {}),
        },
        id(),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Revisá los datos.");
      return;
    }
    setSaving(true);
    try {
      await onSave(next);
      onSaved(
        editing
          ? "Registro corregido."
          : kind === "birth" && calfTag.trim()
            ? `Parto guardado. Cría ${calfTag.trim()} vinculada a la madre ${animal.tag}.`
            : "Registro reproductivo guardado.",
      );
      setKind(null);
    } catch {
      setError(
        "No se pudo guardar. Intentá de nuevo; el registro no fue confirmado.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <View style={s.section}>
      <Text style={s.title}>Historia del animal</Text>
      <Text style={s.muted}>
        Pesajes, movimientos, sanidad y reproducción en una sola línea de
        tiempo.
      </Text>
      {events[0] && (
        <View style={s.card}>
          <Text style={s.label}>
            ÚLTIMO EVENTO REPRODUCTIVO · HISTORIAL COMPLETO
          </Text>
          <Text style={s.eventTitle}>
            {labels[events[0].kind]}
            {events[0].result ? ` · ${events[0].result}` : ""}
          </Text>
          <Text style={s.muted}>{displayEventDate(events[0].date)}</Text>
        </View>
      )}
      {animal.sex === "Hembra" && (
        <View style={s.choices}>
          {(Object.keys(labels) as ReproductionEvent["kind"][]).map((k) => (
            <Pressable
              accessibilityRole="button"
              key={k}
              onPress={() => open(k)}
              style={s.choice}
            >
              <Text style={s.text}>+ {labels[k]}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <TextInput
        accessibilityLabel="Buscar en la historia del animal"
        value={historyQuery}
        onChangeText={(value) => {
          setHistoryQuery(value);
          setShowAllHistory(false);
        }}
        placeholder="Buscar producto, toro, peso o nota"
        placeholderTextColor="#92929d"
        keyboardAppearance="dark"
        style={s.input}
      />
      <View style={s.choices}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showHistoryFilters }}
          onPress={() => setShowHistoryFilters((v) => !v)}
          style={s.choice}
        >
          <Text style={s.text}>
            {showHistoryFilters ? "Ocultar filtros" : "Filtrar historia"}
          </Text>
        </Pressable>
        {hasHistoryFilters && (
          <Pressable
            accessibilityRole="button"
            onPress={clearHistoryFilters}
            style={s.choice}
          >
            <Text style={s.text}>Limpiar filtros</Text>
          </Pressable>
        )}
      </View>
      {showHistoryFilters && (
        <View style={s.card}>
          <Text style={s.label}>TIPO DE REGISTRO</Text>
          <View style={s.choices}>
            {[
              { value: undefined, label: "Todos" },
              ...(Object.keys(historyKinds) as TimelineEntry["kind"][]).map(
                (value) => ({ value, label: historyKinds[value] }),
              ),
            ].map((option) => (
              <Pressable
                key={option.label}
                accessibilityRole="radio"
                accessibilityState={{ checked: historyKind === option.value }}
                onPress={() => {
                  setHistoryKind(option.value);
                  setShowAllHistory(false);
                }}
                style={[
                  s.choice,
                  option.value && {
                    borderColor: eventColors[option.value].border,
                    backgroundColor: eventColors[option.value].background,
                  },
                  historyKind === option.value &&
                    (option.value
                      ? {
                          backgroundColor: eventColors[option.value].accent,
                          borderColor: eventColors[option.value].accent,
                        }
                      : s.active),
                ]}
              >
                <Text
                  style={[
                    s.text,
                    option.value && { color: eventColors[option.value].accent },
                    historyKind === option.value && s.dark,
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <DateField
            label="Desde (opcional)"
            value={historyFrom}
            onChange={(value) => {
              setHistoryFrom(value);
              setShowAllHistory(false);
            }}
            optional
          />
          <DateField
            label="Hasta (opcional)"
            value={historyUntil}
            onChange={(value) => {
              setHistoryUntil(value);
              setShowAllHistory(false);
            }}
            optional
          />
          <Text style={s.muted}>
            Las fechas corresponden al evento e incluyen ambos extremos. No
            filtran el próximo control o el fin de retiro.
          </Text>
        </View>
      )}
      {hasHistoryFilters && !showHistoryFilters && (
        <Text style={s.muted}>
          {historyKind ? historyKinds[historyKind] : "Todos los tipos"} · Desde{" "}
          {historyFrom || "el inicio"} · Hasta{" "}
          {historyUntil || "el último registro"}
        </Text>
      )}
      <Text accessibilityLiveRegion="polite" style={s.muted}>
        {matchingHistory.length} de {timeline.length} registros coinciden
        {!showAllHistory && matchingHistory.length > 20
          ? " · Mostrando los 20 más recientes"
          : ""}
      </Text>
      {historyError ? (
        <Text accessibilityRole="alert" style={s.error}>
          {historyError}
        </Text>
      ) : matchingHistory.length === 0 ? (
        <Text style={s.empty}>
          {timeline.length
            ? "No hay registros que coincidan. Probá otra búsqueda o limpiá los filtros."
            : "Todavía no hay registros. Agregá el primer pesaje o evento."}
        </Text>
      ) : (
        visibleHistory.map((entry) => {
          const colors = eventColors[entry.kind];
          const cardStyle = [
            s.card,
            s.timeline,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
              borderLeftColor: colors.accent,
            },
          ];
          const badge = (
            <View style={[s.eventBadge, { backgroundColor: colors.accent }]}>
              <Text style={s.eventBadgeText}>{historyKinds[entry.kind]}</Text>
            </View>
          );
          if (entry.movement)
            return (
              <View key={entry.id} style={cardStyle}>
                {badge}
                <MovementForm
                  animals={[animal]}
                  herd={herd}
                  event={entry.movement}
                  onSave={onSave}
                  onSaved={onSaved}
                />
              </View>
            );
          if (entry.health)
            return (
              <View key={entry.id} style={cardStyle}>
                {badge}
                <Health
                  animal={animal}
                  herd={herd}
                  event={entry.health}
                  onSave={onSave}
                  onSaved={onSaved}
                />
              </View>
            );
          if (entry.weight)
            return (
              <View key={entry.id} style={cardStyle}>
                {badge}
                <Text style={s.eventTitle}>
                  ● Pesaje · {entry.weight.kg} kg
                </Text>
                <Text style={s.muted}>{displayEventDate(entry.date)}</Text>
                {entry.weight.batchId && (
                  <Text style={s.muted}>
                    Registrado en una jornada de pesaje
                  </Text>
                )}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => onEditWeight(entry.weight!)}
                  style={s.choice}
                >
                  <Text style={s.text}>Corregir pesaje</Text>
                </Pressable>
              </View>
            );
          const e = entry.event!;
          return (
            <View key={entry.id} style={cardStyle}>
              {badge}
              <Text style={s.eventTitle}>{labels[e.kind]}</Text>
              <Text style={s.muted}>{displayEventDate(e.date)}</Text>
              {e.method && <Text style={s.text}>{e.method}</Text>}
              {e.sire && (
                <Text style={s.text}>
                  {e.kind === "birth"
                    ? "Padre confirmado"
                    : "Toro / semen / grupo"}
                  : {e.sire}
                </Text>
              )}
              {e.result && <Text style={s.text}>Resultado: {e.result}</Text>}
              {e.conceptionDate && (
                <Text style={s.text}>
                  Concepción estimada: {displayEventDate(e.conceptionDate)}
                </Text>
              )}
              {e.kind === "birth" && (
                <Text style={s.text}>
                  Cría: {e.calfTag || "Sin identificar"} · {e.calfSex}
                </Text>
              )}
              {!!e.notes && <Text style={s.muted}>{e.notes}</Text>}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Corregir ${labels[e.kind]} del ${displayEventDate(e.date)}`}
                onPress={() => edit(e)}
                style={s.choice}
              >
                <Text style={s.text}>Corregir registro</Text>
              </Pressable>
            </View>
          );
        })
      )}
      {matchingHistory.length > 20 && (
        <Pressable
          accessibilityRole="button"
          onPress={() => setShowAllHistory((v) => !v)}
          style={s.choice}
        >
          <Text style={s.text}>
            {showAllHistory
              ? "Ver los 20 más recientes"
              : `Ver los ${matchingHistory.length} registros`}
          </Text>
        </Pressable>
      )}
      {children.length > 0 && (
        <View style={s.card}>
          <Text style={s.eventTitle}>Crías vinculadas · {children.length}</Text>
          {children.map((c) => (
            <Text key={c.id} style={s.text}>
              {c.tag} · {c.sex}
              {c.birthDate ? ` · ${displayEventDate(c.birthDate)}` : ""}
              {c.father ? ` · Padre: ${c.father}` : ""}
            </Text>
          ))}
        </View>
      )}
      <Modal
        visible={kind !== null}
        animationType="slide"
        onRequestClose={closeForm}
      >
        <SafeAreaView style={s.safe}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            <ScrollView
              contentContainerStyle={s.content}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={s.muted}>CARAVANA {animal.tag}</Text>
              <Text style={s.title}>
                {kind ? `${editing ? "Corregir: " : ""}${labels[kind]}` : ""}
              </Text>
              <DateField
                label={
                  kind === "pregnancy"
                    ? "Fecha del diagnóstico *"
                    : "Fecha del evento *"
                }
                value={date}
                onChange={setDate}

                disabled={saving}
                maximumToday
              />
              {kind === "service" && (
                <>
                  <Choices
                    label="Tipo de servicio"
                    options={[
                      "Monta natural",
                      "Inseminación",
                      "Grupo de toros",
                    ]}
                    value={method}
                    onChange={setMethod}
                  />
                  <Input
                    label="Toro, semen o grupo de toros *"
                    value={sire}
                    onChange={setSire}
                    placeholder="Caravana, nombre o identificación"
                  />
                  <View style={s.choices}>
                    {recentSires.map((value) => (
                      <Pressable
                        key={value}
                        accessibilityRole="button"
                        onPress={() => setSire(value)}
                        style={s.choice}
                      >
                        <Text style={s.text}>{value}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <Text style={s.muted}>
                    El toro utilizado en un servicio no confirma la paternidad
                    de una futura cría.
                  </Text>
                </>
              )}
              {kind === "pregnancy" && (
                <>
                  <Choices
                    label="Método"
                    options={["Tacto", "Ecografía", "Otro"]}
                    value={method}
                    onChange={setMethod}
                  />
                  <Choices
                    label="Resultado"
                    options={["Preñada", "Vacía", "Dudosa"]}
                    value={result}
                    onChange={(v) => setResult(v as typeof result)}
                  />
                  {result === "Preñada" && (
                    <>
                      <DateField
                        label="Concepción estimada (opcional)"
                        value={conception}
                        onChange={setConception}

                        disabled={saving}
                        optional
                        maximumToday
                        maximumValue={date}
                      />
                      <Text style={s.muted}>
                        Es una estimación distinta de la fecha en que se
                        confirmó la preñez.
                      </Text>
                    </>
                  )}
                </>
              )}
              {kind === "birth" && (
                <>
                  <Input
                    label="Caravana de la cría (opcional)"
                    value={calfTag}
                    onChange={setCalfTag}
                    placeholder="Ej. 00521"
                  />
                  <Text style={s.muted}>
                    Si ingresás una caravana, se crea su ficha o se vincula la
                    existente a esta madre. Sin caravana se guarda el parto sin
                    crear una cría.
                  </Text>
                  {editing?.calfId && (
                    <Text style={s.muted}>
                      Para corregir la caravana conservando la misma cría,
                      cancelá y editá su ficha. Si cambiás aquí la caravana por
                      otra, se desvincula la cría anterior sin borrar su ficha
                      ni sus pesajes.
                    </Text>
                  )}
                  <Choices
                    label="Sexo de la cría"
                    options={["Hembra", "Macho"]}
                    value={calfSex}
                    onChange={setCalfSex}
                  />
                  <Input
                    label="Padre confirmado (opcional)"
                    value={sire}
                    onChange={setSire}
                    placeholder="Identificación del toro"
                  />
                  <Text style={s.muted}>
                    Dejalo vacío si no se conoce con certeza.
                  </Text>
                </>
              )}
              <Input
                label="Observaciones"
                value={notes}
                onChange={setNotes}
                placeholder="Detalles del evento"
              />
              {!!error && (
                <Text accessibilityRole="alert" style={s.error}>
                  {error}
                </Text>
              )}
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={() => void save()}
                style={[s.button, saving && { opacity: 0.5 }]}
              >
                <Text style={s.dark}>
                  {saving
                    ? "Guardando…"
                    : editing
                      ? "Guardar corrección"
                      : "Guardar registro"}
                </Text>
              </Pressable>
              {!saving && (
                <Pressable
                  accessibilityRole="button"
                  onPress={closeForm}
                  style={s.choice}
                >
                  <Text style={s.text}>Cancelar</Text>
                </Pressable>
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}
const s = StyleSheet.create({
  timeline: { borderLeftWidth: 3, marginLeft: 5 },
  eventBadge: {
    alignSelf: "flex-start",
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 4,
    marginBottom: 3,
  },
  eventBadgeText: { color: "#192027", fontSize: 12, fontWeight: "700" },
  section: { marginTop: 28, gap: 12 },
  title: { color: "#f5f5f5", fontSize: 25, fontWeight: "700", marginBottom: 8 },
  muted: { color: "#aaaab1", fontSize: 14, lineHeight: 22 },
  text: { color: "#eeeef2", fontSize: 15, lineHeight: 23 },
  dark: { color: "#111114", fontSize: 15, fontWeight: "700" },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: {
    borderWidth: 1,
    borderColor: "#45454d",
    borderRadius: 12,
    padding: 13,
    alignItems: "center",
  },
  active: { backgroundColor: "#f1f1f3" },
  card: {
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#303035",
    backgroundColor: "#17171a",
    gap: 8,
  },
  eventTitle: { fontSize: 17, fontWeight: "700", color: "#f5f5f5" },
  empty: { color: "#aaaab1", fontSize: 14, paddingVertical: 16 },
  safe: { flex: 1, backgroundColor: "#0b0b0c" },
  content: {
    padding: 24,
    paddingBottom: 48,
    gap: 14,
    width: "100%",
    maxWidth: 700,
    alignSelf: "center",
  },
  field: { gap: 8, marginTop: 8 },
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
  button: {
    backgroundColor: "#f1f1f3",
    borderRadius: 12,
    padding: 17,
    alignItems: "center",
    marginTop: 8,
  },
  error: { color: "#ffaaaa", fontSize: 14, lineHeight: 22 },
});
