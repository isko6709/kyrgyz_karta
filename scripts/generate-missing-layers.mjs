#!/usr/bin/env node
/**
 * scripts/generate-missing-layers.mjs
 * Генерирует 17 недостающих исторических слоёв государств/территорий,
 * исправляет 2 существующих слоя (turkestan_assr, kyrgyz_tianshan) и
 * актуализирует src/data/events.json и src/data/rulers.json с 3-уровневой
 * иерархией ролей слоёв (focus | regional | imperial).
 */

import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pc from 'polygon-clipping';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const eventsFile = path.join(rootDir, 'src/data/events.json');
const rulersFile = path.join(rootDir, 'src/data/rulers.json');
const admin1File = path.join(rootDir, '.cache/ne_10m_admin_1.json');
const layersDir = path.join(rootDir, 'public/data/layers');
const contextDir = path.join(rootDir, 'public/data/context');

const KGZ_ALL = [
  'KGZ:Batken',
  'KGZ:Bishkek',
  'KGZ:Chuy',
  'KGZ:Jalal-Abad',
  'KGZ:Naryn',
  'KGZ:Osh',
  'KGZ:Talas',
  'KGZ:Ysyk-Köl',
];

function roundPt(pt, decimals = 4) {
  const m = Math.pow(10, decimals);
  return [Math.round(pt[0] * m) / m, Math.round(pt[1] * m) / m];
}

function getSqSegDist(p, p1, p2) {
  let x = p1[0];
  let y = p1[1];
  let dx = p2[0] - x;
  let dy = p2[1] - y;
  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) {
      x = p2[0];
      y = p2[1];
    } else if (t > 0) {
      x += dx * t;
      y += dy * t;
    }
  }
  dx = p[0] - x;
  dy = p[1] - y;
  return dx * dx + dy * dy;
}

function simplifyRing(points, tolerance = 0.04, decimals = 4) {
  if (!Array.isArray(points) || points.length < 4) return null;
  const sqTolerance = tolerance * tolerance;
  const simplified = [points[0]];

  function step(first, last) {
    let maxSq = sqTolerance;
    let index = -1;
    for (let i = first + 1; i < last; i++) {
      const sq = getSqSegDist(points[i], points[first], points[last]);
      if (sq > maxSq) {
        index = i;
        maxSq = sq;
      }
    }
    if (maxSq > sqTolerance) {
      if (index - first > 1) step(first, index);
      simplified.push(points[index]);
      if (last - index > 1) step(index, last);
    }
  }

  step(0, points.length - 1);
  simplified.push(points[points.length - 1]);

  const rounded = simplified.map((p) => roundPt(p, decimals));
  if (rounded.length < 4) return null;
  // Замыкаем кольцо строго
  const first = rounded[0];
  const last = rounded[rounded.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    rounded.push([first[0], first[1]]);
  }
  return rounded.length >= 4 ? rounded : null;
}

function simplifyAndCleanGeometry(geom, tol = 0.04, decimals = 4) {
  if (!geom || !geom.coordinates) return null;
  if (geom.type === 'Polygon') {
    const rings = geom.coordinates
      .map((r) => simplifyRing(r, tol, decimals))
      .filter(Boolean);
    if (rings.length === 0) return null;
    return { type: 'Polygon', coordinates: rings };
  }
  if (geom.type === 'MultiPolygon') {
    const polys = geom.coordinates
      .map((poly) => poly.map((r) => simplifyRing(r, tol, decimals)).filter(Boolean))
      .filter((poly) => poly.length > 0);
    if (polys.length === 0) return null;
    if (polys.length === 1) return { type: 'Polygon', coordinates: polys[0] };
    return { type: 'MultiPolygon', coordinates: polys };
  }
  return null;
}

function getGeometryBBox(geom) {
  let west = 180;
  let south = 90;
  let east = -180;
  let north = -90;
  function walk(coords) {
    if (typeof coords[0] === 'number') {
      const [lng, lat] = coords;
      if (lng < west) west = lng;
      if (lng > east) east = lng;
      if (lat < south) south = lat;
      if (lat > north) north = lat;
    } else {
      for (const c of coords) walk(c);
    }
  }
  if (geom?.coordinates) walk(geom.coordinates);
  return [
    Math.round(west * 100) / 100,
    Math.round(south * 100) / 100,
    Math.round(east * 100) / 100,
    Math.round(north * 100) / 100,
  ];
}

