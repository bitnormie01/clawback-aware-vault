import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // relative asset paths, so the built folder can be served from any path
  base: "./",
  server: { port: 5173 },
  // the Stellar SDK alone is larger than the default warning
  build: { chunkSizeWarningLimit: 1000 },
});
