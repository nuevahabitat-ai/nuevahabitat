-- Migración 085 · Tipo colaborador: financiero (asesores hipotecarios / intermediación)
-- Ejecutar en Supabase → SQL Editor (después de 041)

ALTER TABLE colaboradores DROP CONSTRAINT IF EXISTS colaboradores_tipo_check;

ALTER TABLE colaboradores
  ADD CONSTRAINT colaboradores_tipo_check
  CHECK (tipo IN ('gestor', 'notaria', 'tasador', 'inmobiliario', 'inversor', 'financiero'));

COMMENT ON COLUMN colaboradores.tipo IS 'gestor | notaria | tasador | inmobiliario | inversor | financiero';