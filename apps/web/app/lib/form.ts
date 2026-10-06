import type { z } from "zod";
import { ApiError } from "./api";

export type FieldErrors = Record<string, string>;

/** Validates FormData against a shared Zod schema; returns data or per-field messages. */
export function parseForm<S extends z.ZodType>(
  schema: S,
  form: FormData | Record<string, unknown>,
): { data: z.infer<S>; errors: null } | { data: null; errors: FieldErrors } {
  const raw = form instanceof FormData ? Object.fromEntries(form) : form;
  // Treat empty optional inputs as missing rather than "".
  const cleaned = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== ""));
  const result = schema.safeParse(cleaned);
  if (result.success) return { data: result.data, errors: null };
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join(".") || "_";
    errors[key] ??= issue.message;
  }
  return { data: null, errors };
}

/** Turns an API error into field errors plus a general message. */
export function apiErrorToForm(err: unknown): { fields: FieldErrors; message: string } {
  if (err instanceof ApiError) return { fields: err.fields, message: err.message };
  return {
    fields: {},
    message: "Could not reach the server. Check your connection and try again.",
  };
}
