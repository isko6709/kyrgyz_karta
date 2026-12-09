/**
 * Идемпотентный скрипт слияния пакета данных (events.additions.json, events.patch.json, layers.patch.json)
 * в src/data/events.json.
 *
 * Использование:
 *   node scripts/merge-data-pack.mjs [--pack-dir <path>]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

function resolvePackDir() {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--pack-dir=')) {
      return resolve(arg.slice('--pack-dir='.length));
    }
    if (arg === '--pack-dir' && args[i + 1]) {
      return resolve(args[i + 1]);
    }
  }

  const localPack = join(ROOT, 'kyrgyz_karta_pack');
  if (existsSync(localPack)) {
    return localPack;
  }

  throw new Error(
    'Не указан каталог пакета данных (--pack-dir <path>) и не найден ./kyrgyz_karta_pack'
  );
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

function main() {
  const packDir = resolvePackDir();
  const eventsPath = join(ROOT, 'src/data/events.json');
  const data = readJson(eventsPath);

  const layersPatchPath = join(packDir, 'layers.patch.json');
  const eventsPatchPath = join(packDir, 'events.patch.json');
  const additionsPath = join(packDir, 'events.additions.json');

  let patchedLayersCount = 0;
  let patchedEventsCount = 0;
  let addedEventsCount = 0;
  let updatedAdditionsCount = 0;

  // 1. Патч слоёв (layers.patch.json)
  const layersPatch = readJson(layersPatchPath);
  const layerPatches = Array.isArray(layersPatch.patches) ? layersPatch.patches : [];
  for (const patch of layerPatches) {
    const idx = data.layers.findIndex((l) => l.id === patch.id);
    if (idx === -1) {
      throw new Error(`Слой "${patch.id}" из layers.patch.json не найден в events.json`);
    }
    const { id: _ignoreId, ...fields } = patch;
    data.layers[idx] = { ...data.layers[idx], ...fields };
    patchedLayersCount++;
  }

  // 2. Патч существующих событий (events.patch.json)
  const eventsPatch = readJson(eventsPatchPath);
  const eventPatches = Array.isArray(eventsPatch.patches) ? eventsPatch.patches : [];
  for (const patch of eventPatches) {
    const idx = data.events.findIndex((e) => e.id === patch.id);
    if (idx === -1) {
      throw new Error(`Событие id=${patch.id} из events.patch.json не найдено в events.json`);
    }
    const { id: _ignoreId, ...fields } = patch;
    data.events[idx] = { ...data.events[idx], ...fields };
    patchedEventsCount++;
  }

  // 3. Новые события (events.additions.json)
  const additions = readJson(additionsPath);
  const newEvents = Array.isArray(additions.events) ? additions.events : additions;
  for (const ev of newEvents) {
    const idx = data.events.findIndex((e) => e.id === ev.id);
    if (idx === -1) {
      data.events.push(ev);
      addedEventsCount++;
    } else {
      data.events[idx] = { ...data.events[idx], ...ev };
      updatedAdditionsCount++;
    }
  }

  data.events.sort((a, b) => a.id - b.id);

  // Контроль целостности события 90 (planned: true)
  const ev90 = data.events.find((e) => e.id === 90);
  if (!ev90 || ev90.planned !== true) {
    throw new Error('Нарушение инварианта: событие id=90 должно сохранять planned: true');
  }

  if (data.meta && typeof data.meta === 'object') {
    data.meta.compiledOn = new Date().toISOString().slice(0, 10);
  }

  writeFileSync(eventsPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');

  console.log('Слияние пакета данных завершено:');
  console.log(`  • Патчей слоёв применено:     ${patchedLayersCount}`);
  console.log(`  • Патчей событий применено:   ${patchedEventsCount}`);
  console.log(`  • Добавлено новых событий:    ${addedEventsCount}`);
  console.log(`  • Обновлено добавлений (idempotent): ${updatedAdditionsCount}`);
  console.log(`  • Всего событий в базе:       ${data.events.length}`);
  console.log(`  • id=90 planned:              ${ev90.planned}`);
}

main();
