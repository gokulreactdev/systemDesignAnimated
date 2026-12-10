// React Native: remote config with a kill switch and a minimum version.
import AsyncStorage from "@react-native-async-storage/async-storage";
import DeviceInfo from "react-native-device-info";

// Safe default baked into the app: new feature off
const FALLBACK = { minSupportedVersion: "0", newCheckoutEnabled: false };

// Compare part by part as numbers, so "4.10" is newer than "4.9"
function isOlder(a, b) {
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0, y = pb[i] ?? 0;
    if (x !== y) return x < y;
  }
  return false;
}

async function loadConfig() {
  try {
    const res = await fetch(CONFIG_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const fresh = await res.json();
    await AsyncStorage.setItem("config", JSON.stringify(fresh));   // keep it for offline launches
    return fresh;
  } catch {
    const saved = await AsyncStorage.getItem("config");
    return saved ? JSON.parse(saved) : FALLBACK;
  }
}

function apply(config, navigation) {
  if (isOlder(DeviceInfo.getVersion(), config.minSupportedVersion)) {
    // blocking screen with a store link
    navigation.reset({ index: 0, routes: [{ name: "UpdateRequired" }] });
    return;
  }
  Features.newCheckout = config.newCheckoutEnabled;   // the kill switch
}
