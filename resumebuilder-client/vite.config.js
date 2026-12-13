import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.js"],
    include: ["src/**/*.test.{js,jsx}"],
  },
  server: {
    port: 5173,
    // Calls to /api go to the Spring Boot backend, so the browser sees one origin (no CORS issues)
    proxy: {
      "/api": "http://localhost:8080",
    },
  },
});
