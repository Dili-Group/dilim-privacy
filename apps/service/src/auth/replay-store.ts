import { createHash } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { lt, sql } from "drizzle-orm";
import { Database } from "../db/database.js";
import { seenSignatures } from "../db/schema.js";

/** Twice the ±300 s signature window: a signature older than this is already rejected as expired. */
export const SEEN_SIGNATURE_TTL_SEC = 600;

/** Replay store of spec §3: each accepted signature is good exactly once. */
@Injectable()
export class ReplayStore {
  constructor(@Inject(Database) private readonly database: Database) {}

  /** True the first time a signature is seen, false on a replay. Atomic across service instances. */
  async accept(signature: string): Promise<boolean> {
    const hash = createHash("sha256").update(signature, "utf8").digest("hex");
    const rows = await this.database.db
      .insert(seenSignatures)
      .values({ hash, expiresAt: sql`now() + make_interval(secs => ${SEEN_SIGNATURE_TTL_SEC})` })
      .onConflictDoNothing()
      .returning({ hash: seenSignatures.hash });
    return rows.length === 1;
  }

  async prune(): Promise<number> {
    const rows = await this.database.db
      .delete(seenSignatures)
      .where(lt(seenSignatures.expiresAt, sql`now()`))
      .returning({ hash: seenSignatures.hash });
    return rows.length;
  }
}
