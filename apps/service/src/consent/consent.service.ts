import { Inject, Injectable, Logger } from "@nestjs/common";
import type { ConsentState, PrivacyAppId, Purpose } from "@dili-group/privacy";
import { and, arrayOverlaps, desc, inArray } from "drizzle-orm";
import type { Config } from "../config.js";
import { Database } from "../db/database.js";
import { consentEvents } from "../db/schema.js";
import { type Subject, subjectKeys } from "../subject.js";
import { CONFIG } from "../tokens.js";

export interface NewConsentEvent {
  readonly subject: Subject;
  readonly purpose: Purpose;
  readonly action: "grant" | "withdraw";
  readonly source: string;
  readonly noticeVersion: string;
  readonly occurredAt: Date;
}

@Injectable()
export class ConsentService {
  private readonly logger = new Logger("consent");

  constructor(
    @Inject(CONFIG) private readonly config: Config,
    @Inject(Database) private readonly database: Database,
  ) {}

  async record(app: PrivacyAppId, event: NewConsentEvent): Promise<string> {
    const [row] = await this.database.db
      .insert(consentEvents)
      .values({
        subjectKeys: subjectKeys(this.config.subjectSecret, event.subject),
        app,
        purpose: event.purpose,
        action: event.action,
        source: event.source,
        noticeVersion: event.noticeVersion,
        occurredAt: event.occurredAt,
      })
      .returning({ id: consentEvents.id });
    if (row === undefined) throw new Error("consent insert returned no row");
    this.logger.log(`consent recorded id=${row.id} app=${app} purpose=${event.purpose} action=${event.action}`);
    return row.id;
  }

  /** Latest event by `occurred_at` across every key of the subject wins; no event ⇒ not granted. */
  async check(subject: Subject, purposes: readonly Purpose[]): Promise<Record<string, ConsentState>> {
    const rows = await this.database.db
      .selectDistinctOn([consentEvents.purpose], {
        purpose: consentEvents.purpose,
        action: consentEvents.action,
        noticeVersion: consentEvents.noticeVersion,
        occurredAt: consentEvents.occurredAt,
      })
      .from(consentEvents)
      .where(
        and(
          arrayOverlaps(consentEvents.subjectKeys, subjectKeys(this.config.subjectSecret, subject)),
          inArray(consentEvents.purpose, [...purposes]),
        ),
      )
      // Same occurred_at: the later arrival wins, then the id keeps the answer deterministic.
      .orderBy(consentEvents.purpose, desc(consentEvents.occurredAt), desc(consentEvents.receivedAt), desc(consentEvents.id));
    const latest = new Map(rows.map((r) => [r.purpose, r]));
    const results: Record<string, ConsentState> = {};
    for (const purpose of purposes) {
      const row = latest.get(purpose);
      results[purpose] =
        row?.action === "grant"
          ? { granted: true, notice_version: row.noticeVersion, at: row.occurredAt.toISOString() }
          : { granted: false };
    }
    return results;
  }
}
