CREATE TYPE "public"."thread_chain_status" AS ENUM('draft', 'scheduled', 'publishing', 'published', 'partial_failure');--> statement-breakpoint
CREATE TYPE "public"."thread_item_status" AS ENUM('pending', 'publishing', 'published', 'failed');--> statement-breakpoint
CREATE TYPE "public"."thread_reply_control" AS ENUM('everyone', 'accounts_you_follow', 'mentioned_only', 'followers_only');--> statement-breakpoint
CREATE TABLE "mcp_api_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"key_hash" text NOT NULL,
	"last_used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mcp_api_keys_key_hash_unique" UNIQUE("key_hash")
);
--> statement-breakpoint
CREATE TABLE "thread_chains" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"account_id" uuid,
	"topic_tag" text,
	"reply_control" "thread_reply_control" DEFAULT 'everyone' NOT NULL,
	"scheduled_for" timestamp with time zone,
	"status" "thread_chain_status" DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "thread_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chain_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"container_id" text,
	"published_post_id" text,
	"permalink" text,
	"status" "thread_item_status" DEFAULT 'pending' NOT NULL,
	"error_message" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "threads_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"threads_user_id" text NOT NULL,
	"username" text NOT NULL,
	"avatar_url" text,
	"encrypted_access_token" text NOT NULL,
	"token_expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "thread_chains" ADD CONSTRAINT "thread_chains_account_id_threads_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."threads_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "thread_items" ADD CONSTRAINT "thread_items_chain_id_thread_chains_id_fk" FOREIGN KEY ("chain_id") REFERENCES "public"."thread_chains"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "thread_chains_user_status_idx" ON "thread_chains" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "thread_chains_schedule_idx" ON "thread_chains" USING btree ("status","scheduled_for");--> statement-breakpoint
CREATE INDEX "thread_items_chain_position_idx" ON "thread_items" USING btree ("chain_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "threads_accounts_user_threads_idx" ON "threads_accounts" USING btree ("user_id","threads_user_id");