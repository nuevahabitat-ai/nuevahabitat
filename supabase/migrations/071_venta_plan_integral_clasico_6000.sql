-- Venta integral (3.500 € + IVA vendedor) vs clásica (6.000 € + IVA vendedor)
ALTER TABLE vendedores DROP CONSTRAINT IF EXISTS vendedores_plan_venta_check;
ALTER TABLE vendedores ADD CONSTRAINT vendedores_plan_venta_check
  CHECK (plan_venta IN ('clasico', 'integral', 'digital', 'digital_comercial_bcn'));

COMMENT ON COLUMN vendedores.plan_venta IS 'clasico (6000) | integral (3500) | digital | digital_comercial_bcn';

-- Expedientes «clásico» históricos a 3.500 € son venta integral
UPDATE vendedores
SET plan_venta = 'integral',
    honorarios_base = 3500
WHERE plan_venta = 'clasico'
  AND honorarios_base = 3500;