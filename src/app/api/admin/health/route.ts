import { healthRows, healthSheet, loadHealth, readFilter, readTab } from "@/lib/admin/health";
import { getCurrentUser } from "@/lib/auth/session";
import { asUser } from "@/lib/db";
import { AGE_GROUPS } from "@/lib/domain";
import { toCsv } from "@/lib/exports/csv";

// A Club health list as a spreadsheet, for admins (it holds parents' contact details, so coaches can't).
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user?.staff || user.staff.role !== "admin") return new Response("Only club admins can download this.", { status: 403 });
  const url = new URL(request.url);
  const tab = readTab(url.searchParams.get("tab"));
  const filter = readFilter(tab, url.searchParams.get("f"));
  const group = AGE_GROUPS.find((g) => g === url.searchParams.get("group")) ?? null;
  const facts = await asUser(user.id, (tx) => loadHealth(tx, group ? [group] : AGE_GROUPS));
  const [header, ...rows] = healthSheet(healthRows(facts, tab, filter));
  return new Response(toCsv(header, rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="deen-squad-${tab}-${filter}-${facts.today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
