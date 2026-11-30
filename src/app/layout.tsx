import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import "@fontsource/bebas-neue/400.css";
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "@fontsource/dm-sans/700.css";
import "@fontsource/dm-sans/800.css";
import "./globals.css";
import { Analytics } from "@/components/observability/Analytics";
import { MonitoringUser } from "@/components/observability/MonitoringUser";
import { ClientErrorReporter } from "@/components/observability/ClientErrorReporter";
import { Trail } from "@/components/Trail";
import { getCurrentUser } from "@/lib/auth/session";
import { analyticsConfig, SENTRY_CLIENT_ON } from "@/lib/observability/config";
import { monitoringUser } from "@/lib/observability/user";
import { THEME_SCRIPT } from "@/lib/theme/theme";
import { STARTUP_IMAGES } from "@/lib/splash";

export const metadata: Metadata = {
  title: { default: "Deen Squad", template: "%s · Deen Squad" },
  description: "The Deen Squad Football Academy parent app: club news, Friday availability, your child's checklist and progress.",
  applicationName: "Deen Squad",
  appleWebApp: { capable: true, title: "Deen Squad", statusBarStyle: "black-translucent", startupImage: STARTUP_IMAGES },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#1f3d27" },
    { media: "(prefers-color-scheme: dark)", color: "#0b150e" },
  ],
  // Says the app has its own dark look, so Android browsers that darken websites (Chrome's "dark theme for sites",
  // Samsung Internet's dark mode) leave it alone: their darkening washed out the QR codes at the gate.
  colorScheme: "light dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const INSTALL_PROMPT_SCRIPT =
  'addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__dsInstallPrompt=e;dispatchEvent(new Event("ds-installprompt"))});addEventListener("appinstalled",function(){window.__dsInstallPrompt=null})';

/** Tells the browser's error reports who is signed in (opaque id and parent/coach/admin only). */
async function SignedInMonitoringUser() {
  return <MonitoringUser user={monitoringUser(await getCurrentUser())} />;
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  // Page counting (Plausible or Umami) and browser error reports (Sentry) are each off unless configured:
  // see src/lib/observability/config.ts. Analytics is read at run time; Sentry in the browser at build time.
  const analytics = analyticsConfig();
  return (
    <html lang="en-GB" className="h-full antialiased" suppressHydrationWarning>
      <head>
        {/* Android browsers can offer their install prompt before React has loaded: keep it for the parent
            screens' "add to home screen" step (src/components/InstallGate.tsx), which hears when one arrives.
            A plain inline script runs while the page is parsed; next/script's beforeInteractive only runs once
            Next's own bundle has loaded, which can be too late. */}
        <script dangerouslySetInnerHTML={{ __html: INSTALL_PROMPT_SCRIPT }} />
        {/* Settings → Appearance: a chosen Light or Dark is applied before the first paint (src/lib/theme). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full bg-cream text-ink">
        {children}
        <Suspense fallback={null}>
          <Trail />
        </Suspense>
        <ClientErrorReporter />
        {SENTRY_CLIENT_ON ? <SignedInMonitoringUser /> : null}
        {analytics ? <Analytics config={analytics} /> : null}
      </body>
    </html>
  );
}
