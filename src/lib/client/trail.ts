// The screens a person has come through in this tab, newest last, so a back link can take them to where they
// actually came from (with its filters and scroll position) instead of always to a fixed parent screen.
//
// It mirrors the browser's own history: a new screen is pushed, a replaced one (search as you type) replaces the
// top, and the phone's Back cuts the trail back to the screen it lands on. Kept in sessionStorage (one tab, gone
// when it closes). Pure helpers here; `Trail` keeps it up to date and `BackLink` reads it.

export type Stop = { u: string; n: number };

export const TRAIL_KEY = "ds-trail";
export const TRAIL_EVENT = "ds-trail";
const MAX = 40;
/** Browsers stop counting history entries here, so equal lengths no longer mean "replaced". */
const HISTORY_CAP = 50;

export const pathOf = (u: string) => u.split(/[?#]/)[0];

/** The trail after arriving at `u` by a link, a redirect or a replace (not by Back: see `afterBack`). */
export function afterArrive(trail: Stop[], u: string, historyLength: number): Stop[] {
  const top = trail.at(-1);
  if (!top) return [{ u, n: historyLength }];
  if (top.u === u) return trail;
  if (historyLength === top.n && historyLength < HISTORY_CAP) {
    // No new history entry. Back to a screen on the trail (Next renders it before any popstate listener of ours
    // can run, so it's caught here), else this screen took the last one's place.
    const i = trail.map((s) => s.u).lastIndexOf(u);
    return i === -1 ? [...trail.slice(0, -1), { u, n: historyLength }] : trail.slice(0, i + 1);
  }
  return [...trail, { u, n: historyLength }].slice(-MAX);
}

/** The trail after the browser's Back (or Forward) landed on `u`. */
export function afterBack(trail: Stop[], u: string, historyLength: number): Stop[] {
  if (trail.at(-1)?.u === u) return trail;
  const i = trail.map((s) => s.u).lastIndexOf(u);
  // Not a screen we came through (Forward, or a trail from before a reload): start again from here.
  return i === -1 ? [{ u, n: historyLength }] : trail.slice(0, i + 1);
}

// What each screen is called in a back link. First match wins.
const NAMES: [RegExp, string][] = [
  [/^\/admin$/, "Overview"],
  [/^\/admin\/health\/attendance/, "Attendance"],
  [/^\/admin\/health/, "Club health"],
  [/^\/admin\/families\/(import|invite|teamfeepay)/, "Families"],
  [/^\/admin\/families\/[^/]+/, "Family"],
  [/^\/admin\/families/, "Families"],
  [/^\/admin\/messages\/family\//, "Chat"],
  [/^\/admin\/messages/, "Inbox"],
  [/^\/admin\/news\/[^/]+/, "Announcement"],
  [/^\/admin\/news/, "Announcements"],
  [/^\/admin\/sessions\/[^/]+\/totals/, "Session totals"],
  [/^\/admin\/sessions/, "Sessions"],
  [/^\/admin\/coming/, "Who's coming"],
  [/^\/admin\/notifications/, "Notifications"],
  [/^\/admin\/parents/, "Parents"],
  [/^\/admin\/app-use/, "App use"],
  [/^\/admin\/staff/, "Staff"],
  [/^\/admin\/shop/, "Shop"],
  [/^\/admin\/wellbeing/, "Wellbeing"],
  [/^\/admin\/trials/, "Trials"],
  [/^\/admin\/assistant/, "Assistant"],
  [/^\/admin\/sponsors/, "Sponsors"],
  [/^\/admin\/community/, "Community"],
  [/^\/coach$/, "Register"],
  [/^\/coach\/awards\/rewards/, "Rewards"],
  [/^\/coach\/awards\/[^/]+/, "Player"],
  [/^\/coach\/awards/, "Points and stars"],
  [/^\/coach\/plans/, "Session plans"],
  [/^\/coach\/practice/, "Practice sheets"],
  [/^\/coach\/incidents/, "Incidents"],
  [/^\/coach\/ratings/, "Ratings"],
  [/^\/news$/, "Home"],
  [/^\/friday$/, "Sessions"],
  [/^\/checklist$/, "To-do"],
  [/^\/shop\/basket/, "Basket"],
  [/^\/shop\/orders/, "Orders"],
  [/^\/shop/, "Club shop"],
  [/^\/player\/settings/, "Settings"],
  [/^\/player$/, "Family"],
  [/^\/messages/, "Messages"],
  [/^\/pass/, "QR codes"],
  [/^\/community/, "Community"],
  [/^\/sponsors/, "Sponsors"],
  [/^\/practice/, "Practice"],
];

export const nameFor = (path: string) => NAMES.find(([re]) => re.test(path))?.[1] ?? null;

export type Way = { url: string; steps: number; label: string | null };

/**
 * Where a back link should really go: the last screen on the trail that isn't this one (a form that saved and
 * came back to itself, or a filter changed on this screen, are skipped), how many history entries back that is,
 * and what to call it. `label` is null when it's the screen the link already names. Null when there's nowhere on
 * the trail to go, or the screen has no name to show: then the link is just its plain href.
 */
export function wayBack(trail: Stop[], href: string): Way | null {
  const here = trail.at(-1);
  if (!here) return null;
  let i = trail.length - 2;
  while (i >= 0 && pathOf(trail[i].u) === pathOf(here.u)) i--;
  if (i < 0) return null;
  const to = trail[i];
  const steps = trail.length - 1 - i;
  if (pathOf(to.u) === pathOf(href)) return { url: to.u, steps, label: null };
  const name = nameFor(pathOf(to.u));
  return name ? { url: to.u, steps, label: name } : null;
}

export function readTrail(): Stop[] {
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem(TRAIL_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((s): s is Stop => typeof s?.u === "string" && typeof s?.n === "number") : [];
  } catch {
    return [];
  }
}

export function writeTrail(trail: Stop[]): void {
  try {
    sessionStorage.setItem(TRAIL_KEY, JSON.stringify(trail));
  } catch {
    // Private mode or full storage: back links fall back to their plain href.
  }
  window.dispatchEvent(new Event(TRAIL_EVENT));
}
