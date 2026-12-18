import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// fs.allow: il frontend importa la libreria condivisa ../shared e ethers dalla cartella principale.
// pdfjs-dist va escluso dal pre-bundling di Vite, altrimenti il suo worker non si carica.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, fs: { allow: [".."] } },
  optimizeDeps: { exclude: ["pdfjs-dist"] },
});
