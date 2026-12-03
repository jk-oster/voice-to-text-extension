import { resolve } from "path";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { defineConfig } from "vite";
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { viteStaticCopy } from "vite-plugin-static-copy";
import webExtension, { readJsonFile } from "vite-plugin-web-extension";

const _dirname = typeof __dirname !== 'undefined'
    ? __dirname
    : dirname(fileURLToPath(import.meta.url));

const target = process.env.TARGET || "chrome";

// In WSL2 the plugin's web-ext launcher needs an explicit Chromium binary.
const chromiumBinary =
  process.env.CHROMIUM_BINARY ||
  (existsSync("/usr/bin/chromium-browser") ? "/usr/bin/chromium-browser" : undefined);


function generateManifest() {
  const manifest = readJsonFile("src/manifest.json");
  const pkg = readJsonFile("package.json");
  return {
    name: pkg.name,
    description: pkg.description,
    version: pkg.version,
    ...manifest,
  };
}

// ONNX Runtime resolves its WASM backend through new URL(...), which makes Vite
// emit a second copy under assets/. Local Whisper loads from wasm/ instead.
function removeDuplicateOrtWasm() {
  return {
    name: "remove-duplicate-ort-wasm",
    apply: "build",
    closeBundle() {
      const outDir = resolve(_dirname, "dist", target);
      for (const dir of [outDir, resolve(outDir, "assets")]) {
        if (!existsSync(dir)) continue;
        for (const file of readdirSync(dir)) {
          if (/^ort-wasm-.*\.wasm$/.test(file)) {
            rmSync(resolve(dir, file));
          }
        }
      }
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
    resolve: {
        alias: {
            "@": resolve(_dirname, "src")
        }
    },
    define: {
        'process.env': process.env,
        __BROWSER__: JSON.stringify(target), // usage in script: if (__BROWSER__ === "firefox") {...}
    },
    build: {
        outDir: `./dist/${target}`,
        emptyOutDir: true,
    },
    plugins: [
        webExtension({
            browser: target,
            manifest: generateManifest,
            watchFilePaths: ["package.json", "manifest.json"],
            additionalInputs: ["src/recorder/recorder.html"],
            webExtConfig: chromiumBinary ? { chromiumBinary } : undefined,
        }),
        viteStaticCopy({
            targets: [
                {
                    src: "node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.{mjs,wasm,jsep.mjs,jsep.wasm}",
                    dest: "wasm",
                    rename: { stripBase: true },
                },
            ],
        }),
        removeDuplicateOrtWasm(),
    ]
});