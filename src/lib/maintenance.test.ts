import { describe, expect, it } from "vitest";
import { MAINTENANCE_HTML, maintenanceOn, passesMaintenance } from "./maintenance";

describe("maintenance mode", () => {
  it("is on only for 1 or true", () => {
    expect(maintenanceOn("1")).toBe(true);
    expect(maintenanceOn("true")).toBe(true);
    for (const v of [undefined, "", "0", "false", "yes", "TRUE "]) expect(maintenanceOn(v)).toBe(false);
  });

  it("lets only the health check through", () => {
    expect(passesMaintenance("/api/health")).toBe(true);
    for (const p of ["/", "/news", "/admin", "/api/cron/chase", "/sign-in", "/api/health/x"]) expect(passesMaintenance(p)).toBe(false);
  });

  it("says when to come back and that nothing is lost", () => {
    expect(MAINTENANCE_HTML).toContain("Back in a few minutes");
    expect(MAINTENANCE_HTML).toContain("Nothing you've saved is lost");
  });
});
