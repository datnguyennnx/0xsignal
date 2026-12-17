import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { visualizer } from "rollup-plugin-visualizer";
import { defineConfig, loadEnv, type Plugin } from "vite";
import {
  buildContentSecurityPolicy,
  collectInlineScriptHashes,
} from "./src/lib/content-security-policy.ts";
import { PRELOAD_PREFIXES } from "./src/lib/route-manifest.ts";

const APP_ROOT = import.meta.dirname;
const SRC_DIR = path.join(APP_ROOT, "src");
const PAGE_MODULE = /(?:^|\/)src\/pages\/([^/]+)\.tsx$/;

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function apiOriginOf(rawApiUrl: string | undefined): string | null {
  const trimmed = rawApiUrl?.trim();
  if (trimmed === undefined || !/^https?:\/\//i.test(trimmed)) return null;
  return new URL(trimmed).origin;
}

function injectCsp(html: string, policy: string): string {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${escapeHtml(policy)}">`;
  const replaced = html.replace(/<head(\s[^>]*)?>/i, (match) => `${match}\n    ${meta}`);
  if (replaced !== html) return replaced;
  return `${meta}\n${html}`;
}

function injectPreconnect(html: string, origin: string): string {
  const tag = `<link rel="preconnect" href="${escapeHtml(origin)}" crossorigin>`;
  const replaced = html.replace(/<\/head>/i, `    ${tag}\n  </head>`);
  if (replaced !== html) return replaced;
  return `${tag}\n${html}`;
}

interface ChunkOutput {
  type: "chunk";
  fileName: string;
  moduleIds: readonly string[];
}

function isChunkOutput(value: unknown): value is ChunkOutput {
  if (typeof value !== "object" || value === null) return false;
  return (
    "type" in value &&
    value.type === "chunk" &&
    "fileName" in value &&
    typeof value.fileName === "string" &&
    "moduleIds" in value &&
    Array.isArray(value.moduleIds) &&
    value.moduleIds.every((moduleId: unknown) => typeof moduleId === "string")
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function collectPageChunks(bundle: unknown): Map<string, string> {
  const pageChunks = new Map<string, string>();
  if (!isRecord(bundle)) return pageChunks;
  for (const output of Object.values(bundle)) {
    if (!isChunkOutput(output) || !/\.m?js$/.test(output.fileName)) continue;
    for (const moduleId of output.moduleIds) {
      const match = PAGE_MODULE.exec(moduleId.replaceAll("\\", "/"));
      if (match === null) continue;
      const stem = match[1];
      if (stem !== undefined && !pageChunks.has(stem)) pageChunks.set(stem, output.fileName);
    }
  }
  return pageChunks;
}

function routePreloadScript(pageChunks: Map<string, string>): string | null {
  const entries = PRELOAD_PREFIXES.map(
    ({ prefix, page }) => [prefix, pageChunks.get(page)] as const,
  ).filter((entry): entry is readonly [string, string] => entry[1] !== undefined);
  if (entries.length === 0) return null;
  const table = `{${entries.map(([prefix, file]) => `"${prefix}":"${file}"`).join(",")}}`;
  return `(function(){var m=${table},p=location.pathname,b="",k;for(k in m){if(p.indexOf(k)===0&&k.length>b.length)b=k}if(!b)return;var l=document.createElement("link");l.rel="modulepreload";l.crossOrigin="";l.href="/"+m[b];document.head.appendChild(l)})()`;
}

function injectRoutePreload(html: string, script: string): string {
  const moduleTag = /<script\b[^>]*\btype=["']module["']/i;
  const match = moduleTag.exec(html);
  if (match === null) return html;
  return `${html.slice(0, match.index)}<script>${script}</script>${html.slice(match.index)}`;
}

function appHtmlPlugin(apiUrl: string | undefined): Plugin {
  return {
    name: "0xsignal-html",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        let output = html;
        const origin = apiOriginOf(apiUrl);
        if (origin !== null) output = injectPreconnect(output, origin);
        const preload = routePreloadScript(collectPageChunks(ctx.bundle));
        if (preload !== null) output = injectRoutePreload(output, preload);
        const hashes = collectInlineScriptHashes(output);
        return injectCsp(output, buildContentSecurityPolicy(apiUrl, hashes));
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, APP_ROOT, "");
  const apiUrl = process.env.VITE_API_URL ?? env.VITE_API_URL;
  const proxy = {
    "/api": { target: "http://localhost:9006", changeOrigin: true, ws: true },
  };

  return {
    root: APP_ROOT,
    plugins: [
      tailwindcss(),
      react(),
      appHtmlPlugin(apiUrl),
      ...(process.env.ANALYZE === "true"
        ? [visualizer({ filename: path.join(APP_ROOT, "dist", "stats.html"), open: false })]
        : []),
    ],
    resolve: {
      alias: [
        { find: /^@\//, replacement: `${SRC_DIR}/` },
        {
          find: /^node:worker_threads$/,
          replacement: path.join(SRC_DIR, "lib/node-worker-threads-shim.ts"),
        },
      ],
    },
    server: { proxy },
    preview: { proxy },
  };
});
