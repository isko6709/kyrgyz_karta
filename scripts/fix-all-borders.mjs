#!/usr/bin/env node
/**
 * scripts/fix-all-borders.mjs
 * Пересматривает и исправляет исторические границы всех 41 слоёв атласа
 * (начиная с трансконтинентального Первого Тюркского каганата 552–603 гг.
 * от Крыма/Приазовья до Маньчжурии) на базе исторических срезов world_*.geojson
 * и Natural Earth Admin-1, а также синхронизирует bbox в src/data/events.json.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pc from 'polygon-clipping';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const eventsFile = path.join(rootDir, 'src/data/events.json');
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

const KAZ_ALL = [
  'KAZ:Almaty',
  'KAZ:Almaty City',
  'KAZ:Aqmola',
  'KAZ:Aqtöbe',
  'KAZ:Astana',
  'KAZ:Atyrau',
  'KAZ:East Kazakhstan',
  'KAZ:Mangghystau',
  'KAZ:North Kazakhstan',
  'KAZ:Pavlodar',
  'KAZ:Qaraghandy',
  'KAZ:Qostanay',
  'KAZ:Qyzylorda',
  'KAZ:South Kazakhstan',
  'KAZ:West Kazakhstan',
  'KAZ:Zhambyl',
];

const MNG_ALL = [
  'MNG:Arhangay',
  'MNG:Bayan-Ölgiy',
  'MNG:Bayanhongor',
  'MNG:Bulgan',
  'MNG:Darhan-Uul',
  'MNG:Dornod',
  'MNG:Dornogovi',
  'MNG:Dundgovi',
  'MNG:Dzavhan',
  'MNG:Govi-Altay',
  'MNG:Govĭ-Sümber',
  'MNG:Hentiy',
  'MNG:Hovd',
  'MNG:Hövsgöl',
  'MNG:Orhon',
  'MNG:Selenge',
  'MNG:Sühbaatar',
  'MNG:Töv',
  'MNG:Ulaanbaatar',
  'MNG:Uvs',
  'MNG:Ömnögovi',
  'MNG:Övörhangay',
];

const UZB_ALL = [
  'UZB:Andijon',
  'UZB:Bukhoro',
  'UZB:Ferghana',
  'UZB:Jizzakh',
  'UZB:Karakalpakstan',
  'UZB:Kashkadarya',
  'UZB:Khorezm',
  'UZB:Namangan',
  'UZB:Navoi',
  'UZB:Samarkand',
  'UZB:Sirdaryo',
  'UZB:Surkhandarya',
  'UZB:Tashkent',
];

const TJK_ALL = [
  'TJK:Dushanbe',
  'TJK:Gorno-Badakhshan',
  'TJK:Khatlon',
  'TJK:Leninabad',
  'TJK:Tadzhikistan Territories',
];

const TKM_ALL = ['TKM:Ahal', 'TKM:Balkan', 'TKM:Chardzhou', 'TKM:Mary', 'TKM:Tashauz'];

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
  let result;
  if (tolerance <= 0) {
    result = points.map((p) => roundPt(p, decimals));
  } else {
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
    result = simplified.map((p) => roundPt(p, decimals));
  }

  if (result.length < 4) return null;
  const first = result[0];
  const last = result[result.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    result.push([first[0], first[1]]);
  }
  return result.length >= 4 ? result : null;
}

function ringBboxArea(ring) {
  let w = 180;
  let s = 90;
  let e = -180;
  let n = -90;
  for (const [lng, lat] of ring) {
    if (lng < w) w = lng;
    if (lng > e) e = lng;
    if (lat < s) s = lat;
    if (lat > n) n = lat;
  }
  return (e - w) * (n - s);
}

function densifyRing(ring, minVertices = 22) {
  let curr = [...ring];
  while (curr.length < minVertices) {
    const next = [];
    for (let i = 0; i < curr.length - 1; i++) {
      next.push(curr[i]);
      if (next.length + (curr.length - 1 - i) < minVertices) {
        const mid = roundPt([(curr[i][0] + curr[i + 1][0]) / 2, (curr[i][1] + curr[i + 1][1]) / 2], 4);
        next.push(mid);
      }
    }
    next.push([curr[0][0], curr[0][1]]);
    curr = next;
  }
  return curr;
}

function cleanAndSimplify(geom, tol = 0.04, decimals = 4) {
  if (!geom || !geom.coordinates) return null;
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  const cleanedPolys = [];
  for (const poly of polys) {
    const rings = poly.map((r) => simplifyRing(r, tol, decimals)).filter(Boolean);
    if (rings.length === 0) continue;
    // Отбрасываем микро-осколки (< 0.05 кв. градуса), если есть более крупные полигоны
    if (polys.length > 1 && ringBboxArea(rings[0]) < 0.05) continue;
    cleanedPolys.push(rings);
  }
  if (cleanedPolys.length === 0) return null;
  const out =
    cleanedPolys.length === 1
      ? { type: 'Polygon', coordinates: cleanedPolys[0] }
      : { type: 'MultiPolygon', coordinates: cleanedPolys };

  // Гарантируем >= 20 вершин даже для разреженных полигонов из historical-basemaps
  if (countVertices(out) < 20) {
    if (out.type === 'Polygon') {
      out.coordinates[0] = densifyRing(out.coordinates[0], 22);
    } else {
      out.coordinates[0][0] = densifyRing(out.coordinates[0][0], 22);
    }
  }
  return out;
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
        console.warn(`⚠️ Не найден Admin-1 регион: ${spec}`);
        continue;
      }
      if (feat.geometry.type === 'Polygon') polys.push(feat.geometry.coordinates);
      else if (feat.geometry.type === 'MultiPolygon') polys.push(...feat.geometry.coordinates);
    } else if (spec && typeof spec === 'object' && spec.key && spec.clip) {
      const feat = admin1Map.get(spec.key);
      if (!feat?.geometry) {
        console.warn(`⚠️ Не найден Admin-1 регион: ${spec.key}`);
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

function unionAndClip(polys, clipBbox) {
  if (polys.length === 0) return null;
  let u = pc.union(...polys);
  if (!u || u.length === 0) return null;
  if (clipBbox) {
    u = pc.intersection(u, [clipBoxRing(clipBbox)]);
    if (!u || u.length === 0) return null;
  }
  return u.length === 1
    ? { type: 'Polygon', coordinates: u[0] }
    : { type: 'MultiPolygon', coordinates: u };
}

async function saveUpdatedLayer({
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
}) {
  const rawVerts = countVertices(geom);
  let tol = rawVerts <= 80 ? 0 : 0.04;
  let simplified = cleanAndSimplify(geom, tol, 4);
  if (!simplified) throw new Error(`Не удалось упростить геометрию ${id}`);

  const feature = {
    type: 'Feature',
    properties: {
      id,
      title,
      from,
      to,
      type: precision === 3 ? 'schematic' : precision === 2 ? 'approximate-admin' : 'modern',
      source,
      approximate: precision !== 1,
      schematic: precision === 3,
      precision,
      certainty,
      geometryBasis,
      knownIssues,
      note,
    },
    geometry: simplified,
  };

  let text = JSON.stringify({ type: 'FeatureCollection', features: [feature] });
  while (Buffer.byteLength(text) > 120 * 1024 && tol < 0.14) {
    tol += 0.015;
    simplified = cleanAndSimplify(geom, tol, 4);
    feature.geometry = simplified;
    text = JSON.stringify({ type: 'FeatureCollection', features: [feature] });
  }

  await fs.writeFile(path.join(layersDir, `${id}.geojson`), text, 'utf8');
  const bbox = getGeometryBBox(simplified);
  const verts = countVertices(simplified);
  const kb = Math.round((Buffer.byteLength(text) / 1024) * 10) / 10;
  console.log(`✅ ${id.padEnd(20)} P${precision} ${kb.toString().padStart(5)} КБ (${verts.toString().padStart(4)} верш.) bbox=[${bbox.join(', ')}]`);
  return { bbox, title, note };
}

async function main() {
  console.log('=== РЕВИЗИЯ И ИСПРАВЛЕНИЕ ГРАНИЦ ВСЕХ СЛОЁВ ===\n');

  const admin1Data = JSON.parse(await fs.readFile(admin1File, 'utf8'));
  const admin1Map = new Map();
  for (const f of admin1Data.features) {
    const c = f.properties.adm0_a3 || f.properties.sov_a3;
    const name = f.properties.name || f.properties.name_en;
    if (c && name) admin1Map.set(`${c}:${name}`, f);
  }

  const eventsJson = JSON.parse(await fs.readFile(eventsFile, 'utf8'));
  const layerMeta = new Map(eventsJson.layers.map((l) => [l.id, l]));

  const specs = [
    {
      id: 'turkic_khaganates',
      title: 'Тюркский каганат',
      shortTitle: 'Тюркский каганат',
      from: 552,
      to: 603,
      precision: 3,
      certainty: 'medium',
      source: 'natural-earth-admin1-union',
      note: 'Первый Тюркский каганат (552–603 гг., Бумын и Истеми-каганы): от Крыма, Приазовья и Северного Кавказа через Великую степь, Среднюю Азию и Монголию до Маньчжурии',
      geometryBasis: 'Трансконтинентальный степной контур максимального расцвета (ок. 576–600 гг.) по Natural Earth Admin-1 с клиппингом северных лесов.',
      knownIssues: ['Показан максимальный ареал державы в конце VI в. до распада 603 г.; северная и южная степная кромка даны схематично.'],
      build: async () => {
        const polys = collectPolysFromAdmin1(admin1Map, [
          'RUS:Crimea', 'RUS:Krasnodar', 'RUS:Adygey', 'RUS:Rostov', "RUS:Stavropol'",
          'RUS:Karachay-Cherkess', 'RUS:Kabardin-Balkar', 'RUS:North Ossetia', 'RUS:Ingush',
          'RUS:Chechnya', 'RUS:Dagestan', 'RUS:Kalmyk', "RUS:Astrakhan'", 'RUS:Volgograd',
          'RUS:Orenburg',
          ...KAZ_ALL,
          ...KGZ_ALL,
          ...UZB_ALL,
          ...TJK_ALL,
          ...TKM_ALL,
          'CHN:Xinjiang', 'CHN:Inner Mongol', 'CHN:Ningxia', 'CHN:Gansu',
          ...MNG_ALL,
          'RUS:Altay', 'RUS:Gorno-Altay', 'RUS:Tuva', 'RUS:Khakass', 'RUS:Buryat', 'RUS:Chita',
          'CHN:Liaoning', 'CHN:Jilin', 'CHN:Heilongjiang',
        ]);
        return unionAndClip(polys, [33.0, 36.8, 125.0, 53.2]);
      },
    },
    {
      id: 'western_turkic',
      title: 'Западно-Тюркский каганат',
      shortTitle: 'Зап.-Тюрк. каганат',
      from: 603,
      to: 698,
      precision: 3,
      certainty: 'medium',
      source: 'natural-earth-admin1-union',
      note: 'Западно-Тюркский каганат (Он Ок Будун, ставка в Суябе): от Северного Кавказа, Нижней Волги и Прикаспия через Казахстан и Среднюю Азию до Западного Тарима',
      geometryBasis: 'Ареал Западно-Тюркского каганата при Тон-ябгу-кагане по Natural Earth Admin-1 с ограничением восточной границы (≤ 90° в.д.).',
      knownIssues: ['Показан максимальный охват первой половины VII в.; контроль над западными степями Поволжья и Кавказа ослаб после 630–650-х гг.'],
      build: async () => {
        const polys = collectPolysFromAdmin1(admin1Map, [
          'RUS:Krasnodar', 'RUS:Adygey', "RUS:Stavropol'", 'RUS:Karachay-Cherkess',
          'RUS:Kabardin-Balkar', 'RUS:North Ossetia', 'RUS:Ingush', 'RUS:Chechnya',
          'RUS:Dagestan', 'RUS:Kalmyk', "RUS:Astrakhan'", 'RUS:Volgograd', 'RUS:Orenburg',
          ...KAZ_ALL,
          ...KGZ_ALL,
          ...UZB_ALL,
          ...TJK_ALL,
          ...TKM_ALL,
          { key: 'CHN:Xinjiang', clip: [73.0, 36.8, 90.0, 49.5] },
        ]);
        return unionAndClip(polys, [38.0, 36.8, 90.0, 52.0]);
      },
    },
    {
      id: 'xiongnu',
      title: 'Хунну',
      shortTitle: 'Хунну',
      from: -209,
      to: 93,
      precision: 3,
      certainty: 'medium',
      source: 'natural-earth-admin1-union',
      note: 'Кочевая империя Хунну (Монголия, Забайкалье, Южная Сибирь, Внутренняя Монголия, Джунгария)',
      geometryBasis: 'Монгольско-забайкальско-джунгарский степной ареал по Natural Earth Admin-1 с обрезкой северной тайги (> 53° с.ш.).',
      knownIssues: ['Степные пределы державы хунну менялись при Модэ и его преемниках.'],
      build: async () => {
        const polys = collectPolysFromAdmin1(admin1Map, [
          ...MNG_ALL,
          'RUS:Tuva', 'RUS:Buryat', 'RUS:Chita', 'RUS:Gorno-Altay',
          'CHN:Inner Mongol', 'CHN:Ningxia', 'CHN:Gansu',
          { key: 'CHN:Xinjiang', clip: [82.0, 42.0, 96.5, 49.5] },
        ]);
        return unionAndClip(polys, [80.0, 37.5, 124.0, 53.0]);
      },
    },
    {
      id: 'han_empire',
      title: 'Империя Хань',
      shortTitle: 'Империя Хань',
      from: -202,
      to: 220,
      precision: 3,
      certainty: 'medium',
      source: 'historical-basemaps-extract',
      note: 'Империя Хань с коридором Хэси и наместничеством Западного края (Таримский бассейн): посольства Чжан Цяня и походы в Фергану и на Талас',
      geometryBasis: 'Объединение среза Han Empire (world_-100.geojson) с коридором Ганьсу и Таримским бассейном (Natural Earth Admin-1).',
      knownIssues: ['Влияние Хань в Таримском бассейне носило протекторатный характер и неоднократно прерывалось.'],
      build: async () => {
        const base = await extractFromContextSnapshot('world_-100.geojson', ['Han Empire'], [74.5, 20.0, 126.0, 44.0]);
        const corridor = collectPolysFromAdmin1(admin1Map, [
          'CHN:Gansu', 'CHN:Ningxia',
          { key: 'CHN:Xinjiang', clip: [74.5, 36.0, 96.5, 42.8] },
        ]);
        return unionAndClip([...base, ...corridor], [74.5, 20.0, 126.0, 44.0]);
      },
    },
    {
      id: 'tang_empire',
      title: 'Империя Тан',
      shortTitle: 'Империя Тан',
      from: 618,
      to: 907,
      precision: 3,
      certainty: 'medium',
      source: 'historical-basemaps-extract',
      note: 'Империя Тан с протекторатом Анси (Таримский бассейн): походы на Западных тюрков (657), битва при Таласе (751) и дипломатия с енисейскими кыргызами',
      geometryBasis: 'Объединение среза Tang Empire (world_800.geojson) с коридором Хэси и Таримским наместничеством Анси.',
      knownIssues: ['Протекторат Анси в Тариме входил в состав Тан преимущественно в VII–VIII вв. до мятежа Ань Лушаня и тибетского наступления.'],
      build: async () => {
        const base = await extractFromContextSnapshot('world_800.geojson', ['Tang Empire'], [74.5, 20.0, 126.0, 44.0]);
        const anxi = collectPolysFromAdmin1(admin1Map, [
          'CHN:Gansu', 'CHN:Ningxia',
          { key: 'CHN:Xinjiang', clip: [74.5, 36.0, 96.5, 43.4] },
        ]);
        return unionAndClip([...base, ...anxi], [74.5, 20.0, 126.0, 44.0]);
      },
    },
    {
      id: 'yenisei_early',
      title: 'Ранние кыргызы на Верхнем Енисее',
      shortTitle: 'Ранние кыргызы',
      from: -201,
      to: 840,
      precision: 3,
      certainty: 'medium',
      source: 'natural-earth-admin1-union',
      note: 'Минусинская котловина, Саяны, Тува и Горный Алтай — колыбель енисейских кыргызов от гяньгуней (201 до н.э.) до каганата VIII–IX вв.',
      geometryBasis: 'Саяно-Алтайское и минусинское ядро (Хакасия, Тува, юг Красноярского края, Горный Алтай) без равнинного Алтая.',
      knownIssues: ['Контур отражает культурно-исторический ареал, а не фиксированные границы.'],
      build: async () => {
        const polys = collectPolysFromAdmin1(admin1Map, [
          'RUS:Khakass', 'RUS:Tuva', 'RUS:Gorno-Altay',
          { key: 'RUS:Krasnoyarsk', clip: [88.0, 51.5, 96.5, 56.0] },
        ]);
        return unionAndClip(polys, [84.0, 49.5, 99.2, 56.0]);
      },
    },
    {
      id: 'saka_wusun',
      title: 'Саки и усуни',
      shortTitle: 'Саки и усуни',
      from: -700,
      to: 440,
      precision: 3,
      certainty: 'debated',
      source: 'natural-earth-admin1-union',
      note: 'Ареал саков Тянь-Шаня и государства усуней (столица Чигу на Иссык-Куле): Семиречье, Притяньшанье и Илийская долина',
      geometryBasis: 'Тянь-Шань, Семиречье и верхнее течение р. Или (Natural Earth Admin-1); Давань выделена в отдельный слой.',
      knownIssues: ['Объединяет хронологически разные эпохи саков и усуней; локализация Чигу дискуссионна.'],
      build: async () => {
        const polys = collectPolysFromAdmin1(admin1Map, [
          ...KGZ_ALL,
          'KAZ:Almaty', 'KAZ:Almaty City', 'KAZ:Zhambyl', 'KAZ:South Kazakhstan',
          { key: 'CHN:Xinjiang', clip: [79.5, 41.5, 84.5, 45.2] },
        ]);
        return unionAndClip(polys);
      },
    },
    {
      id: 'samanid',
      title: 'Государство Саманидов',
      shortTitle: 'Саманиды',
      from: 819,
      to: 999,
      precision: 2,
      certainty: 'high',
      source: 'historical-basemaps-extract',
      note: 'Государство Саманидов (Бухара, Самарканд, Хорасан, Мавераннахр и взятый в 893 г. Талас)',
      geometryBasis: 'Историческая реконструкция из среза world_900.geojson (Samanid Empire).',
      knownIssues: [],
      build: async () => {
        const polys = await extractFromContextSnapshot('world_900.geojson', ['Samanid Empire'], [54.0, 28.0, 77.0, 45.5]);
        return unionAndClip(polys);
      },
    },
    {
      id: 'liao_empire',
      title: 'Империя Ляо (Кидани)',
      shortTitle: 'Империя Ляо',
      from: 916,
      to: 1125,
      precision: 3,
      certainty: 'medium',
      source: 'historical-basemaps-extract',
      note: 'Империя киданей (Ляо) в Восточной/Центральной Монголии и Маньчжурии; их западные походы X в. традиционно связывают с завершением кыргызского великодержавия в Монголии',
      geometryBasis: 'Объединение среза Liao (world_1000.geojson) с Маньчжурией и Восточной/Центральной Монголией (Natural Earth Admin-1).',
      knownIssues: ['Западная кромка влияния Ляо в Центральной Монголии оценивается ориентировочно.'],
      build: async () => {
        const base = await extractFromContextSnapshot('world_1000.geojson', ['Liao'], [96.0, 38.5, 128.0, 52.0]);
        const add = collectPolysFromAdmin1(admin1Map, [
          'CHN:Inner Mongol', 'CHN:Liaoning', 'CHN:Jilin',
          'MNG:Dornod', 'MNG:Sühbaatar', 'MNG:Hentiy', 'MNG:Dornogovi',
          'MNG:Govĭ-Sümber', 'MNG:Töv', 'MNG:Ulaanbaatar', 'MNG:Selenge',
          'MNG:Darhan-Uul', 'MNG:Dundgovi', 'MNG:Ömnögovi', 'MNG:Övörhangay',
          'MNG:Bulgan', 'MNG:Orhon',
        ]);
        return unionAndClip([...base, ...add], [96.0, 38.5, 128.0, 52.0]);
      },
    },
    {
      id: 'karakhanid',
      title: 'Караханидский каганат',
      shortTitle: 'Караханиды',
      from: 940,
      to: 1130,
      precision: 2,
      certainty: 'high',
      source: 'natural-earth-admin1-union',
      note: 'Держава Караханидов (столицы Баласагун, Кашгар, позднее Узген и Самарканд): Семиречье, Тянь-Шань, Фергана, Мавераннахр и Кашгария (до 85.5° в.д.)',
      geometryBasis: 'Объединение Тянь-Шаня, Семиречья, Мавераннахра и Западного Тарима (Кашгария) по Natural Earth Admin-1.',
      knownIssues: ['Граница на востоке Тарима ограничена 85.5° в.д. (область Кашгара–Кучи, исключая владения Турфанского идыкутства и Си Ся).'],
      build: async () => {
        const polys = collectPolysFromAdmin1(admin1Map, [
          ...KGZ_ALL,
          'KAZ:Almaty', 'KAZ:Almaty City', 'KAZ:Zhambyl', 'KAZ:South Kazakhstan',
          'UZB:Tashkent', 'UZB:Sirdaryo', 'UZB:Jizzakh', 'UZB:Samarkand', 'UZB:Bukhoro',
          'UZB:Navoi', 'UZB:Kashkadarya', 'UZB:Ferghana', 'UZB:Andijon', 'UZB:Namangan',
          'TJK:Leninabad', 'TJK:Dushanbe',
          { key: 'CHN:Xinjiang', clip: [73.5, 36.5, 85.5, 43.2] },
        ]);
        return unionAndClip(polys);
      },
    },
    {
      id: 'kara_khitai',
      title: 'Каракитаи (Западное Ляо)',
      shortTitle: 'Каракитаи',
      from: 1130,
      to: 1218,
      precision: 2,
      certainty: 'medium',
      source: 'natural-earth-admin1-union',
      note: 'Держава каракитаев (Западное Ляо) со ставкой Баласагун: Семиречье, Тянь-Шань, Мавераннахр и Восточный Туркестан (без тибетского Куньлуня)',
      geometryBasis: 'Семиречье, Тянь-Шань, Мавераннахр и Таримско-Джунгарский регион (Natural Earth Admin-1, клиппированный южнее и восточнее исторических границ).',
      knownIssues: ['Мавераннахр и Хорезм находились преимущественно в вассальной зависимости от гурхана.'],
      build: async () => {
        const polys = collectPolysFromAdmin1(admin1Map, [
          ...KGZ_ALL,
          'KAZ:Almaty', 'KAZ:Almaty City', 'KAZ:Zhambyl', 'KAZ:South Kazakhstan', 'KAZ:East Kazakhstan', 'KAZ:Qyzylorda',
          'UZB:Tashkent', 'UZB:Sirdaryo', 'UZB:Jizzakh', 'UZB:Samarkand', 'UZB:Bukhoro', 'UZB:Ferghana', 'UZB:Andijon', 'UZB:Namangan',
          'TJK:Leninabad', 'TJK:Gorno-Badakhshan',
          { key: 'CHN:Xinjiang', clip: [73.5, 37.0, 92.5, 49.2] },
        ]);
        return unionAndClip(polys);
      },
    },
    {
      id: 'mongol_empire',
      title: 'Монгольская империя',
      shortTitle: 'Монгольская империя',
      from: 1206,
      to: 1226,
      precision: 3,
      certainty: 'medium',
      source: 'historical-basemaps-extract',
      note: 'Единая Монгольская империя Чингисхана: покорение Верхнего Енисея (1207), Семиречья (1218), Хорезмшахов (1219–1221) и Северного Китая',
      geometryBasis: 'Объединение срезов world_1200.geojson и Средней Азии (world_1279.geojson) с ограничением по лесостепной зоне.',
      knownIssues: ['Отражает масштаб завоеваний к концу правления Чингисхана (1226–1227 гг.) до выделения улусов сыновьям.'],
      build: async () => {
        const p1 = await extractFromContextSnapshot('world_1200.geojson', ['Mongol Empire'], [53.0, 35.0, 124.0, 55.5]);
        const p2 = await extractFromContextSnapshot('world_1279.geojson', ['Chagatai Khanate'], [53.0, 35.0, 124.0, 55.5]);
        const p3 = collectPolysFromAdmin1(admin1Map, [
          'RUS:Khakass', 'RUS:Tuva', 'RUS:Gorno-Altay', 'RUS:Buryat',
          ...UZB_ALL,
          'TKM:Tashauz', 'TKM:Chardzhou', 'TKM:Mary',
          'CHN:Gansu', 'CHN:Ningxia', 'CHN:Inner Mongol',
        ]);
        return unionAndClip([...p1, ...p2, ...p3], [53.0, 35.0, 124.0, 55.5]);
      },
    },
    {
      id: 'chagatai_ulus',
      title: 'Улус Чагатая',
      shortTitle: 'Улус Чагатая',
      from: 1227,
      to: 1347,
      precision: 2,
      certainty: 'high',
      source: 'historical-basemaps-extract',
      note: 'Чагатайский улус: Мавераннахр, Семиречье, Тянь-Шань, Джунгария и Кашгария до раскола 1347 г.',
      geometryBasis: 'Исторический срез Chagatai Khanate из world_1279.geojson.',
      knownIssues: [],
      build: async () => {
        const polys = await extractFromContextSnapshot('world_1279.geojson', ['Chagatai Khanate'], [59.0, 35.5, 94.0, 50.5]);
        return unionAndClip(polys);
      },
    },
    {
      id: 'moghulistan',
      title: 'Моголистан',
      shortTitle: 'Моголистан',
      from: 1347,
      to: 1514,
      precision: 3,
      certainty: 'medium',
      source: 'natural-earth-admin1-union',
      note: 'Восточный улус Чагатая (Моголистан): Семиречье, Тянь-Шань, Илийская долина и Таримский бассейн',
      geometryBasis: 'Схематичный контур Тянь-Шаня, Семиречья и Западного/Центрального Синьцзяна (Natural Earth Admin-1, без тибетского нагорья).',
      knownIssues: ['Кочевые ставки и границы с Тимуридами на западе неоднократно смещались.'],
      build: async () => {
        const polys = collectPolysFromAdmin1(admin1Map, [
          ...KGZ_ALL,
          'KAZ:Almaty', 'KAZ:Almaty City', 'KAZ:Zhambyl', 'KAZ:East Kazakhstan',
          { key: 'CHN:Xinjiang', clip: [73.5, 37.2, 93.5, 47.8] },
        ]);
        return unionAndClip(polys);
      },
    },
    {
      id: 'timurid',
      title: 'Держава Тимуридов',
      shortTitle: 'Тимуриды',
      from: 1370,
      to: 1507,
      precision: 2,
      certainty: 'high',
      source: 'historical-basemaps-extract',
      note: 'Империя Тимура и Тимуридов: Мавераннахр, Хорасан и Иран (столицы Самарканд и Герат)',
      geometryBasis: 'Исторический срез Timurid Empire из world_1400.geojson (основное ядро без перекрытия Моголистана).',
      knownIssues: [],
      build: async () => {
        const polys = await extractFromContextSnapshot('world_1400.geojson', ['Timurid Empire'], [44.0, 25.0, 75.5, 45.5]);
        return unionAndClip(polys);
      },
    },
    {
      id: 'kazakh_khanate',
      title: 'Казахское ханство',
      shortTitle: 'Казахское ханство',
      from: 1465,
      to: 1847,
      precision: 3,
      certainty: 'medium',
      source: 'historical-basemaps-extract',
      note: 'Казахское ханство (Старший, Средний и Младший жузы) в Дешт-и-Кипчаке и Семиречье',
      geometryBasis: 'Исторический срез Quazaq Khanate из world_1700.geojson вместо современных границ РК.',
      knownIssues: ['Границы жузов были подвижны, особенно на Сырдарье в период войн с Бухарой, Джунгарией и Кокандом.'],
      build: async () => {
        const polys = await extractFromContextSnapshot('world_1700.geojson', ['Quazaq Khanate'], [54.0, 40.0, 86.0, 56.0]);
        return unionAndClip(polys);
      },
    },
    {
      id: 'yarkand_khanate',
      title: 'Яркендское ханство',
      shortTitle: 'Яркендское ханство',
      from: 1514,
      to: 1705,
      precision: 2,
      certainty: 'medium',
      source: 'natural-earth-admin1-union',
      note: 'Яркендское ханство (столицы Яркенд, Кашгар): Кашгария / Таримский бассейн, Восточный Памир и южные отроги Алая (без Джунгарии)',
      geometryBasis: 'Таримский бассейн южнее Тянь-Шаня (Синьцзян клиппирован южнее 43.2° с.ш.) + Восточный Памир и юг Кыргызстана.',
      knownIssues: ['К концу XVII в. находилось под растущим политическим влиянием Джунгарского ханства.'],
      build: async () => {
        const polys = collectPolysFromAdmin1(admin1Map, [
          { key: 'CHN:Xinjiang', clip: [73.5, 36.2, 93.5, 43.2] },
          { key: 'TJK:Gorno-Badakhshan', clip: [72.5, 36.8, 75.5, 39.8] },
          'KGZ:Osh', 'KGZ:Batken',
        ]);
        return unionAndClip(polys);
      },
    },
    {
      id: 'dzungar',
      title: 'Джунгарское ханство',
      shortTitle: 'Джунгарское ханство',
      from: 1635,
      to: 1758,
      precision: 2,
      certainty: 'medium',
      source: 'natural-earth-admin1-union',
      note: 'Ойратская держава Джунгария: Илийская долина, Северный Синьцзян, Западная Монголия, Горный Алтай и Восточный Казахстан',
      geometryBasis: 'Северный Синьцзян (Джунгария), Западная Монголия, Горный Алтай и Восточный Казахстан без Кашгарии и Сырдарьи.',
      knownIssues: ['Во время походов первой половины XVIII в. ойраты временно вторгались в Семиречье, Тарим и долину Сырдарьи.'],
      build: async () => {
        const polys = collectPolysFromAdmin1(admin1Map, [
          { key: 'CHN:Xinjiang', clip: [79.0, 41.5, 96.5, 49.5] },
          { key: 'KAZ:East Kazakhstan', clip: [76.0, 44.0, 87.5, 51.5] },
          { key: 'KAZ:Almaty', clip: [76.0, 42.5, 82.8, 47.5] },
          'MNG:Bayan-Ölgiy', 'MNG:Uvs', 'MNG:Hovd', 'MNG:Govi-Altay', 'MNG:Dzavhan',
          'RUS:Gorno-Altay',
        ]);
        return unionAndClip(polys, [75.5, 41.5, 98.5, 51.5]);
      },
    },
    {
      id: 'kokand',
      title: 'Кокандское ханство',
      shortTitle: 'Кокандское ханство',
      from: 1709,
      to: 1876,
      precision: 2,
      certainty: 'high',
      source: 'natural-earth-admin1-union',
      note: 'Кокандское ханство: Ферганская долина, Ташкентский оазис, присырдарьинские крепости до Ак-Мечети и кыргызские земли',
      geometryBasis: 'Фергана, Ташкент, Кыргызстан, Южный Казахстан и восточная Кызылординская обл. (без Западного Приаралья).',
      knownIssues: ['Влияние в высокогорных и северных кочевьях Семиречья опиралось на цепь кокандских крепостей (Пишпек, Токмак, Куртка).'],
      build: async () => {
        const polys = collectPolysFromAdmin1(admin1Map, [
          'UZB:Ferghana', 'UZB:Andijon', 'UZB:Namangan', 'UZB:Tashkent', 'UZB:Sirdaryo', 'UZB:Jizzakh',
          'TJK:Leninabad',
          ...KGZ_ALL,
          'KAZ:South Kazakhstan', 'KAZ:Zhambyl',
          { key: 'KAZ:Qyzylorda', clip: [64.5, 42.5, 70.0, 46.0] },
        ]);
        return unionAndClip(polys, [64.5, 38.8, 79.5, 45.8]);
      },
    },
    {
      id: 'russian_turkestan',
      title: 'Туркестанское генерал-губернаторство',
      shortTitle: 'Туркестанский край',
      from: 1855,
      to: 1917,
      precision: 2,
      certainty: 'high',
      source: 'natural-earth-admin1-union',
      note: 'Туркестанское генерал-губернаторство Российской империи (Ферганская, Сырдарьинская, Самаркандская, Закаспийская области) и Семиреченская область (без Бухарского эмирата)',
      geometryBasis: 'Административные области Туркестанского края по Natural Earth Admin-1 за вычетом Бухарского эмирата и Хивы.',
      knownIssues: ['Семиреченская область в 1867–1882 и 1899–1917 гг. входила в Туркестанское, а в 1882–1899 гг. — в Степное генерал-губернаторство.'],
      build: async () => {
        const polys = collectPolysFromAdmin1(admin1Map, [
          ...KGZ_ALL,
          'KAZ:Almaty', 'KAZ:Almaty City', 'KAZ:Zhambyl', 'KAZ:South Kazakhstan', 'KAZ:Qyzylorda',
          'UZB:Tashkent', 'UZB:Ferghana', 'UZB:Andijon', 'UZB:Namangan', 'UZB:Samarkand', 'UZB:Jizzakh', 'UZB:Sirdaryo',
          'TJK:Leninabad', 'TJK:Gorno-Badakhshan',
          'TKM:Ahal', 'TKM:Balkan', 'TKM:Mary',
        ]);
        return unionAndClip(polys);
      },
    },
  ];

  for (const s of specs) {
    const geom = await s.build();
    if (!geom) {
      throw new Error(`Не удалось построить геометрию для ${s.id}`);
    }
    const { bbox } = await saveUpdatedLayer({
      id: s.id,
      title: s.title,
      from: s.from,
      to: s.to,
      precision: s.precision,
      certainty: s.certainty,
      source: s.source,
      geometryBasis: s.geometryBasis,
      knownIssues: s.knownIssues,
      note: s.note,
      geom,
    });

    const entry = layerMeta.get(s.id);
    if (entry) {
      entry.title = s.title;
      entry.shortTitle = s.shortTitle;
      entry.from = s.from;
      entry.to = s.to;
      entry.bbox = bbox;
      entry.note = s.note;
    }
  }

  // Синхронизируем bbox ВСЕХ 41 слоёв с фактической геометрией GeoJSON на диске
  console.log('\n--- Синхронизация bbox всех 41 слоёв ---');
  for (const l of eventsJson.layers) {
    const g = JSON.parse(await fs.readFile(path.join(layersDir, `${l.id}.geojson`), 'utf8'));
    const f = g.type === 'FeatureCollection' ? g.features[0] : g;
    if (f?.geometry) {
      l.bbox = getGeometryBBox(f.geometry);
    }
  }

  await fs.writeFile(eventsFile, JSON.stringify(eventsJson, null, 2) + '\n', 'utf8');
  console.log(`✓ Обновлено и синхронизировано слоёв: ${eventsJson.layers.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
