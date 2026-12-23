import { expect, test } from "@playwright/test";
import { commitMsg } from "../src/msx/actions.ts";
import { ids, msgs } from "../src/router/ids.ts";
import { content, exec, expectContent, kp, login, mock, newMsxPage, noNotification, openMsx, press } from "./fixtures.ts";
import { installTimeline, open, panel, selected } from "./flows-kit.ts";

test("MSX: вход при открытом меню, быстрый поиск, точная дорожка и навигация настроек", async ({ browser }, info) => {
  await mock.reset();
  const page = await newMsxPage(browser);
  const shot = async (name: string) => {
    await page.screenshot({ path: info.outputPath(name + ".png") });
  };
  try {
    await openMsx(page);
    await installTimeline(page);
    await expectContent(page, "Введите код");
    const code = await kp(page, k => k.ctx.state.login.state().userCode as string);
    const img = content(page).locator(`img[src*="${code}"]`);
    await expect(img).toBeInViewport({ ratio: 1 });
    await shot("login");
    await login(page);
    await expectContent(page, "Продолжить просмотр");
    await noNotification(page);
    await open(page, ids.search());
    for (const ch of "фил") await exec(page, commitMsg(msgs.searchInput(ch)));
    await expectContent(page, "К подсказкам");
    await page.keyboard.press("F1");
    await expect(panel(page)).toContainText("К подсказкам");
    await page.keyboard.press("Enter");
    await expect(selected(page)).toContainText("Тестовый фильм 1000");
    await shot("search");
    await exec(page, commitMsg(msgs.searchControl("clear")));
    for (const ch of "ццц") await exec(page, commitMsg(msgs.searchInput(ch)));
    await expectContent(page, "К резервному поиску");
    const cdp = await page.context().newCDPSession(page);
    const green = { windowsVirtualKeyCode: 404, nativeVirtualKeyCode: 404, key: "ColorF1Green", code: "ColorF1Green" };
    await cdp.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...green });
    await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...green });
    await cdp.detach();
    await expect(selected(page)).toContainText("Резервный поиск");
    expect(await kp(page, k => k.ctx.state.search.status)).toBe("empty");

    await open(page, ids.item(2004));
    await expectContent(page, "Студия Альфа");
    await page.keyboard.press("F1");
    const choice = panel(page).locator(".selected");
    await expect(choice).toContainText("Отметить просмотренным");
    await page.keyboard.press("ArrowDown");
    await expect(choice).toContainText("Способ воспроизведения");
    await shot("options");
    await page.keyboard.press("Backspace");
    await expect(panel(page)).toBeHidden();
    await press(page, "b_audio", "Студия Альфа");
    await expect(choice).toContainText("стерео");
    for (const sound of ["5.1", "5.1 AC3"]) {
      await page.keyboard.press("ArrowDown");
      await expect(choice).toContainText(sound);
      await page.keyboard.press("Enter");
      await expect(panel(page)).toBeHidden();
      await expect(selected(page)).toBeVisible();
      await press(page, "b_audio", "Студия Альфа");
      await expect(choice).toContainText(sound);
      await expect(choice.locator("i.tvx-icon-check")).toHaveCount(1);
    }
    await shot("sound");
    await page.keyboard.press("Backspace");
    await expect(panel(page)).toBeHidden();
    await open(page, ids.settings());
    await expect(selected(page)).toContainText("Порядок и видимость пунктов меню");
    for (const label of ["секций главной", "Скорость серверов", "CDN-сервер", "Диагностика"]) {
      await page.keyboard.press("ArrowDown");
      await expect(selected(page)).toContainText(label);
    }
    await shot("network");
    await exec(page, "focus:s_uhd");
    await expect(selected(page)).toContainText("4K");
    await page.keyboard.press("ArrowDown");
    await expect(selected(page)).toContainText("Выйти из KinoPub");
    await shot("account");
    await press(page, "s_probe", "Диагностика");
    await expect(selected(page)).toContainText("Связь с KinoPub");
    await shot("diagnostics");
  } finally {
    await page.close();
  }
});
