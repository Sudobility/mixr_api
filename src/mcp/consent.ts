/**
 * Where an MCP client's browser is sent to approve a connection.
 *
 * MIXR has a web app, so approval normally happens there, at
 * `<web app origin>/oauth/authorize` (`@sudobility/mcp_pages`), where the user
 * is usually signed in already. The built-in page this API can serve at
 * `/oauth/consent` is kept only as a development fallback.
 *
 * Pure (no env access) so it can be unit-tested.
 */
import type { ConsentPageConfig } from '@sudobility/mcp_service';

/** The production web app. Used when APP_URL is unset in production. */
export const PRODUCTION_APP_URL = 'https://mixr.app';
/** The web app's Vite dev server (`bun run dev` in ../mixr). */
export const DEV_APP_URL = 'http://localhost:6173';

export interface ConsentEnv {
  NODE_ENV: string;
  APP_URL?: string;
  FIREBASE_PROJECT_ID: string;
  FIREBASE_WEB_API_KEY?: string;
  FIREBASE_WEB_AUTH_DOMAIN?: string;
  FIREBASE_WEB_APP_ID?: string;
}

export type ConsentTarget =
  { consentUrl: string } | { consentPage: ConsentPageConfig };

const authorizeUrl = (origin: string) =>
  `${origin.replace(/\/+$/, '')}/oauth/authorize`;

/**
 * In order:
 *  1. `APP_URL` is set: the web app there.
 *  2. Production: the production web app.
 *  3. Otherwise (dev/test), with `FIREBASE_WEB_API_KEY` set: the built-in page.
 *  4. Otherwise: the web app's dev server, so a bare dev/test boot never fails.
 */
export function resolveConsent(env: ConsentEnv): ConsentTarget {
  if (env.APP_URL) return { consentUrl: authorizeUrl(env.APP_URL) };
  if (env.NODE_ENV === 'production') {
    return { consentUrl: authorizeUrl(PRODUCTION_APP_URL) };
  }
  if (env.FIREBASE_WEB_API_KEY) {
    return {
      consentPage: {
        // The Firebase WEB app config: public values, the same ones the apps
        // ship. The project id is the one the Admin SDK already uses.
        firebase: {
          apiKey: env.FIREBASE_WEB_API_KEY,
          authDomain:
            env.FIREBASE_WEB_AUTH_DOMAIN ??
            `${env.FIREBASE_PROJECT_ID}.firebaseapp.com`,
          projectId: env.FIREBASE_PROJECT_ID,
          appId: env.FIREBASE_WEB_APP_ID,
        },
        // Same sign-in methods as the web app (src/context/AuthContext.tsx
        // there). Google is a popup, which Firebase allows only from
        // Authorized domains: this API's own domain must be listed there.
        providers: { emailPassword: true, google: true, apple: false },
      },
    };
  }
  return { consentUrl: authorizeUrl(DEV_APP_URL) };
}
