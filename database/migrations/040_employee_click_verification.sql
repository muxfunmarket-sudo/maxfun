ALTER TABLE employees ADD COLUMN IF NOT EXISTS can_verify_payments boolean NOT NULL DEFAULT false
 CHECK (NOT can_verify_payments OR (role = 'employee' AND active));
