import { useRef, useState } from "react";
import { Alert } from "react-native";

// Capture the values supplied when opening a form, including any suggested defaults.
export function useDiscardChanges(values: readonly unknown[]) {
  const [initial, setInitial] = useState("");
  const alertOpen = useRef(false);

  function start(values: readonly unknown[]) {
    setInitial(JSON.stringify(values));
    alertOpen.current = false;
  }

  function close(saving: boolean, onClose: () => void) {
    if (saving || alertOpen.current) return;
    if (JSON.stringify(values) === initial) {
      onClose();
      return;
    }
    alertOpen.current = true;
    Alert.alert(
      "Cambios sin guardar",
      "¿Querés seguir editando o descartar los cambios de este formulario?",
      [
        {
          text: "Seguir editando",
          style: "cancel",
          onPress: () => {
            alertOpen.current = false;
          },
        },
        {
          text: "Descartar cambios",
          style: "destructive",
          onPress: () => {
            alertOpen.current = false;
            onClose();
          },
        },
      ],
      {
        cancelable: true,
        userInterfaceStyle: "dark",
        onDismiss: () => {
          alertOpen.current = false;
        },
      },
    );
  }

  return { start, close };
}
