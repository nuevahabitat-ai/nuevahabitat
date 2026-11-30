#!/usr/bin/env node
/**
 * Worker del panel NH (Nueva Hábitat) → VPS Contabo/Davo.
 *
 * El panel NO envía WhatsApp: encola órdenes en `captador_eventos` y este
 * worker las ejecuta en el VPS, que es donde están las credenciales de Meta.
 *
 * Qué procesa en cada tick:
 *
 *   1. `panel_dispatch_wa`  → WhatsApp con el enlace del piso.
 *      El envío NO se reimplementa aquí: se delega en el motor del Captador
 *      (POST /nh/dispatch) para que solo exista una copia de los topes
 *      (ventana de envío, hueco de 15 min, cupos por hora/día, cooldown de 5
 *      días, guard de audiencia y doble check con `comprador_inmueble_wa_avisos`).
 *
 *   2. `telegram_comando` / `hoy_toca_compradores` → digest al chat de ops.
 *
 *   3. `panel_order_sanear_compradores` / `_particulares` / `_todo`
 *      → digest a Telegram + seguimiento por WhatsApp a los compradores en
 *      alarma (Alfredo) y a los propietarios (José/Javier), con el cierre en
 *      el panel (nota, `ultimo_contacto_at`, `proxima_alarma_at`).
 *
 * Ejecutar:  node workers/nh-panel-dispatch.mjs
 * Doc:       docs/CONTABO-DAVO-WORKER.md
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/* ------------------------------------------------------------- configuración */

const env = (k, d = "") => (process.env[k] ?? "").trim() || d;
const isOn = (v) => /^(1|true|yes|si|sí)$/i.test(String(v ?? "").trim());

const CFG = {
  sbUrl: env("SUPABASE_URL") || env("NH_SUPABASE_URL"),
  sbKey: env("SUPABASE_SERVICE_ROLE_KEY") || env("NH_SUPABASE_SERVICE_KEY"),
  nhBase: env("NH_BASE_URL", "https://www.nuevahabitat.com").replace(/\/+$/, ""),
  panelKey: env("NH_PANEL_API_KEY"),
  /** Worker del Captador (HTTP local). Es quien tiene las credenciales de Meta. */
  captador: env("CAPTADOR_WORKER_URL", "http://127.0.0.1:3003").replace(/\/+$/, ""),
  internalToken: env("NH_WORKER_INTERNAL_TOKEN"),
  tgToken: env("ALFREDO_TELEGRAM_BOT_TOKEN") || env("TELEGRAM_BOT_TOKEN"),
  tgChatEnv:
    env("TELEGRAM_OPS_CHAT_ID") ||
    env("ALFREDO_OPS_CHAT_ID") ||
    env("CAPTADOR_OPS_CHAT_ID") ||
    env("TELEGRAM_CHAT_ID"),
  stateDir: env("NH_DISPATCH_DIR", "/opt/captador/data"),
  /** Máximo de mensajes WA por tick (regla M3: 5–10). */
  maxPerTick: Number(env("NH_PANEL_MAX_PER_TICK", "5")) || 5,
  /** Modo seguro: no sale ningún WhatsApp ni se escribe nada en las fichas. */
  dryRun: isOn(env("NH_PANEL_DISPATCH_DRY_RUN")),
  /** Ventana de lectura de eventos (horas). */
  lookbackH: Number(env("NH_PANEL_LOOKBACK_HOURS", "72")) || 72,
  /** Días hasta la próxima alarma tras un seguimiento. */
  alarmDays: Number(env("NH_PANEL_ALARM_DAYS", "14")) || 14,
};

/* ------------------------------------------------------------------ logging */

function log(...args) {
  console.log(`[nh-dispatch ${new Date().toISOString()}]`, ...args);
}

function warn(...args) {
  console.warn(`[nh-dispatch ${new Date().toISOString()}]`, ...args);
}

/* --------------------------------------------------------------- utilidades */

/** YYYY-MM-DD en hora de Madrid (clave de idempotencia diaria). */
function dayKey(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(d);
}

function qs(params) {
  return new URLSearchParams(
    Object.entries(params).map(([k, v]) => [k, String(v)])
  ).toString();
}

