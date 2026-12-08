import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

/* Tre destinazioni, stesso codice:
   - GitHub Pages: sottocartella /enhypen-evan-voting-guide/, con Evan
   - voting-guide.enhypenitalia.com: radice /, senza Evan  →  npm run build:solo
   - make-assets.enhypenitalia.com: il modulo immagini →  npm run build:assets

   I valori stanno in .env (predefinito), .env.solo e .env.assets.

   Il modulo immagini è un'altra pagina con la sua index.html, quindi in quel
   modo la radice di Vite si sposta in assets-maker/. La cartella public/ e la
   cartella dist/ restano quelle del progetto. */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const assets = mode === "assets";

  return {
    plugins: [react()],
    base: env.VITE_BASE || "/enhypen-evan-voting-guide/",
    ...(assets
      ? {
          root: path.resolve(__dirname, "assets-maker"),
          /* i file .env restano nella radice del progetto, non in assets-maker/ */
          envDir: path.resolve(__dirname),
          publicDir: path.resolve(__dirname, "public"),
          build: { outDir: path.resolve(__dirname, "dist"), emptyOutDir: true },
        }
      : {}),
  };
});
