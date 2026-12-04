import DateField from "./src/DateField";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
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
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import * as SQLite from "expo-sqlite";
import { router, useLocalSearchParams } from "expo-router";
import Reproduction from "./src/Reproduction";
import Health from "./src/Health";
import BatchWorkPanel from "./src/BatchWorkPanel";
import MovementForm from "./src/MovementForm";
import HealthAgenda from "./src/HealthAgenda";
import BackupRestore from "./src/BackupRestore";
import CsvReports from "./src/CsvReports";
import { AnimalWeightChart, PaddockWeightChart } from "./src/WeightCharts";
import { gainSeries } from "./src/weightStats";
import { parseBackup } from "./src/backup";
import { replaceWithRecovery, undoRestore } from "./src/restoreStorage";
import { addDemoExamples, createDemoHerd } from "./src/demo";
import { useDiscardChanges } from "./src/useDiscardChanges";
import {
  Animal,
  Herd,
  displayEventDate,
  emptyHerd,
  history,
  parseWeight,
  validateAnimal,
  updateAnimal,
  parseEventDate,
  todayDate,
  Weighing,
  saveWeighing,
} from "./src/domain";

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const dateLabel = (date: string) => new Date(date).toLocaleDateString("es-UY");
const databases: Record<string, Promise<SQLite.SQLiteDatabase> | undefined> =
  {};
