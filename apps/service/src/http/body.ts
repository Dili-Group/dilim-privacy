import type { Request } from "express";
import type { z } from "zod";
import { badRequest } from "./errors.js";

/** Raw bytes of the body (src/app.ts parses every body as raw so the signature covers the exact bytes). */
export function rawBody(req: Request): Buffer {
  return Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
}

/** JSON-parses the raw body and validates it; any failure is a bare 400 PRIVACY_BAD_REQUEST. */
export function parseBody<S extends z.ZodType>(req: Request, schema: S): z.output<S> {
  let json: unknown;
  try {
    json = JSON.parse(rawBody(req).toString("utf8"));
  } catch {
    throw badRequest();
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw badRequest();
  return parsed.data;
}
