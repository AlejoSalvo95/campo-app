import { useLocalSearchParams } from "expo-router";
import App from "../../App";
export default function Screen() {
  const { demo } = useLocalSearchParams<{ demo?: string }>();
  return <App key={demo === "1" ? "demo" : "real"} />;
}
