/**
 * The MCP server end to end, against a real (local) database: an MCP client
 * signs a user in through OAuth, then drives the API through tools.
 *
 * Runs in-process (no server on :6174 needed) with the app's real auth
 * middleware, because the point is that a route called by a tool
 * authenticates the MCP access token as the user who approved it. Only
 * Firebase itself is replaced: `id:<uid>` stands for a valid ID token.
 *
 * `bun run test:db` only; tests/setup.db.ts refuses any non-localhost
 * database. Applies the project's migrations (drizzle/migrations) first, which
 * is also what proves 0003_mcp_oauth_tables.sql runs.
 */
import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const TEST_UID = "mcp-e2e-user";
const TEST_EMAIL = "mcp-e2e@example.com";

vi.hoisted(() => {
  // Required by src/config/env.ts; Firebase itself is mocked below.
  process.env.FIREBASE_PROJECT_ID ||= "mixr-test";
  process.env.FIREBASE_CLIENT_EMAIL ||= "test@example.com";
  process.env.FIREBASE_PRIVATE_KEY ||= "test";
  delete process.env.API_URL;
  process.env.APP_URL = "http://localhost:6173";
});

vi.mock("../src/config/firebase", () => ({
  auth: null,
  isFirebaseEnabled: true,
  verifyFirebaseIdToken: async (token: string) => {
    if (token !== `id:${TEST_UID}`) throw new Error("invalid token");
    return {
      uid: TEST_UID,
      email: TEST_EMAIL,
      email_verified: true,
      firebase: { sign_in_provider: "password" },
    };
  },
}));

const BASE = "http://localhost:6174";
const REDIRECT = "http://localhost:49152/callback";
const VERIFIER = "e2e-verifier-".padEnd(64, "x");
const CHALLENGE = createHash("sha256").update(VERIFIER).digest("base64url");

type Fetch = (request: Request) => Response | Promise<Response>;
let appFetch: Fetch;
let cleanup: () => Promise<void>;

const call = (path: string, init?: RequestInit) =>
  appFetch(new Request(BASE + path, init));

const form = (fields: Record<string, string>): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams(fields).toString(),
});

/** What an MCP client and the web app's approval page do, in order. */
async function signIn() {
  const registered = await call("/oauth/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_name: "E2E Client",
      redirect_uris: ["http://localhost/callback"],
    }),
  });
  expect(registered.status).toBe(201);
  const clientId = (await registered.json()).client_id as string;

  const authorize = await call(
    `/oauth/authorize?response_type=code&client_id=${clientId}&state=s` +
      `&redirect_uri=${encodeURIComponent(REDIRECT)}` +
      `&code_challenge=${CHALLENGE}&code_challenge_method=S256`
  );
  expect(authorize.status).toBe(302);
  const consent = new URL(authorize.headers.get("location")!);
  // The approval page is the web app's.
  expect(consent.origin + consent.pathname).toBe(
    "http://localhost:6173/oauth/authorize"
  );
  const requestId = consent.searchParams.get("request_id")!;

  const approved = await call(`/oauth/requests/${requestId}/approve`, {
    method: "POST",
    headers: { authorization: `Bearer id:${TEST_UID}` },
  });
  expect(approved.status).toBe(200);
  const code = new URL(
    (await approved.json()).data.redirect_to
  ).searchParams.get("code")!;

  const exchanged = await call(
    "/oauth/token",
    form({
      grant_type: "authorization_code",
      code,
      code_verifier: VERIFIER,
      client_id: clientId,
      redirect_uri: REDIRECT,
    })
  );
  expect(exchanged.status).toBe(200);
  const tokens = await exchanged.json();
  return {
    clientId,
    requestId,
    accessToken: tokens.access_token as string,
    refreshToken: tokens.refresh_token as string,
  };
}

async function connect(headers: Record<string, string>) {
  const transport = new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), {
    requestInit: { headers },
    fetch: (input, init) => appFetch(new Request(input as any, init)),
  });
  const client = new Client({ name: "e2e", version: "0.0.0" });
  await client.connect(transport);
  return client;
}

const text = (result: any): string => result.content[0].text;
const data = (result: any) => {
  expect(result.isError, text(result)).toBeFalsy();
  return JSON.parse(text(result));
};

