import { cp, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import { gzipSync, brotliCompressSync, constants as zlibConstants } from "node:zlib";
import { extendSupportKnowledge } from "./support-knowledge.mjs";

const mime = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8", ".png": "image/png",
  ".webp": "image/webp", ".woff": "font/woff", ".ttf": "font/ttf", ".pdf": "application/pdf",
  ".woff2": "font/woff2", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
};
const assets = {};
const precompressedAssets = new Set([
  "/catalog-locations.json", "/catalog-snapshot.json",
  "/housing-research.json", "/housing-roadview-matches.js", "/workplaces.json",
  "/transit-data.json", "/i18n.js", "/commute-foot-network.json", "/seocheon-boundary.json", "/vendor/maplibre-gl-5.19.0.css",
  "/assets/mark.png", "/forms/lease-ko.pdf", "/forms/integrated-application.pdf",
  "/forms/change-address-vi.pdf", "/forms/accommodation.pdf",
]);
async function collect(directory) {
  for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name, "en"))) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await collect(path);
    else {
      const type = mime[extname(entry.name)] ?? "text/plain; charset=utf-8";
      const key = "/" + relative("site", path).replaceAll("\\", "/");
      const contents = await readFile(path);
      const extension = extname(entry.name);
      // Keep large browser assets and selected files in their transport format.
      const compressBrowserAsset = [".js", ".css", ".html"].includes(extension) && contents.length >= 1_800;
      if (compressBrowserAsset || precompressedAssets.has(key)) {
        const input = extension === ".json" ? Buffer.from(JSON.stringify(JSON.parse(contents.toString("utf8")))) : contents;
        // The Worker also reads the workplace snapshot when validating a new application.
        const useGzip = key === "/workplaces.json";
        const compressed = useGzip ? gzipSync(input, { level: 9 })
          : brotliCompressSync(input, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11 } });
        assets[key] = [type, compressed.toString("base64"), useGzip ? "gzip" : "br"];
        continue;
      }
      const textual = [".html", ".js", ".css", ".json", ".txt", ".md", ".svg"].includes(extname(entry.name));
      // Keep the source catalogs readable while emitting compact, equivalent JSON.
      const text = extname(entry.name) === ".json" ? JSON.stringify(JSON.parse(contents.toString("utf8"))) : contents.toString("utf8");
      assets[key] = textual ? [type, text, "text"] : [type, contents.toString("base64")];
    }
  }
}

await collect("site");
const baseKnowledge = JSON.parse(await readFile("worker/knowledge.json", "utf8"));
const variables = [
  `const SITE_FILES = ${JSON.stringify(assets)};`,
  `const SUPPORT_SERVICES = JSON.parse(SITE_FILES["/support-data.json"][1]).services;`,
  // Reuse the support JSON already embedded as a static asset rather than
  // shipping its translated source summaries twice in the Worker bundle.
  `const KNOWLEDGE = (${extendSupportKnowledge.toString()})(${JSON.stringify(baseKnowledge)}, JSON.parse(SITE_FILES["/support-data.json"][1]));`,
  `const APARTMENTS = ${JSON.stringify(JSON.parse(await readFile("worker/apartments.json", "utf8")))};`,
  `const GREEN_SNAPSHOT = ${JSON.stringify(JSON.parse(await readFile("worker/green.json", "utf8")))};`,
];
const script = [variables.join("\n"), await readFile("site/data.js", "utf8"),
  await readFile("site/housing-terms.js", "utf8"),
  await readFile("worker/audit.js", "utf8"), await readFile("worker/gmail.js", "utf8"),
  await readFile("worker/receipts.js", "utf8"), await readFile("worker/referrals.js", "utf8"),
  await readFile("worker/management.js", "utf8"), await readFile("worker/intake-analysis.js", "utf8"), await readFile("worker/contact-followups.js", "utf8"), await readFile("worker/case-workflow.js", "utf8"),
  await readFile("worker/operations.js", "utf8"),
  await readFile("worker/catalog.js", "utf8"),
  await readFile("worker/chat.js", "utf8"),
  await readFile("worker/google-sites.js", "utf8"),
  await readFile("worker/vercel-bridge.js", "utf8"), await readFile("worker/index.js", "utf8")].join("\n");
const compressedSize = gzipSync(script).length;
if (compressedSize > 3 * 1024 * 1024) throw new Error(`Worker uses ${compressedSize} bytes compressed.`);
await mkdir("dist/server", { recursive: true });
await mkdir("dist/.openai", { recursive: true });
await writeFile("dist/server/index.js", script, "utf8");
await cp(".openai/hosting.json", "dist/.openai/hosting.json");
await cp("drizzle", "dist/.openai/drizzle", { recursive: true });
console.log(`Worker ready · ${Object.keys(assets).length} assets · ${compressedSize} compressed bytes`);
