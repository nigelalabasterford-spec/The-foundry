-- =============================================================================
-- THE FOUNDRY — Row Level Security, application role, and criteria catalogue
-- =============================================================================
--
-- How security works in this database
--
-- 1. The application connects with DATABASE_URL (a privileged database user).
--    That user is used only for account bootstrap (sign-up, sign-in, session
--    lookup) and for schema management.
-- 2. Every query about a user's own data runs inside a transaction that first
--    switches to the restricted role `foundry_app` and records the signed-in
--    user's id in the setting `app.user_id`. See src/db/with-user.ts.
-- 3. The policies below only allow `foundry_app` to read or change rows whose
--    owner_id equals that id. Because the role is not the table owner and does
--    not bypass RLS, PostgreSQL enforces the rules even if application code
--    has a bug.
--
-- The same policies work on Supabase (connect with the postgres/pooler
-- connection string and keep this migration unchanged).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Restricted application role
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'foundry_app') THEN
    CREATE ROLE foundry_app NOLOGIN NOBYPASSRLS;
  END IF;
  -- Allow the migrating / connecting user to switch into the restricted role.
  EXECUTE format('GRANT foundry_app TO %I', current_user);
END
$$;

GRANT USAGE ON SCHEMA public TO foundry_app;

-- ---------------------------------------------------------------------------
-- 2. Helper: the signed-in user's id, or NULL when no user context is set
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app_current_user_id() RETURNS uuid
LANGUAGE sql STABLE
AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '')::uuid
$$;

GRANT EXECUTE ON FUNCTION app_current_user_id() TO foundry_app;

-- ---------------------------------------------------------------------------
-- 3. Enable RLS on every table
-- ---------------------------------------------------------------------------
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_concepts ENABLE ROW LEVEL SECURITY;
ALTER TABLE evaluation_criteria ENABLE ROW LEVEL SECURITY;
ALTER TABLE evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE evaluation_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE development_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE playtest_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE research_notes ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 4. Policies: accounts
-- ---------------------------------------------------------------------------
CREATE POLICY users_self_select ON users FOR SELECT TO foundry_app
  USING (id = app_current_user_id());
CREATE POLICY users_self_update ON users FOR UPDATE TO foundry_app
  USING (id = app_current_user_id()) WITH CHECK (id = app_current_user_id());

CREATE POLICY profiles_owner_all ON profiles FOR ALL TO foundry_app
  USING (id = app_current_user_id()) WITH CHECK (id = app_current_user_id());

CREATE POLICY sessions_owner_all ON sessions FOR ALL TO foundry_app
  USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());

-- ---------------------------------------------------------------------------
-- 5. Policies: concepts (direct ownership)
-- ---------------------------------------------------------------------------
CREATE POLICY game_concepts_owner_all ON game_concepts FOR ALL TO foundry_app
  USING (owner_id = app_current_user_id())
  WITH CHECK (owner_id = app_current_user_id());

-- ---------------------------------------------------------------------------
-- 6. Policies: child records (owner must match AND the concept must be visible
--    to the user; the EXISTS sub-query is itself filtered by game_concepts RLS)
-- ---------------------------------------------------------------------------
CREATE POLICY evaluations_owner_all ON evaluations FOR ALL TO foundry_app
  USING (owner_id = app_current_user_id() AND EXISTS (SELECT 1 FROM game_concepts c WHERE c.id = concept_id))
  WITH CHECK (owner_id = app_current_user_id() AND EXISTS (SELECT 1 FROM game_concepts c WHERE c.id = concept_id));

CREATE POLICY evaluation_summaries_owner_all ON evaluation_summaries FOR ALL TO foundry_app
  USING (owner_id = app_current_user_id() AND EXISTS (SELECT 1 FROM game_concepts c WHERE c.id = concept_id))
  WITH CHECK (owner_id = app_current_user_id() AND EXISTS (SELECT 1 FROM game_concepts c WHERE c.id = concept_id));

CREATE POLICY milestones_owner_all ON milestones FOR ALL TO foundry_app
  USING (owner_id = app_current_user_id() AND EXISTS (SELECT 1 FROM game_concepts c WHERE c.id = concept_id))
  WITH CHECK (owner_id = app_current_user_id() AND EXISTS (SELECT 1 FROM game_concepts c WHERE c.id = concept_id));

CREATE POLICY development_notes_owner_all ON development_notes FOR ALL TO foundry_app
  USING (owner_id = app_current_user_id() AND EXISTS (SELECT 1 FROM game_concepts c WHERE c.id = concept_id))
  WITH CHECK (owner_id = app_current_user_id() AND EXISTS (SELECT 1 FROM game_concepts c WHERE c.id = concept_id));

