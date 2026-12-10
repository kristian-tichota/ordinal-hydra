import path from "node:path";
import { defineConfig } from "vite";
import scenes from "./scenes/server.ts";

const HIDDEN = /(^|[\\/])\.(?!scenes([\\/]|$))[^\\/]+/;

export default defineConfig({
  base: "./",
  plugins: [scenes()],
  server: { watch: { ignored: (file: string) => HIDDEN.test(path.relative(process.cwd(), file)) } },
  build: { target: "es2022", chunkSizeWarningLimit: 1200 },
  test: { include: ["tests/**/*.test.ts"], environment: "node", testTimeout: 60000, maxWorkers: "75%" },
});
