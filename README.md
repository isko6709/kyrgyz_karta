# Кыргызстан сквозь века

Интерактивная историческая карта и синхронная хронология Кыргызстана: от **2000 года до н.э. до 2026 года н.э.** Ползунок года одновременно меняет границы государств на карте, список событий, правителей, города/памятники и эпоху.

**Демо:** https://kyrgyzkarta.vercel.app  
**Исходный код:** https://github.com/isko6709/kyrgyz_karta

> Проект полностью клиентский (SPA без бэкенда и базы данных). Все данные лежат в репозитории и проверяются скриптами перед сборкой.

---

## Что умеет сайт

- **Карта (MapLibre GL)** с историческими слоями территорий и тремя визуальными уровнями точности границ (`1` — сплошной контур, `2` — средний пунктир, `3` — схематичная штриховка и частый пунктир), меню выбора при клике по пересекающимся слоям («В YYYY г. здесь:») и фоновыми контурами соседних государств мира с плавным crossfade.
- **Автономный запасной стиль (`style-fallback.json`)**: при недоступности OpenFreeMap карта однократно переключается на локальный контурный фон и продолжает показывать слои, границы, маркеры и города (с ненавязчивым тостом и кнопкой «Повторить»).
- **Слой исторических городов, столиц и памятников (`places.geojson`)**: 32 точки с фильтрацией по годам жизни, масштабу (`zoomMin`) и информационными карточками.
- **Хронология с неравномерной шкалой** `[-2000 … 2026]`: древность сжата, XIX–XXI века развёрнуты. Ползунок, кнопки `-1 / +1 / -25 / +25`, переходы к предыдущей/следующей ключевой дате (`⏮ / ⏭` и `Alt + ← / →`), удержание кнопки для перемотки, режим **Play**, прямой ввод года и выбор готовых эпох.
- **Хроника событий** выбранного года с мультивыбором фильтра по категориям (`state`, `war`, `culture`, `trade`, `society`, `economy`, `tragedy`), счётчиками и бейджами достоверности (`high`, `medium`, `debated`).
- **Правители и деятели** с портретами из Wikimedia/архивов (`public/portraits/credits.json`), заглушкой «условное изображение», сворачиваемым блоком «Легенды и эпос» (Манас и др.) и детальной карточкой.
- **Поиск** по событиям, деятелям и легендам с клавиатурной навигацией.
- **URL-хэш синхронизация**: `#year=840&event=15&cat=war,state` открывает ровно тот год, событие и фильтры категорий.
- **Мобильная версия** (< 768 px): компактная однострочная шапка, горизонтальная полоса контекста над таймлайном, нижняя шторка (Bottom Sheet) для событий и безопасные отступы (`env(safe-area-inset-*)`).
- **Доступность**: фокус-ловушка в модальных окнах, `aria`-описания и live-регионы, клавиатурное управление таймлайном и поиском, поддержка `prefers-reduced-motion`, контрастность цветов категорий ≥ 4.5:1 (WCAG AA).
- **Скрытый отладчик слоёв**: `?debug=layers`.

### Клавиши

| Клавиша | Действие |
|---|---|
| `←` / `→` | год −1 / +1 |
| `Shift` + `←` / `→` | год −25 / +25 |
| `Alt` + `←` / `→` | предыдущая / следующая ключевая дата |
| `PageUp` / `PageDown` | шаг ±50 лет |
| `Home` / `End` | начало (−2000) / конец (2026) шкалы |
| `Пробел` | Play / пауза |
| `Esc` | закрыть карточку, меню пересечения слоёв или модалку |

---

## Быстрый старт

Требуется Node.js 20+.

```bash
git clone https://github.com/isko6709/kyrgyz_karta.git
cd kyrgyz_karta
npm install
npm run dev          # http://localhost:5173
```

### Основные команды

| Команда | Что делает |
|---|---|
| `npm run dev` | dev-сервер Vite (перед запуском `predev`: `sync:portraits` и `validate:data`) |
| `npm run build` | `tsc -b && vite build` (перед запуском `prebuild`: `sync:portraits` и `validate:data`) |
| `npm run lint` | `oxlint` (0 warnings / 0 errors) |
| `npm run test` | unit-тесты на Vitest (`src/**/*.test.ts`) |
| `npm run validate:data` | проверка `events.json`, `rulers.json`, `places.geojson`, всех GeoJSON-слоёв и веса `public/data` (лимит 25 МБ) |
| `npm run sync:portraits` | собирает `src/data/portraits.json` из файлов `public/portraits/*` |
| `npm run build:layers` | пересборка базовых исторических слоёв из кэша (`scripts/build-layers.mjs`) |
| `npm run portraits:fetch` / `pick` / `crop` | полуавтоматическая подготовка портретов из Wikimedia (`scripts/portraits.mjs`) |

Служебные скрипты в `scripts/`: `merge-data-pack.mjs`, `split-fixed-layers.mjs`, `build-modern-layers.mjs`, `fetch-portraits-c.mjs`, `generate-og.mjs`.