CREATE POLICY status_history_owner_all ON status_history FOR ALL TO foundry_app
  USING (owner_id = app_current_user_id() AND EXISTS (SELECT 1 FROM game_concepts c WHERE c.id = concept_id))
  WITH CHECK (owner_id = app_current_user_id() AND EXISTS (SELECT 1 FROM game_concepts c WHERE c.id = concept_id));

CREATE POLICY playtest_records_owner_all ON playtest_records FOR ALL TO foundry_app
  USING (owner_id = app_current_user_id() AND EXISTS (SELECT 1 FROM game_concepts c WHERE c.id = concept_id))
  WITH CHECK (owner_id = app_current_user_id() AND EXISTS (SELECT 1 FROM game_concepts c WHERE c.id = concept_id));

CREATE POLICY project_decisions_owner_all ON project_decisions FOR ALL TO foundry_app
  USING (owner_id = app_current_user_id() AND EXISTS (SELECT 1 FROM game_concepts c WHERE c.id = concept_id))
  WITH CHECK (owner_id = app_current_user_id() AND EXISTS (SELECT 1 FROM game_concepts c WHERE c.id = concept_id));

CREATE POLICY research_notes_owner_all ON research_notes FOR ALL TO foundry_app
  USING (owner_id = app_current_user_id() AND EXISTS (SELECT 1 FROM game_concepts c WHERE c.id = concept_id))
  WITH CHECK (owner_id = app_current_user_id() AND EXISTS (SELECT 1 FROM game_concepts c WHERE c.id = concept_id));

-- ---------------------------------------------------------------------------
-- 7. Policies: shared criteria catalogue (readable by every signed-in user,
--    writable only by migrations, never by the application role)
-- ---------------------------------------------------------------------------
CREATE POLICY evaluation_criteria_read ON evaluation_criteria FOR SELECT TO foundry_app
  USING (true);

-- ---------------------------------------------------------------------------
-- 8. Table privileges for the application role (RLS still applies on top)
-- ---------------------------------------------------------------------------
GRANT SELECT, UPDATE ON users TO foundry_app;
GRANT SELECT, INSERT, UPDATE ON profiles TO foundry_app;
GRANT SELECT, DELETE ON sessions TO foundry_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON game_concepts TO foundry_app;
GRANT SELECT ON evaluation_criteria TO foundry_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON evaluations TO foundry_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON evaluation_summaries TO foundry_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON milestones TO foundry_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON development_notes TO foundry_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON status_history TO foundry_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON playtest_records TO foundry_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON project_decisions TO foundry_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON research_notes TO foundry_app;

-- ---------------------------------------------------------------------------
-- 9. The fixed evaluation criteria (stable UUIDs so exports stay portable)
-- ---------------------------------------------------------------------------
INSERT INTO evaluation_criteria (id, key, name, description, sort_order) VALUES
  ('c0000000-0000-4000-8000-000000000001', 'hook_strength', 'Hook strength', 'Does the idea grab attention in one sentence?', 1),
  ('c0000000-0000-4000-8000-000000000002', 'core_clarity', 'Clarity of core gameplay', 'Can someone describe what the player does moment to moment?', 2),
  ('c0000000-0000-4000-8000-000000000003', 'mechanical_emergence', 'Mechanical emergence', 'Do simple rules combine into interactions nobody scripted?', 3),
  ('c0000000-0000-4000-8000-000000000004', 'strategic_depth', 'Strategic depth', 'Do meaningful choices have consequences that matter later?', 4),
  ('c0000000-0000-4000-8000-000000000005', 'player_agency', 'Player agency', 'Can players pursue their own goals and approaches?', 5),
  ('c0000000-0000-4000-8000-000000000006', 'player_ownership', 'Player ownership', 'Do players feel their creations, collections or choices belong to them?', 6),
  ('c0000000-0000-4000-8000-000000000007', 'emotional_appeal', 'Emotional and experiential appeal', 'Does the experience produce a feeling worth returning for?', 7),
  ('c0000000-0000-4000-8000-000000000008', 'replayability', 'Replayability', 'Is there a reason to play again after the first session?', 8),
  ('c0000000-0000-4000-8000-000000000009', 'accessibility', 'Accessibility', 'Can a broad range of players understand and enjoy the core loop?', 9),
  ('c0000000-0000-4000-8000-000000000010', 'originality', 'Originality and differentiation', 'What makes this different from comparable games?', 10),
  ('c0000000-0000-4000-8000-000000000011', 'production_feasibility', 'Production feasibility', 'Can this be built with the time, skills and budget realistically available?', 11),
  ('c0000000-0000-4000-8000-000000000012', 'prototypeability', 'Prototypeability', 'How quickly can the core question be tested with a rough prototype?', 12)
ON CONFLICT (key) DO NOTHING;
