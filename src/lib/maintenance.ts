// Maintenance mode (28 Nov 2026, for the database move to Europe): with the Railway variable MAINTENANCE_MODE=1 the proxy
// answers every request except /api/health with this page and a 503, so nothing is written to a database that is being
// copied. Turning it off is removing the variable (Railway redeploys on a variable change).

/** Whether maintenance mode is on. Only exactly "1" or "true" counts, so a stray value never takes the app down. */
export function maintenanceOn(value: string | undefined = process.env.MAINTENANCE_MODE): boolean {
  return value === "1" || value === "true";
}

/** Paths that still answer during maintenance: the health check (uptime monitors, Railway's own check). */
export function passesMaintenance(pathname: string): boolean {
  return pathname === "/api/health";
}

/** The page shown while maintenance is on. Plain HTML with its own styles: the app's CSS may not load. */
export const MAINTENANCE_HTML = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Deen Squad: back in a few minutes</title>
<style>
:root{color-scheme:light dark}
body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;background:#f7f4ee;color:#14201a;padding:24px;box-sizing:border-box}
main{max-width:420px;text-align:center}
h1{font-size:24px;line-height:1.25;margin:16px 0 8px}
p{margin:0 0 12px;color:#4a5750}
.ball{width:56px;height:56px;margin:0 auto;border-radius:50%;background:#1d4a2c}
@media (prefers-color-scheme:dark){body{background:#0f1a13;color:#ecefe9}p{color:#a9b5ad}.ball{background:#6cc47a}}
</style>
</head>
<body>
<main>
<div class="ball" aria-hidden="true"></div>
<h1>Back in a few minutes</h1>
<p>We're moving the Deen Squad app to a new home in Europe. Nothing you've saved is lost.</p>
<p>Please try again shortly.</p>
</main>
</body>
</html>`;
