import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

/** An origin or base URL without the trailing slash a deployment may give it: links add their own */
export const baseUrl = z.url().transform((url) => url.replace(/\/+$/, ""));

/**
 * The only place that reads process.env. A missing or malformed variable fails `next dev` and
 * `next build` with a clear message, mirroring the API's validated environment.
 */
export const env = createEnv({
  server: {
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    // Local development only: the API that /api on this app forwards to, e.g. staging. Its
    // refresh cookie is SameSite=Strict, so the browser sends it only to the same site; through
    // this proxy the API looks like part of this app. Server pages call it directly. Leave unset
    // when deployed
    API_DEV_PROXY_URL: z.url().optional(),
    // Local development only: "true" prints every server-side API call (and the full error body
    // on failure) in the terminal. Ignored in production
    API_DEBUG: z.stringbool().default(false),
    // Set by Vercel on every deployment. Anything other than production (staging, previews)
    // is kept out of search engines
    VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
    // Staging only: when set, every page asks for this password (any username). Never set it
    // on production
    STAGING_PASSWORD: z.string().min(12).optional(),
    // Build time only: uploads the browser source maps to Sentry (then removes them from the
    // deployment), for readable stack traces. Without it errors still arrive, minified
    SENTRY_AUTH_TOKEN: z.string().optional(),
  },
  client: {
    // Public origin of this web app, used for canonical URLs, Open Graph and Paystack callbacks
    NEXT_PUBLIC_APP_URL: baseUrl,
    // Base URL of koncavecinema-api including its global prefix, e.g. http://localhost:3000/api
    NEXT_PUBLIC_API_URL: baseUrl,
    // The OAuth client ID of "Sign in with Google": the same value as the API's GOOGLE_CLIENT_ID
    // (not a secret). Unset, the Google button isn't shown and email sign-in works alone
    NEXT_PUBLIC_GOOGLE_CLIENT_ID: z.string().optional(),
    // Where Sentry (EU region) receives this app's errors. Public, like any DSN. Unset, nothing
    // is reported, as in local development
    NEXT_PUBLIC_SENTRY_DSN: z.url().optional(),
    // Set by Vercel when its system variables are exposed: which deployment and commit an error
    // came from
    NEXT_PUBLIC_VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
    NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA: z.string().optional(),
  },
  runtimeEnv: {
    NODE_ENV: process.env.NODE_ENV,
    API_DEV_PROXY_URL: process.env.API_DEV_PROXY_URL,
    API_DEBUG: process.env.API_DEBUG,
    VERCEL_ENV: process.env.VERCEL_ENV,
    STAGING_PASSWORD: process.env.STAGING_PASSWORD,
    SENTRY_AUTH_TOKEN: process.env.SENTRY_AUTH_TOKEN,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_GOOGLE_CLIENT_ID: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
    NEXT_PUBLIC_VERCEL_ENV: process.env.NEXT_PUBLIC_VERCEL_ENV,
    NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA,
  },
  emptyStringAsUndefined: true,
  // Lets tooling (lint, unit tests) import modules without a full environment
  skipValidation: process.env.SKIP_ENV_VALIDATION === "true",
});
