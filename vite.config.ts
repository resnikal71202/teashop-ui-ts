import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [svelte()],
  // Relative asset URLs: the build works from any path (GitHub Pages, a file server).
  base: "./",
  build: {
    rolldownOptions: {
      // @apache-fory/core registers helpers for its generated serializers under
      // their function names (CodegenRegistry.registerExternal). Minified names
      // collide: "f has been registered".
      output: { keepNames: true },
    },
  },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
