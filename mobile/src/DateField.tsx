import { useRef, useState } from "react";
import {
  Keyboard,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import { calendarBounds, inputFromLocalDate } from "./calendarDates";

export default function DateField({
  label,
  value,
  onChange,
  optional = false,
  disabled = false,
  maximumToday = false,
  maximumValue,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  optional?: boolean;
  disabled?: boolean;
  maximumToday?: boolean;
  maximumValue?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState<Date | null>(null);
  const [maximum, setMaximum] = useState<Date | undefined>();
  const androidOpen = useRef(false);
  function open() {
    if (disabled || androidOpen.current) return;
    Keyboard.dismiss();
    const bounds = calendarBounds(
      value,
      new Date(),
      maximumToday,
      maximumValue,
    );
    setDraft(bounds.initial);
    setMaximum(bounds.maximum);
    if (Platform.OS === "android") {
      androidOpen.current = true;
      DateTimePickerAndroid.open({
        mode: "date",
        display: "calendar",
        value: bounds.initial,
        maximumDate: bounds.maximum,
        onValueChange: (_, date) => {
          androidOpen.current = false;
          onChange(inputFromLocalDate(date));
        },
        onDismiss: () => {
          androidOpen.current = false;
        },
        onError: () => {
          androidOpen.current = false;
        },
        positiveButton: { label: "Usar fecha" },
        negativeButton: { label: "Cancelar" },
      });
    } else setExpanded((v) => !v);
  }
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        editable={!disabled}
        value={value}
        onChangeText={onChange}
        placeholder="DD/MM/AAAA"
        placeholderTextColor="#92929d"
        keyboardAppearance="dark"
        style={s.input}
        autoCorrect={false}
      />
      <View style={s.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Elegir fecha para ${label}`}
          disabled={disabled}
          onPress={open}
          style={[s.button, disabled && { opacity: 0.5 }]}
        >
          <Text style={s.text}>
            {expanded ? "Ocultar calendario" : "Elegir en calendario"}
          </Text>
        </Pressable>
        {optional && !!value && (
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={() => {
              onChange("");
              setExpanded(false);
            }}
            style={s.button}
          >
            <Text style={s.text}>Quitar fecha</Text>
          </Pressable>
        )}
      </View>
      {Platform.OS === "ios" && expanded && draft && (
        <Modal
          transparent
          animationType="fade"
          visible={expanded}
          onRequestClose={() => setExpanded(false)}
        >
          <View style={s.overlay}>
            <View style={s.calendar}>
              <Text style={s.text}>{label}</Text>
              <DateTimePicker
                mode="date"
                display="spinner"
                value={draft}
                maximumDate={maximum}
                themeVariant="dark"
                textColor="#f5f5f5"
                disabled={disabled}
                onValueChange={(_, date) => setDraft(date)}
              />
              <View style={s.actions}>
                <Pressable
                  accessibilityRole="button"
                  disabled={disabled}
                  onPress={() => {
                    onChange(inputFromLocalDate(draft));
                    setExpanded(false);
                  }}
                  style={s.button}
                >
                  <Text style={s.text}>Usar fecha</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={disabled}
                  onPress={() => setExpanded(false)}
                  style={s.button}
                >
                  <Text style={s.text}>Cancelar calendario</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
    backgroundColor: "rgba(0,0,0,0.7)",
  },
  field: { gap: 8, marginTop: 12 },
  label: { fontSize: 12, fontWeight: "600", color: "#bdbdc5" },
  input: {
    borderWidth: 1,
    borderColor: "#45454d",
    borderRadius: 12,
    padding: 15,
    color: "#f1f1f3",
    fontSize: 16,
    backgroundColor: "#17171a",
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  button: {
    borderWidth: 1,
    borderColor: "#45454d",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  text: { fontSize: 13, color: "#eeeef2" },
  calendar: {
    width: "100%",
    maxWidth: 440,
    borderWidth: 1,
    borderColor: "#303035",
    borderRadius: 14,
    padding: 8,
    backgroundColor: "#17171a",
    overflow: "hidden",
  },
});
