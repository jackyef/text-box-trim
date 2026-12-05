import { defineConfig } from "vite";

export default defineConfig({
  base: "/text-box-trim/",
  server: { host: "0.0.0.0", port: 4317, strictPort: true },
  preview: { host: "0.0.0.0", port: 4317, strictPort: true },
});