> Перед коммитом выполняйте: `npm run lint && npx tsc -b && npm run validate:data && npm run test && npm run build`.

---

## Технологии

| Слой | Инструмент |
|---|---|
| UI | React 18, TypeScript (`"strict": true`) |
| Сборка | Vite 8 |
| Стили | Tailwind CSS v4 (семантические токены в `@theme` в `src/index.css` и `src/lib/theme.ts`) |
| Карта | MapLibre GL, `react-map-gl/maplibre` |
| Состояние | Zustand |
| Анимации | Framer Motion (`LazyMotion` + `domAnimation`) |
| Линтер | oxlint |
| Гео-скрипты | `polygon-clipping`, `sharp` |

Бандл разбит на чанки (`maplibre`, `motion`, `about-data`); карта и модальные окна загружаются лениво (`React.lazy`).

---

## Структура репозитория

```text
kyrgyz_karta/
├─ .github/workflows/ci.yml # CI: lint → tsc -b → validate:data → test → build
├─ index.html              # SEO/OG, асинхронная загрузка шрифтов Lora + Inter
├─ vercel.json             # SPA rewrites, заголовки безопасности, кэш
├─ docs/                   # хронология (HISTORY.md), отчёты по слоям, фото, производительности и QA
├─ scripts/                # пайплайны данных (validate-data, build-layers, merge-data-pack, portraits…)
├─ public/
│  ├─ data/
│  │  ├─ base/
│  │  │  ├─ style.json          # светлый локальный стиль карты
│  │  │  └─ style-fallback.json # автономный контурный стиль без внешних запросов
│  │  ├─ layers/                # полигоны 24 фокусных слоёв (GeoJSON)
│  │  ├─ layers-override/       # папка для приоритетных ручных правок полигонов
│  │  ├─ places.geojson         # 32 исторических города, ставки и памятника
│  │  └─ context/               # снимки соседей мира (-700 … 2010)
│  └─ portraits/                # 41 портрет (.webp) + credits.json + _placeholder.svg
└─ src/
   ├─ App.tsx, store.ts, types.ts, index.css
   ├─ data/                # events.json, rulers.json, portraits.json, about.json…
   ├─ lib/                 # data.ts, timeScale.ts, hash.ts, layersCache.ts, contextCache.ts, theme.ts…
   ├─ hooks/               # useHashSync, usePlayback, useModalA11y
   └─ components/          # MapView, TerritoryLayers, NeighborsLayer, PlacesLayer, Timeline, RulerColumn, EventList…
```

---

## Модель данных

### `src/data/events.json`

```jsonc
{
  "meta":   { "title": "…", "coordsFormat": "[lat, lng]", "compiledOn": "2026-11-30" },
  "eras":   [ { "id": "turkic", "title": "…", "from": 552, "to": 924, "color": "#3B7375" } ],
  "layers": [ { "id": "yenisei_khaganate", "title": "…", "from": 840, "to": 924, "bbox": [lonMin, latMin, lonMax, latMax], "note": "…", "shortTitle": "≤ 22 символов" } ],
  "events": [ {
    "id": 15,
    "year": 840, "yearEnd": null,          // отрицательные годы — до н.э.
    "date": "840",                           // подпись для людей
    "era": "turkic",                         // id эпохи; год должен попадать в её диапазон
    "category": "war",                       // state | war | culture | trade | society | economy | tragedy
    "title": "…", "summary": "…",
    "coords": [47.2, 102.75], "zoom": 8,    // [lat, lng]!
    "layer": "yenisei_khaganate",            // id слоя или null
    "certainty": "high"                      // high | medium | debated
  } ]
}
```

> **Осторожно с порядком координат:** в `events.json` — `[lat, lng]`, в GeoJSON — `[lon, lat]`.

### Слои `public/data/layers/*.geojson`

Каждый слой — один `Feature` (`Polygon` или `MultiPolygon`, WGS84, RFC 7946). Обязательные `properties`:

| Поле | Значение |
|---|---|
| `id`, `title`, `from`, `to` | идентификатор, название, годы существования |
| `precision` | `1` — близкие к современным границам; `2` — приблизительные границы ядра; `3` — схематичный ареал / сфера влияния |
| `type` | `modern` \| `approximate-admin` \| `schematic` |
| `approximate`, `schematic` | булевы флаги (согласованы с `precision`) |
| `certainty` | `high` \| `medium` \| `debated` (о размахе государства) |
| `source`, `geometryBasis` | чем построен контур (честное описание) |
| `knownIssues` | массив известных проблем и оговорок |
| `refs` | литература (необязательно) |

### Правила качества данных

1. **Нет выдуманной точности.** Любой контур из современных областей помечается `approximate: true`. Метка `approximate: false` (`precision: 1`) разрешена только для границ 1936–2026 гг. (`kirghiz_ssr`, `kyrgyzstan`).
2. **Спорное показывается как спорное** (`certainty: "debated"`), с указанием научных версий.
3. **Нет заглушек-прямоугольников** (5 точек; минимум 15 вершин для геометрии слоя).
4. **У каждого слоя есть ссылка на основание** (`source`, `geometryBasis`).
5. **Портреты — только подлинные.** Фото или прижизненные/придворные изображения со свободной лицензией; автор и лицензия записываются в `public/portraits/credits.json` (41 из 87). Для исторических лиц без подлинных изображений (`imageType: "none"`) показывается нейтральная заглушка с подписью «условное изображение».

