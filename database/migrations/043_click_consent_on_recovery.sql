-- The pre-pilot app releases payment in one transaction but does not know
-- that CLICK can have a pending substitute. Enforce this even on app rollback.
CREATE OR REPLACE FUNCTION enforce_click_consent_before_receipt()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status='awaiting_stock' AND NEW.status='awaiting_receipt'
  AND EXISTS (
   SELECT 1 FROM order_substitutions s
   WHERE s.order_id=NEW.order_id AND s.status='pending'
  ) THEN
  RAISE EXCEPTION USING ERRCODE='23514', CONSTRAINT='click_consent_required',
   MESSAGE='substitution_pending';
 END IF;
 RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER enforce_click_consent_before_receipt
 BEFORE UPDATE OF status ON payments
 FOR EACH ROW EXECUTE FUNCTION enforce_click_consent_before_receipt();
