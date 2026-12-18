-- ============================================================
-- NuevaHabitat · Migración 084
-- `publicado_por` admite 'particular' | 'agencia' (alias histórico
-- 'profesional' se mantiene por compatibilidad con Captador/Alfredo).
-- Ejecutar en Supabase → SQL Editor.
-- ============================================================

ALTER TABLE particulares DROP CONSTRAINT IF EXISTS particulares_publicado_por_check;
ALTER TABLE particulares ADD CONSTRAINT particulares_publicado_por_check
  CHECK (publicado_por IS NULL OR publicado_por IN ('particular', 'agencia', 'profesional'));
