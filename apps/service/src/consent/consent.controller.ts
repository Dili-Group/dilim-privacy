import { Controller, HttpCode, Inject, Post, Req, UseGuards } from "@nestjs/common";
import { type ConsentCheckResponse, type ConsentRecordResponse, PURPOSES, type PrivacyAppId } from "@dili-group/privacy";
import type { Request } from "express";
import { z } from "zod";
import { AppSignatureGuard, CallerApp, ReadOnly } from "../auth/app-signature.guard.js";
import { badRequest } from "../http/errors.js";
import { parseBody } from "../http/body.js";
import { subjectSchema } from "../subject.js";
import { ConsentService } from "./consent.service.js";

/** An event dated in the future would outrank every later real event, so only clock skew is tolerated. */
const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;

// `source` and `notice_version` are labels, not PII; the length cap keeps free text out.
const label = z.string().trim().min(1).max(100);

const recordSchema = z
  .object({
    subject: subjectSchema,
    purpose: z.enum(PURPOSES),
    action: z.enum(["grant", "withdraw"]),
    source: label,
    notice_version: label,
    occurred_at: z.iso.datetime({ offset: true }),
  })
  .strict();

const checkSchema = z
  .object({
    subject: subjectSchema,
    purposes: z
      .array(z.enum(PURPOSES))
      .min(1)
      .refine((p) => new Set(p).size === p.length, "duplicate purpose"),
  })
  .strict();

@Controller("v1/consents")
@UseGuards(AppSignatureGuard)
export class ConsentController {
  constructor(@Inject(ConsentService) private readonly consents: ConsentService) {}

  @Post()
  async record(@Req() req: Request, @CallerApp() app: PrivacyAppId): Promise<ConsentRecordResponse> {
    const body = parseBody(req, recordSchema);
    const occurredAt = new Date(body.occurred_at);
    if (occurredAt.getTime() > Date.now() + MAX_FUTURE_SKEW_MS) throw badRequest();
    const id = await this.consents.record(app, {
      subject: body.subject,
      purpose: body.purpose,
      action: body.action,
      source: body.source,
      noticeVersion: body.notice_version,
      occurredAt,
    });
    return { id };
  }

  @Post("check")
  @HttpCode(200)
  @ReadOnly()
  async check(@Req() req: Request): Promise<ConsentCheckResponse> {
    const body = parseBody(req, checkSchema);
    return { results: await this.consents.check(body.subject, body.purposes) };
  }
}