function countVertices(geom) {
  let count = 0;
  function walk(coords) {
    if (typeof coords[0] === 'number') count++;
    else for (const c of coords) walk(c);
  }
  if (geom?.coordinates) walk(geom.coordinates);
  return count;
}

function clipBoxRing([w, s, e, n]) {
  return [
    [
      [w, s],
      [e, s],
      [e, n],
      [w, n],
      [w, s],
    ],
  ];
}

function collectPolysFromAdmin1(admin1Map, specs) {
  const polys = [];
  for (const spec of specs) {
    if (typeof spec === 'string') {
      const feat = admin1Map.get(spec);
      if (!feat?.geometry) {
        console.warn(`⚠️ Не найден регион ${spec}`);
        continue;
      }
      if (feat.geometry.type === 'Polygon') polys.push(feat.geometry.coordinates);
      else if (feat.geometry.type === 'MultiPolygon') polys.push(...feat.geometry.coordinates);
    } else if (spec && typeof spec === 'object' && spec.key && spec.clip) {
      const feat = admin1Map.get(spec.key);
      if (!feat?.geometry) {
        console.warn(`⚠️ Не найден регион ${spec.key}`);
        continue;
      }
      const coords =
        feat.geometry.type === 'Polygon'
          ? [feat.geometry.coordinates]
          : feat.geometry.coordinates;
      const clipped = pc.intersection(coords, [clipBoxRing(spec.clip)]);
      polys.push(...clipped);
    }
  }
  return polys;
}

function unionPolys(polys) {
  const u = pc.union(...polys);
  if (!u || u.length === 0) return null;
  return u.length === 1
    ? { type: 'Polygon', coordinates: u[0] }
    : { type: 'MultiPolygon', coordinates: u };
}

async function extractFromContextSnapshot(snapshotFile, matchNames, clipBbox) {
  const raw = JSON.parse(await fs.readFile(path.join(contextDir, snapshotFile), 'utf8'));
  const wanted = new Set(matchNames.map((n) => n.toLowerCase()));
  const polys = [];
  for (const f of raw.features || []) {
    const name = String(f.properties?.NAME || f.properties?.SUBJECTO || '').toLowerCase();
    if (!wanted.has(name)) continue;
    if (!f.geometry) continue;
    if (f.geometry.type === 'Polygon') polys.push(f.geometry.coordinates);
    else if (f.geometry.type === 'MultiPolygon') polys.push(...f.geometry.coordinates);
  }
  if (polys.length === 0) return [];
  if (!clipBbox) return polys;
  return pc.intersection(polys, [clipBoxRing(clipBbox)]);
}

async function writeLayerFile({
  id,
  title,
  from,
  to,
  precision,
  certainty,
  source,
  geometryBasis,
  knownIssues = [],
  note,
  geom,
  tolStart = 0.04,
}) {
  let tol = tolStart;
  let cleaned = simplifyAndCleanGeometry(geom, tol, 4);
  if (!cleaned) throw new Error(`Пустая геометрия для ${id}`);

  // Если вдруг < 15 вершин (например при сильном упрощении маленького полигона), снижаем tolerance
  while (countVertices(cleaned) < 15 && tol > 0.005) {
    tol = tol / 2;
    cleaned = simplifyAndCleanGeometry(geom, tol, 4);
  }

  const out = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {
          id,
          title,
          from,
          to,
          type: precision === 3 ? 'schematic' : 'approximate-admin',
          source,
          approximate: true,
          schematic: precision === 3,
          precision,
          certainty,
          geometryBasis,
          knownIssues,
          note,
        },
        geometry: cleaned,
      },
    ],
  };

  let text = JSON.stringify(out);
  while (Buffer.byteLength(text) > 120 * 1024 && tol < 0.14) {
    tol += 0.015;
    cleaned = simplifyAndCleanGeometry(geom, tol, 4);
    out.features[0].geometry = cleaned;
    text = JSON.stringify(out);
  }

  await fs.writeFile(path.join(layersDir, `${id}.geojson`), text, 'utf8');
  const bbox = getGeometryBBox(cleaned);
  const verts = countVertices(cleaned);
  const kb = Math.round((Buffer.byteLength(text) / 1024) * 10) / 10;
  console.log(`✅ ${id.padEnd(20)} P${precision} ${kb.toString().padStart(5)} КБ (${verts} вершин) bbox=[${bbox.join(', ')}]`);
  return bbox;
}

