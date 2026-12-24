import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

/** The published page is a single file, so fold the script and styles into index.html. */
function oneFile(): Plugin {
  return {
    name: "topos-one-file",
    enforce: "post",
    generateBundle(_options, bundle) {
      const html = bundle["index.html"];
      if (html?.type !== "asset") return;
      let page = String(html.source);
      for (const [name, file] of Object.entries(bundle)) {
        if (file.type === "chunk") {
          const code = file.code.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");
          page = page.replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/, "");
          page = page.replace("</body>", () => `<script type="module">${code}</script>\n  </body>`);
          delete bundle[name];
        } else if (name.endsWith(".css")) {
          page = page.replace(/<link[^>]*rel="stylesheet"[^>]*href="\.\/[^"]*"[^>]*>/, () => `<style>${String(file.source)}</style>`);
          delete bundle[name];
        }
      }
      html.source = page;
    },
  };
}

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  base: "./",
  plugins: [react(), oneFile()],
  build: { outDir: "../dist/studio", emptyOutDir: true, modulePreload: false },
  server: { host: "127.0.0.1", port: 1430 },
});
