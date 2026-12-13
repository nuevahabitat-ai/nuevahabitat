-- Fase de cierre comercial en operaciones (vendedores)
ALTER TABLE vendedores
  ADD COLUMN IF NOT EXISTS estado_cierre text NOT NULL DEFAULT 'pendiente';

COMMENT ON COLUMN vendedores.estado_cierre IS 'pendiente|arras|reserva|escriturado';

ALTER TABLE vendedores DROP CONSTRAINT IF EXISTS vendedores_estado_cierre_check;
ALTER TABLE vendedores
  ADD CONSTRAINT vendedores_estado_cierre_check
  CHECK (estado_cierre IN ('pendiente', 'arras', 'reserva', 'escriturado'));