---

## Текущее состояние проекта

Проверено по сборке на **2026-12-01**:

| Область | Статус |
|---|---|
| `npm run lint` (`oxlint`) | ✅ 0 ошибок, 0 предупреждений |
| `npx tsc -b` (`strict: true`) | ✅ проходит без ошибок |
| `npm run validate:data` | ✅ 8 эпох, 24 слоя (P1: 2, P2: 13, P3: 9), 114 событий, 87 деятелей, `16.15 МБ / 25 МБ` |
| `npm run sync:portraits` | ✅ 41 портрет из 87, у всех 41 заполнены записи в `public/portraits/credits.json` |
| Слой городов и мест (`places.geojson`) | ✅ 32 точки проверены валидатором |
| `npm run build` (`vite build`) | ✅ собирается в статику без ошибок |
| Mobile Lighthouse (программный SwiftShader, см. [docs/perf-report.md](docs/perf-report.md)) | FCP 832 мс, LCP 832 мс, TBT 7 300 мс, CLS 0.0294 |
| Автономный fallback-стиль (`style-fallback.json`) | ✅ проверен при блокировке `tiles.openfreemap.org` |
| GitHub Actions CI | ✅ Настроен в `.github/workflows/ci.yml` |
| Unit-тесты (Vitest) | ✅ `npm run test` (`timeScale`, `data`, `hash`, `layersCache`, `store`) |

### Выполненные вехи и дальнейшие планы

- [x] Починена сборка (`npm run build`), строгий TypeScript (`strict: true`), `oxlint` (0 ошибок/предупреждений) и семантические цветовые токены.
- [x] Исправлен Play и клик по точкам/интервалам таймлайна (`selectEvent(id, true)`).
- [x] Устранено дублирование имени единственного правителя, добавлен блок «Легенды и эпос» и карточка деятеля из поиска.
- [x] Объединён пакет проверенных данных (`114` событий, `87` правителей и деятелей, 41 портрет с атрибуцией).
- [x] Внедрены 3 уровня точности границ (`precision`), штриховка и легенда, реальные исторические полигоны.
- [x] Добавлено меню выбора при клике на пересечении слоёв, умное скрытие подписей, фильтрация по категориям и `cat=` в URL-хэше.
- [x] Добавлен слой исторических городов и памятников (`public/data/places.geojson`, 32 точки).
- [x] Проведена полировка UI/UX, доступности и контрастности (WCAG AA) с контрольными скриншотами в `docs/screenshots/`.
- [x] Измерена производительность и добавлен локальный fallback-стиль `style-fallback.json` (отчёт в `docs/perf-report.md`).
- [x] Подключены unit-тесты на Vitest (`src/**/*.test.ts`) и CI в `.github/workflows/ci.yml`.
- [ ] Локализация интерфейса и данных (кыргызский, английский).

---

## Источники данных и лицензии

| Данные | Источник | Лицензия |
|---|---|---|
| Фоновая карта | OpenFreeMap / OpenStreetMap | ODbL; сохраняйте атрибуцию на карте |
| Современные границы и области | Natural Earth | публичное достояние |
| Снимки соседей мира | historical-basemaps (A. Ourednik) | GPL-3.0 (проверьте в репозитории); авторы просят сверять карты с другими источниками |
| Портреты | Wikimedia Commons и архивы | у каждого файла своя; см. `public/portraits/credits.json` |
| Тексты событий | собственные, по научной литературе | см. [docs/HISTORY.md](docs/HISTORY.md) |

> **Лицензия проекта:** укажите в `LICENSE`. Учтите, что использование данных под GPL-3.0 может накладывать обязательства на распространение производных данных.

---

## Честная оговорка

Историческая карта — упрощение. Границы до XX века не были линиями на местности, а у кочевых держав их не было вовсе. Контуры слоёв **схематичны**, и их точность помечена на карте. Даты до XIX века приблизительны. Для научной работы используйте первоисточники и монографии (список — в [docs/HISTORY.md](docs/HISTORY.md)).

Если вы нашли ошибку, откройте issue с указанием слоя или события, года и источника.

---

## Как внести вклад

1. Добавляете событие в `src/data/events.json` (следите за `era`, `layer`, порядком `[lat, lng]`).
2. Для нового слоя кладёте GeoJSON в `public/data/layers/<id>.geojson`, добавляете запись в `layers[]` и заполняете `precision`, `source`, `geometryBasis`, `knownIssues`.
3. Запускаете `npm run lint`, `npx tsc -b`, `npm run validate:data`, `npm run build` (а также `npm run test` после подключения Vitest).
4. В описании PR указываете источник каждого нового факта и контура.
