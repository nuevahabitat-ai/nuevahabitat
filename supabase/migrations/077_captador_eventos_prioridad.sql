-- Cola panel → VPS: prioridad + estado de procesamiento
ALTER TABLE captador_eventos
  ADD COLUMN IF NOT EXISTS prioridad smallint NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS attempts smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS processed_at timestamptz;

COMMENT ON COLUMN captador_eventos.prioridad IS '0=alarma · 1=primer contacto · 2=seguimiento · 3=compatible/WA · 5=resto';
COMMENT ON COLUMN captador_eventos.status IS 'pending|processing|done|failed|skipped';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'captador_eventos_status_check'
  ) THEN
    ALTER TABLE captador_eventos
      ADD CONSTRAINT captador_eventos_status_check
      CHECK (status IN ('pending', 'processing', 'done', 'failed', 'skipped'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS captador_eventos_queue_idx
  ON captador_eventos (status, prioridad ASC, created_at ASC)
  WHERE status IN ('pending', 'processing');

CREATE INDEX IF NOT EXISTS captador_eventos_tipo_status_idx
  ON captador_eventos (tipo, status, created_at DESC);