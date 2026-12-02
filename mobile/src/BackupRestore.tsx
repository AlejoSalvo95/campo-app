import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import type { Herd } from "./domain";
import { MAX_BACKUP_BYTES, parseBackup, serializeBackup } from "./backup";

async function shareBackupFile(herd: Herd, demo: boolean) {
  if (!(await Sharing.isAvailableAsync()))
    throw new Error(
      "Este dispositivo no permite abrir el menú para compartir.",
    );
  const file = new File(
    Paths.cache,
    `appcampo-${demo ? "demo-" : ""}${Date.now()}.json`,
  );
  file.create();
  await file.write(serializeBackup(herd, demo));
  await Sharing.shareAsync(file.uri, {
    mimeType: "application/json",
    UTI: "public.json",
    dialogTitle: "Guardar respaldo de AppCampo",
  });
}

export default function BackupRestore({
  herd,
  demo,
  canUndo,
  onRestore,
  onUndo,
  onNotice,
}: {
  herd: Herd;
  demo: boolean;
  canUndo: boolean;
  onRestore: (herd: Herd) => Promise<void>;
  onUndo: () => Promise<void>;
  onNotice: (message: string) => void;
}) {
  const [preview, setPreview] = useState<{
    name: string;
    herd: Herd;
    exportedAt?: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function exportFile() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await shareBackupFile(herd, demo);
      onNotice(
        "Respaldo preparado. Comprobá que lo guardaste en el destino elegido.",
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudo preparar el respaldo.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function chooseFile() {
    if (busy) return;
    setBusy(true);
    setError("");
    setPreview(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      const file = new File(asset.uri);
      if ((asset.size ?? file.size) > MAX_BACKUP_BYTES)
        throw new Error("El archivo supera el máximo de 10 MB.");
      const imported = parseBackup(await file.text(), demo);
      setPreview({ name: asset.name, ...imported });
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "No se pudo leer el respaldo. Tus datos siguen intactos.",
      );
    } finally {
      setBusy(false);
    }
  }
  function restore() {
    if (!preview || busy) return;
    const selected = preview;
    Alert.alert(
      "Reemplazar los datos de este campo",
      `El archivo contiene ${selected.herd.animals.length} animales. Reemplazará los ${herd.animals.length} actuales y sus registros; no se combinarán. Se guardará una copia local del estado anterior.`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Restaurar respaldo",
          style: "destructive",
          onPress: () => {
            void performRestore(selected.herd);
          },
        },
      ],
      { userInterfaceStyle: "dark" },
    );
  }
  async function performRestore(next: Herd) {
    setBusy(true);
    setError("");
    try {
      await onRestore(next);
      setPreview(null);
      onNotice("Respaldo restaurado. Podés deshacerlo desde Herramientas.");
    } catch {
      setError("No se pudo restaurar. Los datos anteriores se conservaron.");
    } finally {
      setBusy(false);
    }
  }
  function undo() {
    if (busy) return;
    Alert.alert(
      "Volver al estado anterior",
      "Se recuperarán los datos que había antes de la última restauración. Los cambios posteriores a ella se reemplazarán.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Recuperar estado anterior",
          style: "destructive",
          onPress: () => {
            void performUndo();
          },
        },
      ],
      { userInterfaceStyle: "dark" },
    );
  }
  async function performUndo() {
    setBusy(true);
    setError("");
    try {
      await onUndo();
      setPreview(null);
      onNotice("Se recuperó el estado anterior a la restauración.");
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "No se pudo recuperar el estado anterior.",
      );
    } finally {
      setBusy(false);
    }
  }
  const button = (title: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      disabled={busy}
      onPress={onPress}
      style={[s.button, busy && { opacity: 0.5 }]}
    >
      <Text style={s.text}>{title}</Text>
    </Pressable>
  );
  return (
    <View style={s.card}>
      <Text style={s.title}>Respaldo de datos</Text>
      <Text style={s.muted}>
        Guardá un archivo JSON con animales, pesajes, sanidad e historial
        reproductivo. Para conservarlo, elegí Guardar en Archivos o un destino
        de tu preferencia en el menú para compartir.
      </Text>
      {button("Guardar o compartir respaldo", () => void exportFile())}
      {button("Elegir respaldo para restaurar", () => void chooseFile())}
      {preview && (
        <View style={s.preview}>
          <Text style={s.text}>Vista previa · {preview.name}</Text>
          <Text style={s.muted}>
            {preview.herd.animals.length} animales ·{" "}
            {preview.herd.weighings.length} pesajes ·{" "}
            {preview.herd.reproduction?.length ?? 0} registros reproductivos ·{" "}
            {preview.herd.health?.length ?? 0} registros sanitarios ·{" "}
            {preview.herd.movements?.length ?? 0} movimientos
          </Text>
          {preview.exportedAt && (
            <Text style={s.muted}>
              Exportado: {new Date(preview.exportedAt).toLocaleString("es-UY")}
            </Text>
          )}
          <Text style={s.muted}>
            Modo: {demo ? "demostración" : "rodeo real"}. Restaurar reemplaza
            los datos actuales.
          </Text>
          {button("Restaurar este respaldo", restore)}
          {button("Cancelar importación", () => setPreview(null))}
        </View>
      )}
      {canUndo && button("Deshacer última restauración", undo)}
      {busy && (
        <Text accessibilityLiveRegion="polite" style={s.muted}>
          Procesando…
        </Text>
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
    marginVertical: 12,
  },
  title: { color: "#f5f5f5", fontSize: 20, fontWeight: "700" },
  text: { color: "#eeeef2", fontSize: 15, lineHeight: 23 },
  muted: { color: "#aaaab1", fontSize: 14, lineHeight: 22 },
  button: {
    borderWidth: 1,
    borderColor: "#45454d",
    borderRadius: 12,
    padding: 15,
    alignItems: "center",
  },
  preview: {
    borderTopWidth: 1,
    borderColor: "#45454d",
    paddingTop: 16,
    gap: 12,
  },
  error: { color: "#ffaaaa", fontSize: 14, lineHeight: 22 },
});
