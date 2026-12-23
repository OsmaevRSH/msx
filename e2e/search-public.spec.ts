import { expect, test } from "@playwright/test";
import { commitMsg } from "../src/msx/actions.ts";
import { ids, msgs } from "../src/router/ids.ts";
import { content, exec, expectContent, kp, login, mock, newMsxPage, openMsx } from "./fixtures.ts";
import { installTimeline, open } from "./flows-kit.ts";

test("S7: резервный поиск с пульта через публичные подсказки KinoPub", async ({ browser }) => {
  test.skip(process.env.KP_LIVE_SEARCH !== "1", "Публичный сервис получает фиксированный запрос «матрица»");
  await mock.reset();
  const page = await newMsxPage(browser);
  try {
    await openMsx(page);
    await installTimeline(page);
    await login(page);
    await open(page, ids.search());
    for (const ch of "матрица") await exec(page, commitMsg(msgs.searchInput(ch)));
    await expectContent(page, "Резервный поиск");
    const focus = content(page).locator(".app-main-content-item.selected");
    for (let i = 0; i < 13 && !(await focus.textContent({ timeout: 2000 }))?.includes("Резервный поиск"); i++) {
      await page.keyboard.press("ArrowRight");
    }
    await expect(focus).toContainText("Резервный поиск");
    await page.keyboard.press("Enter");
    await expect.poll(() => kp(page, k => k.ctx.state.search.status)).toBe("suggestions");
    await expectContent(page, /Матрица/);
  } finally {
    await page.close();
  }
});
