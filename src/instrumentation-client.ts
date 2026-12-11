import { z } from "zod";

// Runs in the browser before any app code. Zod compiles schemas with `new Function` when it can,
// which the security policy forbids (and reports on every page); it decides while the schemas
// are defined, so this must come first. Without it Zod checks the same way, a little slower.
// (Hence nothing else is imported statically here: imports run before this line.)
z.config({ jitless: true });

// Error reporting starts once the page has loaded, in a chunk of its own, so it never delays
// the first paint or the first interaction (src/lib/monitoring/start.ts)
const startMonitoring = async () => {
  const { env } = await import("@/env");
  if (!env.NEXT_PUBLIC_SENTRY_DSN) return;
  const monitoring = await import("@/lib/monitoring/start");
  monitoring.startMonitoring();
};
if (document.readyState === "complete") void startMonitoring();
else window.addEventListener("load", () => void startMonitoring(), { once: true });
