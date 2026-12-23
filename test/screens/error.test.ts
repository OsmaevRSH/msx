import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { AppContext } from "../../src/app/context.ts";
import { KpError } from "../../src/core/errors.ts";
import type { KpErrorCode } from "../../src/core/errors.ts";
import type { MsxContentItem, MsxContentRoot } from "../../src/msx/types.ts";
import { encodeListKey, ids } from "../../src/router/ids.ts";
import { errorScreen, errorText, placeholderScreen } from "../../src/screens/error.ts";
import { TEST_P } from "../helpers/harness.ts";

// Экран и тексты ошибок нужны только ctx.P: полный стенд не поднимается.
const ctx = { P: TEST_P } as AppContext;

const RETRY = "[invalidate:content|reload:content]";
const PROBE = `content:request:interaction:probe@${TEST_P}`;
const LOGIN = `content:request:interaction:login@${TEST_P}`;
const SEARCH = `content:request:interaction:search@${TEST_P}`;

const TEXTS: [KpErrorCode, string][] = [
  ["KP-NET", "Нет связи с KinoPub. Проверьте подключение"],
  ["KP-429", "Слишком много запросов к KinoPub. Подождите минуту и нажмите «Повторить»"],
  ["KP-5XX", "KinoPub не отвечает"],
  ["KP-404", "Тайтл недоступен или удалён из каталога"],
  ["KP-AUTH", "Сессия KinoPub завершена, войдите снова"],
  ["KP-CORS", "KinoPub не разрешает запросы из приложения (CORS)"],
  ["KP-BAD", "Неожиданный ответ KinoPub"],
];

const items = (s: MsxContentRoot): MsxContentItem[] => s.pages?.[0]?.items ?? [];
const buttons = (s: MsxContentRoot): { layout?: string; label?: string; action?: string }[] =>
  items(s).filter((i) => i.type === "button").map((i) => ({ layout: i.layout, label: i.label, action: i.action }));

describe("errorText", () => {
  for (const [code, text] of TEXTS) {
    it(`${code} → «${text}»`, () => {
      assert.deepEqual(errorText(new KpError(code, "x", 500, "d")), { code, text });
    });
  }

  // QA-API-9: 403 — проверка бота Cloudflare или запрет выхода VPN; HTML вместо JSON со статусом ошибки — страница прокси.
  it("KP-BAD with status 403, JSON or an HTML page → «KinoPub отклонил запрос (403). Проверьте доступ к сервису»", () => {
    const text = "KinoPub отклонил запрос (403). Проверьте доступ к сервису";
    assert.deepEqual(errorText(new KpError("KP-BAD", "http-403", 403, "Forbidden")), { code: "KP-BAD", text });
    assert.deepEqual(errorText(new KpError("KP-BAD", "not-json", 403, "text/html")), { code: "KP-BAD", text });
  });

  it("an HTML error page (not-json, status ≥ 400) → «KinoPub ответил страницей ошибки…»; HTML with 200 stays «Неожиданный ответ»", () => {
    const text = "KinoPub ответил страницей ошибки — возможно, мешает VPN или прокси";
    assert.deepEqual(errorText(new KpError("KP-BAD", "not-json", 400, "text/html")), { code: "KP-BAD", text });
    assert.deepEqual(errorText(new KpError("KP-BAD", "not-json", 418)), { code: "KP-BAD", text });
    assert.equal(errorText(new KpError("KP-BAD", "not-json", 200, "text/html")).text, "Неожиданный ответ KinoPub");
    assert.equal(errorText(new KpError("KP-BAD", "http-400", 400)).text, "Неожиданный ответ KinoPub");
  });

  it("classifies non-KpError values like the transport does", () => {
    assert.equal(errorText(new TypeError("Failed to fetch")).code, "KP-NET");
    assert.equal(errorText(new Error("boom")).code, "KP-BAD");
    assert.equal(errorText("weird").code, "KP-BAD");
  });
});

