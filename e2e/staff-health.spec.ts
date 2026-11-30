import { existsSync } from "node:fs";
import { devices, expect, test } from "@playwright/test";
import { ADMIN_STATE, COACH_STATE, newContext } from "./helpers";

// Club health (src/lib/admin/health.ts): every number opens the names behind it, each with a way to contact them, and
// "Message these families" opens a post with them chosen. Reads only; posts nothing. Runs after parent-app.spec.ts
// (its saved admin and coach sign-ins).

const PHONE = { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, baseURL: "http://localhost:3100" };

test("an admin goes from a Club health number to the names, a chat and a message to them all", async ({ browser }) => {
  test.skip(!existsSync(ADMIN_STATE), "run with parent-app.spec.ts: needs its saved admin sign-in");
  const admin = await newContext(browser, { ...PHONE, storageState: ADMIN_STATE });
  const page = await admin.newPage();
  await page.goto("/admin");
  await page.getByRole("link", { name: "Club health" }).first().click();
  await expect(page.getByRole("heading", { name: "Club health" })).toBeVisible();
  for (const title of ["Are families reading?", "Can a notification reach them?", "Who's stopped coming?", "How is everyone paying?"]) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)).toBe(false);

  // A number is a link named with its count; the list it opens has that many rows (or its first 60).
  const stat = page.getByRole("link", { name: /^\d+ not on the app: see who$/ });
  const n = Number((await stat.getAttribute("aria-label"))!.split(" ")[0]);
  await stat.click();
  await expect(page).toHaveURL(/tab=notifications&f=notin/);
  await expect(page.getByRole("heading", { level: 2 })).toContainText(`${n} ${n === 1 ? "family has" : "families have"} never signed in`);
  await expect(page.getByRole("link", { name: /^Open the chat with / })).toHaveCount(Math.min(n, 60));
  await expect(page.getByRole("link", { name: /^WhatsApp / }).first()).toHaveAttribute("href", /^https:\/\/wa\.me\/44\d+$/);
  await page.screenshot({ path: "e2e/.results/screens/club-health-list.png" });

  // The other lists are a tap away, and a list can be messaged as one post with its families chosen.
  await page.getByRole("navigation", { name: "Show by" }).getByRole("link", { name: "Paying" }).click();
  await expect(page).toHaveURL(/tab=payments/);
  await page.getByRole("link", { name: /^No plan: \d+$/ }).click();
  await expect(page).toHaveURL(/tab=payments&f=none/);
  const message = page.getByRole("link", { name: /^Message (this family|these \d+ families)$/ });
  await message.click();
  await expect(page).toHaveURL(/fromList=payments%3Anone/);
  await expect(page.getByText(/Chosen from Club health \(Payments: no plan\)/)).toBeVisible();
  // The list rides along with the post, so the overview can say what happened after it was sent.
  await expect(page.locator('input[name="fromList"]')).toHaveValue("payments:none");
  await expect(page.getByLabel("Headline")).toHaveValue("Choosing how to pay");
  await expect(page.getByText(/^\d+ chosen$/)).not.toHaveText("0 chosen");

  // The spreadsheet has a line per parent.
  const sheet = await page.request.get("/api/admin/health?tab=notifications&f=notin");
  expect(sheet.status()).toBe(200);
  expect((await sheet.text()).split("\n")[0]).toContain("Mobile");
  await admin.close();
});

test("a coach sees Club health for their groups but can't download the list", async ({ browser }) => {
  test.skip(!existsSync(COACH_STATE), "run with parent-app.spec.ts: needs its saved coach sign-in");
  const coach = await newContext(browser, { ...PHONE, storageState: COACH_STATE });
  const page = await coach.newPage();
  await page.goto("/admin/health/parents?tab=attendance&f=quiet");
  await expect(page.getByRole("heading", { name: "Is anyone drifting away?", level: 1 })).toBeVisible();
  // The attendance tab's stages have names, each chip's count is in its name apart from its words, and "All
  // drifting" (where the tab opens) adds up the three stages after the early warning.
  const count = async (name: string) => Number(/: (\d+)$/.exec((await page.getByRole("link", { name: new RegExp(`^${name}: \\d+$`) }).getAttribute("aria-label"))!)![1]);
  await expect(page.getByRole("link", { name: /^All drifting: \d+$/ })).toHaveAttribute("href", /f=3plus/);
  expect(await count("All drifting")).toBe((await count("Not been yet")) + (await count("Gone quiet")) + (await count("Drifting")));
  await expect(page.getByText("Came earlier this season, then missed 5 or more in a row. The most likely to have left.")).toBeVisible();
  // "Only those the app can't reach" narrows the list and takes away the app message, since it wouldn't land.
  await page.getByRole("switch", { name: /^Only those the app can.t reach/ }).click();
  await expect(page).toHaveURL(/reach=no/);
  await expect(page.getByRole("switch", { name: /^Only those the app can.t reach/ })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("link", { name: /^Message (this family|these \d+ families)$/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Download this list as a spreadsheet" })).toHaveCount(0);
  expect((await page.request.get("/api/admin/health?tab=attendance&f=quiet")).status()).toBe(403);
  await coach.close();
});

test("back links go back to where you came from, at the same place; the phone's Back closes More", async ({ browser }) => {
  test.skip(!existsSync(ADMIN_STATE), "run with parent-app.spec.ts: needs its saved admin sign-in");
  const admin = await newContext(browser, { ...PHONE, storageState: ADMIN_STATE });
  const page = await admin.newPage();
  const back = page.locator("main a").first();

  // Opened from the overview, a Club health list says so; opened cold, it names Club health.
  await page.goto("/admin/health/parents?tab=payments&f=none");
  await expect(back).toHaveText("← Club health");
  await page.goto("/admin");
  await page.getByRole("link", { name: /^Is everyone paying\?/ }).click();
  await expect(page).toHaveURL(/\/admin\/health\/parents\?tab=payments/);
  await expect(back).toHaveText("← Overview");
  await back.click();
  await expect(page).toHaveURL(/\/admin$/);

  // A long list keeps its place: open a child far down Families, tap the back link, and the list is where it was.
  await page.goto("/admin/families");
  const child = page.locator('main ul a[href^="/admin/families/"]').nth(10);
  await child.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => scrollY);
  expect(before).toBeGreaterThan(300);
  await child.click();
  await expect(page).toHaveURL(/\/admin\/families\/[0-9a-f-]{36}$/);
  await expect(back).toHaveText("← Families");
  await back.click();
  await expect(page).toHaveURL(/\/admin\/families$/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before - 60);

  // More is a pop-up: the phone's Back closes it and stays on the screen, and leaves nothing behind in history.
  const tabs = page.getByRole("navigation", { name: "Club admin" });
  await tabs.getByText("More", { exact: true }).click();
  await expect(tabs.getByRole("link", { name: /^Sessions/ })).toBeVisible();
  // Its history entry is added a moment after it opens (the menu opens without JavaScript; the entry needs it).
  await expect.poll(() => page.evaluate(() => (history.state as { layer?: number } | null)?.layer)).toBe(1);
  await page.goBack();
  await expect(tabs.getByRole("link", { name: /^Sessions/ })).toHaveCount(0);
  await expect(page).toHaveURL(/\/admin\/families$/);
  await admin.close();
});
