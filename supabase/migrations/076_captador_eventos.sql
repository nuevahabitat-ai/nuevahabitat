-- Eventos desde VPS Captador (José · Javier · Alfredo) para KPIs fiables en panel
CREATE TABLE IF NOT EXISTS captador_eventos (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at       timestamptz NOT NULL DEFAULT now(),
  agent            text NOT NULL CHECK (agent IN ('jose', 'javier', 'alfredo', 'sistema')),
  tipo             text NOT NULL,
  channel          text,
  entity_type      text,
  entity_id        uuid,
  payload          jsonb NOT NULL DEFAULT '{}'::jsonb,
  idempotency_key  text,
  CONSTRAINT captador_eventos_idempotency_unique UNIQUE (idempotency_key)
);

COMMENT ON TABLE captador_eventos IS 'Log de acciones bots Captador (ingesta POST /api/captador-events)';
COMMENT ON COLUMN captador_eventos.tipo IS 'kelify_nuevo|wa_propietario|wa_comprador|nota_comprador|telegram_comando|contacto_comprador|comprador_alta|seguimiento_particular|compatibles_detectados|…';
COMMENT ON COLUMN captador_eventos.agent IS 'jose|javier|alfredo|sistema';

CREATE INDEX IF NOT EXISTS captador_eventos_created_at_idx ON captador_eventos (created_at DESC);
CREATE INDEX IF NOT EXISTS captador_eventos_agent_tipo_idx ON captador_eventos (agent, tipo);
CREATE INDEX IF NOT EXISTS captador_eventos_tipo_idx ON captador_eventos (tipo);

ALTER TABLE captador_eventos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS captador_eventos_admin_rw ON captador_eventos;
CREATE POLICY captador_eventos_admin_rw ON captador_eventos
  FOR ALL
  USING (public.is_admin_or_agente())
  WITH CHECK (public.is_admin_or_agente());

-- Service role (VPS) escribe vía API NH; lectura panel vía JWT admin o API interna