describe("MCP server (end to end)", () => {
  beforeAll(async () => {
    const { db, users } = await import("../src/db");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const { eq } = await import("drizzle-orm");
    await migrate(db, { migrationsFolder: "./drizzle/migrations" });

    // user_preferences, ratings and favorites cascade from users.
    cleanup = async () => {
      await db.delete(users).where(eq(users.id, TEST_UID));
    };
    await cleanup();

    const { app } = await import("../src/app");
    appFetch = request => app.fetch(request);
  });

  afterAll(async () => {
    await cleanup?.();
  });

  it("refuses an unauthenticated client and points it at sign-in", async () => {
    const res = await call("/mcp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain(
      "/.well-known/oauth-protected-resource/mcp"
    );
    const meta = await (
      await call("/.well-known/oauth-authorization-server")
    ).json();
    expect(meta.authorization_endpoint).toMatch(/\/oauth\/authorize$/);
  });

  it("signs in through OAuth and acts as that user", async () => {
    const { accessToken } = await signIn();
    const client = await connect({ authorization: `Bearer ${accessToken}` });

    const { tools } = await client.listTools();
    expect(tools.length).toBe(26);

    // The route sees the user who approved, through the real auth middleware.
    const me = data(
      await client.callTool({ name: "get_current_user", arguments: {} })
    );
    expect(me.id).toBe(TEST_UID);
    expect(me.email).toBe(TEST_EMAIL);

    const renamed = data(
      await client.callTool({
        name: "update_current_user",
        arguments: { display_name: "MCP E2E" },
      })
    );
    expect(renamed.display_name).toBe("MCP E2E");

    const saved = data(
      await client.callTool({
        name: "update_preferences",
        arguments: { equipment_ids: [1, 2], ingredient_ids: [3] },
      })
    );
    expect(saved.equipment_ids).toEqual([1, 2]);
    const read = data(
      await client.callTool({ name: "get_preferences", arguments: {} })
    );
    expect(read.ingredient_ids).toEqual([3]);

    // A public route, and query parameters, through the default handler.
    expect(
      Array.isArray(
        data(
          await client.callTool({
            name: "list_recipes",
            arguments: { limit: 1 },
          })
        )
      )
    ).toBe(true);

    // Bad input is stopped by the tool's own schema, before any route runs.
    const invalid = await client.callTool({
      name: "rate_recipe",
      arguments: { id: 1, stars: 9 },
    });
    expect(invalid.isError).toBe(true);
    expect(text(invalid)).toMatch(/stars/);

    // A route's refusal comes back with its status and message.
    const missing = await client.callTool({
      name: "add_favorite",
      arguments: { recipe_id: 2147483000 },
    });
    expect(missing.isError).toBe(true);
    expect(text(missing)).toMatch(/MIXR API error \(HTTP 404\)/);

    // Another user's data is as closed to the tool as it is to the REST API.
    const foreign = await client.callTool({
      name: "get_subscription",
      arguments: { userId: "someone-else" },
    });
    expect(foreign.isError).toBe(true);
    expect(text(foreign)).toMatch(/HTTP 403/);

    await client.close();
  });

  it("lets the REST API accept the MCP access token as the same user", async () => {
    const { accessToken } = await signIn();
    const res = await call("/api/users/me", {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(res.status).toBe(200);
    expect((await res.json()).data.id).toBe(TEST_UID);
  });

  it("stops working when the grant is revoked", async () => {
    const { accessToken, refreshToken, clientId } = await signIn();
    const revoked = await call("/oauth/revoke", form({ token: refreshToken }));
    expect(revoked.status).toBe(200);

    const res = await call("/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${accessToken}`,
      },
      body: "{}",
    });
    expect(res.status).toBe(401);

    const rest = await call("/api/users/me", {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(rest.status).toBe(401);

    const refreshed = await call(
      "/oauth/token",
      form({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: clientId,
      })
    );
    expect(refreshed.status).toBe(400);
  });

  it("will not approve a connection with an MCP token", async () => {
    const { accessToken } = await signIn();
    const registered = await call("/oauth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ redirect_uris: ["http://localhost/callback"] }),
    });
    const clientId = (await registered.json()).client_id;
    const authorize = await call(
      `/oauth/authorize?response_type=code&client_id=${clientId}` +
        `&redirect_uri=${encodeURIComponent(REDIRECT)}` +
        `&code_challenge=${CHALLENGE}&code_challenge_method=S256`
    );
    const requestId = new URL(
      authorize.headers.get("location")!
    ).searchParams.get("request_id")!;
    const attempt = await call(`/oauth/requests/${requestId}/approve`, {
      method: "POST",
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(attempt.status).toBe(401);
  });
});
