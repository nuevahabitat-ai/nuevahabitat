-- ============================================================
-- NuevaHabitat · Migración 081
-- Particulares (captación): tipo de operación, tipo de inmueble y
-- publicado por (particular | profesional).
--
-- Se rellenan desde fotocasa-relay (lista), import-particular (ficha)
-- y el captador. Valores por defecto seguros para filas antiguas:
--   tipo_operacion -> 'venta'      (lo que había hasta ahora)
--   tipo_inmueble  -> null         (se infiere del título si hace falta)
--   publicado_por  -> 'particular' (la tabla siempre ha sido de particulares)
-- Ejecutar en Supabase → SQL Editor.
-- ============================================================

ALTER TABLE particulares
  ADD COLUMN IF NOT EXISTS tipo_operacion text,
  ADD COLUMN IF NOT EXISTS tipo_inmueble  text,
  ADD COLUMN IF NOT EXISTS publicado_por  text;

ALTER TABLE particulares DROP CONSTRAINT IF EXISTS particulares_tipo_operacion_check;
ALTER TABLE particulares ADD CONSTRAINT particulares_tipo_operacion_check
  CHECK (tipo_operacion IS NULL OR tipo_operacion IN ('venta', 'alquiler'));

ALTER TABLE particulares DROP CONSTRAINT IF EXISTS particulares_tipo_inmueble_check;
ALTER TABLE particulares ADD CONSTRAINT particulares_tipo_inmueble_check
  CHECK (tipo_inmueble IS NULL OR tipo_inmueble IN (
    'piso', 'atico', 'duplex', 'casa', 'chalet', 'adosado', 'estudio',
    'local', 'oficina', 'nave', 'garaje', 'terreno', 'otro'
  ));

ALTER TABLE particulares DROP CONSTRAINT IF EXISTS particulares_publicado_por_check;
ALTER TABLE particulares ADD CONSTRAINT particulares_publicado_por_check
  CHECK (publicado_por IS NULL OR publicado_por IN ('particular', 'profesional'));

-- Backfill conservador para datos existentes.
UPDATE particulares
   SET tipo_operacion = 'venta'
 WHERE tipo_operacion IS NULL;

UPDATE particulares
   SET publicado_por = 'particular'
 WHERE publicado_por IS NULL;

UPDATE particulares
   SET tipo_inmueble = CASE
     WHEN titulo ~* '\blocal(es)?\b' THEN 'local'
     WHEN titulo ~* '\blocal\s+comercial\b' THEN 'local'
     WHEN titulo ~* '\boficina\b' THEN 'oficina'
     WHEN titulo ~* '\bnave\b' THEN 'nave'
     WHEN titulo ~* '\bgaraje\b|\bparking\b' THEN 'garaje'
     WHEN titulo ~* '\bterreno\b|\bsolar\b' THEN 'terreno'
     WHEN titulo ~* 'ático|atico' THEN 'atico'
     WHEN titulo ~* 'dúplex|duplex' THEN 'duplex'
     WHEN titulo ~* '\bchalet\b' THEN 'chalet'
     WHEN titulo ~* '\bcasa\b' THEN 'casa'
     WHEN titulo ~* '\bestudio\b' THEN 'estudio'
     WHEN titulo ~* '\bpiso\b|\bvivienda\b' THEN 'piso'
     ELSE tipo_inmueble
   END
 WHERE tipo_inmueble IS NULL;

CREATE INDEX IF NOT EXISTS particulares_tipo_operacion_idx ON particulares (tipo_operacion);
CREATE INDEX IF NOT EXISTS particulares_tipo_inmueble_idx ON particulares (tipo_inmueble);
CREATE INDEX IF NOT EXISTS particulares_publicado_por_idx ON particulares (publicado_por);
