ALTER TABLE telegram_customers
 ADD COLUMN telegram_first_name text CHECK (char_length(telegram_first_name) BETWEEN 1 AND 128),
 ADD COLUMN telegram_last_name text CHECK (char_length(telegram_last_name) BETWEEN 1 AND 128);
