CREATE TABLE "consent_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject_keys" text[] NOT NULL,
	"app" text NOT NULL,
	"purpose" text NOT NULL,
	"action" text NOT NULL,
	"source" text NOT NULL,
	"notice_version" text NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consent_events_action_check" CHECK ("consent_events"."action" in ('grant', 'withdraw'))
);
--> statement-breakpoint
CREATE TABLE "dsar_app_calls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"app" text NOT NULL,
	"base_url" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_error_code" text,
	"result_counts" jsonb,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dsar_app_calls_status_check" CHECK ("dsar_app_calls"."status" in ('pending', 'done', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "dsar_exports" (
	"call_id" uuid PRIMARY KEY NOT NULL,
	"request_id" uuid NOT NULL,
	"app" text NOT NULL,
	"payload_enc" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dsar_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" text NOT NULL,
	"dry_run" boolean DEFAULT false NOT NULL,
	"apps" text[] NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	"subject_enc" text,
	"consent_events_erased" integer,
	CONSTRAINT "dsar_requests_type_check" CHECK ("dsar_requests"."type" in ('lookup', 'export', 'erase')),
	CONSTRAINT "dsar_requests_status_check" CHECK ("dsar_requests"."status" in ('pending', 'done', 'failed', 'closed'))
);
--> statement-breakpoint
CREATE TABLE "seen_signatures" (
	"hash" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "dsar_app_calls" ADD CONSTRAINT "dsar_app_calls_request_id_dsar_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."dsar_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsar_exports" ADD CONSTRAINT "dsar_exports_call_id_dsar_app_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."dsar_app_calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dsar_exports" ADD CONSTRAINT "dsar_exports_request_id_dsar_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."dsar_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consent_events_subject_keys_idx" ON "consent_events" USING gin ("subject_keys");--> statement-breakpoint
CREATE UNIQUE INDEX "dsar_app_calls_request_app_url_idx" ON "dsar_app_calls" USING btree ("request_id","app","base_url");--> statement-breakpoint
CREATE INDEX "dsar_app_calls_due_idx" ON "dsar_app_calls" USING btree ("next_attempt_at") WHERE "dsar_app_calls"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "dsar_exports_request_idx" ON "dsar_exports" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "seen_signatures_expires_at_idx" ON "seen_signatures" USING btree ("expires_at");