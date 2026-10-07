import request from "supertest";
import { describe, expect, it } from "vitest";
import { ORIGIN, makeApp, validUser } from "./helpers.js";

const app = makeApp();

describe("app basics", () => {
  it("reports health with the database up", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok", db: true });
  });

  it("sets security headers and hides Express", async () => {
    const res = await request(app).get("/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("returns a JSON 404 for unknown routes", async () => {
    const res = await request(app).get("/api/v1/nope");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("allows CORS with credentials for the storefront origin", async () => {
    const res = await request(app).get("/health").set("Origin", ORIGIN);
    expect(res.headers["access-control-allow-origin"]).toBe(ORIGIN);
    expect(res.headers["access-control-allow-credentials"]).toBe("true");
  });

  it("rejects other origins", async () => {
    const res = await request(app).get("/health").set("Origin", "https://evil.example");
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("CORS_REJECTED");
  });

  it("rejects malformed JSON without leaking internals", async () => {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .set("Content-Type", "application/json")
      .send('{"email": ');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_JSON");
    expect(res.body.error.stack).toBeUndefined();
  });

  it("blocks NoSQL operator injection in the login body", async () => {
    await request(app).post("/api/v1/auth/register").send(validUser);
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: validUser.email, password: { $ne: "x" } });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("visitor IP behind the Vercel proxy", () => {
  const SECRET = "test-proxy-secret-at-least-24-chars";
  const attempt = (app: ReturnType<typeof makeApp>, headers: Record<string, string>) =>
    request(app)
      .post("/api/v1/auth/login")
      .set(headers)
      .send({ email: "nobody@example.com", password: "Wrong12345" });

  it("rate-limits each visitor separately when the proxy secret is valid", async () => {
    const app = makeApp({ authRateLimitMax: 1 });
    const viaProxy = (ip: string) => ({ "x-proxy-secret": SECRET, "x-real-ip": ip });
    expect((await attempt(app, viaProxy("203.0.113.1"))).status).toBe(401);
    expect((await attempt(app, viaProxy("203.0.113.1"))).status).toBe(429);
    expect((await attempt(app, viaProxy("203.0.113.2"))).status).toBe(401);
  });

  it("ignores a forwarded IP without the right secret, so limits can't be dodged", async () => {
    const app = makeApp({ authRateLimitMax: 1 });
    expect((await attempt(app, { "x-real-ip": "198.51.100.1" })).status).toBe(401);
    expect((await attempt(app, { "x-real-ip": "198.51.100.2" })).status).toBe(429);
    const forged = {
      "x-proxy-secret": "wrong-secret-wrong-secret-xx",
      "x-real-ip": "198.51.100.3",
    };
    expect((await attempt(app, forged)).status).toBe(429);
  });
});
