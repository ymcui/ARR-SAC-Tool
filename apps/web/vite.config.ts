import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const apiHost = process.env.ARR_SAC_API_HOST ?? "127.0.0.1";
const apiPort = process.env.ARR_SAC_API_PORT ?? "8001";

export default defineConfig({
  plugins: [react()],
  build: {
    license: { fileName: "third-party-licenses.md" },
    manifest: "manifest.json"
  },
  server: {
    host: process.env.ARR_SAC_WEB_HOST ?? "127.0.0.1",
    port: Number(process.env.ARR_SAC_WEB_PORT ?? 8000),
    strictPort: true,
    cors: false,
    proxy: {
      "/api": {
        target: `http://${apiHost}:${apiPort}`,
        changeOrigin: false,
        // Long OpenReview loads can outlive the initial browser request.
        proxyTimeout: 5 * 60 * 1000
      }
    }
  },
  test: {
    environment: "jsdom",
    environmentOptions: {
      jsdom: {
        url: "http://127.0.0.1:8000/"
      }
    },
    globals: true,
    setupFiles: "./vitest.setup.ts"
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url))
    }
  }
});
