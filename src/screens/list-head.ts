import type { AppContext } from "../app/context.ts";
import type { KpErrorCode } from "../core/errors.ts";
import { fmtCount } from "../core/format.ts";
import { chain, panelAction } from "../msx/actions.ts";
import type { MsxContentItem, MsxContentRoot } from "../msx/types.ts";
import { ids } from "../router/ids.ts";
import type { ListKey } from "../router/ids.ts";

// Шапка списка S5: заголовок, `extension` и опции красной кнопки (Plan B S6). Экран, открытый из меню, MSX подписывает
// пунктом меню вместо `headline`, а `extension` не трогает: сортировка, фильтры, жанр и число найденного — там (V-09,
// V-11, спец. §11.5).

export const DEFAULT_SORT = "-updated";
/** Подборки — по умолчанию новые, как «Последние» у Kodi и «Новые» у других клиентов (research kinopub-api §6.1). */
export const COLLECTION_SORT = "-created";
/**
 * Разделы меню, заданные жанром (research kinopub-api §6.4, конфиг PWA): «Мультфильмы» — 23, «Аниме» — 25, «Стендап» —
 * 101. Список с таким жанром называется разделом, название жанра не запрашивается.
 */
export const SECTION_GENRES: Readonly<Record<string, string>> = { 23: "Мультфильмы", 25: "Аниме", 101: "Стендап" };
/** «4K» в меню — каталог с качеством «не ниже 4K» (`quality=4`, research kinopub-api §6.1). */
export const UHD_QUALITY = "4";

export type Shelf = "fresh" | "popular" | "hot";
export const SHELVES: readonly Shelf[] = ["fresh", "popular", "hot"];
export const isShelf = (src: string): src is Shelf => (SHELVES as readonly string[]).includes(src);
/**
 * Вкладки полок (research kinopub-api §6.1): `type` полке обязателен, других фильтров у неё нет — разделов-жанров
 * («Мультфильмы», «Аниме») здесь быть не может. Типы — как у полок PWA (`home_blocks_shortcut`) и 3D Kodi; «Все типы» —
 * список через запятую, полка сводит его в одну ленту (kinopub-gui `methods.go:150`).
 */
export const SHELF_TYPES = ["movie", "serial", "documovie", "docuserial", "concert", "tvshow", "3d", "all"] as const;
export const SHELF_TYPE = "movie";
const ALL_TYPES = "movie,serial,concert,documovie,docuserial,tvshow";
/** Тип для `/v1/genres` — первый тип ключа; без типа («4K») — жанры фильмов: пустой `type=` не отправляется (QA-NAV-10). */
export const genreType = (k: ListKey): string => (k.type ?? "").split(",")[0] || SHELF_TYPE;
/** `type` запроса полки по вкладке. */
export const shelfQueryType = (t: string): string => (t === "all" ? ALL_TYPES : t);
const SHELF_KEY = "shelf";
const shelfPrefs = (ctx: AppContext): Record<string, unknown> => ctx.store.get<Record<string, unknown>>("cfg", SHELF_KEY) ?? {};

/** Вкладка полки из меню — выбранная раньше (`kp.cfg.shelf`), иначе «Фильмы». */
export function shelfType(ctx: AppContext, src: Shelf): string {
  const t = shelfPrefs(ctx)[src];
  return typeof t === "string" && (SHELF_TYPES as readonly string[]).includes(t) ? t : SHELF_TYPE;
}

/** Запомнить вкладку полки; «Фильмы» — умолчание, не хранится. */
export function setShelfType(ctx: AppContext, src: Shelf, t: string): void {
  const { [src]: _, ...rest } = shelfPrefs(ctx);
  const out = t === SHELF_TYPE ? rest : { ...rest, [src]: t };
  ctx.store.set("cfg", SHELF_KEY, Object.keys(out).length > 0 ? out : undefined);
}

const T = {
  catalog: "Каталог",
  uhd: "4K",
  bookmarks: "Закладки",
  similar: "Похожие",
  history: "История",
  collections: "Подборки",
  collection: "Подборка",
  sortFilters: "Сортировка и фильтры",
  sort: "Сортировка",
  genre: "Жанр",
  type: "Тип",
  allGenres: "все жанры",
  options: "{ico:msx-red:stop}",
};

/**
 * Пометка данных из кэша по причине сбоя (QA-API-12): KinoPub не отвечает — «нет связи», 429 — «KinoPub занят», любой
 * другой ответ (5xx, 404…) — «не обновлено». Общая для списков, главной, «Я смотрю», «Закладок» и «Спорта».
 */
export const offlineMark = (code: KpErrorCode | undefined): string =>
  code === undefined ? "" : `{ico:msx-yellow:history} ${code === "KP-NET" ? "нет связи" : code === "KP-429" ? "KinoPub занят" : "не обновлено"}`;

const OPTION: MsxContentItem = { type: "control", layout: "0,0,8,1" };
/** Опции экрана строками `control` 8×1: красная кнопка списков и полок (S5), главной (S4) и поиска (S7). */
export const controlOptions = (headline: string, items: MsxContentItem[]): MsxContentRoot => ({ headline, template: OPTION, items });

