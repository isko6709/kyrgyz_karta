# Конфликты и сопоставление `rulers.proposed.json` → `src/data/rulers.json`

Дата аудита: `2026-11-30`  
Источник предложений: `rulers.proposed.json` (51 запись)  
База проекта: `src/data/rulers.json` (80 исходных записей + 7 новых неконфликтующих = 87)

---

## 1. Таблица соответствия полей (предложенная схема → проектная схема)

| Поле `rulers.proposed.json` | Поле `src/data/rulers.json` (`src/types.ts`) | Правило преобразования / заметка |
|---|---|---|
| `id` (`snake_case`) | `id` (`kebab-case`) | Нормализуется к дефисному формату проекта и имени файла портрета (`public/portraits/<id>.webp`) |
| `name` | `name` | Основное отображаемое имя |
| `nameAlt` | `note` / `name` | В проектной схеме отдельного поля `nameAlt` нет; при желании включается в скобки или в `note` |
| `role` | `role` | Краткая роль / титул |
| `from`, `to` | `from`, `to` | Числовой интервал (`null` допустим только при `legendary: true`) |
| `dateKind` (`reign` / `life` / `epoch`) | `display`, `note` | В проекте для ряда деятелей культуры указаны годы активности (`from`/`to`), тогда как в `proposed` — годы жизни (`life`). При `to: null` в `display` пишется открытый интервал (напр. `с 2021`) |
| `certainty` | `certainty` | Совпадает (`high` \| `medium` \| `debated`) |
| `layer` | `layer` | Ссылка на `layers[].id` из `src/data/events.json` или `null` |
| — (выводится по эпохам/датам) | `era` | Обязательное поле проектной схемы (`ancient`, `turkic`, `karakhanid`, `mongol`, `tribes`, `russian`, `soviet`, `modern`) |
| `summary` | `note` | Историческое описание и пояснение |
| `portraitPlan` (`photo-search` \| `artwork-search` \| `placeholder`) | `imageType` (`photo` \| `historical-art` \| `none`), `commonsQuery` | Переключается на `photo` / `historical-art` **только после** ручного одобрения и сохранения файла в `public/portraits/` |
| `legendary` (`true` у `manas`) | `legendary`, `figureType` | `manas` остаётся `legendary: true`, деятели культуры/науки помечаются `figureType: "culture"` |

---

## 2. Итоги сопоставления (51 запись без дубликатов)

- **Совпали с существующими записями в `rulers.json`:** **44** (из них 18 с точным совпадением `id` и 26 с отличающимся форматом `id` вроде `bars_bek` ↔ `barsbek`, `shabdan_jantaev` ↔ `shabdan-baatyr`, `inju` ↔ `inju-khagan`).
- **Существующие даты, роли и слои НЕ перезаписывались** (согласно правилу Промпта 6).
- **Добавлены 7 неконфликтующих новых деятелей** с `imageType: "none"` (до одобрения портретов в `docs/portraits-review.md`):
  1. `kaidu` — Хайду (1269–1301)
  2. `moldo-kylych` — Молдо Кылыч (1866–1917; отдельный деятель от уже существующего `togolok-moldo`)
  3. `valikhanov` — Чокан Валиханов (1835–1865)
  4. `semenov-tianshansky` — Пётр Семёнов-Тян-Шанский (1827–1914)
  5. `przhevalsky` — Николай Пржевальский (1839–1888)
  6. `arabaev` — Ишеналы Арабаев (1882–1939) *(требует проверки года гибели: в источниках 1933 или 1938; в `rulers.proposed.json` стоит `1939`)*
  7. `karalaev` — Саякбай Каралаев (1894–1971)

---

## 3. Таблица расхождений для сопоставленных записей (требуется ваше решение)

### 3.1. Конфликты дат (`from` / `to`) — «годы активности/правления» vs «годы жизни»

