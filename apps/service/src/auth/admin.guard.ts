// Operator auth (spec §6): `Authorization: Bearer <PRIVACY_ADMIN_TOKEN>`, separate from the app secrets.
import { createHash, timingSafeEqual } from "node:crypto";
import { type CanActivate, type ExecutionContext, Inject, Injectable, Logger } from "@nestjs/common";
import type { Request } from "express";
import type { Config } from "../config.js";
import { authFailed } from "../http/errors.js";
import { CONFIG } from "../tokens.js";

@Injectable()
export class AdminGuard implements CanActivate {
  private readonly logger = new Logger("auth");
  private readonly expected: Buffer;

  constructor(@Inject(CONFIG) config: Config) {
    this.expected = digest(config.adminToken);
  }

  canActivate(context: ExecutionContext): boolean {
    const header = context.switchToHttp().getRequest<Request>().headers.authorization;
    const match = typeof header === "string" ? /^Bearer (\S+)$/.exec(header) : null;
    // Digests have a fixed length, so the compare is constant-time whatever the token length.
    if (match?.[1] === undefined || !timingSafeEqual(digest(match[1]), this.expected)) {
      this.logger.warn("admin auth rejected");
      throw authFailed();
    }
    return true;
  }
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}
