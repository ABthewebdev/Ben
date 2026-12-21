// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import { loadEnv } from "vite";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const parentEnv = loadEnv("", path.resolve(here, ".."), "");
if (process.env.API_ORIGIN === undefined && parentEnv.API_ORIGIN) {
  process.env.API_ORIGIN = parentEnv.API_ORIGIN;
}

export default defineConfig({
  vite: {
    plugins: [tailwindcss()],
  },
});
