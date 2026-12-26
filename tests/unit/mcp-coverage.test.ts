/**
 * The MCP server must cover the API, route for route.
 *
 * This is what enforces "when the API changes, the MCP server changes with
 * it": a route added without a tool, or a tool left pointing at a route that
 * was renamed or removed, fails here. Fix it by updating the tool in
 * `src/mcp/tools/`, not by growing `ignore`.
 */
import { describe, expect, it, vi } from "vitest";
import {
  assertRouteCoverage,
  checkRouteCoverage,
  listAppRoutes,
} from "@sudobility/mcp_service/testing";

// The app validates its environment at import. process.env wins over .env
// files, so these also keep a developer's real .env out of the test: the
// database URL is never connected to (nothing here runs a query) and the
// placeholder Firebase values leave the Admin SDK uninitialized.
vi.hoisted(() => {
  process.env.DATABASE_URL = "postgresql://localhost:1/mixr_unit_no_connection";
  process.env.FIREBASE_PROJECT_ID = "your-project-id";
  process.env.FIREBASE_CLIENT_EMAIL = "unit@example.com";
  process.env.FIREBASE_PRIVATE_KEY = "...";
  delete process.env.API_URL;
  process.env.APP_URL = "http://localhost:6173";
});

import { app } from "../../src/app";
import { mcpTools } from "../../src/mcp";
import { resolveConsent } from "../../src/mcp/consent";

describe("MCP route coverage", () => {
  it("has a tool for every route, and no tool for a route that is gone", () => {
    // Guard against a vacuous pass if route listing ever stops working: the
    // API serves 26 routes of its own, plus the MCP/OAuth ones.
    const own = listAppRoutes(app).filter(
      route => !/ \/(mcp|oauth|\.well-known)(\/|$)/.test(route)
    );
    expect(own.length).toBeGreaterThanOrEqual(26);
    assertRouteCoverage(app, mcpTools, { ignore: [] });
    expect(checkRouteCoverage(app, mcpTools)).toEqual({
      missing: [],
      stale: [],
    });
    expect(mcpTools.list().length).toBe(own.length);
  });

  it("gives every tool a description, and every input field one too", () => {
    for (const tool of mcpTools.list()) {
      expect(tool.description.length, tool.name).toBeGreaterThan(20);
      for (const [field, schema] of Object.entries(tool.input ?? {})) {
        expect(
          (schema as { description?: string }).description,
          `${tool.name}.${field}`
        ).toBeTruthy();
      }
    }
  });

  it("mounts the MCP endpoints", () => {
    const paths = new Set(listAppRoutes(app));
    for (const route of [
      "POST /mcp",
      "GET /mcp/info",
      "GET /mcp/plugin.zip",
      "GET /.well-known/oauth-authorization-server",
      "GET /oauth/authorize",
      "POST /oauth/token",
    ]) {
      expect(paths.has(route), route).toBe(true);
    }
  });

  it("challenges an unauthenticated MCP client with the OAuth metadata", async () => {
    const res = await app.request("/mcp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain(
      "/.well-known/oauth-protected-resource/mcp"
    );
  });

  it("answers MCP preflights itself, not with the API's CORS policy", async () => {
    const res = await app.request("/mcp", {
      method: "OPTIONS",
      headers: {
        origin: "https://client.example",
        "access-control-request-method": "POST",
        "access-control-request-headers": "mcp-protocol-version",
      },
    });
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("access-control-allow-headers")).toContain(
      "Mcp-Protocol-Version"
    );
  });

  it("serves the plugin with the skills", async () => {
    const info = (await (await app.request("/mcp/info")).json()).data;
    expect(info.auth).toBe("oauth");
    expect(info.tool_count).toBe(mcpTools.list().length);
    expect(info.skills.map((s: { name: string }) => s.name)).toEqual(
      expect.arrayContaining(["mixr-bartender"])
    );
    const zip = await app.request("/mcp/plugin.zip");
    expect(zip.status).toBe(200);
    const bytes = Buffer.from(await zip.arrayBuffer());
    for (const name of [
      "mixr/.claude-plugin/plugin.json",
      "mixr/.mcp.json",
      "mixr/skills/mixr-bartender/SKILL.md",
    ]) {
      expect(bytes.includes(name), name).toBe(true);
    }
  });

  it("sends approval to the web app, and never fails for want of config", () => {
    const base = { NODE_ENV: "development", FIREBASE_PROJECT_ID: "p" };
    // APP_URL wins over everything, in any environment.
    expect(
      resolveConsent({
        ...base,
        NODE_ENV: "production",
        APP_URL: "https://app.example/",
        FIREBASE_WEB_API_KEY: "k",
      })
    ).toEqual({ consentUrl: "https://app.example/oauth/authorize" });
    // Production without APP_URL: the production web app, never the built-in page.
    expect(
      resolveConsent({
        ...base,
        NODE_ENV: "production",
        FIREBASE_WEB_API_KEY: "k",
      })
    ).toEqual({ consentUrl: "https://mixr.app/oauth/authorize" });
    // Dev with the Firebase web config and no app URL: the built-in page.
    expect(resolveConsent({ ...base, FIREBASE_WEB_API_KEY: "k" })).toEqual({
      consentPage: {
        firebase: {
          apiKey: "k",
          authDomain: "p.firebaseapp.com",
          projectId: "p",
          appId: undefined,
        },
        providers: { emailPassword: true, google: true, apple: false },
      },
    });
    // Nothing configured (bare dev/test boot): the web app's dev server.
    expect(resolveConsent(base)).toEqual({
      consentUrl: "http://localhost:6173/oauth/authorize",
    });
    expect(resolveConsent({ ...base, NODE_ENV: "test" })).toEqual({
      consentUrl: "http://localhost:6173/oauth/authorize",
    });
  });
});
