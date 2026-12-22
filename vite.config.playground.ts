import solidPlugin from "@solidjs/vite-plugin";
import path from "path";
import { defineConfig } from "vite";

/**
 * The playground as GitHub Pages serves it, under /solid-flow/. A config of its own: a plain
 * `vite build` is what the benchmarks measure, and it can take Solid's development build.
 */
export default defineConfig({
  base: "/solid-flow/",
  plugins: [solidPlugin()],
  build: {
    target: "esnext",
    outDir: "playground/dist",
  },
  resolve: {
    conditions: ["browser"],
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
});
