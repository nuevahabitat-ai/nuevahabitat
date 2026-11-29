-- Captador: alta Telegram intenta fuente='telegram' (hoy cae a 'manual' por CHECK)
ALTER TABLE particulares DROP CONSTRAINT IF EXISTS particulares_fuente_check;
ALTER TABLE particulares ADD CONSTRAINT particulares_fuente_check
  CHECK (fuente IN (
    'kelify', 'idealista', 'fotocasa', 'habitaclia', 'manual', 'otro', 'telegram'
  ));