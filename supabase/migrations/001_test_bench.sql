-- Analysis results from test runs
create table if not exists analysis_results (
  id uuid primary key default gen_random_uuid(),
  test_case_id text not null,
  provider text not null,
  model text not null,
  prompt_version text not null default 'v1.0',
  raw_response jsonb,
  parsed_data jsonb,
  calculations jsonb,
  tokens_used integer default 0,
  processing_time_ms integer default 0,
  created_at timestamptz default now()
);

-- Accuracy reports
create table if not exists accuracy_reports (
  id uuid primary key default gen_random_uuid(),
  test_case_id text not null,
  analysis_id uuid references analysis_results(id) on delete cascade,
  model text not null,
  prompt_version text not null default 'v1.0',
  overall_accuracy float not null,
  detail jsonb not null,
  created_at timestamptz default now()
);

-- Prompt versions
create table if not exists prompt_versions (
  id uuid primary key default gen_random_uuid(),
  step text not null,
  version text not null,
  prompt_text text not null,
  changelog text,
  accuracy_score float,
  created_at timestamptz default now()
);

-- Indexes
create index if not exists idx_analysis_results_test_case on analysis_results(test_case_id);
create index if not exists idx_analysis_results_model on analysis_results(model);
create index if not exists idx_accuracy_reports_test_case on accuracy_reports(test_case_id);
create index if not exists idx_accuracy_reports_model on accuracy_reports(model);
