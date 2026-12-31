CREATE TABLE "development_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"concept_id" uuid NOT NULL,
	"kind" text DEFAULT 'note' NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "development_notes_kind_valid" CHECK ("development_notes"."kind" in ('note', 'progress'))
);
--> statement-breakpoint
CREATE TABLE "evaluation_criteria" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"sort_order" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "evaluation_summaries" (
	"concept_id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"strongest_feature" text DEFAULT '' NOT NULL,
	"weakest_area" text DEFAULT '' NOT NULL,
	"biggest_assumption" text DEFAULT '' NOT NULL,
	"most_important_experiment" text DEFAULT '' NOT NULL,
	"evidence_needed" text DEFAULT '' NOT NULL,
	"next_recommended_action" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "evaluations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"concept_id" uuid NOT NULL,
	"criterion_id" uuid NOT NULL,
	"score" integer,
	"explanation" text DEFAULT '' NOT NULL,
	"evidence" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evaluations_score_requires_evidence" CHECK ("evaluations"."score" is null or ("evaluations"."score" between 1 and 5 and length(btrim("evaluations"."explanation")) > 0 and length(btrim("evaluations"."evidence")) > 0))
);
--> statement-breakpoint
CREATE TABLE "game_concepts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"title" text NOT NULL,
	"pitch" text DEFAULT '' NOT NULL,
	"core_hook" text DEFAULT '' NOT NULL,
	"genre" text DEFAULT '' NOT NULL,
	"target_audience" text DEFAULT '' NOT NULL,
	"core_loop" text DEFAULT '' NOT NULL,
	"primary_mechanics" text DEFAULT '' NOT NULL,
	"interacting_systems" text DEFAULT '' NOT NULL,
	"emergent_interactions" text DEFAULT '' NOT NULL,
	"player_progression" text DEFAULT '' NOT NULL,
	"ownership_rewards" text DEFAULT '' NOT NULL,
	"visual_audio_direction" text DEFAULT '' NOT NULL,
	"strengths" text DEFAULT '' NOT NULL,
	"weaknesses" text DEFAULT '' NOT NULL,
	"unproven_assumptions" text DEFAULT '' NOT NULL,
	"next_action" text DEFAULT '' NOT NULL,
	"blockers" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'New Idea' NOT NULL,
	"status_before_archive" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_concepts_status_valid" CHECK ("game_concepts"."status" in ('New Idea', 'Exploring', 'Under Evaluation', 'Prototype Candidate', 'Prototyping', 'In Development', 'Completed', 'Archived')),
	CONSTRAINT "game_concepts_status_before_archive_valid" CHECK ("game_concepts"."status_before_archive" is null or "game_concepts"."status_before_archive" in ('New Idea', 'Exploring', 'Under Evaluation', 'Prototype Candidate', 'Prototyping', 'In Development', 'Completed', 'Archived')),
	CONSTRAINT "game_concepts_title_not_blank" CHECK (length(btrim("game_concepts"."title")) > 0)
);
--> statement-breakpoint
CREATE TABLE "milestones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"concept_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'planned' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "milestones_status_valid" CHECK ("milestones"."status" in ('planned', 'in_progress', 'done'))
);
--> statement-breakpoint
CREATE TABLE "playtest_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"concept_id" uuid NOT NULL,
	"session_date" date NOT NULL,
	"build_label" text DEFAULT '' NOT NULL,
	"participant" text DEFAULT '' NOT NULL,
	"observations" text NOT NULL,
	"confusion_points" text DEFAULT '' NOT NULL,
	"delight_points" text DEFAULT '' NOT NULL,
	"follow_up" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"id" uuid PRIMARY KEY NOT NULL,
	"display_name" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_decisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"concept_id" uuid NOT NULL,
	"decision" text NOT NULL,
	"rationale" text NOT NULL,
	"alternatives" text DEFAULT '' NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "research_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"concept_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"source_url" text DEFAULT '' NOT NULL,
	"verification" text DEFAULT 'unverified' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "research_notes_kind_valid" CHECK ("research_notes"."kind" in ('reference', 'comparable', 'market', 'inspiration', 'finding', 'question')),
	CONSTRAINT "research_notes_verification_valid" CHECK ("research_notes"."verification" in ('unverified', 'verified', 'disputed'))
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"concept_id" uuid NOT NULL,
	"from_status" text,
	"to_status" text NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "status_history_to_valid" CHECK ("status_history"."to_status" in ('New Idea', 'Exploring', 'Under Evaluation', 'Prototype Candidate', 'Prototyping', 'In Development', 'Completed', 'Archived'))
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_lowercase" CHECK ("users"."email" = lower("users"."email"))
);
--> statement-breakpoint
ALTER TABLE "development_notes" ADD CONSTRAINT "development_notes_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "development_notes" ADD CONSTRAINT "development_notes_concept_id_game_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."game_concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluation_summaries" ADD CONSTRAINT "evaluation_summaries_concept_id_game_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."game_concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluation_summaries" ADD CONSTRAINT "evaluation_summaries_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_concept_id_game_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."game_concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_criterion_id_evaluation_criteria_id_fk" FOREIGN KEY ("criterion_id") REFERENCES "public"."evaluation_criteria"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_concepts" ADD CONSTRAINT "game_concepts_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milestones" ADD CONSTRAINT "milestones_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milestones" ADD CONSTRAINT "milestones_concept_id_game_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."game_concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "playtest_records" ADD CONSTRAINT "playtest_records_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "playtest_records" ADD CONSTRAINT "playtest_records_concept_id_game_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."game_concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_id_users_id_fk" FOREIGN KEY ("id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_decisions" ADD CONSTRAINT "project_decisions_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_decisions" ADD CONSTRAINT "project_decisions_concept_id_game_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."game_concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_notes" ADD CONSTRAINT "research_notes_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_notes" ADD CONSTRAINT "research_notes_concept_id_game_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."game_concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "status_history" ADD CONSTRAINT "status_history_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "status_history" ADD CONSTRAINT "status_history_concept_id_game_concepts_id_fk" FOREIGN KEY ("concept_id") REFERENCES "public"."game_concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "development_notes_owner_idx" ON "development_notes" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "development_notes_concept_idx" ON "development_notes" USING btree ("concept_id");--> statement-breakpoint
CREATE UNIQUE INDEX "evaluation_criteria_key_unique" ON "evaluation_criteria" USING btree ("key");--> statement-breakpoint
CREATE UNIQUE INDEX "evaluation_criteria_sort_unique" ON "evaluation_criteria" USING btree ("sort_order");--> statement-breakpoint
CREATE INDEX "evaluation_summaries_owner_idx" ON "evaluation_summaries" USING btree ("owner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "evaluations_concept_criterion_unique" ON "evaluations" USING btree ("concept_id","criterion_id");--> statement-breakpoint
CREATE INDEX "evaluations_owner_idx" ON "evaluations" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "game_concepts_owner_idx" ON "game_concepts" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "game_concepts_owner_status_idx" ON "game_concepts" USING btree ("owner_id","status");--> statement-breakpoint
CREATE INDEX "game_concepts_owner_updated_idx" ON "game_concepts" USING btree ("owner_id","updated_at");--> statement-breakpoint
CREATE INDEX "milestones_owner_idx" ON "milestones" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "milestones_concept_idx" ON "milestones" USING btree ("concept_id");--> statement-breakpoint
CREATE INDEX "playtest_records_owner_idx" ON "playtest_records" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "playtest_records_concept_idx" ON "playtest_records" USING btree ("concept_id");--> statement-breakpoint
CREATE INDEX "project_decisions_owner_idx" ON "project_decisions" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "project_decisions_concept_idx" ON "project_decisions" USING btree ("concept_id");--> statement-breakpoint
CREATE INDEX "research_notes_owner_idx" ON "research_notes" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "research_notes_concept_idx" ON "research_notes" USING btree ("concept_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_token_hash_unique" ON "sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "status_history_owner_idx" ON "status_history" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "status_history_concept_idx" ON "status_history" USING btree ("concept_id","changed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_unique" ON "users" USING btree (lower("email"));