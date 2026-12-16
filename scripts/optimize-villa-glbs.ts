import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { buildAllVillaPlacements, VERIFIED_CC0_GLBS } from '../src/components/villa/villaFurnishingsCatalog.ts';

type CompressionMode = 'gzip' | 'none';
type AssetRecord = {
  path: string;
  compression: CompressionMode;
  sourceBytes: number;
  optimizedBytes: number;
  storedBytes: number;
  geometryCompression: 'meshopt' | 'none';
  textureCompression: 'ktx2-basis' | 'source';
};
type Manifest = {
  version: 2;
  method: 'meshopt+ktx2-basis';
  assets: Record<string, AssetRecord>;
  summary: {
    assetCount: number;
    optimizedAssetCount: number;
    sourceBytes: number;
    optimizedBytes: number;
    storedBytes: number;
    savedBytes: number;
    savedPercent: number;
  };
};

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
  const candidate = JSON.parse(await readFile(manifestPath, 'utf8')) as Manifest;
  if (candidate.version === 2 && candidate.method === 'meshopt+ktx2-basis') previous = candidate;
} catch {
  previous = null;
}

const assets: Record<string, AssetRecord> = {};
const failures: Array<{ url: string; reason: string }> = [];
let sourceBytes = 0;
let optimizedBytes = 0;
let storedBytes = 0;
let optimizedAssetCount = 0;

function readGlbJson(buffer: Buffer): Record<string, unknown> {
  if (buffer.toString('ascii', 0, 4) !== 'glTF' || buffer.readUInt32LE(4) !== 2) {
    throw new Error('Invalid GLB 2.0 output');
  }
  const jsonLength = buffer.readUInt32LE(12);
  const jsonType = buffer.readUInt32LE(16);
  if (jsonType !== 0x4e4f534a || jsonLength < 2 || 20 + jsonLength > buffer.length) {
    throw new Error('GLB JSON chunk is missing or malformed');
  }
  return JSON.parse(buffer.toString('utf8', 20, 20 + jsonLength).replace(/\\u0000+$/g, '').trim()) as Record<string, unknown>;
}

