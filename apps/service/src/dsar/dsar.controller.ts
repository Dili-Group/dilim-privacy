import { Controller, Get, HttpCode, Inject, Param, Post, Req, UseGuards } from "@nestjs/common";
import { PRIVACY_APP_IDS } from "@dili-group/privacy";
import type { Request } from "express";
import { z } from "zod";
import { AdminGuard } from "../auth/admin.guard.js";
import { DSAR_TYPES } from "../db/schema.js";
import { parseBody } from "../http/body.js";
import { notFound } from "../http/errors.js";
import { subjectSchema } from "../subject.js";
import { DsarService } from "./dsar.service.js";

const createSchema = z
  .object({
    type: z.enum(DSAR_TYPES),
    subject: subjectSchema,
    apps: z
      .array(z.enum(PRIVACY_APP_IDS))
      .min(1)
      .refine((a) => new Set(a).size === a.length, "duplicate app")
      .optional(),
    dry_run: z.boolean().optional(),
  })
  .strict();

const idSchema = z.uuid();

/** Operator API (spec §6), bearer PRIVACY_ADMIN_TOKEN. */
@Controller("v1/dsar")
@UseGuards(AdminGuard)
export class DsarController {
  constructor(@Inject(DsarService) private readonly dsar: DsarService) {}

  @Post()
  create(@Req() req: Request) {
    const body = parseBody(req, createSchema);
    return this.dsar.create({ type: body.type, subject: body.subject, apps: body.apps, dryRun: body.dry_run ?? false });
  }

  @Get(":id")
  get(@Param("id") id: string) {
    return this.dsar.get(requestId(id));
  }

  @Get(":id/export")
  export(@Param("id") id: string) {
    return this.dsar.exportBundle(requestId(id));
  }

  @Post(":id/retry")
  @HttpCode(200)
  retry(@Param("id") id: string) {
    return this.dsar.retry(requestId(id));
  }

  @Post(":id/close")
  @HttpCode(200)
  close(@Param("id") id: string) {
    return this.dsar.close(requestId(id));
  }
}

/** A malformed id is simply not found: Postgres would otherwise reject it as a uuid and answer 500. */
function requestId(id: string): string {
  if (!idSchema.safeParse(id).success) throw notFound();
  return id;
}
