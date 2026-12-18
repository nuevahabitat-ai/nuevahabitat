-- ============================================================
-- NuevaHabitat · Migración 083
-- Backfill de particulares promovidos antes del cambio (alquiler Kelify,
-- títulos con sinónimos: loft / apartamento / planta baja / finca rústica,
-- y publicado_por).
--
-- Idempotente: solo rellena filas con el campo NULL.
-- Ejecutar en Supabase → SQL Editor.
-- ============================================================

-- 1) tipo_operacion: las URLs /alquiler/ de Kelify (o del portal) son alquiler;
--    el resto NULL se queda en 'venta' (lo que había antes).
UPDATE particulares
   SET tipo_operacion = 'alquiler'
 WHERE tipo_operacion IS NULL
   AND (url ~* '/alquiler/' OR titulo ~* '(^|[^a-záéíóúñ])(alquiler|arrendamiento)([^a-záéíóúñ]|$)');

UPDATE particulares
   SET tipo_operacion = 'venta'
 WHERE tipo_operacion IS NULL;

-- 2) publicado_por: las fichas de Kelify / Idealista son de particulares.
UPDATE particulares
   SET publicado_por = 'particular'
 WHERE publicado_por IS NULL;

-- 3) tipo_inmueble: sinónimos y tipos que la 082 no cubría.
UPDATE particulares
   SET tipo_inmueble = CASE
     WHEN titulo ~* '(^|[^a-záéíóúñ])planta\s+baja([^a-záéíóúñ]|$)' THEN 'piso'
     WHEN titulo ~* '(^|[^a-záéíóúñ])loft([^a-záéíóúñ]|$)' THEN 'piso'
     WHEN titulo ~* '(^|[^a-záéíóúñ])apartamento([^a-záéíóúñ]|$)' THEN 'piso'
     WHEN titulo ~* 'finca\s+rústica|finca\s+rustica' THEN 'otro'
     ELSE 'piso'
   END
 WHERE tipo_inmueble IS NULL;

-- 4) lo que quede NULL (título placeholder "Particular Alfredo", etc.):
--    'local' si la URL lo dice; 'piso' en el resto (default histórico).
UPDATE particulares
   SET tipo_inmueble = CASE
     WHEN url ~* '/local' THEN 'local'
     ELSE 'piso'
   END
 WHERE tipo_inmueble IS NULL;
