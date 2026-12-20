-- Optional public Telegram handle; only the owner sees it in driver administration.
ALTER TABLE delivery_drivers ADD COLUMN IF NOT EXISTS telegram_username text CHECK (telegram_username ~ '^[A-Za-z0-9_]{1,32}$');
