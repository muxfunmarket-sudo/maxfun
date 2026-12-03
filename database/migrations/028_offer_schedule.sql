ALTER TABLE telegram_offer_campaigns ADD COLUMN scheduled_at timestamptz;
CREATE UNIQUE INDEX telegram_offer_schedule_slot ON telegram_offer_campaigns(scheduled_at) WHERE scheduled_at IS NOT NULL;
