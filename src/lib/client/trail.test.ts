import { describe, expect, it } from "vitest";
import { afterArrive, afterBack, nameFor, wayBack, type Stop } from "./trail";

// The trail of screens behind every back link.

const walk = (...urls: string[]) => urls.reduce<Stop[]>((t, u, i) => afterArrive(t, u, i + 2), []);

describe("the trail of screens", () => {
  it("pushes a new screen, ignores a reload and replaces a screen that took the last one's place", () => {
    let t = walk("/admin", "/admin/families");
    expect(t.map((s) => s.u)).toEqual(["/admin", "/admin/families"]);
    expect(afterArrive(t, "/admin/families", 3)).toBe(t);
    // Search as you type replaces the address: history is no longer.
    t = afterArrive(t, "/admin/families?q=za", 3);
    expect(t.map((s) => s.u)).toEqual(["/admin", "/admin/families?q=za"]);
  });

  it("sees Back even when the screen renders before the browser says so: no new entry, and a screen it came through", () => {
    const t = walk("/admin", "/admin/health/parents?f=3plus", "/admin/families/abc");
    expect(afterArrive(t, "/admin/health/parents?f=3plus", 4).map((s) => s.u)).toEqual(["/admin", "/admin/health/parents?f=3plus"]);
    // Then a new screen from there is pushed as usual.
    expect(afterArrive(afterArrive(t, "/admin/health/parents?f=3plus", 4), "/admin/coming", 4).map((s) => s.u)).toEqual(["/admin", "/admin/health/parents?f=3plus", "/admin/coming"]);
  });

  it("is cut back to the screen the phone's Back lands on, and starts again from one it never saw", () => {
    const t = walk("/admin", "/admin/families", "/admin/families/abc");
    expect(afterBack(t, "/admin/families", 4).map((s) => s.u)).toEqual(["/admin", "/admin/families"]);
    // A pop-up closing pops on the same address: nothing changes.
    expect(afterBack(t, "/admin/families/abc", 4)).toBe(t);
    expect(afterBack(t, "/coach", 4).map((s) => s.u)).toEqual(["/coach"]);
  });
});

describe("where a back link goes", () => {
  it("goes back to the list it was opened from, filters and all, under the link's own name", () => {
    const t = walk("/admin/families?need=contract", "/admin/families/abc");
    expect(wayBack(t, "/admin/families")).toEqual({ url: "/admin/families?need=contract", steps: 1, label: null });
  });

  it("names the screen it really came from when that isn't the one the link was written for", () => {
    expect(wayBack(walk("/admin", "/admin/families/abc"), "/admin/families")).toEqual({ url: "/admin", steps: 1, label: "Overview" });
    expect(wayBack(walk("/admin", "/admin/health/parents?tab=attendance&f=3plus"), "/admin/health")).toMatchObject({ label: "Overview" });
    expect(wayBack(walk("/news", "/pass"), "/friday")).toMatchObject({ url: "/news", label: "Home" });
  });

  it("steps over this screen's own earlier addresses (a saved form, a changed filter, a #section)", () => {
    const t = walk("/admin/sessions", "/admin/health/attendance", "/admin/health/attendance?aim=saved", "/admin/health/attendance?aim=saved#aim");
    expect(wayBack(t, "/admin")).toEqual({ url: "/admin/sessions", steps: 3, label: "Sessions" });
  });

  it("is the plain link when opened cold, or when the screen before has no name", () => {
    expect(wayBack([], "/admin")).toBeNull();
    expect(wayBack(walk("/admin/families/abc"), "/admin/families")).toBeNull();
    expect(wayBack(walk("/privacy", "/player/settings"), "/player")).toBeNull();
  });

  it("has a name for every tab and the screens people come from most", () => {
    for (const [path, name] of [["/admin", "Overview"], ["/coach", "Register"], ["/admin/messages/family/x", "Chat"], ["/news", "Home"], ["/friday", "Sessions"], ["/checklist", "To-do"], ["/player", "Family"], ["/player/settings", "Settings"]] as const) {
      expect(nameFor(path)).toBe(name);
    }
    expect(nameFor("/sign-in")).toBeNull();
  });
});
