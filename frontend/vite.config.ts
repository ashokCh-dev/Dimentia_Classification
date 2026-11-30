import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import istanbul from "vite-plugin-istanbul";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
    // Code coverage for the E2E test suite: only active when VITE_COVERAGE=true
    process.env.VITE_COVERAGE === "true" &&
      istanbul({ include: "src/*", exclude: ["node_modules", "src/components/ui/*"], extension: [".ts", ".tsx"], requireEnv: false }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
