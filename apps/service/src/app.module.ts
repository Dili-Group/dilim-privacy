import { type DynamicModule, Global, Module } from "@nestjs/common";
import type { Config } from "./config.js";
import { ConsentModule } from "./consent/consent.module.js";
import { Database } from "./db/database.js";
import { DsarModule } from "./dsar/dsar.module.js";
import { HealthModule } from "./health/health.module.js";
import { CONFIG } from "./tokens.js";

@Global()
@Module({})
class CoreModule {
  static forRoot(config: Config): DynamicModule {
    return {
      module: CoreModule,
      providers: [{ provide: CONFIG, useValue: config }, Database],
      exports: [CONFIG, Database],
    };
  }
}

@Module({})
export class AppModule {
  static forRoot(config: Config): DynamicModule {
    return { module: AppModule, imports: [CoreModule.forRoot(config), ConsentModule, DsarModule, HealthModule] };
  }
}
