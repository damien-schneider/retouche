import { fileURLToPath } from "node:url";

import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig } from "vite";

function page(name: string): string {
  return fileURLToPath(new URL(`${name}.html`, import.meta.url));
}

export default defineConfig({
  build: {
    rolldownOptions: {
      input: [page("bar"), page("captions"), page("transcript")],
    },
    // The oldest WebKit it runs in: macOS 26 came with it.
    target: "safari26",
  },
  clearScreen: false,
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
  ],
  server: {
    port: 1430,
    strictPort: true,
    watch: { ignored: ["**/crates/**", "**/target/**"] },
  },
});