function runOptimizer(inputPath: string, outputPath: string): { ok: boolean; details: string } {
  const result = spawnSync('gltf-transform', [
    'optimize',
    inputPath,
    outputPath,
    '--compress', 'meshopt',
    '--texture-compress', 'ktx2',
    '--texture-size', '1024',
  ], {
    encoding: 'utf8',
    timeout: 240_000,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) return { ok: false, details: result.error.message };
  if (result.status !== 0) {
    return { ok: false, details: (result.stderr || result.stdout || `exit code ${result.status}`).slice(-4000) };
  }
  return { ok: true, details: result.stdout || 'optimized' };
}

async function downloadAndStore(url: string): Promise<void> {
  const cached = previous?.assets[url];
  if (cached) {
    try {
      const cachedPath = new URL(cached.path.split('/').at(-1)!, outputDir);
      const cachedStat = await stat(cachedPath);
      if (cachedStat.size === cached.storedBytes) {
        assets[url] = cached;
        sourceBytes += cached.sourceBytes;
        optimizedBytes += cached.optimizedBytes;
        storedBytes += cached.storedBytes;
        if (cached.geometryCompression === 'meshopt' || cached.textureCompression === 'ktx2-basis') optimizedAssetCount++;
        return;
      }
    } catch {
      // Re-download missing or incomplete cache entries.
    }
  }

  let lastError = 'download failed';
  for (let attempt = 1; attempt <= 3; attempt++) {
    let temporaryDir: string | null = null;
    try {
      const response = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(60000),
        headers: { 'user-agent': 'Reality-Villa-AssetOptimizer/2.0' },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const original = Buffer.from(await response.arrayBuffer());
      if (original.length < 20 || original.toString('ascii', 0, 4) !== 'glTF') {
        throw new Error('Response is not a valid binary glTF (GLB) file');
      }

      temporaryDir = await mkdtemp(join(tmpdir(), 'reality-villa-glb-'));
      const inputPath = join(temporaryDir, 'source.glb');
      const optimizedPath = join(temporaryDir, 'optimized.glb');
      await writeFile(inputPath, original);

      const optimization = runOptimizer(inputPath, optimizedPath);
      let optimized = original;
      let geometryCompression: AssetRecord['geometryCompression'] = 'none';
      let textureCompression: AssetRecord['textureCompression'] = 'source';
      if (optimization.ok) {
        try {
          const candidate = await readFile(optimizedPath);
          const json = readGlbJson(candidate);
          const extensions = Array.isArray(json.extensionsUsed) ? json.extensionsUsed : [];
          optimized = candidate;
          geometryCompression = extensions.includes('EXT_meshopt_compression') ? 'meshopt' : 'none';
          textureCompression = extensions.includes('KHR_texture_basisu') ? 'ktx2-basis' : 'source';
          if (geometryCompression === 'meshopt' || textureCompression === 'ktx2-basis') optimizedAssetCount++;
        } catch (error) {
          console.warn(`[Villa GLB] Optimizer output rejected for ${url}: ${error instanceof Error ? error.message : String(error)}`);
        }
      } else {
        console.warn(`[Villa GLB] Optimizer fallback for ${url}: ${optimization.details}`);
      }

      const hash = createHash('sha256').update(url).digest('hex').slice(0, 20);
      const compressed = gzipSync(optimized, { level: 9 });
      const useGzip = compressed.length < optimized.length;
      const filename = `${hash}.glb${useGzip ? '.gz' : ''}`;
      const destination = new URL(filename, outputDir);
      await writeFile(destination, useGzip ? compressed : optimized);

      const record: AssetRecord = {
        path: `optimized-glbs/${filename}`,
        compression: useGzip ? 'gzip' : 'none',
        sourceBytes: original.length,
        optimizedBytes: optimized.length,
        storedBytes: useGzip ? compressed.length : optimized.length,
        geometryCompression,
        textureCompression,
      };
      assets[url] = record;
      sourceBytes += record.sourceBytes;
      optimizedBytes += record.optimizedBytes;
      storedBytes += record.storedBytes;
      if (geometryCompression === 'meshopt' || textureCompression === 'ktx2-basis') {
        console.log(`[Villa GLB] Optimized ${url}: meshopt=${geometryCompression === 'meshopt'}, KTX2=${textureCompression === 'ktx2-basis'}`);
      }
      return;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 1200));
    } finally {
      if (temporaryDir) await rm(temporaryDir, { recursive: true, force: true });
    }
  }

  failures.push({ url, reason: lastError });
}

const concurrency = 3;
for (let index = 0; index < sourceUrls.length; index += concurrency) {
  await Promise.all(sourceUrls.slice(index, index + concurrency).map(downloadAndStore));
}

const savedBytes = sourceBytes - storedBytes;
const manifest: Manifest = {
  version: 2,
  method: 'meshopt+ktx2-basis',
  assets,
  summary: {
    assetCount: Object.keys(assets).length,
    optimizedAssetCount,
    sourceBytes,
    optimizedBytes,
    storedBytes,
    savedBytes,
    savedPercent: sourceBytes > 0 ? Number((savedBytes / sourceBytes * 100).toFixed(2)) : 0,
  },
};

await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
await writeFile(reportPath, JSON.stringify({
  ...manifest.summary,
  requestedAssets: sourceUrls.length,
  failedAssets: failures,
  note: 'KTX2/Basis reduces texture residency; Meshopt compresses geometry data. GZIP only reduces transfer size.',
}, null, 2) + '\n');

const keep = new Set(Object.values(assets).map((asset) => asset.path.split('/').at(-1)!));
for (const filename of await readdir(outputDir)) {
  if (filename === 'manifest.json' || filename === 'optimization-report.json') continue;
  if (!keep.has(filename)) await rm(new URL(filename, outputDir), { force: true });
}

console.log(`[Villa GLB] ${manifest.summary.assetCount}/${sourceUrls.length} assets available locally`);
console.log(`[Villa GLB] ${optimizedAssetCount} assets use Meshopt and/or KTX2; ${sourceBytes} source bytes -> ${optimizedBytes} optimized bytes -> ${storedBytes} stored bytes`);
console.log(`[Villa GLB] Transfer reduction: ${savedBytes} bytes (${manifest.summary.savedPercent}%)`);
if (failures.length) {
  for (const failure of failures) console.warn(`[Villa GLB] Asset unavailable locally: ${failure.url} — ${failure.reason}`);
}
