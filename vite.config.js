// ------------------------------------------------------------------
// Vite runs the app while you work ("npm run dev") and bundles it into
// plain files for the web ("npm run build").
//
// The important part here is the "@backend" shortcut. Every file that
// needs the database imports from "@backend". This file decides what
// that points to:
//
//   normal builds          -> src/backend/firebase   (the real app)
//   --mode hosted builds   -> src/backend/hosted     (the Claude test copy)
//
// See src/backend/README.md for why.
// ------------------------------------------------------------------
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig(({ mode }) => {
  const isHosted = mode === "hosted";
  const backendFolder = isHosted ? "hosted" : "firebase";

  return {
    plugins: [react()],
    resolve: {
      alias: {
        "@backend": fileURLToPath(new URL(`./src/backend/${backendFolder}/index.js`, import.meta.url)),
      },
    },
    server: {
      port: 5173, // The app runs at http://localhost:5173
    },
    build: {
      outDir: isHosted ? "dist-hosted" : "dist",
      // Firebase is a big library, so the bundle is larger than Vite's
      // default warning size. That's normal for Firebase apps.
      chunkSizeWarningLimit: 1200,
      // The hosted copy is squeezed into ONE file, so keep the CSS in one piece.
      cssCodeSplit: !isHosted,
    },
  };
});