async function db(demo = false) {
  const name = demo ? "appcampo-demo.db" : "appcampo.db";
  if (!databases[name])
    databases[name] = SQLite.openDatabaseAsync(name)
      .then(async (d) => {
        await d.execAsync(
          "CREATE TABLE IF NOT EXISTS storage (id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL); CREATE TABLE IF NOT EXISTS restore_recovery (id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL)",
        );
        return d;
      })
      .catch((error) => {
        databases[name] = undefined;
        throw error;
      });
  return databases[name]!;
}
async function persist(data: Herd, demo = false) {
  await (
    await db(demo)
  ).runAsync(
    "INSERT OR REPLACE INTO storage (id, payload) VALUES (1, ?)",
    JSON.stringify(data),
  );
}
async function readHerd(demo = false): Promise<Herd> {
  const row = await (
    await db(demo)
  ).getFirstAsync<{ payload: string }>(
    "SELECT payload FROM storage WHERE id = 1",
  );
  if (!row) {
    const initial = demo ? addDemoExamples(createDemoHerd()) : emptyHerd;
    if (demo) await persist(initial, true);
    return initial;
  }
  const data = JSON.parse(row.payload);
  if (!Array.isArray(data.animals) || !Array.isArray(data.weighings))
    throw new Error("Datos inválidos");
  if (data.reproduction !== undefined && !Array.isArray(data.reproduction))
    throw new Error("Historial reproductivo inválido");
  if (data.health !== undefined && !Array.isArray(data.health))
    throw new Error("Historial sanitario inválido");
  if (data.movements !== undefined && !Array.isArray(data.movements))
    throw new Error("Historial de movimientos inválido.");
  return { ...data, reproduction: data.reproduction ?? [] };
}
async function recoveryAvailable(demo: boolean) {
  return !!(await (
    await db(demo)
  ).getFirstAsync("SELECT id FROM restore_recovery WHERE id = 1"));
}
function Button({
  title,
  onPress,
  secondary = false,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[s.button, secondary && s.secondary, disabled && { opacity: 0.5 }]}
    >
      <Text style={[s.buttonText, secondary && s.secondaryText]}>{title}</Text>
    </Pressable>
  );
}
function Field({
  label,
  value,
  onChange,
  numeric = false,
  placeholder = "",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  numeric?: boolean;
  placeholder?: string;
}) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        keyboardType={numeric ? "decimal-pad" : "default"}
        placeholder={placeholder}
        placeholderTextColor="#92929d"
        selectionColor="#ffffff"
        keyboardAppearance="dark"
        style={s.input}
        autoCorrect={false}
      />
    </View>
  );
}
export default function App() {
  const [herd, setHerd] = useState<Herd>(emptyHerd);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const params = useLocalSearchParams<{
    screen: string;
    animal?: string;
    demo?: string;
  }>();
  const demo = params.demo === "1";
  const tab = ["Campo", "Rodeo", "Herramientas"].includes(params.screen)
    ? params.screen
    : "Campo";
  const setTab = (screen: string) =>
    router.replace({
      pathname: "/[screen]",
      params: { screen, demo: demo ? "1" : "0", animal: "" },
    });
  const [query, setQuery] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [paddockFilter, setPaddockFilter] = useState<string | undefined>();
  const [sexFilter, setSexFilter] = useState<string | undefined>();
  const selected = herd.animals.find((a) => a.id === params.animal) ?? null;
  const setSelected = (animal: Animal | null) =>
    router.setParams({ animal: animal?.id ?? "" });
  const [form, setForm] = useState<"animal" | "weight" | null>(null);
  const [tag, setTag] = useState("");
  const [eid, setEid] = useState("");
  const [breed, setBreed] = useState("");
  const [sex, setSex] = useState("Hembra");
  const [paddock, setPaddock] = useState("");
  const [weight, setWeight] = useState("");
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [weightDate, setWeightDate] = useState("");
  const [notice, setNotice] = useState("");
  const [canUndoRestore, setCanUndoRestore] = useState(false);
  const discard = useDiscardChanges(
    form === "animal" ? [tag, eid, breed, sex, paddock] : [weight, weightDate],
  );
  const closeForm = () => discard.close(saving, () => setForm(null));
  async function commit(next: Herd) {
    await persist(next, demo);
    setHerd(next);
  }
  async function load() {
    try {
      const [data, recovery] = await Promise.all([
        readHerd(demo),
        recoveryAvailable(demo),
      ]);
      setCanUndoRestore(recovery);
      setLoadError(false);
      setHerd(data);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    let active = true;
    Promise.all([readHerd(demo), recoveryAvailable(demo)])
      .then(([data, recovery]) => {
        if (active) {
          setHerd(data);
          setCanUndoRestore(recovery);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setLoadError(true);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [demo]);
  async function save() {
    if (saving) return;
    let next: Herd;
    if (form === "animal") {
      const message = validateAnimal(
        eid.trim(),
        tag,
        herd.animals.filter((a) => a.id !== editingId),
      );
      if (message) {
        setError(message);
        return;
      }
      const animal: Animal = {
        id: editingId ?? uid(),
        tag: tag.trim(),
        eid: eid.trim(),
        breed: breed.trim(),
        sex,
        paddock: paddock.trim(),
      };
      try {
        next = editingId
          ? updateAnimal(herd, animal)
          : { ...herd, animals: [...herd.animals, animal] };
      } catch (e) {
        setError(e instanceof Error ? e.message : "Revisá los datos.");
        return;
      }
    } else {
      const kg = parseWeight(weight);
      if (kg === null || !selected) {
        setError("Ingresá un peso mayor que cero y hasta 2000 kg.");
        return;
      }
      const parsed = parseEventDate(weightDate);
      if (
        !parsed ||
        parsed > todayDate() ||
        (selected.birthDate && parsed < selected.birthDate)
      ) {
        setError(
          "Ingresá una fecha válida, no futura ni anterior al nacimiento.",
        );
        return;
      }
      const original = herd.weighings.find((w) => w.id === editingId);
      const record: Weighing = {
        id: editingId ?? uid(),
        animalId: selected.id,
        kg,
        date:
          original &&
          displayEventDate(original.date.slice(0, 10)) === weightDate
            ? original.date
            : `${parsed}T12:00:00.000Z`,
      };
      try {
        next = saveWeighing(herd, record, editingId !== null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Revisá el pesaje.");
        return;
      }
    }
    setSaving(true);
    try {
      await commit(next);
      setNotice(
        editingId
          ? "Corrección guardada."
          : form === "animal"
            ? `Animal ${tag.trim()} guardado.`
            : `Pesaje de ${weight} kg guardado.`,
      );
      setForm(null);
    } catch {
      setError(
        "No se pudo guardar. Intentá de nuevo; los datos anteriores están conservados.",
      );
    } finally {
      setSaving(false);
    }
  }
  function openAnimal() {
    discard.start(["", "", "", "Hembra", herd.animals.at(-1)?.paddock ?? ""]);
    setEditingId(null);
    setTag("");
    setEid("");
    setBreed("");
    setPaddock(herd.animals.at(-1)?.paddock ?? "");
    setSex("Hembra");
    setError("");
    setForm("animal");
  }
  function editAnimal() {
    if (!selected) return;
    discard.start([
      selected.tag,
      selected.eid,
      selected.breed,
      selected.sex,
      selected.paddock,
    ]);
    setEditingId(selected.id);
    setTag(selected.tag);
    setEid(selected.eid);
    setBreed(selected.breed);
    setSex(selected.sex);
    setPaddock(selected.paddock);
    setError("");
    setForm("animal");
  }
  function editWeight(w: Weighing) {
    discard.start([String(w.kg), displayEventDate(w.date.slice(0, 10))]);
    setEditingId(w.id);
    setWeight(String(w.kg));
    setWeightDate(displayEventDate(w.date.slice(0, 10)));
    setError("");
    setForm("weight");
  }
  function openWeight() {
    discard.start(["", displayEventDate(todayDate())]);
    setEditingId(null);
    setWeightDate(displayEventDate(todayDate()));
    setWeight("");
    setError("");
    setForm("weight");
  }
  async function restoreBackup(next: Herd) {
    await replaceWithRecovery(await db(demo), JSON.stringify(next));
    setHerd(next);
    setCanUndoRestore(true);
  }
  async function recoverBackup() {
    const validate = (payload: string) => {
      parseBackup(
        JSON.stringify({
          format: "appcampo-v1",
          demonstration: demo,
          ...JSON.parse(payload),
        }),
        demo,
      );
    };
    const payload = await undoRestore(await db(demo), validate);
    setHerd(JSON.parse(payload));
    setCanUndoRestore(false);
  }
  const hasFilters =
    !!query.trim() || paddockFilter !== undefined || sexFilter !== undefined;
  const paddockOptions = [
    ...new Set(herd.animals.map((a) => a.paddock).filter(Boolean)),
  ];
  const filtered = herd.animals.filter(
    (a) =>
      (paddockFilter === undefined || a.paddock === paddockFilter) &&
      (sexFilter === undefined || a.sex === sexFilter) &&
      `${a.tag} ${a.eid} ${a.paddock} ${a.breed}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  function clearHerdFilters() {
    setQuery("");
    setPaddockFilter(undefined);
    setSexFilter(undefined);
  }
  const latest = herd.animals
    .map((a) => history(herd, a.id)[0])
    .filter(Boolean);
  const average = latest.length
    ? Math.round(latest.reduce((n, w) => n + w.kg, 0) / latest.length)
    : null;
  const records = selected ? history(herd, selected.id) : [];
  const gain = selected
    ? (gainSeries(herd, selected.id).at(-1)?.kgPerDay ?? null)
    : null;
  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.safe}>
        <StatusBar style="light" />
        <View style={s.header}>
          <View>
            <Text style={s.brand}>
              AppCampo<Text style={{ color: "#ffffff" }}> ●</Text>
            </Text>
            <Text style={s.caption}>GESTIÓN GANADERA</Text>
          </View>
          <View style={s.offline}>
            <Text style={s.offlineText}>
              {demo ? "● DEMOSTRACIÓN" : "● Datos locales"}
            </Text>
          </View>
        </View>
        {demo && (
          <View style={s.demoBanner}>
            <Text style={s.body}>Campo de demostración · datos ficticios</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.replace({
                  pathname: "/[screen]",
                  params: { screen: "Campo", demo: "0" },
                })
              }
            >
              <Text style={s.back}>Volver a mis datos →</Text>
            </Pressable>
          </View>
        )}
        {!!notice && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar confirmación"
            onPress={() => setNotice("")}
            style={s.demoBanner}
          >
            <Text accessibilityLiveRegion="polite" style={s.body}>
              ✓ {notice} · Cerrar
            </Text>
          </Pressable>
        )}
        {loading ? (
          <View style={s.center}>
            <ActivityIndicator color="#eeeeef" />
            <Text style={s.muted}>Abriendo tu campo…</Text>
          </View>
        ) : loadError ? (
          <View style={s.center}>
            <Text style={s.title}>No pudimos abrir los datos</Text>
            <Text style={s.muted}>
              Reintentá antes de registrar información nueva.
            </Text>
            <Button title="Reintentar" onPress={() => void load()} />
          </View>
        ) : (
          <>
            <ScrollView
              contentContainerStyle={s.content}
              keyboardShouldPersistTaps="handled"
            >
              {selected ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setSelected(null)}
                  >
                    <Text style={s.back}>‹ Volver al rodeo</Text>
                  </Pressable>
                  <Button title="Editar ficha" secondary onPress={editAnimal} />
                  <Text style={s.eyebrow}>FICHA DEL ANIMAL</Text>
                  <Text style={s.title}>Caravana {selected.tag}</Text>
                  <Text style={s.muted}>
                    {selected.breed || "Raza sin registrar"} · {selected.sex}
                  </Text>
                  <View style={s.card}>
                    <Text style={s.label}>IDENTIFICACIÓN ELECTRÓNICA</Text>
                    <Text selectable style={s.eid}>
                      {selected.eid || "Sin cargar"}
                    </Text>
                    <View style={s.divider} />
                    <Text style={s.label}>POTRERO / LOTE</Text>
                    <Text style={s.body}>
                      {selected.paddock || "Sin asignar"}
                    </Text>
                    {selected.motherId && (
                      <Text style={s.muted}>
                        Madre:{" "}
                        {herd.animals.find((a) => a.id === selected.motherId)
                          ?.tag ?? "Sin identificar"}
                      </Text>
                    )}
                    {selected.father && (
                      <Text style={s.muted}>
                        Padre confirmado: {selected.father}
                      </Text>
                    )}
                    {selected.birthDate && (
                      <Text style={s.muted}>
                        Nacimiento: {displayEventDate(selected.birthDate)}
                      </Text>
                    )}
                  </View>
                  <View style={s.hero}>
                    <Text style={s.heroLabel}>ÚLTIMO PESO</Text>
                    <Text style={s.heroNumber}>
                      {records[0]?.kg ?? "—"}
                      <Text style={{ fontSize: 24 }}> kg</Text>
                    </Text>
                    <Text style={s.heroLabel}>
                      {records[0]
                        ? dateLabel(records[0].date)
                        : "Todavía no hay pesajes"}
                    </Text>
                    {gain !== null && (
                      <Text style={s.heroLabel}>
                        Ganancia entre últimas fechas de pesaje:{" "}
                        {gain.toFixed(2)} kg/día
                      </Text>
                    )}
                  </View>
                  <Button title="+ Registrar pesaje" onPress={openWeight} />
                  <AnimalWeightChart
                    key={selected.id}
                    herd={herd}
                    animalId={selected.id}
                  />
                  <MovementForm
                    animals={[selected]}
                    herd={herd}
                    onSave={commit}
                    onSaved={setNotice}
                  />
                  <Health
                    animal={selected}
                    herd={herd}
                    onSave={commit}
                    onSaved={setNotice}
                  />
                  <Reproduction
                    key={selected.id}
                    animal={selected}
                    herd={herd}
                    onSave={commit}
                    onSaved={setNotice}
                    onEditWeight={editWeight}
                  />
                </>
              ) : tab === "Campo" ? (
                <>
                  <Text style={s.eyebrow}>TU CAMPO, A MANO</Text>
                  <Text style={s.title}>Cada animal,{"\n"}su historia.</Text>
                  <HealthAgenda
                    herd={herd}
                    onSave={commit}
                    onAnimal={setSelected}
                    onNotice={setNotice}
                  />
                  <Text style={s.muted}>
                    Registrá lo que pasa hoy. Tomá mejores decisiones mañana.
                  </Text>
                  <View style={s.hero}>
                    <Text style={s.heroLabel}>ANIMALES REGISTRADOS</Text>
                    <Text style={s.heroNumber}>{herd.animals.length}</Text>
                    <View style={s.heroBottom}>
                      <Text style={s.heroLabel}>
                        {
                          new Set(
                            herd.animals.map((a) => a.paddock).filter(Boolean),
                          ).size
                        }{" "}
                        potreros / lotes
                      </Text>
                      <Text style={s.heroLabel}>
                        {herd.weighings.length} pesajes
                      </Text>
                    </View>
                  </View>
                  <View style={s.card}>
                    <Text style={s.label}>PESO PROMEDIO REGISTRADO</Text>
                    <Text style={s.metric}>
                      {average ?? "—"} <Text style={s.muted}>kg</Text>
                    </Text>
                    <Text style={s.muted}>
                      Último peso de {latest.length} animales. Las fechas pueden
                      variar.
                    </Text>
                  </View>
                  <Button title="+ Agregar animal" onPress={openAnimal} />
                  <PaddockWeightChart herd={herd} />
                  <Button
                    title="Buscar animal →"
                    secondary
                    onPress={() => setTab("Rodeo")}
                  />
                  {!demo && (
                    <View style={s.card}>
                      <Text style={s.section}>
                        Probala sin cargar tus animales
                      </Text>
                      <Text style={s.muted}>
                        Explorá una vaca, sus pesajes y su cría con datos
                        ficticios. Tus registros quedan separados.
                      </Text>
                      <Button
                        title="Abrir campo de demostración"
                        secondary
                        onPress={() =>
                          router.replace({
                            pathname: "/[screen]",
                            params: { screen: "Campo", demo: "1" },
                          })
                        }
                      />
                    </View>
                  )}
                  {demo && (
                    <View style={s.card}>
                      <Text style={s.section}>Un recorrido de 3 minutos</Text>
                      <Text style={s.muted}>
                        1. Abrí la caravana 00482.{"\n"}2. Revisá su historia y
                        corregí un registro.{"\n"}3. Probá cargar un pesaje o un
                        parto.
                      </Text>
                      <Button
                        title="Agregar ejemplos para presentar"
                        secondary
                        disabled={saving}
                        onPress={async () => {
                          setSaving(true);
                          try {
                            await commit(addDemoExamples(herd));
                            setNotice(
                              "Ejemplos disponibles: revisá Rodeo, gráficos y agenda sanitaria.",
                            );
                          } catch {
                            setNotice(
                              "No se pudieron guardar los ejemplos. Intentá nuevamente.",
                            );
                          } finally {
                            setSaving(false);
                          }
                        }}
                      />
                      <Button
                        title="Explorar animal de ejemplo →"
                        onPress={() => {
                          const a = herd.animals.find(
                            (a) => a.id === "demo-mother",
                          );
                          if (a) setSelected(a);
                        }}
                      />
                    </View>
                  )}
                  <View style={s.note}>
                    <Text style={s.noteTitle}>
                      Listo para trabajar sin señal
                    </Text>
                    <Text style={s.muted}>
                      Los animales y pesajes se guardan en este teléfono.
                      Exportá un respaldo para conservar una copia.
                    </Text>
                  </View>
                </>
              ) : tab === "Rodeo" ? (
                <>
                  <Text style={s.eyebrow}>IDENTIFICACIÓN Y SEGUIMIENTO</Text>
                  <Text style={s.title}>Mi rodeo</Text>
                  <Text accessibilityLiveRegion="polite" style={s.muted}>
                    {filtered.length} de {herd.animals.length} animales
                  </Text>
                  <TextInput
                    accessibilityLabel="Buscar animales"
                    style={[s.input, { marginTop: 16 }]}
                    placeholder="Buscar caravana, raza o potrero"
                    placeholderTextColor="#92929d"
                    selectionColor="#ffffff"
                    keyboardAppearance="dark"
                    value={query}
                    onChangeText={setQuery}
                  />
                  <View style={s.chips}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: showFilters }}
                      onPress={() => setShowFilters((v) => !v)}
                      style={s.chip}
                    >
                      <Text style={s.body}>
                        {showFilters
                          ? "Ocultar filtros"
                          : "Filtrar por potrero o sexo"}
                      </Text>
                    </Pressable>
                    {hasFilters && (
                      <Pressable
                        accessibilityRole="button"
                        onPress={clearHerdFilters}
                        style={s.chip}
                      >
                        <Text style={s.body}>Limpiar filtros</Text>
                      </Pressable>
                    )}
                  </View>
                  {(paddockFilter !== undefined || sexFilter !== undefined) && (
                    <Text style={s.muted}>
                      Potrero:{" "}
                      {paddockFilter === undefined
                        ? "Todos"
                        : paddockFilter || "Sin asignar"}{" "}
                      · Sexo: {sexFilter ?? "Todos"}
                    </Text>
                  )}
                  {showFilters && (
                    <View style={s.card}>
                      <Text style={s.label}>POTRERO ACTUAL</Text>
                      <View style={s.chips}>
                        {[
                          { label: "Todos", value: undefined },
                          { label: "Sin asignar", value: "" },
                          ...paddockOptions.map((p) => ({
                            label: p,
                            value: p,
                          })),
                        ].map((option, index) => (
                          <Pressable
                            key={`${index}-${option.value}`}
                            accessibilityRole="radio"
                            accessibilityState={{
                              checked: paddockFilter === option.value,
                            }}
                            onPress={() => setPaddockFilter(option.value)}
                            style={[
                              s.chip,
                              paddockFilter === option.value && s.chipActive,
                            ]}
                          >
                            <Text
                              style={
                                paddockFilter === option.value
                                  ? { color: "#111114" }
                                  : s.body
                              }
                            >
                              {option.label}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                      <Text style={[s.label, { marginTop: 20 }]}>SEXO</Text>
                      <View style={s.chips}>
                        {[
                          { label: "Todos", value: undefined },
                          { label: "Hembras", value: "Hembra" },
                          { label: "Machos", value: "Macho" },
                        ].map((option) => (
                          <Pressable
                            key={option.label}
                            accessibilityRole="radio"
                            accessibilityState={{
                              checked: sexFilter === option.value,
                            }}
                            onPress={() => setSexFilter(option.value)}
                            style={[
                              s.chip,
                              sexFilter === option.value && s.chipActive,
                            ]}
                          >
                            <Text
                              style={
                                sexFilter === option.value
                                  ? { color: "#111114" }
                                  : s.body
                              }
                            >
                              {option.label}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  )}
                  <Button title="+ Agregar animal" onPress={openAnimal} />
                  <BatchWorkPanel
                    herd={herd}
                    onSave={commit}
                    onSaved={setNotice}
                  />
                  <Text style={s.section}>Animales</Text>
                  {!filtered.length ? (
                    <View style={s.card}>
                      <Text style={s.section}>
                        {hasFilters
                          ? "Sin coincidencias"
                          : "Tu rodeo empieza acá"}
                      </Text>
                      <Text style={s.muted}>
                        {hasFilters
                          ? "Probá otra búsqueda o limpiá los filtros de potrero y sexo."
                          : "Agregá el primer animal con su caravana visual y su identificación electrónica, si la tenés."}
                      </Text>
                    </View>
                  ) : (
                    filtered.map((a) => {
                      const w = history(herd, a.id)[0];
                      return (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Abrir animal ${a.tag}`}
                          key={a.id}
                          style={s.animal}
                          onPress={() => setSelected(a)}
                        >
                          <View style={s.avatar}>
                            <Text style={s.avatarText}>{a.tag.slice(-3)}</Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={s.animalTitle}>{a.tag}</Text>
                            <Text style={s.muted}>
                              {a.paddock || "Sin potrero"} · {a.sex}
                              {a.breed ? ` · ${a.breed}` : ""}
                            </Text>
                          </View>
                          <Text style={s.rowWeight}>
                            {w ? `${w.kg} kg` : "—"} ›
                          </Text>
                        </Pressable>
                      );
                    })
                  )}
                </>
              ) : (
                <>
                  <Text style={s.eyebrow}>TUS DATOS Y EQUIPOS</Text>
                  <Text style={s.title}>Herramientas</Text>
                  <CsvReports herd={herd} demo={demo} onNotice={setNotice} />
                  <BackupRestore
                    herd={herd}
                    demo={demo}
                    canUndo={canUndoRestore}
                    onRestore={restoreBackup}
                    onUndo={recoverBackup}
                    onNotice={setNotice}
                  />
                  <View style={s.card}>
                    <Text style={s.section}>Gallagher TWR-1</Text>
                    <Text style={s.badge}>INTEGRACIÓN PENDIENTE</Text>
                    <Text style={s.muted}>
                      Bluetooth e importación de sesiones todavía no están
                      disponibles. Necesitamos una exportación real para validar
                      el formato.
                    </Text>
                  </View>
                  <View style={s.card}>
                    <Text style={s.section}>En este teléfono</Text>
                    <Text style={s.muted}>
                      No hay cuenta ni sincronización en la nube. Desinstalar la
                      aplicación puede eliminar los datos locales.
                    </Text>
                  </View>
                </>
              )}
            </ScrollView>
            <View style={s.nav}>
              {["Campo", "Rodeo", "Herramientas"].map((t, i) => (
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected: tab === t && !selected }}
                  key={t}
                  onPress={() => {
                    setSelected(null);
                    setTab(t);
                  }}
                  style={s.navItem}
                >
                  <Text style={[s.navIcon, tab === t && s.navActive]}>
                    {["⌂", "≡", "⚙"][i]}
                  </Text>
                  <Text style={[s.navText, tab === t && s.navActive]}>{t}</Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
        <Modal
          visible={!!form}
          animationType="slide"
          onRequestClose={closeForm}
        >
          <SafeAreaView style={s.safe}>
            <KeyboardAvoidingView
              style={{ flex: 1 }}
              behavior={Platform.OS === "ios" ? "padding" : undefined}
            >
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={s.content}
              >
                <Text style={s.eyebrow}>
                  {form === "animal"
                    ? "CRECER CON ORDEN"
                    : "SEGUIMIENTO INDIVIDUAL"}
                </Text>
                <Text style={s.title}>
                  {editingId
                    ? form === "animal"
                      ? "Editar animal"
                      : "Corregir pesaje"
                    : form === "animal"
                      ? "Nuevo animal"
                      : "Registrar pesaje"}
                </Text>
                <Text style={s.muted}>
                  {form === "animal"
                    ? "La caravana visual es obligatoria."
                    : `Caravana ${selected?.tag} · ${dateLabel(new Date().toISOString())}`}
                </Text>
                {form === "animal" ? (
                  <>
                    <Field
                      label="Caravana visual *"
                      value={tag}
                      onChange={setTag}
                      placeholder="Ej. 00482"
                    />
                    <Field
                      label="Caravana electrónica (opcional)"
                      value={eid}
                      onChange={setEid}
                      numeric
                      placeholder="15 dígitos"
                    />
                    <Field
                      label="Raza"
                      value={breed}
                      onChange={setBreed}
                      placeholder="Ej. Hereford"
                    />
                    <Text style={[s.label, { marginTop: 22 }]}>SEXO</Text>
                    <View style={s.chips}>
                      {["Hembra", "Macho"].map((v) => (
                        <Pressable
                          accessibilityRole="radio"
                          accessibilityState={{ checked: sex === v }}
                          key={v}
                          onPress={() => setSex(v)}
                          style={[s.chip, sex === v && s.chipActive]}
                        >
                          <Text
                            style={sex === v ? { color: "#111114" } : s.body}
                          >
                            {v}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                    <Field
                      label="Potrero / lote"
                      value={paddock}
                      onChange={setPaddock}
                      placeholder="Ej. Norte"
                    />
                    <View style={s.chips}>
                      {[
                        ...new Set(
                          herd.animals.map((a) => a.paddock).filter(Boolean),
                        ),
                      ]
                        .slice(-4)
                        .map((p) => (
                          <Pressable
                            key={p}
                            accessibilityRole="button"
                            onPress={() => setPaddock(p)}
                            style={s.chip}
                          >
                            <Text style={s.body}>{p}</Text>
                          </Pressable>
                        ))}
                    </View>
                  </>
                ) : (
                  <>
                    <DateField
                      label="Fecha del pesaje *"
                      value={weightDate}
                      onChange={setWeightDate}

                      disabled={saving}
                      maximumToday
                    />
                    <Field
                      label="Peso en kg *"
                      value={weight}
                      onChange={setWeight}
                      numeric
                      placeholder="Ej. 425,5"
                    />
                  </>
                )}
                {!!error && (
                  <Text accessibilityRole="alert" style={s.error}>
                    {error}
                  </Text>
                )}
                <Button
                  disabled={saving}
                  title={
                    saving
                      ? "Guardando…"
                      : `Guardar ${form === "animal" ? "animal" : "pesaje"}`
                  }
                  onPress={() => void save()}
                />
                {!saving && (
                  <Button title="Cancelar" secondary onPress={closeForm} />
                )}
              </ScrollView>
            </KeyboardAvoidingView>
          </SafeAreaView>
        </Modal>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
const s = StyleSheet.create({
  demoBanner: {
    padding: 12,
    backgroundColor: "#242428",
    gap: 6,
    borderBottomWidth: 1,
    borderColor: "#45454d",
  },
  safe: { flex: 1, backgroundColor: "#0b0b0c" },
  header: {
    paddingHorizontal: 24,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderColor: "#29292c",
  },
  brand: {
    fontSize: 25,
    fontWeight: "800",
    color: "#f5f5f5",
    letterSpacing: -1,
  },
  caption: { fontSize: 9, letterSpacing: 2, color: "#96969d", marginTop: 3 },
  offline: { backgroundColor: "#202023", padding: 8, borderRadius: 20 },
  offlineText: { fontSize: 11, color: "#e0e0e3", fontWeight: "600" },
  content: {
    padding: 24,
    paddingBottom: 40,
    width: "100%",
    maxWidth: 700,
    alignSelf: "center",
  },
  eyebrow: {
    color: "#ababaf",
    letterSpacing: 2,
    fontSize: 10,
    fontWeight: "700",
    marginTop: 12,
    marginBottom: 12,
  },
  title: {
    fontSize: 36,
    lineHeight: 42,
    fontWeight: "700",
    color: "#f5f5f5",
    letterSpacing: -1,
    marginBottom: 12,
  },
  muted: { fontSize: 14, lineHeight: 22, color: "#aaaab1" },
  hero: {
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#36363c",
    backgroundColor: "#18181b",
    borderRadius: 22,
    padding: 24,
    marginVertical: 24,
    gap: 12,
  },
  heroLabel: { color: "#c8c8cf", fontSize: 12, lineHeight: 20 },
  heroNumber: {
    fontSize: 64,
    fontWeight: "600",
    color: "#fff",
    letterSpacing: -2,
  },
  heroBottom: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderColor: "#36363c",
    paddingTop: 12,
  },
  card: {
    backgroundColor: "#17171a",
    borderWidth: 1,
    borderColor: "#303035",
    borderRadius: 18,
    padding: 20,
    marginBottom: 16,
    marginTop: 8,
  },
  label: {
    fontSize: 11,
    fontWeight: "700",
    color: "#aaaab1",
    letterSpacing: 1,
    marginBottom: 8,
  },
  metric: {
    fontSize: 36,
    fontWeight: "700",
    color: "#f5f5f5",
    marginBottom: 8,
  },
  button: {
    backgroundColor: "#f1f1f3",
    borderRadius: 13,
    padding: 17,
    alignItems: "center",
    marginTop: 12,
  },
  buttonText: { color: "#111114", fontSize: 16, fontWeight: "700" },
  secondary: {
    backgroundColor: "transparent",
    borderColor: "#45454d",
    borderWidth: 1,
  },
  secondaryText: { color: "#e4e4e9" },
  note: {
    marginTop: 28,
    paddingLeft: 16,
    borderLeftWidth: 3,
    borderColor: "#dedee2",
  },
  noteTitle: {
    fontWeight: "700",
    color: "#eeeeef",
    fontSize: 15,
    marginBottom: 6,
  },
  section: {
    fontSize: 20,
    fontWeight: "700",
    color: "#f1f1f3",
    marginBottom: 12,
    marginTop: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: "#45454d",
    borderRadius: 12,
    padding: 15,
    fontSize: 16,
    backgroundColor: "#17171a",
    color: "#f1f1f3",
  },
  field: { marginTop: 22 },
  nav: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderColor: "#303035",
    backgroundColor: "#17171a",
    paddingVertical: 10,
  },
  navItem: { flex: 1, alignItems: "center", gap: 3, padding: 4 },
  navIcon: { fontSize: 25, color: "#888891" },
  navText: { fontSize: 11, color: "#9898a1", fontWeight: "600" },
  navActive: { color: "#ffffff" },
  animal: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#17171a",
    padding: 16,
    borderRadius: 16,
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#303035",
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: "#29292e",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontWeight: "700", color: "#eeeeef" },
  animalTitle: { fontSize: 18, color: "#eeeeef", fontWeight: "700" },
  rowWeight: { fontSize: 16, color: "#eeeeef", fontWeight: "700" },
  back: { fontSize: 16, color: "#d8d8df", marginBottom: 20 },
  eid: { fontSize: 19, color: "#f1f1f3", fontWeight: "600" },
  divider: { height: 1, backgroundColor: "#333338", marginVertical: 18 },
  body: { fontSize: 16, color: "#dddde2" },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderColor: "#303035",
  },
  badge: { fontSize: 10, color: "#bdbdc5", letterSpacing: 1, marginBottom: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 4 },
  chip: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderWidth: 1,
    borderColor: "#45454d",
    borderRadius: 12,
  },
  chipActive: { backgroundColor: "#f1f1f3", borderColor: "#f1f1f3" },
  error: { color: "#ffaaaa", fontSize: 14, lineHeight: 20, marginTop: 20 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 16,
  },
});