/** Petición a la API REST de Supabase. */
async function sb(path, { method = "GET", body, prefer } = {}) {
  const res = await fetch(`${CFG.sbUrl}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: CFG.sbKey,
      Authorization: `Bearer ${CFG.sbKey}`,
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const txt = (await res.text().catch(() => "")).slice(0, 300);
    throw new Error(`Supabase ${method} ${path} → ${res.status} ${txt}`);
  }
  const raw = await res.text();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Acción del panel (misma clave que usa Vercel). */
async function nhNotify(action, body) {
  if (!CFG.panelKey) return { ok: false, error: "NH_PANEL_API_KEY no configurada" };
  try {
    const res = await fetch(`${CFG.nhBase}/api/notify?__action=${encodeURIComponent(action)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${CFG.panelKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body ?? {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, status: res.status, error: data.error || `HTTP ${res.status}` };
    return { ok: data.ok !== false, ...data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Puente con el worker del Captador (motor de WhatsApp). */
async function captadorPost(path, body) {
  const res = await fetch(`${CFG.captador}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(CFG.internalToken ? { Authorization: `Bearer ${CFG.internalToken}` } : {}),
    },
    body: JSON.stringify(body ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Captador ${path} → HTTP ${res.status} ${String(data.error ?? "").slice(0, 200)}`);
  }
  return data;
}

/* ----------------------------------------------------------------- Telegram */

let tgChatCache = null;

/** Chat de ops: env → private_integrations (lo guarda el panel). */
async function tgChatId() {
  if (tgChatCache) return tgChatCache;
  if (CFG.tgChatEnv) {
    tgChatCache = CFG.tgChatEnv;
    return tgChatCache;
  }
  for (const key of ["telegram_ops_chat_id", "telegram_ops_chat_id_alfredo"]) {
    try {
      const rows = await sb(`private_integrations?${qs({ key: `eq.${key}`, select: "value", limit: "1" })}`);
      const value = rows?.[0]?.value ? String(rows[0].value).trim() : "";
      if (value) {
        tgChatCache = value;
        return tgChatCache;
      }
    } catch {
      /* la tabla puede no existir */
    }
  }
  return null;
}

async function sendTelegram(text) {
  if (!CFG.tgToken) return { ok: false, error: "token de Telegram no configurado" };
  const chatId = await tgChatId();
  if (!chatId) {
    return {
      ok: false,
      error: "sin chat de ops (escribe una vez al bot @Alfredo_nuevahabitat_bot)",
    };
  }
  const res = await fetch(`https://api.telegram.org/bot${CFG.tgToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: String(text ?? "").slice(0, 4000),
      disable_web_page_preview: true,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    return { ok: false, error: data.description || `Telegram HTTP ${res.status}` };
  }
  return { ok: true, messageId: data.result?.message_id, chat_id: chatId };
}

/* ------------------------------------------------------------------- estado */

function statePath() {
  return join(CFG.stateDir, "nh-panel-worker.json");
}

function loadState() {
  const empty = { events: {}, daily: {} };
  try {
    if (!existsSync(statePath())) return empty;
    const raw = JSON.parse(readFileSync(statePath(), "utf8"));
    return {
      events: raw && typeof raw.events === "object" && raw.events ? raw.events : {},
      daily: raw && typeof raw.daily === "object" && raw.daily ? raw.daily : {},
    };
  } catch {
    return empty;
  }
}

function saveState(state) {
  try {
    mkdirSync(dirname(statePath()), { recursive: true });
    // Solo los 500 eventos más recientes (los diarios se guardan 7 días).
    const ids = Object.keys(state.events).sort((a, b) =>
      (state.events[a]?.at ?? "") < (state.events[b]?.at ?? "") ? -1 : 1
    );
    const events = {};
    for (const id of ids.slice(-500)) events[id] = state.events[id];
    const daily = {};
    const days = Object.keys(state.daily).sort();
    for (const day of days.slice(-7)) daily[day] = state.daily[day];
    writeFileSync(statePath(), JSON.stringify({ events, daily }), "utf8");
  } catch (e) {
    warn("no se pudo guardar el estado:", e instanceof Error ? e.message : String(e));
  }
}

function markEvent(state, ev, tag) {
  const prev = state.events[ev.id] ?? {};
  state.events[ev.id] = {
    at: ev.created_at ?? new Date().toISOString(),
    done: [...new Set([...(prev.done ?? []), tag])],
  };
}

function eventDone(state, ev, tag) {
  return (state.events[ev.id]?.done ?? []).includes(tag);
}

/** Idempotencia por comprador/propietario y día. */
function dailyDone(state, day, key) {
  return !!state.daily[day]?.[key];
}

function markDaily(state, day, key) {
  if (!state.daily[day]) state.daily[day] = {};
  state.daily[day][key] = new Date().toISOString();
}

/** Marca el evento como procesado en la propia fila (para no releerlo). */
async function patchEvent(id, payload) {
  try {
    await sb(`captador_eventos?id=eq.${id}`, { method: "PATCH", body: { payload } });
  } catch (e) {
    warn(
      `no se pudo marcar el evento ${id.slice(0, 8)}:`,
      e instanceof Error ? e.message : String(e)
    );
  }
}

/* --------------------------------------------------------------- plantillas */

function seguimientoComprador(nombre, zona) {
  const hola = nombre ? `Hola ${nombre},` : "Hola,";
  const donde = zona ? ` Seguimos buscando en ${zona}.` : "";
  return [
    hola,
    `Te escribo de Nueva Hábitat para recordarte que${donde || " seguimos buscando piso en tu zona"}.`,
    "Si te interesa, dime qué zonas y presupuesto te encajan y te mando las opciones disponibles.",
    "Si ya no te interesa, dímelo y dejo de escribirte.",
    "— Equipo Nueva Hábitat",
  ].join(" ");
}

function seguimientoParticular(nombre, zona) {
  const hola = nombre ? `Hola ${nombre},` : "Hola,";
  const donde = zona ? ` en ${zona}` : "";
  return [
    hola,
    `Te escribimos de Nueva Hábitat${donde} por el seguimiento de tu inmueble.`,
    "¿Te sigue interesando vender o alquilar? Dinos el precio que quieres y te enviamos los compradores que encajan.",
    "Si ya no está disponible, dínoslo y cerramos el seguimiento.",
    "— Equipo Nueva Hábitat",
  ].join(" ");
}

/* ------------------------------------------- 1. WhatsApp con enlace de piso */

async function tickDispatchWa() {
  try {
    const out = await captadorPost("/nh/dispatch", {
      limit: CFG.maxPerTick,
      dryRun: CFG.dryRun,
    });
    const enviados = out.enviados ?? 0;
    const simulados = out.simulados ?? 0;
    const saltados = out.saltados ?? 0;
    const errores = out.errores ?? 0;
    if (enviados || simulados || saltados || errores) {
      log(
        `WA con enlace: ${enviados} enviado(s), ${simulados} simulado(s), ${saltados} saltado(s), ${errores} error(es)`
      );
      for (const d of out.detalle ?? []) log("   ·", d);
    }
  } catch (e) {
    warn(
      "no se pudo delegar el despacho de WhatsApp en el worker del Captador:",
      e instanceof Error ? e.message : String(e)
    );
  }
}

/* ------------------------------------------------- 2. Telegram «hoy toca» */

async function tickTelegram(state) {
  const since = new Date(Date.now() - CFG.lookbackH * 3600_000).toISOString();
  let rows;
  try {
    rows = await sb(
      `captador_eventos?${qs({
        tipo: "in.(telegram_comando,hoy_toca_compradores)",
        created_at: `gte.${since}`,
        order: "created_at.asc",
        limit: "20",
        select: "id,tipo,agent,payload,created_at",
      })}`
    );
  } catch (e) {
    warn("no se pudieron listar los eventos de Telegram:", e instanceof Error ? e.message : String(e));
    return;
  }

  for (const ev of rows ?? []) {
    const p = ev.payload ?? {};
    if (p.vps_processed_at || p.panel_telegram_sent) continue;
    if (eventDone(state, ev, "telegram")) continue;
    const message = String(p.message ?? "").trim();
    if (!message) continue;
    const intent = String(p.intent ?? "");
    if (ev.tipo !== "hoy_toca_compradores" && !/hoy_toca/i.test(intent)) continue;

    if (CFG.dryRun) {
      log(`[dry-run] Telegram ← ${message.replace(/\s+/g, " ").slice(0, 140)}`);
      markEvent(state, ev, "telegram");
      continue;
    }

    const tg = await sendTelegram(message);
    if (!tg.ok) {
      warn("Telegram no salió:", tg.error);
      continue; // se reintenta en el siguiente tick
    }
    await patchEvent(ev.id, {
      ...p,
      panel_telegram_sent: true,
      vps_telegram: true,
      vps_processed_at: new Date().toISOString(),
    });
    markEvent(state, ev, "telegram");
    log(`Telegram enviado (${intent || ev.tipo})`);
  }
}

/* --------------------------------------- 3. Órdenes de saneamiento (WA + digest) */

const COMP_SELECT =
  "id,nombre,telefono,activo,descartado_at,ultimo_contacto_at,proxima_alarma_at,created_at,zona_buscada,presupuesto_max";
const PART_SELECT =
  "id,titulo,contacto_nombre,telefono,estado,zona,barrio,municipio,proxima_alarma_at,ultimo_contacto_at,activo";

function necesitaAlarmaComprador(c, alarmDays) {
  if (!c?.activo || c.descartado_at) return false;
  const ultimo = c.ultimo_contacto_at || c.created_at;
  if (!ultimo) return false;
  const alarmAt = c.proxima_alarma_at
    ? new Date(c.proxima_alarma_at)
    : new Date(new Date(ultimo).getTime() + alarmDays * 86_400_000);
  return alarmAt.getTime() <= Date.now();
}

function necesitaAlarmaParticular(p, alarmDays) {
  if (!p?.activo || ["captado", "descartado"].includes(p.estado)) return false;
  if (!p.proxima_alarma_at) return true;
  const ultimo = p.ultimo_contacto_at || null;
  let alarmAt = p.proxima_alarma_at ? new Date(p.proxima_alarma_at) : null;
  if (!alarmAt && ultimo) {
    alarmAt = new Date(ultimo);
    alarmAt.setDate(alarmAt.getDate() + alarmDays);
  }
  if (!alarmAt) return true;
  return alarmAt.getTime() <= Date.now();
}

/** Compradores en alarma (mismo criterio que el panel). */
async function listAlarmCompradores(limit) {
  const rows =
    (await sb(
      `compradores?${qs({
        activo: "eq.true",
        select: COMP_SELECT,
        order: "proxima_alarma_at.asc.nullsfirst",
        limit: "400",
      })}`
    )) ?? [];
  return rows
    .filter((c) => necesitaAlarmaComprador(c, CFG.alarmDays))
    .sort(
      (a, b) =>
        new Date(a.proxima_alarma_at || a.ultimo_contacto_at || a.created_at || 0).getTime() -
        new Date(b.proxima_alarma_at || b.ultimo_contacto_at || b.created_at || 0).getTime()
    )
    .slice(0, limit);
}

/** Propietarios en alarma (mismo criterio que el panel). */
async function listAlarmParticulares(limit) {
  const rows =
    (await sb(
      `particulares?${qs({
        activo: "eq.true",
        estado: "not.in.(captado,descartado)",
        select: PART_SELECT,
        order: "proxima_alarma_at.asc.nullsfirst",
        limit: "600",
      })}`
    )) ?? [];
  return rows
    .filter((p) => necesitaAlarmaParticular(p, CFG.alarmDays))
    .sort(
      (a, b) =>
        new Date(a.proxima_alarma_at || a.ultimo_contacto_at || 0).getTime() -
        new Date(b.proxima_alarma_at || b.ultimo_contacto_at || 0).getTime()
    )
    .slice(0, limit);
}

/** Seguimiento a un comprador en alarma (Alfredo). */
async function followUpComprador(item, state, day) {
  const id = String(item.entity_id ?? "").trim();
  const telefono = String(item.telefono ?? "").trim();
  const nombre = String(item.nombre ?? "").trim();
  const zona = String(item.zona ?? "").trim();
  if (!telefono) return { status: "skip", reason: "sin teléfono" };

  const key = `comprador:${id || telefono}`;
  if (dailyDone(state, day, key)) return { status: "skip", reason: "ya seguido hoy" };

  const body = seguimientoComprador(nombre, zona);
  if (CFG.dryRun) {
    log(`[dry-run] WA → ${telefono.slice(-4)} · seguimiento comprador ${nombre || ""}`);
    markDaily(state, day, key);
    return { status: "simulado" };
  }

  let sent;
  try {
    sent = await captadorPost("/nh/wa/send", {
      to: telefono,
      body,
      kind: "buyer",
      captadorAgent: "jose",
      contactName: nombre,
      zone: zona,
      kpi: {
        entity_type: "comprador",
        entity_id: id || undefined,
        payload: {
          origen: "panel_order_sanear_compradores",
          agente: "alfredo",
          zona: zona || null,
          simulated: false,
        },
        idempotency_key: `wa_comprador_seg:${id || telefono}:${day}`,
      },
    });
  } catch (e) {
    return { status: "error", reason: e instanceof Error ? e.message : String(e), retry: true };
  }
  if (!sent?.ok) {
    return { status: "error", reason: sent?.error ?? "envío rechazado", retry: true };
  }

  if (id) {
    const seg = await nhNotify("admin-comprador-seguimiento-bot", {
      comprador_id: id,
      comentario: "Seguimiento de alarma (panel)",
      agent: "alfredo",
      channel: "whatsapp",
      idempotency_key: `ala:${id}:${day}`,
    });
    if (!seg.ok) {
      return {
        status: "sent",
        reason: `seguimiento no registrado en el panel (${seg.error ?? "sin detalle"})`,
      };
    }
  }
  markDaily(state, day, key);
  return { status: "sent" };
}

/** Seguimiento a un propietario en alarma (José / Javier). */
async function followUpParticular(item, agent, state, day) {
  const id = String(item.entity_id ?? "").trim();
  const telefono = String(item.telefono ?? "").trim();
  const nombre = String(item.nombre ?? "").trim();
  const zona = String(item.zona ?? "").trim();
  if (!telefono) return { status: "skip", reason: "sin teléfono" };

  const key = `particular:${id || telefono}`;
  if (dailyDone(state, day, key)) return { status: "skip", reason: "ya seguido hoy" };

  const body = seguimientoParticular(nombre, zona);
  if (CFG.dryRun) {
    log(`[dry-run] WA → ${telefono.slice(-4)} · seguimiento propietario ${nombre || ""}`);
    markDaily(state, day, key);
    return { status: "simulado" };
  }

  let sent;
  try {
    sent = await captadorPost("/nh/wa/send", {
      to: telefono,
      body,
      // "followup": respeta la franja de la línea (seguimientos solo en :30).
      kind: "followup",
      captadorAgent: agent === "javier" ? "javier" : "jose",
      contactName: nombre,
      zone: zona,
    });
  } catch (e) {
    return { status: "error", reason: e instanceof Error ? e.message : String(e), retry: true };
  }
  if (!sent?.ok) {
    return { status: "error", reason: sent?.error ?? "envío rechazado", retry: true };
  }

  try {
    const reg = await captadorPost("/nh/particular/seguimiento", {
      telefono,
      contacto_nombre: nombre || undefined,
      zona: zona || undefined,
      comentario: "Seguimiento de propietario (panel)",
      alarma_dias: CFG.alarmDays,
      agent: agent === "javier" ? "javier" : "jose",
    });
    if (!reg?.ok) {
      return {
        status: "sent",
        reason: `seguimiento no registrado en el panel (${reg?.error ?? "sin detalle"})`,
      };
    }
  } catch (e) {
    return { status: "sent", reason: `seguimiento no registrado: ${e instanceof Error ? e.message : String(e)}` };
  }
  markDaily(state, day, key);
  return { status: "sent" };
}

async function tickOrders(state) {
  const day = dayKey();
  const since = new Date(Date.now() - CFG.lookbackH * 3600_000).toISOString();
  let rows;
  try {
    rows = await sb(
      `captador_eventos?${qs({
        tipo: "in.(panel_order_sanear_compradores,panel_order_sanear_particulares,panel_order_sanear_todo)",
        created_at: `gte.${since}`,
        order: "created_at.asc",
        limit: "10",
        select: "id,tipo,agent,payload,created_at",
      })}`
    );
  } catch (e) {
    warn("no se pudieron listar las órdenes del panel:", e instanceof Error ? e.message : String(e));
    return;
  }

  for (const ev of rows ?? []) {
    const p = ev.payload ?? {};
    if (p.vps_processed_at) continue;
    if (eventDone(state, ev, "order")) continue;

    const intent = String(p.intent ?? "");
    const agentParticular =
      p.agent === "javier" ? "javier" : intent === "sanear_particulares" ? "jose" : null;

    /* --- digest a Telegram --------------------------------------------- */
    // "sanear_todo" trae dos digests (compradores y particulares): se envían
    // los dos en el mismo mensaje.
    const digest = [p.message, p.message_compradores, p.message_particulares]
      .filter((x) => typeof x === "string" && x.trim())
      .join("\n\n")
      .trim();
    if (digest && !p.panel_telegram_sent && !p.vps_telegram) {
      if (CFG.dryRun) {
        log(`[dry-run] Telegram ← ${digest.replace(/\s+/g, " ").slice(0, 140)}`);
      } else {
        const tg = await sendTelegram(digest);
        if (tg.ok) {
          await patchEvent(ev.id, {
            ...p,
            panel_telegram_sent: true,
            vps_telegram: true,
          });
          log(`Telegram enviado (orden ${intent || ev.tipo})`);
        } else {
          warn("no se pudo enviar el digest a Telegram:", tg.error);
        }
      }
    }

    /* --- seguimientos por WhatsApp -------------------------------------- */
    let items = Array.isArray(p.items) ? p.items : [];
    if (ev.tipo === "panel_order_sanear_todo" && !items.length) {
      try {
        const [comps, parts] = await Promise.all([
          listAlarmCompradores(CFG.maxPerTick),
          listAlarmParticulares(CFG.maxPerTick),
        ]);
        items = [
          ...comps.map((c) => ({
            entity_type: "comprador",
            entity_id: c.id,
            telefono: c.telefono,
            nombre: c.nombre,
            zona: c.zona_buscada,
          })),
          ...parts.map((x) => ({
            entity_type: "particular",
            entity_id: x.id,
            telefono: x.telefono,
            nombre: x.contacto_nombre || x.titulo,
            zona: x.zona || x.municipio,
          })),
        ];
      } catch (e) {
        warn("no se pudieron listar las alarmas para sanear_todo:", e instanceof Error ? e.message : String(e));
        continue;
      }
    }

    let enviados = 0;
    let saltados = 0;
    let errores = 0;
    let quedan = false;
    let n = 0;
    for (const item of items) {
      if (n >= CFG.maxPerTick) {
        quedan = true;
        break;
      }
      n++;
      const tipo = item.entity_type ?? (agentParticular ? "particular" : "comprador");
      const r =
        tipo === "particular"
          ? await followUpParticular(item, agentParticular ?? "jose", state, day)
          : await followUpComprador(item, state, day);
      if (r.status === "sent" || r.status === "simulado") enviados++;
      else if (r.status === "skip") saltados++;
      else {
        errores++;
        if (r.retry) quedan = true;
        warn(`  seguimiento ${tipo} ${String(item.telefono ?? "").slice(-4)}: ${r.reason ?? "error"}`);
      }
    }

    markEvent(state, ev, "order");
    if (enviados || saltados || errores) {
      log(
        `Orden ${intent || ev.tipo}: ${enviados} seguimiento(s), ${saltados} saltado(s), ${errores} error(es)` +
          (quedan ? " · quedan pendientes para el siguiente tick" : "")
      );
    }

    if (!quedan && !CFG.dryRun) {
      await patchEvent(ev.id, { ...p, vps_processed_at: new Date().toISOString() });
    }
  }
}

/* -------------------------------------------------------------------- main */

async function main() {
  if (!CFG.sbUrl || !CFG.sbKey) {
    throw new Error("Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY (o NH_SUPABASE_*)");
  }
  if (CFG.dryRun) log("MODO DRY-RUN: no sale ningún WhatsApp ni se toca ninguna ficha");

  const state = loadState();

  await tickDispatchWa();
  await tickTelegram(state);
  await tickOrders(state);

  saveState(state);
  log("tick ok");
}

main().catch((e) => {
  console.error("[nh-dispatch] error:", e instanceof Error ? (e.stack ?? e.message) : String(e));
  process.exitCode = 1;
});
