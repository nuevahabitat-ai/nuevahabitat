CREATE OR REPLACE FUNCTION public.vendedores_touch_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS vendedores_estado_cierre_updated ON vendedores;
CREATE TRIGGER vendedores_estado_cierre_updated
  BEFORE UPDATE OF estado_cierre ON vendedores
  FOR EACH ROW
  WHEN (OLD.estado_cierre IS DISTINCT FROM NEW.estado_cierre)
  EXECUTE FUNCTION public.vendedores_touch_updated_at();