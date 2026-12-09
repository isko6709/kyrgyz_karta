/**
 * Разбивает all-layers.fixed.geojson на отдельные файлы public/data/layers/<id>.geojson
 * с сохранением метаданных точности (precision, type, approximate, schematic, certainty, source, geometryBasis, knownIssues).
 *
 * Использование:
 *   node scripts/split-fixed-layers.mjs [--pack-dir <path>]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

function resolveInputPath() {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--input=')) {
      return resolve(arg.slice('--input='.length));
    }
    if (arg === '--input' && args[i + 1]) {
      return resolve(args[i + 1]);
    }
    if (arg.startsWith('--pack-dir=')) {
      return resolve(arg.slice('--pack-dir='.length), 'all-layers.fixed.geojson');
    }
    if (arg === '--pack-dir' && args[i + 1]) {
      return resolve(args[i + 1], 'all-layers.fixed.geojson');
    }
  }

  const localPack = join(ROOT, 'kyrgyz_karta_pack', 'all-layers.fixed.geojson');
  if (existsSync(localPack)) {
    return localPack;
  }

  throw new Error(
    'Не указан файл all-layers.fixed.geojson (--pack-dir <path> или --input <file>)'
  );
}

function main() {
  const inputPath = resolveInputPath();
  const eventsPath = join(ROOT, 'src/data/events.json');
  const outDir = join(ROOT, 'public/data/layers');

  const eventsData = JSON.parse(readFileSync(eventsPath, 'utf8'));
  const validLayerIds = new Set(eventsData.layers.map((l) => l.id));

  const fc = JSON.parse(readFileSync(inputPath, 'utf8'));
  if (!fc || fc.type !== 'FeatureCollection' || !Array.isArray(fc.features)) {
    throw new Error(`Файл ${inputPath} должен быть GeoJSON FeatureCollection`);
  }

  mkdirSync(outDir, { recursive: true });

  const writtenIds = new Set();
  for (const feature of fc.features) {
    const id = feature?.properties?.id;
    if (!id || typeof id !== 'string') {
      throw new Error('Встречена фича без properties.id');
    }
    if (!validLayerIds.has(id)) {
      throw new Error(`Слой "${id}" из fixed-файла отсутствует в src/data/events.json`);
    }
    if (writtenIds.has(id)) {
      throw new Error(`Дублирующийся id "${id}" в fixed-файле`);
    }

    const singleFc = {
      type: 'FeatureCollection',
      features: [feature],
    };

    writeFileSync(join(outDir, `${id}.geojson`), `${JSON.stringify(singleFc)}\n`, 'utf8');
    writtenIds.add(id);
  }

  for (const expectedId of validLayerIds) {
    if (!writtenIds.has(expectedId)) {
      throw new Error(`Для слоя "${expectedId}" из events.json нет фичи в ${inputPath}`);
    }
  }

  console.log(`Разбито и записано ${writtenIds.size} GeoJSON-слоёв в public/data/layers/`);
}

main();
