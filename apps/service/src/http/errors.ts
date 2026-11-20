// Error bodies of the privacy API: one code per class of failure, never a message, identifier, SQL or stack.
// §4 defines PRIVACY_BAD_REQUEST / PRIVACY_AUTH / PRIVACY_INTERNAL; the service adds NOT_FOUND, NOT_READY (§6)
// and UNAVAILABLE (health).
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { Response } from "express";

const CODES: Readonly<Record<number, string>> = {
  [HttpStatus.BAD_REQUEST]: "PRIVACY_BAD_REQUEST",
  [HttpStatus.UNAUTHORIZED]: "PRIVACY_AUTH",
  [HttpStatus.NOT_FOUND]: "PRIVACY_NOT_FOUND",
  [HttpStatus.CONFLICT]: "PRIVACY_NOT_READY",
  [HttpStatus.PAYLOAD_TOO_LARGE]: "PRIVACY_BAD_REQUEST",
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: "PRIVACY_BAD_REQUEST",
  [HttpStatus.SERVICE_UNAVAILABLE]: "PRIVACY_UNAVAILABLE",
};

export const badRequest = () => new HttpException("bad request", HttpStatus.BAD_REQUEST);
export const authFailed = () => new HttpException("auth", HttpStatus.UNAUTHORIZED);
export const notFound = () => new HttpException("not found", HttpStatus.NOT_FOUND);
export const notReady = () => new HttpException("not ready", HttpStatus.CONFLICT);

/** Status and body for any thrown value; unknown errors become 500 PRIVACY_INTERNAL. */
export function errorResponse(error: unknown): { status: number; body: { error: string } } {
  const status = error instanceof HttpException ? error.getStatus() : statusOf(error);
  const code = CODES[status];
  if (code !== undefined) return { status, body: { error: code } };
  return { status: HttpStatus.INTERNAL_SERVER_ERROR, body: { error: "PRIVACY_INTERNAL" } };
}

/** body-parser errors carry `status` (400 malformed, 413 too large). */
function statusOf(error: unknown): number {
  if (typeof error === "object" && error !== null && "status" in error && typeof error.status === "number") {
    return [400, 413, 415].includes(error.status) ? error.status : 500;
  }
  return 500;
}

const logger = new Logger("http");

/** Logs the error class and Postgres code only: a driver message can quote the identifiers being written. */
export function logInternal(error: unknown): void {
  const name = error instanceof Error ? error.name : typeof error;
  const pgCode = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "-";
  logger.error(`internal error ${name} code=${pgCode}`);
}

@Catch()
export class PrivacyExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost): void {
    const { status, body } = errorResponse(error);
    if (status >= 500) logInternal(error);
    host.switchToHttp().getResponse<Response>().status(status).json(body);
  }
}
