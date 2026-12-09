import { Stack } from "expo-router";
import { POSProvider } from "../src/context/POSContext";

export default function RootLayout() {
  return (
    <POSProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </POSProvider>
  );
}
