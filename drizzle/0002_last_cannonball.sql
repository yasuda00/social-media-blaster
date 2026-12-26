CREATE TABLE "composer_selections" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"draft_id" uuid NOT NULL,
	"fresh" boolean NOT NULL
);
--> statement-breakpoint
ALTER TABLE public.composer_selections ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.composer_selections FROM PUBLIC, anon, authenticated;