describe("errorScreen (S14)", () => {
  it("KP-NET: reason with the code, «Повторить» re-requests the screen, «Диагностика» opens the probe", () => {
    const s = errorScreen(ctx, new KpError("KP-NET", "offline"), "home");
    assert.equal(s.type, "pages");
    assert.equal(s.cache, false);
    const [info] = items(s);
    assert.deepEqual(
      { type: info?.type, layout: info?.layout, headline: info?.headline, text: info?.text },
      {
        type: "space", layout: "0,0,12,4", headline: "{ico:msx-yellow:warning} Не удалось загрузить",
        text: "Нет связи с KinoPub. Проверьте подключение{br}Код: KP-NET",
      },
    );
    assert.deepEqual(buttons(s), [
      { layout: "0,5,6,1", label: "Повторить", action: RETRY },
      { layout: "6,5,6,1", label: "Диагностика", action: PROBE },
    ]);
  });

  it("KP-AUTH: «Войти» instead of «Повторить»", () => {
    const s = errorScreen(ctx, new KpError("KP-AUTH", "rejected", 401), "item:5");
    assert.match(items(s)[0]?.text ?? "", /^Сессия KinoPub завершена, войдите снова\{br\}Код: KP-AUTH$/);
    assert.deepEqual(buttons(s), [
      { layout: "0,5,6,1", label: "Войти", action: LOGIN },
      { layout: "6,5,6,1", label: "Диагностика", action: PROBE },
    ]);
  });

  // V-41: повтор не вернёт удалённый тайтл, а «Диагностика» тут ни при чём.
  it("KP-404 of a title (card, season): «Назад» first, then «Поиск»; no «Повторить» and no «Диагностика»", () => {
    for (const dataId of ["item:2006", "season:2001:3"]) {
      const s = errorScreen(ctx, new KpError("KP-404", "not-found", 404), dataId);
      assert.match(items(s)[0]?.text ?? "", /^Тайтл недоступен или удалён из каталога\{br\}Код: KP-404$/);
      assert.deepEqual(buttons(s), [
        { layout: "0,5,6,1", label: "Назад", action: "back" },
        { layout: "6,5,6,1", label: "Поиск", action: SEARCH },
      ], dataId);
    }
  });

  it("KP-404 elsewhere (a list, bookmarks, a panel) keeps «Повторить»", () => {
    assert.equal(buttons(errorScreen(ctx, new KpError("KP-404", "x", 404), "bookmarks"))[0]?.action, RETRY);
    assert.equal(buttons(errorScreen(ctx, new KpError("KP-404", "x", 404), "panel:audio:2006:2006001:c"))[0]?.action, "reload:panel");
  });

  // QA-API-10, QA-NAV-7: папку удалили на другом устройстве, подборку убрали — повтор не поможет, а текст про тайтл неверен.
  it("KP-404 of a folder or a collection: its own text, «Назад» and «Поиск»", () => {
    const cases: [string, string][] = [
      [ids.list(encodeListKey({ src: "folder", folder: 999_999 })), "Папка не найдена — возможно, её удалили"],
      [ids.list(encodeListKey({ src: "collection", id: 999_999 })), "Подборка не найдена"],
    ];
    for (const [dataId, text] of cases) {
      const s = errorScreen(ctx, new KpError("KP-404", "not-found", 404), dataId);
      assert.equal(items(s)[0]?.text, `${text}{br}Код: KP-404`, dataId);
      assert.deepEqual(buttons(s), [
        { layout: "0,5,6,1", label: "Назад", action: "back" },
        { layout: "6,5,6,1", label: "Поиск", action: SEARCH },
      ], dataId);
    }
  });

  it("a folder with another error, and KP-404 of other lists or a broken key: the usual text and «Повторить»", () => {
    const folder = ids.list(encodeListKey({ src: "folder", folder: 7 }));
    const down = errorScreen(ctx, new KpError("KP-5XX", "server-error", 502), folder);
    assert.equal(items(down)[0]?.text, "KinoPub не отвечает{br}Код: KP-5XX");
    assert.equal(buttons(down)[0]?.action, RETRY);
    for (const dataId of [ids.list(encodeListKey({ src: "catalog", type: "movie" })), ids.list(encodeListKey({ src: "collections" })), "list:%%%"]) {
      const s = errorScreen(ctx, new KpError("KP-404", "not-found", 404), dataId);
      assert.match(items(s)[0]?.text ?? "", /^Тайтл недоступен или удалён из каталога\{br\}/, dataId);
      assert.equal(buttons(s)[0]?.action, RETRY, dataId);
    }
  });

  it("works without retryDataId (unknown route)", () => {
    const s = errorScreen(ctx, new KpError("KP-BAD", "unknown route"));
    assert.match(items(s)[0]?.text ?? "", /Код: KP-BAD$/);
    assert.equal(buttons(s)[0]?.action, RETRY);
  });

  it("inside a panel: 8 columns wide and «Повторить» reloads the panel", () => {
    const s = errorScreen(ctx, new KpError("KP-5XX", "down", 502), "panel:audio:2001:2001004:c");
    assert.equal(items(s)[0]?.layout, "0,0,8,4");
    assert.deepEqual(buttons(s), [
      { layout: "0,5,4,1", label: "Повторить", action: "reload:panel" },
      { layout: "4,5,4,1", label: "Диагностика", action: PROBE },
    ]);
  });

  it("every page has a focusable item and every action addresses the plugin or MSX itself", () => {
    for (const [code] of TEXTS) {
      const s = errorScreen(ctx, new KpError(code, "x"), "item:5");
      for (const p of s.pages ?? []) assert.ok(p.items.some((i) => i.type !== "space"), code);
      for (const b of buttons(s)) assert.ok([RETRY, "back"].includes(b.action ?? "") || b.action?.endsWith(`@${TEST_P}`), String(b.action));
    }
  });
});

describe("placeholderScreen", () => {
  it("keeps the stage 16 shape", () => {
    assert.deepEqual(placeholderScreen(ctx, "Раздел"), {
      type: "pages", headline: "Раздел", pages: [{ items: [{ type: "space", layout: "0,0,12,2", text: "Раздел в разработке" }] }],
    });
  });
});
