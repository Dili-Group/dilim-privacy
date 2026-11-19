import { Module } from "@nestjs/common";
import { AdminGuard } from "./admin.guard.js";
import { AppSignatureGuard } from "./app-signature.guard.js";
import { ReplayStore } from "./replay-store.js";

@Module({
  providers: [ReplayStore, AppSignatureGuard, AdminGuard],
  exports: [ReplayStore, AppSignatureGuard, AdminGuard],
})
export class AuthModule {}