export const SORTS: { id: string; title: string }[] = [
  { id: "-updated", title: "Обновлённые" },
  { id: "-created", title: "Новые на сайте" },
  { id: "-kinopoisk_rating", title: "Рейтинг КП" },
  { id: "-imdb_rating", title: "IMDb" },
  { id: "-views", title: "Популярные" },
  { id: "-year", title: "Год" },
];
/** Сортировки подборок — как вкладки Kodi: «Последние», «Горячие» (`watchers`), «Популярные» (`views`). */
export const COLLECTION_SORTS: { id: string; title: string }[] = [
  { id: COLLECTION_SORT, title: "Новые" },
  { id: "-watchers", title: "Горячие" },
  { id: "-views", title: "Популярные" },
];

const TYPE_TITLES: Readonly<Record<string, string>> = {
  movie: "Фильмы",
  serial: "Сериалы",
  "movie,serial": "Фильмы и сериалы",
  "documovie,docuserial": "Документальное",
  documovie: "Документальные фильмы",
  docuserial: "Документальные сериалы",
  tvshow: "ТВ-шоу",
  concert: "Концерты",
  "3D": "3D",
  "3d": "3D",
  all: "Все типы",
};
/** Короткие подписи вкладок в панели (две колонки), как разделы PWA. */
const SHORT: Readonly<Record<string, string>> = { documovie: "Док. фильмы", docuserial: "Док. сериалы" };
export const shelfTypeTitle = (t: string): string => SHORT[t] ?? TYPE_TITLES[t] ?? t;

const SHELF_TITLES: Readonly<Record<Shelf, string>> = { fresh: "Новинки", popular: "Популярное", hot: "Горячее" };
/** Полки главной (V-08): список «Показать все» называется так же, как полка. */
const SHELF_NAMES: Readonly<Record<Shelf, Readonly<Record<string, string>>>> = {
  fresh: { movie: "Новые фильмы", serial: "Новые сериалы" },
  popular: { movie: "Популярные фильмы", serial: "Популярные сериалы" },
  hot: { movie: "Горячее: фильмы", serial: "Горячее: сериалы" },
};

type Forms = readonly [string, string, string];
export const FILMS: Forms = ["фильм", "фильма", "фильмов"];
export const SERIALS: Forms = ["сериал", "сериала", "сериалов"];
const PCS: Forms = ["шт.", "шт.", "шт."];
/** Чего «1 234» в `extension`; смешанные разделы и папки — «шт.», как у плиток папок. */
const NOUNS: Readonly<Record<string, Forms>> = {
  movie: FILMS, documovie: FILMS, "3D": FILMS, "3d": FILMS, serial: SERIALS, docuserial: SERIALS,
  concert: ["концерт", "концерта", "концертов"], tvshow: ["шоу", "шоу", "шоу"],
};
const COLLECTIONS: Forms = ["подборка", "подборки", "подборок"];

/** Раздел меню, заданный жанром (`SECTION_GENRES`); иначе `undefined`. */
export const sectionGenre = (genre: string | undefined): string | undefined =>
  genre !== undefined && Object.prototype.hasOwnProperty.call(SECTION_GENRES, genre) ? SECTION_GENRES[genre] : undefined;

/** Раздел «4K» — каталог без типа с `quality=4`; с типом 4K — фильтр раздела типа (спец. §11.5). */
const section = (k: ListKey): string =>
  sectionGenre(k.genre) ?? (k.quality === UHD_QUALITY && !k.type ? T.uhd : TYPE_TITLES[k.type ?? ""] ?? T.catalog);

const sortsOf = (k: ListKey): { id: string; title: string }[] => (k.src === "collections" ? COLLECTION_SORTS : SORTS);
const sortOf = (k: ListKey): { id: string; title: string } | undefined =>
  sortsOf(k).find((s) => s.id === (k.sort || (k.src === "collections" ? COLLECTION_SORT : DEFAULT_SORT)));

/**
 * Полка главной и её список «Показать все»: «Новые фильмы», «Горячее: сериалы»; другие типы — «Новинки · Концерты»,
 * «Новинки · Все типы»; без типа — пункт меню: «Новинки», «Популярное», «Горячее».
 */
export function shelfTitle(src: Shelf, type?: string): string {
  if (!type) return SHELF_TITLES[src];
  return SHELF_NAMES[src][type] ?? `${SHELF_TITLES[src]} · ${section({ src, type })}`;
}

/**
 * «Фильмы · Обновлённые», «Новые фильмы», «Закладки», «Похожие», «Подборки · Новые». Название жанра, папки и подборки
 * добавляет экран.
 */
export function listTitle(k: ListKey): string {
  switch (k.src) {
    case "catalog":
    case "collections": {
      const sort = sortOf(k);
      const head = k.src === "catalog" ? section(k) : T.collections;
      return sort === undefined ? head : `${head} · ${sort.title}`;
    }
    case "fresh":
    case "popular":
    case "hot":
      return shelfTitle(k.src, k.type);
    case "folder":
      return T.bookmarks;
    case "similar":
      return T.similar;
    case "history":
      return T.history;
    case "collection":
      return T.collection;
  }
}