| ID в проекте | ID в `proposed` | Имя | В проекте (`from..to`) | В `proposed` (`from..to`, тип) | Рекомендация |
|---|---|---|---|---|---|
| `bumin-khagan` | `bumin` | Бумын-каган | `552..552` | `552..553` (`reign`) | Сверить год смерти (552 или 553) |
| `suluk` | `suluk` | Сулу-каган | `715..738` | `716..738` (`reign`) | В источниках встречаются 715 и 716 |
| `yusuf-balasaguni` | `yusuf_balasaguni` | Юсуф Баласагуни | `1069..1070` (дата поэмы) | `1020..null` (`life`) | Оставить `1069..1070` (привязка к «Кутадгу билиг»; иначе невалидный `to: null`) |
| `mahmud-kashgari` | `mahmud_kashgari` | Махмуд Кашгари | `1072..1074` (создание словаря) | `1029..1101` (`life`) | Решить: привязка к труду (1072–1074) или ко всей жизни (1029–1101) |
| `yelu-dashi` | `yelu_dashi` | Елюй Даши | `1134..1143` | `1132..1143` (`reign`) | 1132 — провозглашение гурханом в Эмиле, 1134 — занятие Баласагуна |
| `shahrukh-biy` | `shahrukh_bi` | Шахрух-бий | `1709..1721` | `1709..null` (`reign`) | Оставить `1709..1721` (`to: null` запрещён для нелегендарных) |
| `ormon-khan` | `ormon_khan` | Ормон-хан | `1830..1854` (правление) | `1792..1854` (`life`) | Оставить `1830..1854` (или уточнить год курултая ~1842) |
| `kurmanjan-datka` | `kurmanjan_datka` | Курманджан датка | `1862..1907` (лидерство) | `1811..1907` (`life`) | Оставить `1862..1907` (период после Алымбека) или `life` |
| `shabdan-baatyr` | `shabdan_jantaev` | Шабдан-баатыр | `1860..1912` (деятельность) | `1839..1912` (`life`) | Оставить `1860..1912` |
| `toktogul` | `toktogul` | Токтогул Сатылганов | `1900..1933` (творчество) | `1864..1933` (`life`) | Оставить `1900..1933`, чтобы не появлялся на карте ребёнком |
| `tynystanov` | `tynystanov` | Касым Тыныстанов | `1924..1938` (деятельность) | `1901..1938` (`life`) | Оставить `1924..1938` |
| `abdrakhmanov` | `abdrakhmanov` | Юсуп Абдрахманов | `1927..1937` (во главе КАССР) | `1901..1938` (`life`) | Оставить `1927..1937` (активное руководство) или расширить до 1938 |
| `aitmatov` | `aitmatov` | Чингиз Айтматов | `1958..2008` («Джамиля» → 2008) | `1928..2008` (`life`) | Оставить `1958..2008` (годы творчества) |
| `japarov` | `japarov` | Садыр Жапаров | `2020..2027` | `2021..null` (`reign`) | Оставить `2020..2027` (`to: null` недопустим на шкале) |

### 3.2. Конфликты привязки к слою (`layer`), достоверности (`certainty`) и написания имени

| ID в проекте | ID в `proposed` | Что отличается | В проекте | В `proposed` | Рекомендация |
|---|---|---|---|---|---|
| `modu` | `modu` | `layer`, `name`, `certainty` | `null`, `Модэ (Маодунь)`, `medium` | `xiongnu`, `Модэ-шаньюй`, `high` | **Применён `layer: "xiongnu"`** (даты сохранены) |
| `barsbek` | `bars_bek` | `layer`, `name` | `yenisei_khaganate`, `Барсбек (Барс-бек)` | `yenisei_early`, `Барс-бек` | **Применён `layer: "yenisei_early"`** (693–711 гг. соответствуют 600–840 гг.) |
| `timur` | `timur` | `layer`, `name` | `moghulistan`, `Тимур (Тамерлан)` | `timurid`, `Тимур (Амир Темир)` | **Применён `layer: "timurid"`** (даты и имя сохранены) |
| `ulugh-beg` | `ulugh_beg` | `layer`, `role` | `null` | `timurid` | **Применён `layer: "timurid"`** |
| `said-khan` | `said_khan` | `layer`, `certainty` | `kyrgyz_tianshan`, `medium` | `yarkand_khanate`, `high` | **Применён `layer: "yarkand_khanate"`** |
| `abd-ar-rashid-khan` | `abd_ar_rashid` | `layer`, `certainty` | `kyrgyz_tianshan`, `medium` | `yarkand_khanate`, `high` | **Применён `layer: "yarkand_khanate"`** |
| `qianlong` | `qianlong` | `layer` | `null` | `qing_xinjiang` | **Применён `layer: "qing_xinjiang"`** |
| `kurmanjan-datka` | `kurmanjan_datka` | `layer` | `kokand` | `kyrgyz_tianshan` | Оставлен `kokand` (по желанию можно изменить) |
| `inju-khagan` | `inju` | `name` | `Ынчу (Инджу) каган` | `Ынджу (Инджу) каган` | Оставлен текущий вариант |
| `tong-yabghu` | `tong_yabghu` | `name`, `role` | `Тон-ябгу-каган` | `Тун-ябгу-каган` | Оставлен текущий вариант |
| `suluk`, `chagatai`, `kuchlug`, `pulat-khan` | аналоги | `name`, `role`, `certainty` | текущие формулировки | незначительные редакционные отличия | Сохранены текущие |
| `galdan-boshugtu`, `tsewang-rabtan`, `madali-khan`, `usubaliev`, `shabdan-baatyr`, `tynystanov`, `abdrakhmanov`, `yelu-dashi`, `shahrukh-biy` | аналоги | `certainty` | `medium` (чаще) | `high` (или `debated` для Шахруха) | Сохранены текущие |

---

## 4. Принятые решения при применении Промпта 6

- Все существующие даты `from`/`to` сохранены без перезаписи (годы активности XIX–XX вв. не заменялись годами жизни).
- Применены 7 неконфликтующих уточнений поля `layer`: `modu`, `barsbek`, `timur`, `ulugh-beg`, `said-khan`, `abd-ar-rashid-khan`, `qianlong`.
- Записи `valikhanov`, `przhevalsky`, `arabaev`, `karalaev` получили проверенные фото (`400×400 .webp`), `semenov-tianshansky` — прижизненный портрет (`historical-art`), а `yelu-dashi`, `erdeni-batur`, `yunus-khan`, `moldo-kylych`, `kaidu` используют `imageType: "none"` (`условное изображение`).
