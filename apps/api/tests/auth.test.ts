import request from "supertest";
import { describe, expect, it } from "vitest";
import { testOutbox } from "../src/modules/email/mailer.js";
import { SessionModel } from "../src/modules/auth/session.model.js";
import { UserModel } from "../src/modules/users/user.model.js";
import { ORIGIN, agentFor, cookieValue, cookiesFrom, makeApp, validUser } from "./helpers.js";

const app = makeApp();

async function registered() {
  const agent = agentFor(app);
  const res = await agent.post("/api/v1/auth/register").send(validUser);
  expect(res.status).toBe(201);
  return { agent, res };
}

describe("register", () => {
  it("creates a customer, sets httpOnly cookies and sends a welcome email", async () => {
    const { res } = await registered();
    expect(res.body.user).toMatchObject({ email: validUser.email, role: "customer" });
    expect(res.body.user.passwordHash).toBeUndefined();

    const cookies = cookiesFrom(res);
    expect(cookies.dtp_at).toMatch(/HttpOnly/i);
    expect(cookies.dtp_at).toMatch(/SameSite=Lax/i);
    expect(cookies.dtp_rt).toMatch(/Path=\/api\/v1\/auth/);

    const stored = await UserModel.findOne({ email: validUser.email }).select("+passwordHash");
    expect(stored?.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(stored?.passwordHash).not.toContain(validUser.password);

    expect(testOutbox.at(-1)?.tags).toContain("welcome");
  });

  it("normalises email and rejects duplicates", async () => {
    await registered();
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ ...validUser, email: "  ADA@Example.com " });
    expect(res.status).toBe(409);
    expect(res.body.error.fields.email).toBeDefined();
  });

  it("returns field errors for invalid input", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ name: "A", email: "nope", password: "short" });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields)).toEqual(
      expect.arrayContaining(["name", "email", "password"]),
    );
  });

  it("ignores attempts to self-assign a role", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ ...validUser, role: "admin" });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe("customer");
  });
});

describe("login and session", () => {
  it("rejects a wrong password with a generic message", async () => {
    await registered();
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: validUser.email, password: "WrongPass1" });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe("Incorrect email or password.");
  });

  it("gives the same error for an unknown email", async () => {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "ghost@example.com", password: "WhateverPass1" });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe("Incorrect email or password.");
  });

  it("logs in and reads /me via the cookie", async () => {
    await registered();
    const agent = agentFor(app);
    const login = await agent
      .post("/api/v1/auth/login")
      .send({ email: validUser.email, password: validUser.password });
    expect(login.status).toBe(200);
    const me = await agent.get("/api/v1/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(validUser.email);
  });

  it("rejects /me without a session or with a tampered token", async () => {
    expect((await request(app).get("/api/v1/auth/me")).status).toBe(401);
    const res = await request(app).get("/api/v1/auth/me").set("Cookie", "dtp_at=not.a.jwt");
    expect(res.status).toBe(401);
  });

  it("rotates the refresh token and revokes the family when an old token is reused", async () => {
    const { res } = await registered();
    const oldRefresh = cookieValue(cookiesFrom(res).dtp_rt);

    const first = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", `dtp_rt=${oldRefresh}`);
    expect(first.status).toBe(200);
    const newRefresh = cookieValue(cookiesFrom(first).dtp_rt);
    expect(newRefresh).toBeTruthy();
    expect(newRefresh).not.toBe(oldRefresh);

    // Pretend the old token was rotated long ago, then replay it (theft scenario).
    await SessionModel.updateMany(
      { revokedAt: { $ne: null } },
      { $set: { revokedAt: new Date(Date.now() - 60_000) } },
    );
    const replay = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", `dtp_rt=${oldRefresh}`);
    expect(replay.status).toBe(401);

    // The legitimate newer token is now revoked too.
    const after = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", `dtp_rt=${newRefresh}`);
    expect(after.status).toBe(401);
  });

  it("allows only one of two simultaneous refreshes without nuking the session family", async () => {
    const { res } = await registered();
    const rt = cookieValue(cookiesFrom(res).dtp_rt);
    const [a, b] = await Promise.all([
      request(app).post("/api/v1/auth/refresh").set("Cookie", `dtp_rt=${rt}`),
      request(app).post("/api/v1/auth/refresh").set("Cookie", `dtp_rt=${rt}`),
    ]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([200, 401]);
    const winner = a.status === 200 ? a : b;
    const next = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", `dtp_rt=${cookieValue(cookiesFrom(winner).dtp_rt)}`);
    expect(next.status).toBe(200);
  });

  it("logs out, clearing cookies and revoking the refresh token", async () => {
    const { agent, res } = await registered();
    const rt = cookieValue(cookiesFrom(res).dtp_rt);
    const out = await agent.post("/api/v1/auth/logout");
    expect(out.status).toBe(204);
    expect(cookiesFrom(out).dtp_at).toMatch(/Expires=Thu, 01 Jan 1970/);
    const refresh = await request(app).post("/api/v1/auth/refresh").set("Cookie", `dtp_rt=${rt}`);
    expect(refresh.status).toBe(401);
  });
});

