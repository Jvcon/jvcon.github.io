// @ts-check
import { defineConfig } from "astro/config";

import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";

import mermaid from "astro-mermaid";
import { createAstroMarkdownConfig } from "./src/lib/markdown/config.mjs";

// https://astro.build/config
export default defineConfig({
  devToolbar: { enabled: false },

  integrations: [
    mermaid({
      theme: "neutral",
      autoTheme: true,
    }),
    react(),
    sitemap(),
    
  ],

  markdown: createAstroMarkdownConfig(),

  vite: {
    plugins: [tailwindcss()],
  },

  prefetch: {
    prefetchAll: true,
    defaultStrategy: "hover",
  },

  site: "https://blog.ques.fun"
});
