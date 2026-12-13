-- Próximo contacto programado en leads (aplaza alarmas y pop-up de seguimiento)
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS proxima_alarma_at timestamptz;

COMMENT ON COLUMN public.leads.proxima_alarma_at IS
  'No alertar seguimiento hasta esta fecha (contacto aplazado).';

CREATE INDEX IF NOT EXISTS leads_proxima_alarma_idx ON public.leads (proxima_alarma_at);