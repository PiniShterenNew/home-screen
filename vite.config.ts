import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  build: { target: "es2022", rollupOptions: { input: { phone: "index.html", tv: "tv/index.html" } } },
});