async function main() {
  console.log('=== ГЕНЕРАЦИЯ НЕДОСТАЮЩИХ СЛОЁВ И ПАТЧ СУЩЕСТВУЮЩИХ ===\n');
  const admin1Data = JSON.parse(await fs.readFile(admin1File, 'utf8'));
  const admin1Map = new Map();
  for (const f of admin1Data.features) {
    const c = f.properties.adm0_a3 || f.properties.sov_a3;
    const name = f.properties.name || f.properties.name_en;
    if (c && name) admin1Map.set(`${c}:${name}`, f);
  }

  const eventsJson = JSON.parse(await fs.readFile(eventsFile, 'utf8'));
  const rulersJson = JSON.parse(await fs.readFile(rulersFile, 'utf8'));

  // ------------------------------------------------------------------
  // 1. Новые Admin-1 слои (11 штук)
  // ------------------------------------------------------------------
  const newAdminLayers = [
    {
      id: 'bronze_tianshan',
      title: 'Эпоха бронзы Тянь-Шаня',
      shortTitle: 'Эпоха бронзы',
      from: -2000,
      to: -701,
      role: 'focus',
      precision: 3,
      certainty: 'debated',
      note: 'Схематичный ареал культур эпохи бронзы Тянь-Шаня и Семиречья (петроглифы Саймалуу-Таша, андроновская общность)',
      geometryBasis: 'Схематичный ареал археологических памятников на базе Natural Earth Admin-1.',
      knownIssues: ['Границы археологических общностей эпохи бронзы условны и не являются государственными.'],
      admin1: [...KGZ_ALL, 'KAZ:Almaty', 'KAZ:Zhambyl'],
    },
    {
      id: 'dayuan_fergana',
      title: 'Государство Давань (Фергана)',
      shortTitle: 'Давань (Фергана)',
      from: -200,
      to: 100,
      role: 'regional',
      precision: 3,
      certainty: 'medium',
      note: 'Ферганская долина и предгорья: земледельческо-городская культура, известная по китайским хроникам («небесные кони»)',
      geometryBasis: 'Схематичный контур Ферганской долины и прилегающих предгорий по Natural Earth Admin-1.',
      knownIssues: ['Точные внешние пределы владений Давани в источниках не указаны.'],
      admin1: ['UZB:Ferghana', 'UZB:Andijon', 'UZB:Namangan', 'KGZ:Osh', 'KGZ:Jalal-Abad', 'KGZ:Batken', 'TJK:Leninabad'],
    },
    {
      id: 'hephthalite_empire',
      title: 'Держава эфталитов',
      shortTitle: 'Эфталиты',
      from: 441,
      to: 551,
      role: 'regional',
      precision: 3,
      certainty: 'debated',
      note: 'Объединение эфталитов в Средней Азии и западных предгорьях Тянь-Шаня до разгрома Тюркским каганатом и Сасанидами',
      geometryBasis: 'Схематичный среднеазиатский ареал на основе Natural Earth Admin-1.',
      knownIssues: ['Северо-восточная граница эфталитов в Семиречье в источниках фрагментарна.'],
      admin1: [
        'UZB:Surkhandarya', 'UZB:Kashkadarya', 'UZB:Samarkand', 'UZB:Bukhoro',
        'UZB:Ferghana', 'UZB:Andijon', 'UZB:Namangan', 'UZB:Tashkent', 'UZB:Jizzakh', 'UZB:Sirdaryo',
        'TJK:Dushanbe', 'TJK:Khatlon', 'TJK:Leninabad', 'TJK:Tadzhikistan Territories', 'TJK:Gorno-Badakhshan',
        'KGZ:Osh', 'KGZ:Batken', 'KGZ:Jalal-Abad', 'TKM:Mary', 'TKM:Chardzhou',
      ],
    },
    {
      id: 'western_turkic',
      title: 'Западно-Тюркский каганат',
      shortTitle: 'Зап.-Тюрк. каганат',
      from: 603,
      to: 698,
      role: 'focus',
      precision: 3,
      certainty: 'medium',
      note: 'Западно-Тюркский каганат (Он Ок Будун) со ставкой в Суябе в Чуйской долине (Тон-ябгу-каган и преемники)',
      geometryBasis: 'Схематичное ядро в Семиречье, Тянь-Шане и Мавераннахре на базе Natural Earth Admin-1.',
      knownIssues: ['Показано центральноазиатское ядро державы (максимальное влияние простиралось до Северного Кавказа).'],
      admin1: [
        ...KGZ_ALL,
        'KAZ:Almaty', 'KAZ:Almaty City', 'KAZ:Zhambyl', 'KAZ:South Kazakhstan', 'KAZ:East Kazakhstan', 'KAZ:Qaraghandy', 'KAZ:Qyzylorda',
        'UZB:Tashkent', 'UZB:Sirdaryo', 'UZB:Jizzakh', 'UZB:Samarkand', 'UZB:Ferghana', 'UZB:Andijon', 'UZB:Namangan',
        'TJK:Leninabad',
      ],
    },
    {
      id: 'turgesh_khaganate',
      title: 'Тюргешский каганат',
      shortTitle: 'Тюргешский каганат',
      from: 699,
      to: 766,
      role: 'focus',
      precision: 3,
      certainty: 'medium',
      note: 'Государство тюргешей со столицами в Суябе и Навакате (Чуйская долина и Семиречье), эпоха Сулу-кагана и битвы при Таласе',
      geometryBasis: 'Схематичный контур Семиречья и Тянь-Шаня на основе Natural Earth Admin-1.',
      knownIssues: ['Восточные и северные пределы кочевий тюргешей менялись в ходе войн с Тан и арабами.'],
      admin1: [
        ...KGZ_ALL,
        'KAZ:Almaty', 'KAZ:Almaty City', 'KAZ:Zhambyl', 'KAZ:South Kazakhstan',
        'UZB:Tashkent', 'UZB:Ferghana', 'UZB:Andijon', 'UZB:Namangan',
      ],
    },
    {
      id: 'karluk_khaganate',
      title: 'Карлукский каганат',
      shortTitle: 'Карлукский каганат',
      from: 766,
      to: 940,
      role: 'focus',
      precision: 3,
      certainty: 'medium',
      note: 'Карлукское государство в Семиречье и на Тянь-Шане (столица Суяб, затем Баласагун), предшественник Караханидов',
      geometryBasis: 'Схематичный контур Семиречья, Притяньшанья и Ферганы на базе Natural Earth Admin-1.',
      knownIssues: ['Границы карлукских владений на стыке с Саманидами и Уйгурским каганатом были подвижны.'],
      admin1: [
        ...KGZ_ALL,
        'KAZ:Almaty', 'KAZ:Almaty City', 'KAZ:Zhambyl', 'KAZ:East Kazakhstan', 'KAZ:South Kazakhstan',
        'UZB:Tashkent', 'UZB:Ferghana', 'UZB:Andijon', 'UZB:Namangan',
      ],
    },
    {
      id: 'qaidu_state',
      title: 'Государство Хайду',
      shortTitle: 'Государство Хайду',
      from: 1269,
      to: 1301,
      role: 'regional',
      precision: 3,
      certainty: 'medium',
      note: 'Среднеазиатский улус во главе с Хайду после Таласского курултая 1269 г.: Семиречье, Тянь-Шань и Восточный Туркестан',
      geometryBasis: 'Схематичное объединение регионов Тянь-Шаня, Семиречья и западного Синьцзяна (Natural Earth Admin-1).',
      knownIssues: ['Временное объединение внутри улуса Чагатая; границы в Таримском бассейне условны.'],
      admin1: [
        ...KGZ_ALL,
        'KAZ:Almaty', 'KAZ:Almaty City', 'KAZ:Zhambyl', 'KAZ:East Kazakhstan', 'KAZ:South Kazakhstan',
        'UZB:Ferghana', 'UZB:Andijon', 'UZB:Namangan', 'UZB:Tashkent',
        { key: 'CHN:Xinjiang', clip: [73, 38, 90, 49.5] },
      ],
    },
    {
      id: 'khongorai',
      title: 'Хонгорай (енисейские кыргызы)',
      shortTitle: 'Хонгорай (Енисей)',
      from: 1550,
      to: 1703,
      role: 'focus',
      precision: 3,
      certainty: 'medium',
      note: 'Союз кыргызских улусов Верхнего Енисея (Алтысарский, Езерский, Алтырский, Тубинский) вплоть до переселения 1703 г.',
      geometryBasis: 'Ареал Минусинской котловины и Саяно-Алтая по Natural Earth Admin-1 с клиппингом юга Красноярского края.',
      knownIssues: ['Границы отдельных кыргызских княжеств («кыргызских землиц») даны обобщённо.'],
      admin1: [
        'RUS:Khakass', 'RUS:Tuva', 'RUS:Gorno-Altay',
        { key: 'RUS:Krasnoyarsk', clip: [88, 51.5, 96, 56.5] },
      ],
    },
    {
      id: 'bukhara_khanate',
      title: 'Бухарское ханство / эмират',
      shortTitle: 'Бухарское ханство',
      from: 1500,
      to: 1920,
      role: 'regional',
      precision: 2,
      certainty: 'medium',
      note: 'Держава Шейбанидов, Аштарханидов и Мангытский Бухарский эмират — ключевой сосед в Мавераннахре (с 1868 г. протекторат Российской империи)',
      geometryBasis: 'Приблизительный контур на основе современных областей Мавераннахра (Natural Earth Admin-1).',
      knownIssues: ['Территория ханства менялась в ходе войн с Кокандом и Хивой.'],
      admin1: [
        'UZB:Bukhoro', 'UZB:Samarkand', 'UZB:Navoi', 'UZB:Kashkadarya', 'UZB:Surkhandarya', 'UZB:Jizzakh', 'UZB:Sirdaryo',
        'TJK:Dushanbe', 'TJK:Khatlon', 'TJK:Tadzhikistan Territories',
        'TKM:Chardzhou', 'TKM:Mary',
      ],
    },
    {
      id: 'turkestan_autonomy',
      title: 'Туркестанская (Кокандская) автономия',
      shortTitle: 'Туркест. автономия',
      from: 1917,
      to: 1918,
      role: 'focus',
      precision: 3,
      certainty: 'medium',
      note: 'Кратковременное автономное правительство в Коканде (ноябрь 1917 — февраль 1918), претендовавшее на власть в Фергане и Туркестане',
      geometryBasis: 'Схематичный контур Ферганской долины и прилегающих уездов бывшего Туркестанского края (Natural Earth Admin-1).',
      knownIssues: ['Фактический контроль ограничивался отдельными городами и уездами Ферганской долины.'],
      admin1: [
        'UZB:Ferghana', 'UZB:Andijon', 'UZB:Namangan', 'UZB:Tashkent', 'UZB:Sirdaryo', 'UZB:Jizzakh',
        ...KGZ_ALL,
        'KAZ:South Kazakhstan', 'KAZ:Zhambyl', 'KAZ:Almaty', 'KAZ:Almaty City',
        'TJK:Leninabad',
      ],
    },
    {
      id: 'khakassia_ao',
      title: 'Хакасская АО / Республика Хакасия',
      shortTitle: 'Хакасия',
      from: 1930,
      to: 2027,
      role: 'regional',
      precision: 2,
      certainty: 'high',
      note: 'Территория Хакасии на Верхнем Енисее (с 1930 г. АО, ныне Республика Хакасия) — регион наследия енисейских кыргызов',
      geometryBasis: 'Административные границы Республики Хакасия по Natural Earth Admin-1.',
      knownIssues: [],
      admin1: ['RUS:Khakass'],
    },
  ];

  // ------------------------------------------------------------------
  // 2. Новые имперские слои из world_*.geojson (6 штук)
  // ------------------------------------------------------------------
  const newImperialSpecs = [
    {
      id: 'alexander_empire',
      title: 'Держава Александра Македонского',
      shortTitle: 'Держава Александра',
      from: -330,
      to: -323,
      role: 'imperial',
      precision: 3,
      certainty: 'medium',
      note: 'Восточные сатрапии империи Александра Великого: Согдиана и Александрия Эсхата на Сырдарье',
      geometryBasis: 'Фрагмент исторического среза world_-323.geojson (восточный сектор империи), упрощённый.',
      knownIssues: ['Показан восточноиранский и среднеазиатский сектор державы.'],
      buildGeom: async () => {
        const polys = await extractFromContextSnapshot(
          'world_-323.geojson',
          ['Empire of Alexander'],
          [48, 24, 80, 46]
        );
        return unionPolys(polys);
      },
    },
    {
      id: 'han_empire',
      title: 'Империя Хань',
      shortTitle: 'Империя Хань',
      from: -202,
      to: 220,
      role: 'imperial',
      precision: 3,
      certainty: 'medium',
      note: 'Китайская империя Хань и Западный край (Таримский бассейн): посольства Чжан Цяня, походы в Давань и на Талас',
      geometryBasis: 'Западные и центральные провинции из world_-100.geojson (Han Empire), ограничены нашим регионом.',
      knownIssues: ['Влияние в Таримском бассейне и Фергане носило периодический военно-дипломатический характер.'],
      buildGeom: async () => {
        const polys = await extractFromContextSnapshot(
          'world_-100.geojson',
          ['Han Empire'],
          [70, 20, 126, 48]
        );
        return unionPolys(polys);
      },
    },
    {
      id: 'tang_empire',
      title: 'Империя Тан',
      shortTitle: 'Империя Тан',
      from: 618,
      to: 907,
      role: 'imperial',
      precision: 3,
      certainty: 'medium',
      note: 'Империя Тан и протекторат Анси: походы против Западных тюрков (657), битва при Таласе (751), дипломатия с енисейскими кыргызами',
      geometryBasis: 'Контур из исторического среза world_800.geojson (Tang Empire) с включением Таримского сектора.',
      knownIssues: ['Показан контур периода около 800 г.; после мятежа Ань Лушаня контроль в Тариме ослаб.'],
      buildGeom: async () => {
        const polys = await extractFromContextSnapshot(
          'world_800.geojson',
          ['Tang Empire'],
          [70, 20, 126, 48]
        );
        return unionPolys(polys);
      },
    },
    {
      id: 'arab_caliphate',
      title: 'Арабский халифат (Омейяды / Аббасиды)',
      shortTitle: 'Арабский халифат',
      from: 705,
      to: 819,
      role: 'imperial',
      precision: 3,
      certainty: 'medium',
      note: 'Восточные владения Халифата в Хорасане и Мавераннахре: походы Кутейбы (713–715) и войска Аббасидов при Таласе (751)',
      geometryBasis: 'Восточный сектор Халифата из исторического среза world_800.geojson (Abbasid Caliphate).',
      knownIssues: ['Показана восточная часть Халифата (Хорасан и Мавераннахр) в границах среза ~800 г.'],
      buildGeom: async () => {
        const polys = await extractFromContextSnapshot(
          'world_800.geojson',
          ['Abbasid Caliphate'],
          [44, 24, 76, 46]
        );
        return unionPolys(polys);
      },
    },
    {
      id: 'liao_empire',
      title: 'Империя Ляо (Кидани)',
      shortTitle: 'Империя Ляо',
      from: 916,
      to: 1125,
      role: 'imperial',
      precision: 3,
      certainty: 'medium',
      note: 'Держава киданей в Монголии и Маньчжурии; их экспансию в начале X в. связывают с уходом кыргызов с Орхона',
      geometryBasis: 'Контур из исторического среза world_1000.geojson (Liao), клиппированный по евразийскому театру.',
      knownIssues: ['Западные пределы влияния киданей в Монголии оцениваются ориентировочно.'],
      buildGeom: async () => {
        const polys = await extractFromContextSnapshot(
          'world_1000.geojson',
          ['Liao'],
          [88, 36, 128, 54]
        );
        return unionPolys(polys);
      },
    },
    {
      id: 'mongol_empire',
      title: 'Монгольская империя',
      shortTitle: 'Монгольская империя',
      from: 1206,
      to: 1226,
      role: 'imperial',
      precision: 3,
      certainty: 'medium',
      note: 'Единая Монгольская империя Чингисхана: покорение Верхнего Енисея Джучи (1207), Семиречья Джэбэ (1218) и Хорезмшахов (1219–1221)',
      geometryBasis: 'Объединение срезов Монголии (world_1200.geojson), Средней Азии (world_1279.geojson) и Саяно-Алтая.',
      knownIssues: ['Показан быстрый территориальный охват завоеваний Чингисхана к середине 1220-х гг.'],
      buildGeom: async () => {
        const p1 = await extractFromContextSnapshot('world_1200.geojson', ['Mongol Empire'], [54, 34, 122, 58]);
        const p2 = await extractFromContextSnapshot('world_1279.geojson', ['Chagatai Khanate'], [54, 34, 122, 58]);
        const p3 = collectPolysFromAdmin1(admin1Map, ['RUS:Khakass', 'RUS:Tuva', 'RUS:Gorno-Altay', 'KAZ:South Kazakhstan', 'UZB:Bukhoro', 'UZB:Samarkand']);
        return unionPolys([...p1, ...p2, ...p3]);
      },
    },
  ];

  const layerUpserts = [];

  for (const spec of newAdminLayers) {
    const polys = collectPolysFromAdmin1(admin1Map, spec.admin1);
    const geom = unionPolys(polys);
    const bbox = await writeLayerFile({
      id: spec.id,
      title: spec.title,
      from: spec.from,
      to: spec.to,
      precision: spec.precision,
      certainty: spec.certainty,
      source: 'natural-earth-admin1-union',
      geometryBasis: spec.geometryBasis,
      knownIssues: spec.knownIssues,
      note: spec.note,
      geom,
    });
    layerUpserts.push({
      id: spec.id,
      title: spec.title,
      shortTitle: spec.shortTitle,
      from: spec.from,
      to: spec.to,
      bbox,
      note: spec.note,
      role: spec.role,
    });
  }

  for (const spec of newImperialSpecs) {
    const geom = await spec.buildGeom();
    const bbox = await writeLayerFile({
      id: spec.id,
      title: spec.title,
      from: spec.from,
      to: spec.to,
      precision: spec.precision,
      certainty: spec.certainty,
      source: 'historical-basemaps-extract',
      geometryBasis: spec.geometryBasis,
      knownIssues: spec.knownIssues,
      note: spec.note,
      geom,
      tolStart: 0.05,
    });
    layerUpserts.push({
      id: spec.id,
      title: spec.title,
      shortTitle: spec.shortTitle,
      from: spec.from,
      to: spec.to,
      bbox,
      note: spec.note,
      role: spec.role,
    });
  }

  // ------------------------------------------------------------------
  // 3. Патч 2 существующих дефектных слоёв (turkestan_assr, kyrgyz_tianshan)
  // ------------------------------------------------------------------
  console.log('\n--- Патч существующих слоёв ---');
  {
    const polys = collectPolysFromAdmin1(admin1Map, [
      ...KGZ_ALL,
      'KAZ:South Kazakhstan', 'KAZ:Zhambyl', 'KAZ:Qyzylorda',
      'UZB:Tashkent', 'UZB:Ferghana', 'UZB:Andijon', 'UZB:Namangan',
      'UZB:Samarkand', 'UZB:Jizzakh', 'UZB:Sirdaryo',
      'TJK:Leninabad', 'TJK:Gorno-Badakhshan',
      'TKM:Mary', 'TKM:Chardzhou', 'TKM:Ahal', 'TKM:Balkan',
    ]);
    const geom = unionPolys(polys);
    const bbox = await writeLayerFile({
      id: 'turkestan_assr',
      title: 'Туркестанская АССР',
      from: 1918,
      to: 1924,
      precision: 2,
      certainty: 'high',
      source: 'historical-basemaps',
      geometryBasis: 'Собран из современных областей (Natural Earth Admin-1) за вычетом Ташаузской области, входившей в Хорезмскую НСР.',
      knownIssues: [],
      note: 'Туркестанская АССР в составе РСФСР (без Хорезмской и Бухарской народных республик)',
      geom,
    });
    const existing = eventsJson.layers.find((l) => l.id === 'turkestan_assr');
    if (existing) existing.bbox = bbox;
  }

  {
    const polys = collectPolysFromAdmin1(admin1Map, [
      ...KGZ_ALL,
      { key: 'TJK:Gorno-Badakhshan', clip: [72.5, 36.8, 75.5, 39.8] },
      'UZB:Andijon',
    ]);
    const geom = unionPolys(polys);
    const bbox = await writeLayerFile({
      id: 'kyrgyz_tianshan',
      title: 'Кыргызы Тянь-Шаня (этническая территория)',
      from: 1500,
      to: 1855,
      precision: 3,
      certainty: 'debated',
      source: 'natural-earth-admin1-union',
      geometryBasis: 'Схематичный этнический ареал кыргызов на Тянь-Шане, в Фергане и на Восточном Памире (Мургаб ≥ 72.5° в.д.).',
      knownIssues: ['Условная этнокультурная область кочевий кыргызских правого, левого крыльев и ичкилик; государственные границы отсутствовали.'],
      note: 'Кыргызские племена на Тянь-Шане, в Ферганской долине, на Алае и Восточном Памире',
      geom,
    });
    const existing = eventsJson.layers.find((l) => l.id === 'kyrgyz_tianshan');
    if (existing) existing.bbox = bbox;
  }

  // ------------------------------------------------------------------
  // 4. Обновление src/data/events.json (roles, turkic split, upserts, re-links)
  // ------------------------------------------------------------------
  const FOCUS_IDS = new Set([
    'bronze_tianshan', 'saka_wusun', 'yenisei_early', 'turkic_khaganates',
    'western_turkic', 'turgesh_khaganate', 'karluk_khaganate', 'yenisei_khaganate',
    'karakhanid', 'kara_khitai', 'chagatai_ulus', 'moghulistan',
    'kyrgyz_tianshan', 'khongorai', 'turkestan_autonomy', 'turkestan_assr',
    'kirghiz_ao', 'kirghiz_ssr', 'kyrgyzstan',
  ]);
  const IMPERIAL_IDS = new Set([
    'alexander_empire', 'han_empire', 'tang_empire',
    'arab_caliphate', 'liao_empire', 'mongol_empire',
  ]);

  for (const l of eventsJson.layers) {
    if (l.id === 'turkic_khaganates') {
      l.from = 552;
      l.to = 603;
      l.title = 'Тюркский каганат';
      l.shortTitle = 'Тюркский каганат';
      l.note = 'Первый Тюркский каганат (эпоха Бумына и Истеми-кагана) до распада в 603 г.';
    }
    l.role = FOCUS_IDS.has(l.id) ? 'focus' : IMPERIAL_IDS.has(l.id) ? 'imperial' : 'regional';
  }

  for (const u of layerUpserts) {
    const idx = eventsJson.layers.findIndex((l) => l.id === u.id);
    if (idx >= 0) {
      eventsJson.layers[idx] = { ...eventsJson.layers[idx], ...u };
    } else {
      eventsJson.layers.push(u);
    }
  }

  // Сортируем слои хронологически по from
  eventsJson.layers.sort((a, b) => a.from - b.from || a.to - b.to);

  // Также обновим turkic_khaganates.geojson под суженный период 552..603
  const tkPath = path.join(layersDir, 'turkic_khaganates.geojson');
  if (fsSync.existsSync(tkPath)) {
    const tkGeo = JSON.parse(await fs.readFile(tkPath, 'utf8'));
    if (tkGeo.features?.[0]?.properties) {
      tkGeo.features[0].properties.title = 'Тюркский каганат';
      tkGeo.features[0].properties.from = 552;
      tkGeo.features[0].properties.to = 603;
      tkGeo.features[0].properties.note = 'Первый Тюркский каганат (552–603 гг.) до разделения на Западно- и Восточно-Тюркский каганаты.';
      await fs.writeFile(tkPath, JSON.stringify(tkGeo), 'utf8');
    }
  }

  const EVENT_LAYER_RELINK = {
    1: 'bronze_tianshan',
    5: 'dayuan_fergana',
    94: 'dayuan_fergana',
    92: 'alexander_empire',
    96: 'han_empire',
    8: 'western_turkic',
    97: 'western_turkic',
    98: 'western_turkic',
    10: 'turgesh_khaganate',
    12: 'turgesh_khaganate',
    99: 'turgesh_khaganate',
    13: 'karluk_khaganate',
    100: 'arab_caliphate',
    17: 'liao_empire',
    25: 'mongol_empire',
    105: 'mongol_empire',
    106: 'qaidu_state',
    32: 'khongorai',
    35: 'khongorai',
    91: 'khakassia_ao',
  };

  for (const ev of eventsJson.events) {
    if (Object.prototype.hasOwnProperty.call(EVENT_LAYER_RELINK, ev.id)) {
      ev.layer = EVENT_LAYER_RELINK[ev.id];
    }
  }

  await fs.writeFile(eventsFile, JSON.stringify(eventsJson, null, 2) + '\n', 'utf8');

  // ------------------------------------------------------------------
  // 5. Обновление src/data/rulers.json
  // ------------------------------------------------------------------
  const RULER_LAYER_RELINK = {
    'tong-yabghu': 'western_turkic',
    suluk: 'turgesh_khaganate',
    'han-wudi': 'han_empire',
    'tang-taizong': 'tang_empire',
    babur: 'timurid',
  };

  for (const r of rulersJson.rulers) {
    if (Object.prototype.hasOwnProperty.call(RULER_LAYER_RELINK, r.id)) {
      r.layer = RULER_LAYER_RELINK[r.id];
    }
  }

  await fs.writeFile(rulersFile, JSON.stringify(rulersJson, null, 2) + '\n', 'utf8');
  console.log(`\n✓ Всего слоёв в events.json: ${eventsJson.layers.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
