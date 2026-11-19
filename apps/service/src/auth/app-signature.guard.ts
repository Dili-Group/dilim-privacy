// App auth (spec §3): signature over the raw body with the caller's own PRIVACY_APP_SECRET_<ID>, then the
// replay check. Every failure is the same 401 PRIVACY_AUTH; the reason goes to the log only.
import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
  Logger,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { PRIVACY_SIGNATURE_HEADER, type PrivacyAppId, verifyPrivacyRequest } from "@dili-group/privacy";
import type { Request } from "express";
import type { Config } from "../config.js";
import { authFailed } from "../http/errors.js";
import { rawBody } from "../http/body.js";
import { CONFIG } from "../tokens.js";
import { ReplayStore } from "./replay-store.js";

/**
 * Read-only routes skip the replay store: the signature has no nonce, so the same check sent twice within one
 * second is byte-identical and would be refused as a replay, while replaying a read changes nothing (§3).
 */
export const SKIP_REPLAY = "privacy:skip-replay";
export const ReadOnly = () => SetMetadata(SKIP_REPLAY, true);

const callers = new WeakMap<Request, PrivacyAppId>();

@Injectable()
export class AppSignatureGuard implements CanActivate {
  private readonly logger = new Logger("auth");

  constructor(
    @Inject(CONFIG) private readonly config: Config,
    @Inject(ReplayStore) private readonly replay: ReplayStore,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const result = verifyPrivacyRequest({
      secret: (app) => this.config.appSecrets.get(app),
      method: req.method,
      path: req.originalUrl,
      rawBody: rawBody(req),
      headers: req.headers,
    });
    if (!result.ok) {
      this.logger.warn(`app auth rejected reason=${result.reason}`);
      throw authFailed();
    }
    // verifyPrivacyRequest() accepted it, so the header is a single string.
    const signature = String(req.headers[PRIVACY_SIGNATURE_HEADER.toLowerCase()]);
    const readOnly = this.reflector.get<boolean | undefined>(SKIP_REPLAY, context.getHandler()) === true;
    if (!readOnly && !(await this.replay.accept(signature))) {
      this.logger.warn(`app auth rejected reason=replay app=${result.app}`);
      throw authFailed();
    }
    callers.set(req, result.app);
    return true;
  }
}

/** The app id proven by AppSignatureGuard. */
export const CallerApp = createParamDecorator((_: unknown, context: ExecutionContext): PrivacyAppId => {
  const app = callers.get(context.switchToHttp().getRequest<Request>());
  if (app === undefined) throw authFailed();
  return app;
});
