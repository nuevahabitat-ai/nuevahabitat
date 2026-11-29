/**
 * Autopilot del panel NH — para llamar desde cron del VPS (no Vercel Hobby).
 */
import { enrichAllCompradoresFromNotas } from './alfredo-ficha-enrich.js';
import { inferAllCompradoresCriterios } from './comprador-infer-criterios.js';
import { createBotPanelOrder } from './bot-panel-orders.js';
import { relayPendingTelegramOps } from './panel-telegram-relay.js';
import { scanCompradoresFichasRotas } from './comprador-fichas-rotas.js';
import { ingestCaptadorEvents } from './captador-events-api.js';
import { runRebajaAutoDispatchCron } from './rebaja-auto-cron.js';
import { runNuevoInmuebleAutoDispatchCron } from './nuevo-inmueble-auto-cron.js';
import { runParticularCaptadoSyncCron } from './particular-captado-sync.js';
import { runRepairCompradoresFichasRotas } from './comprador-fichas-repair.js';
import { verifyCaptadorQueueSchema } from './captador-events-api.js';

export async function runNhCronAutopilot(opts = {}) {
  const limit = Math.min(Number(opts.limit) || 8, 20);
  const alarmDays = Number(opts.alarmDays) || 14;
  const out = { ok: true, at: new Date().toISOString(), steps: {} };

  out.steps.queue_schema = await verifyCaptadorQueueSchema().catch((e) => ({
    ok: false,
    error: e.message,
  }));

  if (opts.enrich !== false) {
    out.steps.enrich = await enrichAllCompradoresFromNotas({ dryRun: false, limit: opts.enrichLimit ?? 80 });
  }
  if (opts.infer !== false) {
    out.steps.infer = await inferAllCompradoresCriterios({
      dryRun: false,
      limit: opts.inferLimit ?? 120,
    });
  }

  const scan = await scanCompradoresFichasRotas({ limit: opts.scanLimit ?? 400 });
  out.steps.fichas_rotas = { count: scan.count, scanned: scan.scanned };
  if (opts.repairFichas !== false && scan.count > 0) {
    out.steps.repair_fichas = await runRepairCompradoresFichasRotas({
      maxRepair: opts.repairMax ?? 15,
      dryRun: opts.dryRun === true,
      scanLimit: opts.scanLimit ?? 400,
    });
  }
  if (scan.count > 0 && opts.emitExcepciones !== false) {
    const top = scan.rows.slice(0, 10);
    await ingestCaptadorEvents([
      {
        agent: 'sistema',
        tipo: 'excepcion',
        channel: 'panel',
        payload: {
          kind: 'fichas_rotas_comprador',
          count: scan.count,
          items: top,
        },
        idempotency_key: `excepcion:fichas_rotas:${new Date().toISOString().slice(0, 13)}`,
      },
    ]).catch(() => null);
    out.steps.excepcion_emitida = true;
  }

  const hour = new Date().getUTCHours();
  const isMorning = hour >= 7 && hour <= 10;
  const laborHours = hour >= 7 && hour <= 18;
  const micro = laborHours && !isMorning;
  const sanearLimit = micro ? Math.min(3, limit) : limit;
  if (opts.sanearCompradores !== false && (isMorning || opts.forceSanear || laborHours)) {
    out.steps.sanear_compradores = await createBotPanelOrder({
      intent: 'sanear_compradores',
      limit: sanearLimit,
      alarmDays,
      autoExecute: true,
      dispatch: true,
    });
  }
  if (opts.sanearParticulares !== false && (isMorning || opts.forceSanear || laborHours)) {
    out.steps.sanear_particulares = await createBotPanelOrder({
      intent: 'sanear_particulares',
      limit: sanearLimit,
      alarmDays,
      autoExecute: true,
      dispatch: true,
      agent: 'jose',
    });
  }

  if (opts.rebajaAuto !== false) {
    out.steps.rebaja_wa = await runRebajaAutoDispatchCron({
      maxInmuebles: opts.rebajaMax ?? 5,
      dryRun: opts.dryRun === true,
    });
  }
  if (opts.nuevoInmuebleAuto !== false) {
    out.steps.nuevo_inmueble_wa = await runNuevoInmuebleAutoDispatchCron({
      maxInmuebles: opts.nuevoMax ?? 4,
      dryRun: opts.dryRun === true,
    });
  }
  if (opts.particularCaptadoSync !== false) {
    out.steps.particular_captado = await runParticularCaptadoSyncCron({
      days: opts.captadoDays ?? 14,
      dryRun: opts.dryRun === true,
    });
  }

  if (opts.telegramRelay !== false) {
    out.steps.telegram = await relayPendingTelegramOps({ limit: 8 });
  }

  return out;
}