/** Красная кнопка: у каталога — сортировка и жанр, у полок — тип, у подборок — сортировка; у остальных её нет. */
const filtered = (k: ListKey): boolean => k.src === "catalog" || k.src === "collections" || isShelf(k.src);
const sorted = (k: ListKey): boolean => k.src === "catalog" || k.src === "collections";

/** Выбранный жанр: название из справочника, раздел меню у его жанра («Мультфильмы»); без жанра — `undefined`. */
function genreOf(k: ListKey, genre: string | undefined): string | undefined {
  if (!k.genre) return undefined;
  return sectionGenre(k.genre) ?? genre ?? T.genre;
}

/**
 * Что шапка знает о списке: название жанра, подписи фильтров (`filterTokens`, спец. §11.5), всего найдено (`pagination`)
 * и ответ из кэша без сети.
 */
export interface ListHead { genre?: string; filters?: string[]; total?: number; offline?: KpErrorCode | undefined }

/**
 * «{■} Рейтинг КП · Драма · 1 234 фильма»; с фильтрами — «{■} 2010-е · КП ≥ 7 · Драма · 47 фильмов»: MSX обрезает
 * `extension` по ширине (~32 знака при 1080p), поэтому сортировку при фильтрах показывает только панель красной кнопки;
 * «{■} Сериалы · 48 сериалов» у полки, «2 шт.» у папки.
 */
export function listExtension(k: ListKey, h: ListHead): string | undefined {
  const parts: string[] = [...(h.filters ?? [])];
  if (k.src === "catalog") parts.unshift("Фильтры");
  else if (sorted(k) && parts.length === 0) parts.push(sortOf(k)?.title ?? "");
  const genre = isShelf(k.src) ? TYPE_TITLES[k.type ?? ""] : genreOf(k, h.genre);
  if (genre !== undefined) parts.push(genre);
  // У «Похожих» одна порция без настоящей `pagination`, а в «Истории» `total_items` считает просмотры серий, а не тайтлы.
  if (h.total !== undefined && h.total > 0 && k.src !== "similar" && k.src !== "history") {
    parts.push(fmtCount(h.total, k.src === "collections" ? COLLECTIONS : NOUNS[k.type ?? ""] ?? PCS));
  }
  const text = parts.filter((s) => s !== "").join(" · ");
  const out = [filtered(k) ? `${T.options} ${text}` : text, offlineMark(h.offline)].filter((s) => s !== "");
  return out.length > 0 ? out.join("  ") : undefined;
}

/**
 * Красная кнопка (Plan B S6, V-12): в пунктах — текущие значения; пункт сначала закрывает опции (`back`), а выбор в
 * панели сортировки закрывает и её — после выбора над списком не остаётся панелей. У полки и каталога один пункт с
 * `key: "red"` (Option Shortcut): красная кнопка сразу открывает панель — вкладок полки или «Сортировка и фильтры»
 * каталога (`screens/filters.ts`; строки там, а не в опциях: опции — часть ответа списка, а окну 96 плиток «Фильмов»
 * до 32 КБ не хватает и 1 КБ). Там `back` ушёл бы со списка, поэтому опции закрывает `cleanup` — без них он ничего не
 * делает (проверено в web MSX 0.1.167: и красной, и через опции панель одна).
 */
export function filterOptions(ctx: AppContext, key: string, k: ListKey): MsxContentRoot | undefined {
  if (!filtered(k)) return undefined;
  const shortcut = (type: string, id: string, icon: string, label: string, headline: string): MsxContentRoot =>
    controlOptions(headline, [{ id, icon, label, key: "red", action: chain(["cleanup", panelAction(ctx.P, ids.panel(type, key))]) }]);
  if (isShelf(k.src)) return shortcut("type", "o_type", "category", `${T.type}: ${shelfTypeTitle(k.type ?? "")}`, T.type);
  if (k.src === "catalog") return shortcut("filters", "o_filters", "tune", T.sortFilters, T.sortFilters);
  const open = chain(["back", panelAction(ctx.P, ids.panel("sort", key))]);
  return controlOptions(T.sort, [{ id: "o_sort", icon: "sort", label: `${T.sort}: ${sortOf(k)?.title ?? ""}`, action: open }]);
}

/** «Сортировка: …» и «Жанр: …» панели «Сортировка и фильтры» каталога (`screens/filters.ts`). */
export const sortGenreLabels = (k: ListKey, genre: string | undefined): [string, string] =>
  [`${T.sort}: ${sortOf(k)?.title ?? ""}`, `${T.genre}: ${genreOf(k, genre) ?? T.allGenres}`];

/** Сортировки панели S6 для ключа списка и текущая. */
export function sortChoices(k: ListKey): { sorts: { id: string; title: string }[]; cur: string | undefined } {
  return { sorts: sortsOf(k), cur: sortOf(k)?.id };
}