describe("password reset", () => {
  it("does not reveal whether an email exists", async () => {
    const res = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "ghost@example.com" });
    expect(res.status).toBe(200);
    expect(testOutbox).toHaveLength(0);
  });

  it("resets the password with the emailed token, once, and signs out other sessions", async () => {
    const { res: reg } = await registered();
    const oldRefresh = cookieValue(cookiesFrom(reg).dtp_rt);
    testOutbox.length = 0;

    await request(app).post("/api/v1/auth/forgot-password").send({ email: validUser.email });
    const mail = testOutbox.at(-1);
    const token = mail?.text?.match(/token=([a-f0-9]+)/)?.[1];
    expect(token).toBeTruthy();

    const reset = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token, password: "BrandNew123" });
    expect(reset.status).toBe(200);

    const reuse = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token, password: "Another123" });
    expect(reuse.status).toBe(400);

    const oldLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: validUser.email, password: validUser.password });
    expect(oldLogin.status).toBe(401);
    const newLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: validUser.email, password: "BrandNew123" });
    expect(newLogin.status).toBe(200);

    const refresh = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", `dtp_rt=${oldRefresh}`);
    expect(refresh.status).toBe(401);
  });
});

describe("roles", () => {
  it("blocks customers from admin routes and allows staff/admin", async () => {
    const { agent } = await registered();
    expect((await agent.get("/api/v1/admin/ping")).status).toBe(403);

    await UserModel.updateOne({ email: validUser.email }, { role: "staff" });
    const ok = await agent.get("/api/v1/admin/ping");
    expect(ok.status).toBe(200);
    expect(ok.body.role).toBe("staff");
  });

  it("revokes admin access immediately when a user is demoted", async () => {
    const { agent } = await registered();
    await UserModel.updateOne({ email: validUser.email }, { role: "admin" });
    expect((await agent.get("/api/v1/admin/ping")).status).toBe(200);
    await UserModel.updateOne({ email: validUser.email }, { role: "customer" });
    expect((await agent.get("/api/v1/admin/ping")).status).toBe(403);
  });

  it("requires sign-in for admin routes", async () => {
    expect((await request(app).get("/api/v1/admin/ping")).status).toBe(401);
  });
});

describe("abuse protection", () => {
  it("rate-limits repeated auth attempts", async () => {
    const strict = makeApp({ authRateLimitMax: 2 });
    const attempt = () =>
      request(strict)
        .post("/api/v1/auth/login")
        .send({ email: "x@example.com", password: "Whatever123" });
    await attempt();
    await attempt();
    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("RATE_LIMITED");
  });

  it("rejects cross-site state-changing requests", async () => {
    const res = await request(app)
      .post("/api/v1/auth/logout")
      .set("Origin", "https://evil.example");
    expect(res.status).toBe(403);
  });

  it("accepts the storefront origin on state-changing requests", async () => {
    const res = await request(app).post("/api/v1/auth/logout").set("Origin", ORIGIN);
    expect(res.status).toBe(204);
  });
});

describe("session", () => {
  it("answers 200 with null for guests", async () => {
    const res = await request(app).get("/api/v1/auth/session");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: null });
  });

  it("returns the signed-in user", async () => {
    const { agent } = await registered();
    const res = await agent.get("/api/v1/auth/session");
    expect(res.body.user).toMatchObject({ email: validUser.email });
  });

  it("refreshes an expired access token with a valid refresh cookie", async () => {
    const { res: reg } = await registered();
    const refresh = cookieValue(cookiesFrom(reg).dtp_rt);
    const res = await request(app)
      .get("/api/v1/auth/session")
      .set("Cookie", `dtp_at=expired.or.invalid; dtp_rt=${refresh}`);
    expect(res.body.user).toMatchObject({ email: validUser.email });
    expect(cookiesFrom(res).dtp_at).toBeTruthy();
  });

  it("clears cookies and answers null when the refresh token is no good", async () => {
    const res = await request(app).get("/api/v1/auth/session").set("Cookie", "dtp_rt=bogus");
    expect(res.status).toBe(200);
    expect(res.body.user).toBeNull();
    expect(cookiesFrom(res).dtp_rt).toMatch(/Expires=Thu, 01 Jan 1970/);
  });
});
