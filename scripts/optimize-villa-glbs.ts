import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { buildAllVillaPlacements, VERIFIED_CC0_GLBS } from '../src/components/villa/villaFurnishingsCatalog.ts';

type CompressionMode = 'gzip' | 'none';
type AssetRecord = { path: string; compression: CompressionMode; sourceBytes: number; storedBytes: number };
type Manifest = { version: 1; method: 'gzip-lossless'; assets: Record<string, AssetRecord>; summary: { assetCount: number; sourceBytes: number; storedBytes: number; savedBytes: number; savedPercent: number } };

const outputDir = new URL('../public/optimized-glbs/', import.meta.url);
const manifestPath = new URL('../public/optimized-glbs/manifest.json', import.meta.url);
const reportPath = new URL('../public/optimized-glbs/optimization-report.json', import.meta.url);

const placements = buildAllVillaPlacements();
const doorUrls = [
  VERIFIED_CC0_GLBS.woodenSingleDoor,
  VERIFIED_CC0_GLBS.woodenDoubleDoor,
  VERIFIED_CC0_GLBS.slidingGlassDoor,
];
const sourceUrls = [...new Set([...placements.map((item) => item.url), ...doorUrls])];

await mkdir(outputDir, { recursive: true });

let previous: Manifest | null = null;
try {
  previous = JSON.parse(await readFile(manifestPath, 'utf8')) as Manifest;
} catch {
  previous = null;
}

const assets: Record<string, AssetRecord> = {};
const failures: Array<{ url: string; reason: string }> = [];
let sourceBytes = 0;
let storedBytes = 0;

async function downloadAndStore(url: string): Promise<void> {
  const cached = previous?.assets[url];
  if (cached) {
    try {
      const cachedPath = new URL(cached.path.split('/').at(-1)!, outputDir);
      const cachedStat = await stat(cachedPath);
      if (cachedStat.size === cached.storedBytes) {
        assets[url] = cached;
        sourceBytes += cached.sourceBytes;
        storedBytes += cached.storedBytes;
        return;
      }
    } catch {
      // Re-download missing or incomplete cache entries.
    }
  }

  let lastError = 'download failed';
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(60000),
        headers: { 'user-agent': 'Reality-Villa-AssetOptimizer/1.0' },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const original = Buffer.from(await response.arrayBuffer());
      if (original.length < 20 || original.toString('ascii', 0, 4) !== 'glTF') {
        throw new Error('Response is not a valid binary glTF (GLB) file');
      }

      const hash = createHash('sha256').update(url).digest('hex').slice(0, 20);
      const compressed = gzipSync(original, { level: 9, mtime: 0 });
      const useGzip = compressed.length < original.length;
      const filename = `${hash}.glb${useGzip ? '.gz' : ''}`;
      const relativePath = `optimized-glbs/${filename}`;
      const destination = new URL(filename, outputDir);
      await writeFile(destination, useGzip ? compressed : original);

      const record: AssetRecord = {
        path: relativePath,
        compression: useGzip ? 'gzip' : 'none',
        sourceBytes: original.length,
        storedBytes: useGzip ? compressed.length : original.length,
      };
      assets[url] = record;
      sourceBytes += record.sourceBytes;
      storedBytes += record.storedBytes;
      return;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 1200));
    }
  }

  failures.push({ url, reason: lastError });
}

const concurrency = 5;
for (let index = 0; index < sourceUrls.length; index += concurrency) {
  await Promise.all(sourceUrls.slice(index, index + concurrency).map(downloadAndStore));
}

const savedBytes = sourceBytes - storedBytes;
const manifest: Manifest = {
  version: 1,
  method: 'gzip-lossless',
  assets,
  summary: {
    assetCount: Object.keys(assets).length,
    sourceBytes,
    storedBytes,
    savedBytes,
    savedPercent: sourceBytes > 0 ? Number((savedBytes / sourceBytes * 100).toFixed(2)) : 0,
  },
};

await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
await writeFile(reportPath, JSON.stringify({ ...manifest.summary, requestedAssets: sourceUrls.length, failedAssets: failures }, null, 2) + '\n');

// Remove stale files from previous cache restores; keep only files referenced by this manifest.
const keep = new Set(Object.values(assets).map((asset) => asset.path.split('/').at(-1)!));
for (const filename of await readdir(outputDir)) {
  if (filename === 'manifest.json' || filename === 'optimization-report.json') continue;
  if (!keep.has(filename)) await rm(new URL(filename, outputDir), { force: true });
}

console.log(`[Villa GLB] ${manifest.summary.assetCount}/${sourceUrls.length} assets available locally`);
console.log(`[Villa GLB] ${sourceBytes} -> ${storedBytes} bytes; saved ${savedBytes} bytes (${manifest.summary.savedPercent}%)`);
if (failures.length) {
  for (const failure of failures) console.warn(`[Villa GLB] Remote fallback retained: ${failure.url} — ${failure.reason}`);
}
