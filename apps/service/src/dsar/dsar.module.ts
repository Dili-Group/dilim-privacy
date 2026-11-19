import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { DsarController } from "./dsar.controller.js";
import { DsarService } from "./dsar.service.js";
import { DsarWorker } from "./dsar.worker.js";

@Module({
  imports: [AuthModule],
  controllers: [DsarController],
  providers: [DsarService, DsarWorker],
  exports: [DsarWorker],
})
export class DsarModule {}
