-- Add columns to analysis_results for batch test support
ALTER TABLE analysis_results ADD COLUMN IF NOT EXISTS cost FLOAT;
ALTER TABLE analysis_results ADD COLUMN IF NOT EXISTS run_number INTEGER DEFAULT 1;
ALTER TABLE analysis_results ADD COLUMN IF NOT EXISTS batch_id UUID;

-- Batch test runs
CREATE TABLE IF NOT EXISTS batch_tests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID,
  prompt_version TEXT,
  status TEXT DEFAULT 'running',  -- running, completed, failed
  models JSONB,                   -- list of model IDs tested
  started_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  summary JSONB                   -- aggregated comparison results
);

CREATE INDEX IF NOT EXISTS idx_batch_tests_status ON batch_tests(status);

-- Encrypted API keys per user
CREATE TABLE IF NOT EXISTS user_api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,
  provider TEXT NOT NULL,
  encrypted_key TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_user_api_keys_user ON user_api_keys(user_id);
