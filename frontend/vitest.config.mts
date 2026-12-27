import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)).replace(/\/$/, "") } },
  // Le réglage automatique essaie des milliers de boucles : 5 s ne suffisent pas sur une machine chargée.
  test: { testTimeout: 20000 },
});
