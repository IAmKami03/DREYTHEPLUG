import request from "supertest";
import type { Application } from "express";
import { createApp } from "../src/app.js";

export const ORIGIN = "http://localhost:5173";

export const validUser = {
  name: "Ada Obi",
  email: "ada@example.com",
  password: "Sup3rSecret",
};

export function makeApp(options?: Parameters<typeof createApp>[0]): Application {
  return createApp(options);
}

/** A supertest agent that keeps cookies between requests, like a browser. */
export function agentFor(app: Application) {
  return request.agent(app).set("Origin", ORIGIN);
}

/** Parses Set-Cookie headers into name -> raw cookie string. */
export function cookiesFrom(res: request.Response): Record<string, string> {
  const raw = res.headers["set-cookie"] as unknown as string[] | undefined;
  const out: Record<string, string> = {};
  for (const c of raw ?? []) {
    const name = c.split("=")[0]!;
    out[name] = c;
  }
  return out;
}

export function cookieValue(cookie: string | undefined): string | undefined {
  return cookie?.split(";")[0]?.split("=").slice(1).join("=");
}
