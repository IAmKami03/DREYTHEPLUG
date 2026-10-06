import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import type { ApiErrorBody } from "@dtp/shared";
import { env } from "../config/env.js";
import { AppError } from "../lib/errors.js";
import { logger } from "../lib/logger.js";

export const notFoundHandler: RequestHandler = (req, res) => {
  const body: ApiErrorBody = {
    error: { code: "NOT_FOUND", message: `No route for ${req.method} ${req.path}` },
  };
  res.status(404).json(body);
};

function zodFields(error: ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    fields[key] ??= issue.message;
  }
  return fields;
}

interface HttpLikeError {
  status?: number;
  statusCode?: number;
  type?: string;
  code?: number | string;
  message?: string;
  keyValue?: Record<string, unknown>;
}

export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, _next) => {
  let status = 500;
  let body: ApiErrorBody = {
    error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." },
  };

  const e = err as HttpLikeError;

  if (err instanceof AppError) {
    status = err.status;
    body = { error: { code: err.code, message: err.message, fields: err.fields } };
  } else if (err instanceof ZodError) {
    status = 400;
    body = {
      error: {
        code: "VALIDATION_ERROR",
        message: "Please check the highlighted fields.",
        fields: zodFields(err),
      },
    };
  } else if (e?.type === "entity.parse.failed") {
    status = 400;
    body = { error: { code: "INVALID_JSON", message: "Request body is not valid JSON." } };
  } else if (e?.type === "entity.too.large") {
    status = 413;
    body = { error: { code: "PAYLOAD_TOO_LARGE", message: "Request body is too large." } };
  } else if (e?.code === 11000) {
    status = 409;
    const field = Object.keys(e.keyValue ?? {})[0] ?? "value";
    body = {
      error: {
        code: "DUPLICATE",
        message: `That ${field} is already in use.`,
        fields: { [field]: `That ${field} is already in use.` },
      },
    };
  } else if ((err as { name?: string })?.name === "MulterError") {
    const tooBig = e?.code === "LIMIT_FILE_SIZE";
    status = tooBig ? 413 : 400;
    body = {
      error: {
        code: tooBig ? "FILE_TOO_LARGE" : "BAD_UPLOAD",
        message: tooBig
          ? "That file is too large. The limit is 5 MB."
          : "Upload one file using the 'file' field.",
        fields: { file: tooBig ? "File is larger than 5 MB" : "Invalid upload" },
      },
    };
  } else if (e?.message === "Not allowed by CORS") {
    status = 403;
    body = { error: { code: "CORS_REJECTED", message: "Origin not allowed." } };
  }

  if (status >= 500) {
    logger.error({ err, path: req.path, method: req.method }, "Unhandled error");
    // Stack traces are only exposed outside production, to help local debugging.
    if (!env.isProduction && err instanceof Error) {
      (body.error as ApiErrorBody["error"] & { stack?: string }).stack = err.stack;
    }
  }

  res.status(status).json(body);
};
