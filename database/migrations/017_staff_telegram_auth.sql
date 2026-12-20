ALTER TABLE employees DROP CONSTRAINT employees_role_check;
ALTER TABLE employees ADD CONSTRAINT employees_role_check CHECK (role IN ('owner','operator','cashier','catalog','employee'));
UPDATE sessions SET expires=now() WHERE staff AND employee_id IN (SELECT id FROM employees WHERE role<>'owner');
