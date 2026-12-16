import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { buildAllVillaPlacements, VERIFIED_CC0_GLBS } from '../src/components/villa/villaFurnishingsCatalog.ts';

type LodLevel = 'high' | 'medium' | 'low';
type CompressionMode = 'gzip' | 'none';
type LodVariant = {
  path: string;
  compression: CompressionMode;
  geometryCompression: 'meshopt' | 'none';
  textureCompression: 'ktx2-basis' | 'source';
  sourceBytes: number;
  optimizedBytes: number;
  storedBytes: number;
  triangles: number;
  vertices: number;
};
type AssetRecord = LodVariant & {
  lods: Record<LodLevel, LodVariant>;
};
type Manifest = {
  version: 3;
  method: 'meshopt+ktx2-basis+three-level-lod';
  assets: Record<string, AssetRecord>;
  summary: {
    assetCount: number;
    optimizedAssetCount: number;
    lodVariantCount: number;
    sourceBytes: number;
    optimizedBytes: number;
    storedBytes: number;
    savedBytes: number;
    highDetailStoredBytes: number;
    totalStorageForAllLodsBytes: number;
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
const lodLevels: LodLevel[] = ['high', 'medium', 'low'];

await mkdir(outputDir, { recursive: true });

let previous: Manifest | null = null;
try {
  const candidate = JSON.parse(await readFile(manifestPath, 'utf8')) as Manifest;
  if (candidate.version === 3 && candidate.method === 'meshopt+ktx2-basis+three-level-lod') previous = candidate;
} catch {
  previous = null;
}

const assets: Record<string, AssetRecord> = {};
const failures: Array<{ url: string; reason: string }> = [];
let sourceBytes = 0;
let optimizedBytes = 0;
let storedBytes = 0;
let highStoredBytes = 0;
let optimizedAssetCount = 0;
let lodVariantCount = 0;

function readGlbJson(buffer: Buffer): Record<string, any> {
  if (buffer.toString('ascii', 0, 4) !== 'glTF' || buffer.readUInt32LE(4) !== 2) {
    throw new Error('Invalid GLB 2.0 output');
  }
  const jsonLength = buffer.readUInt32LE(12);
  const jsonType = buffer.readUInt32LE(16);
  if (jsonType !== 0x4e4f534a || jsonLength < 2 || 20 + jsonLength > buffer.length) {
    throw new Error('GLB JSON chunk is missing or malformed');
  }
  return JSON.parse(buffer.toString('utf8', 20, 20 + jsonLength).trim()) as Record<string, any>;
}

function inspectGeometry(buffer: Buffer): { triangles: number; vertices: number } {
  const json = readGlbJson(buffer);
  const accessors = Array.isArray(json.accessors) ? json.accessors : [];
  const meshes = Array.isArray(json.meshes) ? json.meshes : [];
  let triangles = 0;
  let vertices = 0;
  for (const mesh of meshes) {
    for (const primitive of mesh.primitives ?? []) {
      if (primitive.mode !== undefined && primitive.mode !== 4) continue;
      const positionIndex = primitive.attributes?.POSITION;
      const positionCount = Number(accessors[positionIndex]?.count ?? 0);
      vertices += positionCount;
      const indexCount = Number(accessors[primitive.indices]?.count ?? positionCount);
      triangles += Math.floor(indexCount / 3);
    }
  }
  return { triangles, vertices };
}

function runTool(args: string[], label: string): { ok: boolean; details: string } {
  const result = spawnSync('gltf-transform', args, {
    encoding: 'utf8',
    timeout: 360_000,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) return { ok: false, details: result.error.message };
  if (result.status !== 0) {
    return { ok: false, details: (result.stderr || result.stdout || `${label}: exit code ${result.status}`).slice(-4000) };
  }
  return { ok: true, details: result.stdout || label };
}

function runOptimize(inputPath: string, outputPath: string): { ok: boolean; details: string } {
  return runTool([
    'optimize',
    inputPath,
    outputPath,
    '--simplify', 'false',
    '--compress', 'meshopt',
    '--texture-compress', 'ktx2',
    '--texture-size', '1024',
  ], 'optimized');
}

function runSimplify(inputPath: string, outputPath: string, ratio: number, error: number): { ok: boolean; details: string } {
  return runTool([
    'simplify',
    inputPath,
    outputPath,
    '--ratio', String(ratio),
    '--error', String(error),
    '--lock-border', 'true',
  ], `simplified ratio ${ratio}`);
}

async function storeVariant(
  url: string,
  level: LodLevel,
  original: Buffer,
  optimized: Buffer,
  geometry: { triangles: number; vertices: number },
): Promise<LodVariant> {
  const json = readGlbJson(optimized);
  const extensions = Array.isArray(json.extensionsUsed) ? json.extensionsUsed : [];
  const compressed = gzipSync(optimized, { level: 9 });
  const useGzip = compressed.length < optimized.length;
  const hash = createHash('sha256').update(url).digest('hex').slice(0, 20);
  const filename = `${hash}-${level}.glb${useGzip ? '.gz' : ''}`;
  await writeFile(new URL(filename, outputDir), useGzip ? compressed : optimized);
  return {
    path: `optimized-glbs/${filename}`,
    compression: useGzip ? 'gzip' : 'none',
    sourceBytes: original.length,
    optimizedBytes: optimized.length,
    storedBytes: useGzip ? compressed.length : optimized.length,
    geometryCompression: extensions.includes('EXT_meshopt_compression') ? 'meshopt' : 'none',
    textureCompression: extensions.includes('KHR_texture_basisu') ? 'ktx2-basis' : 'source',
    triangles: geometry.triangles,
    vertices: geometry.vertices,
  };
}

async function downloadAndOptimize(url: string): Promise<void> {
  const cached = previous?.assets[url];
  if (cached?.lods?.high && cached.lods.medium && cached.lods.low) {
    try {
      const variants = cached.lods;
      const allCached = await Promise.all(lodLevels.map(async (level) => {
        const path = variants[level].path.split('/').at(-1)!;
        const file = await stat(new URL(path, outputDir));
        return file.size === variants[level].storedBytes;
      }));
      if (allCached.every(Boolean)) {
        assets[url] = cached;
        sourceBytes += cached.lods.high.sourceBytes;
        for (const level of lodLevels) {
          const variant = variants[level];
          optimizedBytes += variant.optimizedBytes;
          storedBytes += variant.storedBytes;
          if (level === 'high') highStoredBytes += variant.storedBytes;
          if (variant.geometryCompression === 'meshopt' || variant.textureCompression === 'ktx2-basis') optimizedAssetCount++;
          lodVariantCount++;
        }
        return;
      }
    } catch {
      // Rebuild incomplete cached LOD sets.
    }
  }

  let temporaryDir: string | null = null;
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(60000),
      headers: { 'user-agent': 'Reality-Villa-AssetOptimizer/3.0' },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const original = Buffer.from(await response.arrayBuffer());
    if (original.length < 20 || original.toString('ascii', 0, 4) !== 'glTF') {
      throw new Error('Response is not a valid binary glTF (GLB) file');
    }

    temporaryDir = await mkdtemp(join(tmpdir(), 'reality-villa-lod-'));
    const inputPath = join(temporaryDir, 'source.glb');
    const highPath = join(temporaryDir, 'high.glb');
    const mediumSourcePath = join(temporaryDir, 'medium-source.glb');
    const lowSourcePath = join(temporaryDir, 'low-source.glb');
    const mediumPath = join(temporaryDir, 'medium.glb');
    const lowPath = join(temporaryDir, 'low.glb');
    await writeFile(inputPath, original);

    const highResult = runOptimize(inputPath, highPath);
    if (!highResult.ok) throw new Error(`High-detail optimization failed: ${highResult.details}`);
    const highBuffer = await readFile(highPath);
    const highGeometry = inspectGeometry(highBuffer);

    const variants: Record<LodLevel, LodVariant> = {
      high: await storeVariant(url, 'high', original, highBuffer, highGeometry),
      medium: {} as LodVariant,
      low: {} as LodVariant,
    };

    const simplifyTargets: Array<{ level: 'medium' | 'low'; ratio: number; error: number; minimumReduction: number; sourcePath: string; outputPath: string }> = [
      { level: 'medium', ratio: 0.45, error: 0.025, minimumReduction: 0.12, sourcePath: mediumSourcePath, outputPath: mediumPath },
      { level: 'low', ratio: 0.16, error: 0.06, minimumReduction: 0.35, sourcePath: lowSourcePath, outputPath: lowPath },
    ];

    for (const target of simplifyTargets) {
      const simplified = runSimplify(inputPath, target.sourcePath, target.ratio, target.error);
      if (!simplified.ok) {
        console.warn(`[Villa LOD] ${target.level} simplification unavailable for ${url}: ${simplified.details}`);
        variants[target.level] = variants.high;
        continue;
      }
      const optimized = runOptimize(target.sourcePath, target.outputPath);
      if (!optimized.ok) {
        console.warn(`[Villa LOD] ${target.level} optimization unavailable for ${url}: ${optimized.details}`);
        variants[target.level] = variants.high;
        continue;
      }
      const candidate = await readFile(target.outputPath);
      const geometry = inspectGeometry(candidate);
      const reduction = highGeometry.triangles > 0
        ? 1 - geometry.triangles / highGeometry.triangles
        : 0;
      if (!geometry.triangles || reduction < target.minimumReduction) {
        console.warn(`[Villa LOD] ${target.level} rejected for ${url}: triangle reduction ${(reduction * 100).toFixed(1)}% below required ${target.minimumReduction * 100}%`);
        variants[target.level] = variants.high;
        continue;
      }
      variants[target.level] = await storeVariant(url, target.level, original, candidate, geometry);
    }

    assets[url] = {
      ...variants.high,
      lods: variants,
    };
    sourceBytes += original.length;
    for (const level of lodLevels) {
      const variant = variants[level];
      optimizedBytes += variant.optimizedBytes;
      storedBytes += variant.storedBytes;
      if (level === 'high') highStoredBytes += variant.storedBytes;
      if (variant.geometryCompression === 'meshopt' || variant.textureCompression === 'ktx2-basis') optimizedAssetCount++;
      lodVariantCount++;
    }
    console.log(`[Villa LOD] ${url}: triangles high/medium/low = ${variants.high.triangles}/${variants.medium.triangles}/${variants.low.triangles}`);
  } catch (error) {
    failures.push({ url, reason: error instanceof Error ? error.message : String(error) });
  } finally {
    if (temporaryDir) await rm(temporaryDir, { recursive: true, force: true });
  }
}

const concurrency = 2;
for (let index = 0; index < sourceUrls.length; index += concurrency) {
  await Promise.all(sourceUrls.slice(index, index + concurrency).map(downloadAndOptimize));
}

const savedBytes = sourceBytes - highStoredBytes;
const manifest: Manifest = {
  version: 3,
  method: 'meshopt+ktx2-basis+three-level-lod',
  assets,
  summary: {
    assetCount: Object.keys(assets).length,
    optimizedAssetCount,
    lodVariantCount,
    sourceBytes,
    optimizedBytes,
    storedBytes,
    savedBytes,
    highDetailStoredBytes: highStoredBytes,
    totalStorageForAllLodsBytes: storedBytes,
    savedPercent: sourceBytes > 0 ? Number((savedBytes / sourceBytes * 100).toFixed(2)) : 0,
  },
};

await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
await writeFile(reportPath, JSON.stringify({
  ...manifest.summary,
  requestedAssets: sourceUrls.length,
  failedAssets: failures,
  lodPolicy: {
    high: 'Full geometry detail; no lossy simplification.',
    medium: '45% target vertex ratio, accepted only when triangle count drops at least 12%.',
    low: '16% target vertex ratio, accepted only when triangle count drops at least 35%.',
    runtime: 'Only one LOD variant per shared asset template is resident for a given instance tier; variants are swapped as distance changes.',
  },
  note: 'KTX2/Basis reduces texture residency; Meshopt compresses geometry data. GZIP only reduces transfer size.',
}, null, 2) + '\n');

const keep = new Set<string>();
for (const asset of Object.values(assets)) {
  for (const level of lodLevels) keep.add(asset.lods[level].path.split('/').at(-1)!);
}
for (const filename of await readdir(outputDir)) {
  if (filename === 'manifest.json' || filename === 'optimization-report.json') continue;
  if (!keep.has(filename)) await rm(new URL(filename, outputDir), { force: true });
}

console.log(`[Villa LOD] ${manifest.summary.assetCount}/${sourceUrls.length} source assets available locally`);
console.log(`[Villa LOD] ${lodVariantCount} LOD records; ${optimizedAssetCount} records use Meshopt and/or KTX2`);
console.log(`[Villa LOD] ${sourceBytes} source bytes -> ${optimizedBytes} optimized bytes -> ${storedBytes} stored bytes`);
console.log(`[Villa LOD] Transfer reduction: ${savedBytes} bytes (${manifest.summary.savedPercent}%)`);
if (failures.length) {
  for (const failure of failures) console.warn(`[Villa LOD] Asset unavailable locally: ${failure.url} — ${failure.reason}`);
}
if (!assets || Object.keys(assets).length === 0) {
  throw new Error('No villa assets could be optimized; refusing to publish an empty asset manifest.');
}
