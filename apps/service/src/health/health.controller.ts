import { Controller, Get, HttpException, HttpStatus, Inject } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { Database } from "../db/database.js";

@Controller("health")
export class HealthController {
  constructor(@Inject(Database) private readonly database: Database) {}

  @Get()
  async health(): Promise<{ status: "ok" }> {
    try {
      await this.database.db.execute(sql`select 1`);
    } catch {
      throw new HttpException("unavailable", HttpStatus.SERVICE_UNAVAILABLE);
    }
    return { status: "ok" };
  }
}
