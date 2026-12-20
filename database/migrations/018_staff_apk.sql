CREATE TABLE staff_apk (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  workflow_run bigint NOT NULL CHECK (workflow_run > 0),
  workflow_attempt integer NOT NULL CHECK (workflow_attempt > 0),
  commit_sha text NOT NULL CHECK (commit_sha ~ '^[a-f0-9]{40}$'),
  digest text NOT NULL CHECK (digest ~ '^[a-f0-9]{64}$'),
  apk bytea NOT NULL CHECK (octet_length(apk) BETWEEN 1024 AND 25000000),
  uploaded_at timestamptz NOT NULL DEFAULT now()
);
