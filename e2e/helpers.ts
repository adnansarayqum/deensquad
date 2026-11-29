import { readFileSync } from "node:fs";
import { expect, type Browser, type Locator, type BrowserContext, type BrowserContextOptions, type Page } from "@playwright/test";

// Shared by the e2e specs. Screenshots land in e2e/.results/screens.

export const shot = (name: string) => `e2e/.results/screens/${name}.png`;
export const OUTBOX = "e2e/.results/outbox.jsonl";
/** The second server's (analytics on, port 3101; playwright.config.ts) emails. */
export const ANALYTICS_OUTBOX = "e2e/.results/outbox-analytics.jsonl";
// Signed-in browser state saved by earlier tests, so the desktop dashboard test doesn't use up more
// codes (each address may only ask for five an hour, and the admin has used all five by then).
export const ADMIN_STATE = "e2e/.results/admin-state.json";
export const COACH_STATE = "e2e/.results/coach-state.json";
/** The install gate tests' parent sign-in (e2e/parent-install-gate.spec.ts). */
export const GATE_PARENT_STATE = "e2e/.results/gate-parent-state.json";
/** The family that signs up in e2e/parent-your-data.spec.ts. */
export const YOUR_DATA_PARENT_STATE = "e2e/.results/your-data-parent-state.json";
/** The family with a daughter in Girls (e2e/parent-girls.spec.ts). */
export const GIRLS_PARENT_STATE = "e2e/.results/girls-parent-state.json";
/** The parent of Isa (U7), chosen for a message in e2e/staff-news-chosen.spec.ts. */
export const CHOSEN_PARENT_STATE = "e2e/.results/chosen-parent-state.json";
/** The parent of Yunus (U7), whose ratings and report are shown in e2e/staff-ratings.spec.ts. */
export const RATINGS_PARENT_STATE = "e2e/.results/ratings-parent-state.json";
// All seven are deleted at the start of every run (e2e/global-setup.ts).

export function latestCode(email: string, outbox = OUTBOX): string {
  const lines = readFileSync(outbox, "utf8").trim().split("\n").map((l) => JSON.parse(l) as { to: string; subject: string; text: string });
  const mail = lines.filter((m) => m.to === email).at(-1);
  const code = mail?.subject.match(/^(\d{6})/)?.[1];
  if (!code) throw new Error(`No code emailed to ${email}`);
  return code;
}

/** Leaves the page first: an in-flight prefetch can otherwise re-set the session cookie after it's cleared. */
export async function switchUser(page: Page) {
  await page.goto("about:blank");
  // The staff shell prefetches its menu's pages; a prefetch still in flight can set the old session cookie
  // again after it's cleared (each response refreshes the sliding session). Clear until it stays gone.
  const context = page.context();
  for (let quiet = 0, tries = 0; quiet < 2 && tries < 20; tries++) {
    await context.clearCookies();
    await page.waitForTimeout(250);
    quiet = (await context.cookies()).length === 0 ? quiet + 1 : 0;
  }
}

export async function signIn(page: Page, email: string, outbox = OUTBOX) {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page).toHaveURL(/\/sign-in\/code$/);
  await page.getByLabel("6-digit code").fill(latestCode(email, outbox));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/sign-in/);
}

/**
 * The phone-sized test browser would otherwise get the parent screens' "add to home screen" step
 * (src/components/InstallGate.tsx) on every visit. Marks it dismissed for the session on every page, so
 * it stays out of the way. Only the install gate tests leave it out.
 */
export async function skipInstallGate(context: BrowserContext) {
  await context.addInitScript(() => {
    try {
      sessionStorage.setItem("ds-install-gate-dismissed", "1");
    } catch {}
  });
}

/** A new browser context with the install gate out of the way, like the default one. */
export async function newContext(browser: Browser, options?: BrowserContextOptions) {
  const context = await browser.newContext(options);
  await skipInstallGate(context);
  return context;
}

/**
 * Opens a card folded on phones (FoldCard in src/components/admin/bits.tsx: Add sessions, Add a coach or admin).
 * Folded at every size, so the list is on the first screen; nothing to tap once it's open.
 */
export async function unfold(page: Page, id: string) {
  const toggle = page.locator(`label[for="${id}"]`);
  // The page may still be showing its loading screen (staff pages have had one since 27 Nov 2026): wait for the
  // card itself, or a check made too early finds nothing to open and the form stays folded.
  await toggle.waitFor({ state: "visible", timeout: 10_000 }).catch(() => {});
  if ((await toggle.isVisible()) && !(await page.locator(`#${id}`).isChecked())) await toggle.click();
}

/** News: open the post form if it's folded, Preview, then Post to parents (the form asks for a preview first). */
export async function previewAndPost(page: Page) {
  await page.getByRole("button", { name: "Preview" }).click();
  await page.getByRole("button", { name: "Post to parents" }).click();
}

/** Admin → Staff on a phone: open a person's folded controls (on a computer they're always in the table). */
export async function editStaff(page: Page, name: string) {
  const summary = page.locator("summary", { hasText: `Edit ${name}` });
  // The open attribute is "" when open (falsy), so test for it being there at all.
  if ((await summary.isVisible()) && (await summary.locator("xpath=..").getAttribute("open")) === null) await summary.click();
}

/** Admin: approve a child a parent added (migration 0047), found by name on Families' "Waiting for approval" list. */
export async function approveChild(page: Page, fullName: string) {
  await page.goto(`/admin/families?need=approve&q=${encodeURIComponent(fullName)}`);
  await page.getByRole("link", { name: fullName }).filter({ visible: true }).first().click();
  await page.getByRole("button", { name: `Approve ${fullName}` }).click();
  await expect(page.getByText(/is approved\. Their family can now see/)).toBeVisible();
}

/**
 * Waits until the page's script has taken over this element (React has hydrated it). Until then a link or form does
 * what the browser does on its own, so a test of what the script adds (a message on the screen instead of a failed
 * download, say) can pass or fail by how fast the page happened to wake up. Not a pause: it returns as soon as it's so.
 */
export async function whenLive(target: Locator) {
  await expect.poll(() => target.evaluate((el) => Object.keys(el).some((key) => key.startsWith("__reactProps")))).toBe(true);
}
