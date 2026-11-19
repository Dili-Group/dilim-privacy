import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import express, { type NextFunction, type Request, type Response } from "express";
import { AppModule } from "./app.module.js";
import type { Config } from "./config.js";
import { errorResponse, logInternal, PrivacyExceptionFilter } from "./http/errors.js";

/** Builds the app without listening (tests listen on port 0). */
export async function createApp(config: Config): Promise<NestExpressApplication> {
  // Nest's JSON parser is off: every body stays raw bytes so the app signature (§3) is verified on exactly
  // what was sent, before any parsing. Controllers parse JSON themselves (src/http/body.ts).
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(config), { bodyParser: false });
  app.disable("x-powered-by");
  // inflate: false — a compressed body is refused (415), so the signature covers the bytes on the wire and
  // nothing gets decompressed before auth.
  app.use(express.raw({ type: () => true, limit: "1mb", inflate: false }));
  // Parser errors (413, aborted body) answer with the same bare error bodies as the routes.
  app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(error);
    const { status, body } = errorResponse(error);
    if (status >= 500) logInternal(error);
    res.status(status).json(body);
  });
  app.useGlobalFilters(new PrivacyExceptionFilter());
  return app;
}
