/**
 * /api/notify.js — NuevaHabitat Email System
 * Sistema completo de notificaciones y comunicación con clientes.
 * Usa Resend (resend.com) como proveedor de email.
 */

import {
  createAvailabilityEvents,
  verifyGoogleCalendarConnection,
  verifyOAuthCredentials,
} from '../lib/server/google-calendar.js';
import handleGoogleCalendarOAuth from '../lib/server/google-calendar-oauth-handler.js';
import { insertVisitaFromDisponibilidad, listVisitasAdminServer } from '../lib/server/visitas-api.js';
import {
  saveGoogleCalendarIntegration,
  clearGoogleCalendarIntegration,
  defaultGoogleClientId,
  getCalendarIcalFeeds,
  saveCalendarIcalFeeds,
} from '../lib/server/integration-secrets.js';
import { listIcalFeedEvents } from '../lib/server/calendar-ical-feed.js';
import { verifyPanelApiKey, checkRateLimit } from '../lib/server/panel-api-auth.js';
import {
  insertLeadServer,
  normalizeLeadTipo,
  listLeadsServer,
  purgeNonFormularioLeadsServer,
  getLeadByIdServer,
  isFormularioWebLead,
  isAlquilerPropietarioLead,
  propietarioAlquilerToLeadRow,
  updateLeadServer,
  deleteLeadServer,
  createLeadAdminServer,
  syncManualAlquilerLeadsExpedientes,
  promoteManualAlquilerLeadToExpediente,
  normLeadTel,
} from '../lib/server/leads-api.js';
import {
  listPropietariosAlquilerServer,
  patchPropietarioAlquilerAdmin,
  deletePropietarioAlquilerAdmin,
} from '../lib/server/propietarios-alquiler-admin-api.js';
import { getUserFromJwt } from '../lib/server/supabase-server.js';
import { purgeClientAccount } from '../lib/server/account-delete.js';
import { getPropietarioAlquilerById } from '../lib/server/propietarios-alquiler-admin-api.js';
import {
  listRebajaRecipients,
  fetchRebajaAvisosSent,
  insertRebajaAviso,
} from '../lib/server/inmueble-rebaja-api.js';
import { importIdealistaCompradores } from '../lib/server/idealista-compradores-import.js';
import { backfillInteresFromCompradorNotas } from '../lib/server/idealista-interes-backfill.js';
import {
  enrichAllCompradoresFromNotas,
  enrichFromExcelRows,
} from '../lib/server/alfredo-ficha-enrich.js';
import { inferAllCompradoresCriterios, inferCompradorCriterios } from '../lib/server/comprador-infer-criterios.js';
import { adminAgentHealth, runAdminAgentChat } from '../lib/server/admin-agent.js';
import { deleteVendedorPermanent } from '../lib/server/vendedores-delete-api.js';
import { handleKelifyRelay } from './_kelify-relay.js';
import { handleFotocasaRelay } from './_fotocasa-relay.js';
import { handleYaencontreRelay } from './_yaencontre-relay.js';
import { handleSeoCanonical } from '../lib/server/seo-canonical-handler.js';

function normLeadEmail(e) {
  return String(e || '').trim().toLowerCase();
}

function mergePropietariosIntoLeads(leads, propietarios) {
  const out = [...(leads || [])];
  const seenEmail = new Set();
  const seenTel = new Set();
  for (const l of out) {
    const em = normLeadEmail(l.email);
    const tel = normLeadTel(l.telefono);
    if (em) seenEmail.add(em);
    if (tel) seenTel.add(tel);
    if (l.propietario_alquiler_id) {
      seenEmail.add(`prop:${l.propietario_alquiler_id}`);
    }
  }
  for (const p of propietarios || []) {
    const em = normLeadEmail(p.email);
    const tel = normLeadTel(p.telefono);
    if (seenEmail.has(`prop:${p.id}`)) continue;
    if (em && seenEmail.has(em)) continue;
    if (tel && seenTel.has(tel)) continue;
    const row = propietarioAlquilerToLeadRow(p);
    if (row) {
      out.push(row);
      if (em) seenEmail.add(em);
      if (tel) seenTel.add(tel);
    }
  }
  out.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  return out;
}

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin.nuevahabitat@gmail.com';
const CONTACT_EMAIL = process.env.CONTACT_EMAIL || process.env.INFO_EMAIL || 'info@nuevahabitat.com';
/** Siempre admin + info corporativo (más variables de entorno opcionales). */
function getNotifyRecipients() {
  const canonical = ['admin.nuevahabitat@gmail.com', 'info@nuevahabitat.com'];
  const extra = [ADMIN_EMAIL, CONTACT_EMAIL, process.env.INFO_EMAIL, process.env.NOTIFY_EXTRA_EMAIL]
    .map((e) => String(e || '').trim().toLowerCase())
    .filter(Boolean);
  return [...new Set([...canonical, ...extra])];
}
const NOTIFY_RECIPIENTS = getNotifyRecipients();
const FROM_ADMIN  = 'NuevaHabitat <noreply@nuevahabitat.com>';
const FROM_NOREPLY= 'NuevaHabitat <noreply@nuevahabitat.com>';

/* ─── Cabecera y pie comunes ─────────────────────────────────────────── */
const HEAD = `
<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f4f0ea;color:#0d0d0d;-webkit-text-size-adjust:100%}
  .wrap{max-width:580px;margin:16px auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,.08)}
  .hdr{background:#0d0d0d;padding:20px 24px;text-align:center}
  .logo-name{color:#b8936a;font-size:1rem;font-weight:700;letter-spacing:.14em;text-transform:uppercase}
  .body{padding:28px 24px}
  .tag{display:inline-block;background:rgba(184,147,106,.12);color:#b8936a;font-size:.7rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;padding:4px 10px;border-radius:20px;margin-bottom:14px}
  h1{font-family:Georgia,serif;font-size:1.35rem;margin-bottom:10px;line-height:1.35;word-break:break-word}
  .intro{font-size:.9rem;color:#555;line-height:1.7;margin-bottom:24px}
  .card{background:#f9f5ef;border-radius:10px;padding:20px;margin-bottom:20px}
  .card-title{font-size:.7rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#b8936a;margin-bottom:12px}
  table{width:100%;border-collapse:collapse}
  td{padding:8px 0;font-size:.88rem;border-bottom:1px solid #efe9e0;vertical-align:top}
  td:first-child{color:#888;width:130px}
  td:last-child{font-weight:500}
  tr:last-child td{border:none}
  .btn{display:block;width:100%;padding:14px 20px;border-radius:8px;text-decoration:none;font-size:.88rem;font-weight:600;text-align:center;margin-bottom:10px}
  .btn-gold{background:#b8936a;color:#fff}
  .btn-dark{background:#0d0d0d;color:#fff}
  .btn-wa{background:#25d366;color:#fff}
  .btns{margin-top:20px}
  .divider{height:1px;background:#f0ece6;margin:24px 0}
  .tip{background:#fffbf5;border-left:3px solid #b8936a;padding:14px 16px;border-radius:0 8px 8px 0;font-size:.83rem;color:#555;line-height:1.6;margin-bottom:20px}
  .step-table{width:100%;border-collapse:collapse;margin:16px 0}
  .step-num-cell{width:40px;vertical-align:top;padding-bottom:16px}
  .step-num{width:28px;height:28px;border-radius:50%;background:#b8936a;color:#fff;font-size:.78rem;font-weight:700;text-align:center;line-height:28px}
  .step-body-cell{vertical-align:top;padding-bottom:16px;padding-left:4px}
  .step-title{font-size:.875rem;font-weight:600;color:#0d0d0d;margin:0 0 4px;line-height:1.3}
  .step-desc{font-size:.82rem;color:#666;line-height:1.5;margin:0}
  .ftr{background:#0d0d0d;padding:20px 24px;text-align:center}
  .ftr p{color:rgba(255,255,255,.35);font-size:.73rem;line-height:1.7}
  .ftr a{color:#b8936a;text-decoration:none}
  .stat-row{display:block;margin:16px 0}
  .stat{background:#fff;border-radius:8px;padding:14px;text-align:center;border:1px solid #efe9e0;margin-bottom:10px}
  .stat-val{font-family:Georgia,serif;font-size:1.4rem;font-weight:700;color:#0d0d0d}
  .stat-lbl{font-size:.7rem;color:#888;text-transform:uppercase;letter-spacing:.08em;margin-top:4px}
</style></head><body>
<div class="wrap">
<div class="hdr">
  <span class="logo-name">NuevaHabitat</span>
</div>`;

const FOOTER = `
<div class="ftr">
  <p>NuevaHabitat Barcelona · Carrer de Mejía Lequerica, 42, 08028 Barcelona<br/>
  <a href="tel:+34603656587">603 656 587</a> · <a href="tel:+34643877644">643 877 644</a> · <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a><br/><br/>
  <a href="https://www.nuevahabitat.com/privacidad">Privacidad</a> · <a href="https://www.nuevahabitat.com/cookies">Cookies</a> · 
  <a href="https://www.nuevahabitat.com">nuevahabitat.com</a>
  </p>
</div>
</div></body></html>`;

/* ══════════════════════════════════════════════════════════════════════
   PLANTILLAS
══════════════════════════════════════════════════════════════════════ */

function safeEmailName(nombre) {
  if (!nombre) return 'bienvenido/a';
  let n = String(nombre).trim();
  if (n.includes('@')) n = n.split('@')[0];
  n = n.split(/\s+/)[0];
  if (n.length > 18) n = n.slice(0, 16) + '…';
  return n.charAt(0).toUpperCase() + n.slice(1);
}

function emailSteps(items) {
  return `<table class="step-table" cellpadding="0" cellspacing="0" role="presentation">${
    items.map(([num, title, desc]) => `
    <tr>
      <td class="step-num-cell"><div class="step-num">${num}</div></td>
      <td class="step-body-cell">
        <p class="step-title">${title}</p>
        <p class="step-desc">${desc}</p>
      </td>
    </tr>`).join('')
  }</table>`;
}

function tplLeadAdmin({ nombre, telefono, email, mensaje, tipo, inmueble, origen }) {
  const labels = {
    visita: 'Nueva visita solicitada', contacto: 'Nuevo contacto', hipoteca: 'Consulta hipoteca',
    vender: 'Quiero vender', venta: 'Quiero vender', valoracion: 'Solicitud valoración',
    comprar: 'Quiero comprar', compra: 'Quiero comprar',
    newsletter: 'Nueva suscripción', info: 'Consulta web',
  };
  const esRegistroPanel = origen === 'registro_cuenta';
  const esCompradorPanel = esRegistroPanel && (tipo === 'compra' || tipo === 'comprar');
  const esVendedorPanel = esRegistroPanel && (tipo === 'venta' || tipo === 'vender' || tipo === 'valoracion');
  let label = labels[tipo] || 'Nuevo lead';
  let titulo = 'Nuevo lead recibido';
  let intro = 'Se ha recibido una nueva solicitud desde la web. Contacta en menos de 2 horas para maximizar la conversión.';
  if (esCompradorPanel) {
    label = 'Nuevo comprador registrado en su panel';
    titulo = label;
    intro = 'Un cliente se ha dado de alta como comprador en el panel. Revisa su ficha en Compradores y contacta en menos de 2 horas.';
  } else if (esVendedorPanel) {
    label = 'Nuevo vendedor registrado en su panel';
    titulo = label;
    intro = 'Un cliente se ha dado de alta como vendedor en el panel. Revisa su ficha en Vendedores y contacta en menos de 2 horas.';
  }
  return {
    subject: `[NH] ${label} — ${nombre || 'Desconocido'}`,
    html: HEAD + `<div class="body">
      <div class="tag">${label}</div>
      <h1>${titulo}</h1>
      <p class="intro">${intro}</p>
      <div class="card">
        <div class="card-title">Datos del contacto</div>
        <table>
          <tr><td>Nombre</td><td>${nombre || '–'}</td></tr>
          <tr><td>Teléfono</td><td><a href="tel:${telefono}" style="color:#b8936a">${telefono || '–'}</a></td></tr>
          <tr><td>Email</td><td><a href="mailto:${email}" style="color:#b8936a">${email || '–'}</a></td></tr>
          ${inmueble ? `<tr><td>Inmueble</td><td>${inmueble}</td></tr>` : ''}
          ${mensaje  ? `<tr><td>Mensaje</td><td>${mensaje}</td></tr>` : ''}
          <tr><td>Tipo</td><td>${label}</td></tr>
          <tr><td>Fecha</td><td>${new Date().toLocaleString('es-ES',{timeZone:'Europe/Madrid'})}</td></tr>
        </table>
      </div>
      <div class="btns">
        ${telefono ? `<a href="tel:${telefono}" class="btn btn-dark">📞 Llamar ahora</a>` : ''}
        ${telefono ? `<a href="https://wa.me/34${telefono.replace(/\D/g,'')}" class="btn btn-wa">WhatsApp</a>` : ''}
        ${email    ? `<a href="mailto:${email}" class="btn btn-gold">✉ Responder</a>` : ''}
      </div>
    </div>` + FOOTER,
  };
}

function tplBienvenida({ nombre, email, tipo }) {
  const esVendedor = tipo === 'vender' || tipo === 'vendedor';
  const panelUrl = esVendedor
    ? 'https://www.nuevahabitat.com/panel?tipo=vendedor'
    : 'https://www.nuevahabitat.com/panel?tipo=comprador';
  const intro = esVendedor
    ? 'Nos alegra tenerte en NuevaHabitat. Desde tu <strong>panel de vendedor</strong> podrás seguir el proceso de venta de tu inmueble en tiempo real: documentos, visitas y comunicación con tu agente.'
    : 'Nos alegra tenerte en NuevaHabitat. Desde tu <strong>panel de comprador</strong> podrás seguir tu búsqueda de vivienda: favoritos, visitas y el estado de tu expediente.';
  const pasos = esVendedor
    ? emailSteps([
        ['1', 'Estado de tu venta', 'Sigue cada fase: valoración, publicación, visitas y ofertas.'],
        ['2', 'Visitas programadas', 'Consulta las visitas solicitadas y confirmadas a tu inmueble.'],
        ['3', 'Documentos', 'Contratos, arras y notas de tu agente en un solo lugar.'],
      ])
    : emailSteps([
        ['1', 'Resumen del expediente', 'Estado actualizado de tu proceso de compra.'],
        ['2', 'Mis visitas', 'Historial de visitas solicitadas y confirmadas.'],
        ['3', 'Mis favoritos', 'Guarda y compara los inmuebles que más te gusten.'],
      ]);
  const saludo = safeEmailName(nombre);
  return {
    subject: `Bienvenido/a a NuevaHabitat, ${saludo}`,
    html: HEAD + `<div class="body">
      <div class="tag">Bienvenida</div>
      <h1>Hola, ${saludo} 👋</h1>
      <p class="intro">${intro}</p>
      <div class="tip">El equipo de <strong>NuevaHabitat</strong> se pondrá en contacto contigo en menos de 24h.</div>
      <div class="card">
        <div class="card-title">Tu panel incluye</div>
        ${pasos}
      </div>
      <div class="btns">
        <a href="${panelUrl}" class="btn btn-gold">Acceder al panel →</a>
        <a href="https://wa.me/34603656587?text=Hola%2C%20acabo%20de%20registrarme%20en%20NuevaHabitat" class="btn btn-wa">WhatsApp</a>
      </div>
      <div class="divider"></div>
      <p style="font-size:.82rem;color:#888">¿No te registraste? Ignora este email o escríbenos a <a href="mailto:${CONTACT_EMAIL}" style="color:#b8936a">${CONTACT_EMAIL}</a></p>
    </div>` + FOOTER,
  };
}

function tplDisponibilidadCalendario({ nombre, telefono, email, mensaje, extra }) {
  const esVendedor = extra?.rol === 'vendedor';
  const label = esVendedor ? 'Disponibilidad vendedor (panel)' : 'Disponibilidad comprador (panel)';
  return {
    subject: `[NH] ${label} — ${nombre || 'Cliente'}`,
    html: HEAD + `<div class="body">
      <div class="tag">${label}</div>
      <h1>Nueva franja horaria registrada</h1>
      <p class="intro">Un cliente ha indicado disponibilidad desde su panel. Revisa el calendario y confirma la visita.</p>
      <div class="card">
        <div class="card-title">Detalle</div>
        <table>
          <tr><td>Cliente</td><td>${nombre || '–'}</td></tr>
          <tr><td>Teléfono</td><td><a href="tel:${telefono}" style="color:#b8936a">${telefono || '–'}</a></td></tr>
          <tr><td>Email</td><td><a href="mailto:${email}" style="color:#b8936a">${email || '–'}</a></td></tr>
          <tr><td>Perfil</td><td>${esVendedor ? 'Vendedor' : 'Comprador'}</td></tr>
          <tr><td>Disponibilidad</td><td>${mensaje || '–'}</td></tr>
          <tr><td>Fecha registro</td><td>${new Date().toLocaleString('es-ES',{timeZone:'Europe/Madrid'})}</td></tr>
        </table>
      </div>
      <div class="btns">
        <a href="https://www.nuevahabitat.com/admin-panel#visitas" class="btn btn-gold">Ver en panel admin →</a>
        ${telefono ? `<a href="https://wa.me/34${telefono.replace(/\D/g,'')}" class="btn btn-wa">WhatsApp</a>` : ''}
      </div>
    </div>` + FOOTER,
  };
}

function tplConfirmacionDisponibilidad({ nombre, mensaje, extra }) {
  const esVendedor = extra?.rol === 'vendedor';
  return {
    subject: `Disponibilidad registrada · NuevaHabitat`,
    html: HEAD + `<div class="body">
      <div class="tag">Calendario</div>
      <h1>Hemos recibido tu disponibilidad</h1>
      <p class="intro">Gracias, <strong>${nombre || 'cliente'}</strong>. ${esVendedor ? 'Tu asesor usará estas franjas para agendar visitas con compradores cualificados.' : 'Tu asesor te propondrá visitas a inmuebles que encajen contigo en esas franjas.'}</p>
      <div class="card">
        <div class="card-title">Detalle registrado</div>
        <table>
          <tr><td>Disponibilidad</td><td>${mensaje || '–'}</td></tr>
        </table>
      </div>
      <div class="tip">Adjuntamos un archivo <strong>.ics</strong> para añadir la franja a tu calendario (Google, Apple u Outlook) con un clic. Te contactaremos en menos de 24h para confirmar.</div>
      <div class="btns">
        <a href="https://www.nuevahabitat.com/panel" class="btn btn-gold">Ir a mi panel →</a>
      </div>
    </div>` + FOOTER,
  };
}

/** Archivo .ics — añade la cita al calendario sin configurar Google Cloud */
function buildIcsAttachment({ nombre, mensaje, telefono, email, extra, calendar }) {
  if (!calendar?.start || !calendar?.end) return null;
  const tz = calendar.timeZone || 'Europe/Madrid';
  const esVendedor = extra?.rol === 'vendedor';
  const rolLabel = esVendedor ? 'Vendedor' : 'Comprador';
  const summary = `[NH] Disponibilidad ${rolLabel} — ${nombre || 'Cliente'}`;
  const description = [mensaje, telefono ? `Tel: ${telefono}` : '', email ? `Email: ${email}` : '']
    .filter(Boolean).join('\\n');
  const fmt = (s) => String(s).replace(/-/g, '').replace(/:/g, '').slice(0, 15);
  const uid = `${Date.now()}-${Math.random().toString(36).slice(2)}@nuevahabitat.com`;
  const now = fmt(new Date().toISOString());
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//NuevaHabitat//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${now}`,
    `DTSTART;TZID=${tz}:${fmt(calendar.start)}`,
    `DTEND;TZID=${tz}:${fmt(calendar.end)}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    `ORGANIZER;CN=NuevaHabitat:mailto:${CONTACT_EMAIL}`,
    'STATUS:TENTATIVE',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  return {
    filename: 'disponibilidad-nuevahabitat.ics',
    content: Buffer.from(ics, 'utf8').toString('base64'),
  };
}

function tplConfirmacionVisita({ nombre, mensaje, inmueble }) {
  return {
    subject: `Visita recibida — te confirmamos en 24h · NuevaHabitat`,
    html: HEAD + `<div class="body">
      <div class="tag">Visita solicitada</div>
      <h1>Hemos recibido tu solicitud</h1>
      <p class="intro">Gracias, <strong>${nombre || 'cliente'}</strong>. El equipo de NuevaHabitat revisará tu disponibilidad y te confirmará la visita en menos de 24 horas.</p>
      <div class="card">
        <div class="card-title">Detalles de la solicitud</div>
        <table>
          ${inmueble ? `<tr><td>Inmueble</td><td>${inmueble}</td></tr>` : ''}
          ${mensaje  ? `<tr><td>Disponibilidad</td><td>${mensaje}</td></tr>` : ''}
        </table>
      </div>
      <div class="tip">Esta no es una reserva confirmada. Tu gestor te llamará para acordar fecha y hora exactas.</div>
      <div class="btns">
        <a href="https://wa.me/34603656587?text=Hola%2C%20he%20solicitado%20una%20visita" class="btn btn-wa">Adelantar por WhatsApp</a>
        <a href="https://www.nuevahabitat.com/inmuebles" class="btn btn-gold">Ver más inmuebles</a>
      </div>
    </div>` + FOOTER,
  };
}

function tplVisitaConfirmada({ nombre, inmueble, mensaje }) {
  return {
    subject: `Visita confirmada · NuevaHabitat`,
    html: HEAD + `<div class="body">
      <div class="tag">Visita confirmada</div>
      <h1>Tu visita está confirmada</h1>
      <p class="intro">Hola <strong>${nombre || 'cliente'}</strong>, hemos confirmado tu visita${inmueble ? ` a <strong>${inmueble}</strong>` : ''}.</p>
      <div class="card">
        <div class="card-title">Detalles</div>
        <table>
          ${inmueble ? `<tr><td>Inmueble</td><td>${inmueble}</td></tr>` : ''}
          ${mensaje ? `<tr><td>Fecha y hora</td><td>${mensaje}</td></tr>` : ''}
        </table>
      </div>
      <div class="btns">
        <a href="https://www.nuevahabitat.com/panel?tipo=comprador" class="btn btn-gold">Ver en mi panel</a>
        <a href="https://wa.me/34603656587?text=Hola%2C%20tengo%20una%20visita%20confirmada" class="btn btn-wa">WhatsApp</a>
      </div>
    </div>` + FOOTER,
  };
}

function fmtEuro(n) {
  if (n == null || Number.isNaN(Number(n))) return '–';
  return `${Math.round(Number(n)).toLocaleString('es-ES')} €`;
}

function tplInmuebleRebajado({ nombre, titulo, ref, precio_anterior, precio_nuevo, url, ahorro }) {
  const pct =
    precio_anterior && precio_nuevo && precio_anterior > precio_nuevo
      ? Math.round((1 - precio_nuevo / precio_anterior) * 100)
      : null;
  return {
    subject: `Precio rebajado · ${titulo || ref || 'Inmueble'} · NuevaHabitat`,
    html:
      HEAD +
      `<div class="body">
      <div class="tag">Oportunidad</div>
      <h1>Ha bajado de precio</h1>
      <p class="intro">Hola <strong>${nombre || 'cliente'}</strong>, visitaste <strong>${titulo || ref || 'un inmueble'}</strong> con nosotros y acaba de <strong>rebajarse</strong>.</p>
      <div class="card">
        <div class="card-title">Precios</div>
        <table>
          <tr><td>Antes</td><td style="text-decoration:line-through;color:#888">${fmtEuro(precio_anterior)}</td></tr>
          <tr><td>Ahora</td><td><strong style="color:#b8936a;font-size:1.1rem">${fmtEuro(precio_nuevo)}</strong>${pct ? ` <span style="color:#16a34a">(−${pct}%)</span>` : ''}</td></tr>
          ${ahorro ? `<tr><td>Ahorro</td><td>${fmtEuro(ahorro)}</td></tr>` : ''}
        </table>
      </div>
      <div class="btns">
        <a href="${url || 'https://www.nuevahabitat.com/inmuebles'}" class="btn btn-gold">Ver ficha del inmueble</a>
        <a href="https://wa.me/34603656587?text=${encodeURIComponent(`Hola, me interesa el inmueble rebajado ${titulo || ref || ''}`)}" class="btn btn-wa">WhatsApp</a>
      </div>
    </div>` +
      FOOTER,
  };
}

function tplVisitaCancelada({ nombre, inmueble, mensaje }) {
  return {
    subject: `Visita cancelada · NuevaHabitat`,
    html: HEAD + `<div class="body">
      <div class="tag">Visita cancelada</div>
      <h1>Tu visita ha sido cancelada</h1>
      <p class="intro">Hola <strong>${nombre || 'cliente'}</strong>, te informamos de que la visita${inmueble ? ` a <strong>${inmueble}</strong>` : ''} ha sido cancelada.</p>
      ${mensaje ? `<div class="card"><div class="card-title">Fecha prevista</div><p style="font-size:.88rem;color:#555">${mensaje}</p></div>` : ''}
      <div class="tip">Si quieres reprogramar, escríbenos por WhatsApp o desde tu panel.</div>
      <div class="btns">
        <a href="https://www.nuevahabitat.com/panel" class="btn btn-gold">Ir a mi panel</a>
        <a href="https://wa.me/34603656587?text=Hola%2C%20quiero%20reprogramar%20mi%20visita" class="btn btn-wa">Reprogramar por WhatsApp</a>
      </div>
    </div>` + FOOTER,
  };
}

function tplVisitaEstadoAdmin({ nombre, email, telefono, inmueble, mensaje, extra }) {
  const est = extra?.estado === 'confirmada' ? 'Confirmada' : 'Cancelada';
  return {
    subject: `[NH] Visita ${est.toLowerCase()} — ${nombre || email || 'Cliente'}`,
    html: HEAD + `<div class="body">
      <div class="tag">Visitas</div>
      <h1>Visita ${est.toLowerCase()}</h1>
      <div class="card">
        <table>
          <tr><td>Estado</td><td>${est}</td></tr>
          <tr><td>Cliente</td><td>${nombre || '–'}</td></tr>
          <tr><td>Email</td><td>${email || '–'}</td></tr>
          <tr><td>Teléfono</td><td>${telefono || '–'}</td></tr>
          ${inmueble ? `<tr><td>Inmueble</td><td>${inmueble}</td></tr>` : ''}
          ${mensaje ? `<tr><td>Fecha</td><td>${mensaje}</td></tr>` : ''}
        </table>
      </div>
    </div>` + FOOTER,
  };
}

function tplHonorariosPagadoCliente({ nombre, extra }) {
  const tipo = extra?.tipo === 'vendedor' ? 'venta' : 'compra';
  const amt = extra?.amount != null ? `${Number(extra.amount).toLocaleString('es-ES')} €` : '';
  const fase = extra?.fase != null ? Number(extra.fase) : null;
  const faseVenta =
    fase === 1
      ? ' Hemos activado tu servicio: ya puedes subir documentación y completar el alta de tu inmueble en el panel.'
      : fase === 2
        ? ' Con este segundo pago (escritura) quedan completados los honorarios de venta.'
        : '';
  return {
    subject: fase === 2
      ? `Segundo pago recibido · honorarios completados · NuevaHabitat`
      : fase === 1
        ? `Primer pago recibido · servicio activo · NuevaHabitat`
        : `Pago de honorarios recibido · NuevaHabitat`,
    html: HEAD + `<div class="body">
      <div class="tag">Pago confirmado</div>
      <h1>Gracias por tu pago</h1>
      <p class="intro">Hola <strong>${nombre || 'cliente'}</strong>, hemos recibido correctamente el pago de tus honorarios de ${tipo}${amt ? ` (<strong>${amt}</strong>)` : ''}.${faseVenta}</p>
      <div class="card">
        <div class="card-title">Comprobante</div>
        <p style="font-size:.88rem;color:#555;line-height:1.6">Recibirás el recibo de Stripe en este email. También puedes ver el estado en tu panel, sección <strong>Honorarios</strong>.</p>
      </div>
      <div class="btns">
        <a href="https://www.nuevahabitat.com/panel?tipo=${extra?.tipo === 'vendedor' ? 'vendedor' : 'comprador'}" class="btn btn-gold">Ver mi panel</a>
      </div>
    </div>` + FOOTER,
  };
}

function tplHonorariosPagadoAdmin({ nombre, email, extra }) {
  const tipo = extra?.tipo === 'vendedor' ? 'Vendedor' : 'Comprador';
  const amt = extra?.amount != null ? `${Number(extra.amount).toLocaleString('es-ES')} €` : '–';
  return {
    subject: `[NH] Honorarios pagados — ${tipo}: ${nombre || email}`,
    html: HEAD + `<div class="body">
      <div class="tag">Stripe</div>
      <h1>Honorarios pagados</h1>
      <div class="card">
        <table>
          <tr><td>Tipo</td><td>${tipo}</td></tr>
          <tr><td>Cliente</td><td>${nombre || '–'}</td></tr>
          <tr><td>Email</td><td>${email || '–'}</td></tr>
          <tr><td>Importe</td><td>${amt}</td></tr>
          ${extra?.sessionId ? `<tr><td>Sesión Stripe</td><td style="font-size:.75rem">${extra.sessionId}</td></tr>` : ''}
        </table>
      </div>
    </div>` + FOOTER,
  };
}

function tplTransferenciaPendienteCliente({ nombre, extra }) {
  const amt = extra?.amount != null ? `${Number(extra.amount).toLocaleString('es-ES')} €` : '';
  return {
    subject: `Hemos recibido tu aviso de transferencia · NuevaHabitat`,
    html: HEAD + `<div class="body">
      <div class="tag">Transferencia bancaria</div>
      <h1>Aviso recibido</h1>
      <p class="intro">Hola <strong>${nombre || 'cliente'}</strong>, hemos registrado que has realizado o vas a realizar la transferencia${amt ? ` de <strong>${amt}</strong>` : ''}.</p>
      <div class="card">
        <div class="card-title">Referencia</div>
        <p style="font-size:.88rem;color:#555;line-height:1.6">Concepto: <strong>${extra?.concept || extra?.reference || '–'}</strong><br/>Confirmaremos el pago en cuanto recibamos el ingreso en cuenta (habitualmente 1–2 días laborables).</p>
      </div>
      <div class="btns">
        <a href="https://www.nuevahabitat.com/panel?tipo=${extra?.tipo === 'vendedor' ? 'vendedor' : 'comprador'}" class="btn btn-gold">Ver mi panel</a>
      </div>
    </div>` + FOOTER,
  };
}

function tplTransferenciaPendienteAdmin({ nombre, email, extra }) {
  const tipo = extra?.tipo === 'vendedor' ? 'Vendedor' : 'Comprador';
  const amt = extra?.amount != null ? `${Number(extra.amount).toLocaleString('es-ES')} €` : '–';
  return {
    subject: `[NH] Transferencia pendiente — ${tipo}: ${nombre || email}`,
    html: HEAD + `<div class="body">
      <div class="tag">Revisar N26</div>
      <h1>Cliente avisa transferencia</h1>
      <div class="card">
        <table>
          <tr><td>Tipo</td><td>${tipo}</td></tr>
          <tr><td>Cliente</td><td>${nombre || '–'}</td></tr>
          <tr><td>Email</td><td>${email || '–'}</td></tr>
          <tr><td>Importe esperado</td><td>${amt}</td></tr>
          <tr><td>Concepto</td><td><strong>${extra?.concept || extra?.reference || '–'}</strong></td></tr>
        </table>
      </div>
      <p style="font-size:.85rem;color:#666;margin-top:1rem">Comprueba el ingreso en N26 y confirma el pago en el panel de administración.</p>
    </div>` + FOOTER,
  };
}

function tplConfirmacionContacto({ nombre, inmueble }) {
  return {
    subject: `Hemos recibido tu consulta · NuevaHabitat`,
    html: HEAD + `<div class="body">
      <div class="tag">Consulta recibida</div>
      <h1>Gracias por contactarnos</h1>
      <p class="intro">Hola <strong>${nombre || ''}</strong>, hemos recibido tu solicitud de información${inmueble ? ` sobre <strong>${inmueble}</strong>` : ''}. Te responderemos en menos de 24 horas.</p>
      <div class="tip">Mientras esperas, puedes explorar más inmuebles en nuestra cartera o calcular tu hipoteca directamente en la ficha.</div>
      <div class="btns">
        <a href="https://www.nuevahabitat.com/inmuebles" class="btn btn-gold">Ver inmuebles disponibles</a>
        <a href="https://wa.me/34603656587" class="btn btn-wa">WhatsApp directo</a>
      </div>
    </div>` + FOOTER,
  };
}

function tplValoracion({ nombre }) {
  return {
    subject: `Valoración gratuita en camino · NuevaHabitat`,
    html: HEAD + `<div class="body">
      <div class="tag">Valoración solicitada</div>
      <h1>Recibirás tu valoración en 24h</h1>
      <p class="intro">Hola <strong>${nombre || ''}</strong>, hemos registrado tu solicitud de valoración. Nuestro equipo analizará tu inmueble y te enviará un informe detallado en menos de 24 horas.</p>
      <div class="card">
        <div class="card-title">¿Qué incluye la valoración?</div>
        ${emailSteps([
          ['1', 'Análisis de mercado', 'Comparativa con inmuebles similares vendidos recientemente en tu zona.'],
          ['2', 'Precio orientativo', 'Rango de precio de venta recomendado según el estado actual del mercado.'],
          ['3', 'Propuesta sin compromiso', 'Te explicamos cómo podemos ayudarte a vender al mejor precio en el menor tiempo.'],
        ])}
      </div>
      <div class="btns">
        <a href="https://wa.me/34603656587?text=Hola%2C%20he%20pedido%20una%20valoraci%C3%B3n" class="btn btn-wa">WhatsApp</a>
      </div>
    </div>` + FOOTER,
  };
}

function tplCompra({ nombre }) {
  return {
    subject: `Hemos recibido tu búsqueda de vivienda · NuevaHabitat`,
    html: HEAD + `<div class="body">
      <div class="tag">Búsqueda registrada</div>
      <h1>Estamos buscando tu hogar</h1>
      <p class="intro">Hola <strong>${nombre || ''}</strong>, hemos registrado tu solicitud de compra. Nuestro equipo revisará tu perfil y te contactará con inmuebles de nuestra cartera, incluidos los de acceso privado.</p>
      <div class="btns">
        <a href="https://www.nuevahabitat.com/panel?tipo=comprador" class="btn btn-gold">Ir a mi panel</a>
        <a href="https://wa.me/34603656587" class="btn btn-wa">WhatsApp</a>
      </div>
    </div>` + FOOTER,
  };
}

function tplNewsletter({ email }) {
  return {
    subject: `Suscripción confirmada · NuevaHabitat`,
    html: HEAD + `<div class="body">
      <div class="tag">Newsletter</div>
      <h1>¡Gracias por suscribirte!</h1>
      <p class="intro">Recibirás en <strong>${email || ''}</strong> novedades del mercado inmobiliario en Barcelona, consejos de compra y venta, y las últimas publicaciones del blog.</p>
      <div class="btns">
        <a href="https://www.nuevahabitat.com/blog" class="btn btn-gold">Leer el blog</a>
      </div>
    </div>` + FOOTER,
  };
}

function tplDocumentoSubidoClienteAdmin({ nombre, email, extra }) {
  const rol = extra?.rol || 'Cliente';
  const docNombre = extra?.documentoNombre || 'Documento';
  const docTipo = extra?.documentoTipo || '–';
  return {
    subject: `[NH] Documento subido — ${rol}: ${nombre || email || 'Cliente'}`,
    html: HEAD + `<div class="body">
      <div class="tag">Panel · Documentación</div>
      <h1>Nuevo documento subido por cliente</h1>
      <p class="intro">Un ${rol.toLowerCase()} ha subido documentación desde su panel. Revísala en el admin o en la ficha del cliente.</p>
      <div class="card">
        <table>
          <tr><td>Perfil</td><td>${rol}</td></tr>
          <tr><td>Cliente</td><td>${nombre || '–'}</td></tr>
          <tr><td>Email</td><td>${email || '–'}</td></tr>
          <tr><td>Documento</td><td>${docNombre}</td></tr>
          <tr><td>Tipo</td><td>${docTipo}</td></tr>
        </table>
      </div>
      <div class="btns">
        <a href="https://www.nuevahabitat.com/admin-panel" class="btn btn-gold">Abrir panel admin</a>
      </div>
    </div>` + FOOTER,
  };
}

function tplDocumentosListos({ nombre, documentos }) {
  const docList = (documentos || ['Contrato de encargo']).map(d =>
    `<tr><td>📄</td><td>${d}</td><td style="color:#22c55e;font-size:.8rem">Disponible</td></tr>`
  ).join('');
  return {
    subject: `Tienes documentos disponibles en tu panel · NuevaHabitat`,
    html: HEAD + `<div class="body">
      <div class="tag">Documentos listos</div>
      <h1>Nuevos documentos en tu panel</h1>
      <p class="intro">Hola <strong>${nombre || ''}</strong>, tu equipo de NuevaHabitat ha preparado nuevos documentos para ti. Puedes revisarlos y firmarlos directamente desde tu panel personal.</p>
      <div class="card">
        <div class="card-title">Documentos disponibles</div>
        <table>${docList}</table>
      </div>
      <div class="btns">
        <a href="https://www.nuevahabitat.com/panel" class="btn btn-gold">Ver en mi panel →</a>
        <a href="https://wa.me/34603656587?text=Hola%2C%20he%20visto%20los%20documentos" class="btn btn-wa">WhatsApp</a>
      </div>
    </div>` + FOOTER,
  };
}

function tplHipoteca({ nombre, cuota, prestamo, anos, tasa }) {
  return {
    subject: `Tu estudio hipotecario · NuevaHabitat`,
    html: HEAD + `<div class="body">
      <div class="tag">Estudio hipoteca</div>
      <h1>Hemos recibido tu consulta</h1>
      <p class="intro">Hola <strong>${nombre || ''}</strong>, nuestro equipo hipotecario revisará tu perfil y te presentará las mejores opciones disponibles en el mercado.</p>
      <div class="card">
        <div class="card-title">Estimación calculada</div>
        <div class="stat-row">
          <div class="stat"><div class="stat-val">${cuota || '–'}</div><div class="stat-lbl">Cuota mensual</div></div>
          <div class="stat"><div class="stat-val">${prestamo || '–'}</div><div class="stat-lbl">Préstamo</div></div>
          <div class="stat"><div class="stat-val">${anos || '–'} años</div><div class="stat-lbl">Plazo</div></div>
        </div>
        <p style="font-size:.78rem;color:#888;margin-top:8px">* Estimación orientativa. La oferta definitiva depende del análisis bancario.</p>
      </div>
      <div class="tip">La gestión hipotecaria está <strong>incluida en nuestro servicio</strong>. Trabajamos con los principales bancos para conseguirte las mejores condiciones.</div>
      <div class="btns">
        <a href="https://wa.me/34603656587?text=Hola%2C%20quiero%20hablar%20sobre%20mi%20hipoteca" class="btn btn-wa">WhatsApp</a>
        <a href="https://www.nuevahabitat.com/hipotecas" class="btn btn-gold">Más sobre hipotecas</a>
      </div>
    </div>` + FOOTER,
  };
}

function escapeHtmlText(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function tplLeadFollowup({ subject, bodyPlain }) {
  const paragraphs = String(bodyPlain || '')
    .split(/\n\n+/)
    .map((block) => {
      const inner = escapeHtmlText(block).replace(/\n/g, '<br/>');
      return `<p style="font-size:.9rem;color:#555;line-height:1.65;margin:0 0 14px">${inner}</p>`;
    })
    .join('');
  return {
    subject: String(subject || 'Nueva Hábitat · Seguimiento').slice(0, 200),
    html: HEAD + `<div class="body">
      <div class="tag">Seguimiento · Nueva Hábitat</div>
      ${paragraphs}
      <div class="btns">
        <a href="https://wa.me/34603656587" class="btn btn-wa">WhatsApp</a>
        <a href="mailto:${CONTACT_EMAIL}" class="btn btn-gold">Responder por email</a>
      </div>
    </div>` + FOOTER,
    reply_to: CONTACT_EMAIL,
  };
}

const PANEL_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin.nuevahabitat@gmail.com').trim().toLowerCase();

async function verifyPanelAdmin(req) {
  const auth = req.headers.authorization || '';
  const jwt = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const user = await getUserFromJwt(jwt);
  const email = String(user?.email || '').trim().toLowerCase();
  if (!email || email !== PANEL_ADMIN_EMAIL) return null;
  return user;
}

/** Sesión admin (JWT) o Bearer NH_PANEL_API_KEY (scripts / Captador). */
async function verifyPanelAdminOrApiKey(req) {
  const admin = await verifyPanelAdmin(req);
  if (admin) return admin;
  const api = verifyPanelApiKey(req);
  if (api.ok) return { api: true };
  return null;
}

async function handleAdminVisitas(req, res, body) {
  const admin = await verifyPanelAdminOrApiKey(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });

  try {
    const syncCalendar = body?.syncCalendar !== false;
    const result = await listVisitasAdminServer({ syncCalendar });
    return res.status(200).json({
      ok: true,
      data: result.data || [],
      icalAgenda: result.icalAgenda || [],
      schemaFallback: !!result.schemaFallback,
      sync: result.sync || null,
    });
  } catch (err) {
    console.error('admin-visitas', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminGoogleCalendarClear(req, res) {
  const admin = await verifyPanelAdminOrApiKey(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const cleared = await clearGoogleCalendarIntegration();
    if (!cleared.ok) {
      return res.status(500).json({ ok: false, error: cleared.error || 'No se pudo borrar' });
    }
    const auth = await verifyGoogleCalendarConnection();
    return res.status(200).json({ ok: true, cleared: true, auth });
  } catch (err) {
    console.error('admin-google-calendar-clear', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminCalendarIcalGet(req, res) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const feeds = await getCalendarIcalFeeds();
    return res.status(200).json({ ok: true, feeds });
  } catch (err) {
    console.error('admin-calendar-ical-get', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminCalendarIcalSave(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  const feeds = body?.feeds;
  if (!Array.isArray(feeds)) {
    return res.status(400).json({ ok: false, error: 'feeds[] requerido' });
  }
  try {
    const saved = await saveCalendarIcalFeeds(feeds);
    if (!saved.ok) return res.status(500).json({ ok: false, error: saved.error });
    let probe = { events: 0, errors: [] };
    try {
      const ical = await listIcalFeedEvents({ daysBack: 365, daysAhead: 400 });
      probe = { events: ical.events.length, errors: ical.errors || [] };
    } catch (e) {
      probe = { events: 0, errors: [{ error: e.message }] };
    }
    return res.status(200).json({ ok: true, saved: true, probe });
  } catch (err) {
    console.error('admin-calendar-ical-save', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminGoogleCalendarSave(req, res, body) {
  const admin = await verifyPanelAdminOrApiKey(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });

  const clientSecret = String(body?.clientSecret || body?.client_secret || '').trim();
  const refreshToken = String(body?.refreshToken || body?.refresh_token || '').trim();
  const calendarId = String(body?.calendarId || body?.calendar_id || 'admin.nuevahabitat@gmail.com').trim();
  const clientId = String(body?.clientId || body?.client_id || defaultGoogleClientId()).trim();

  if (!clientSecret || !refreshToken) {
    return res.status(400).json({
      ok: false,
      error: 'clientSecret y refreshToken son obligatorios (OAuth Playground → scope calendar).',
    });
  }

  try {
    const saved = await saveGoogleCalendarIntegration({
      clientId,
      clientSecret,
      refreshToken,
      calendarId,
    });
    if (!saved.ok) {
      return res.status(500).json({ ok: false, error: saved.error || 'No se pudo guardar' });
    }
    const auth = await verifyOAuthCredentials({ clientId, clientSecret, refreshToken });
    return res.status(200).json({
      ok: auth.ok,
      error: auth.ok ? null : auth.error,
      configured: true,
      source: 'supabase',
    });
  } catch (err) {
    console.error('admin-google-calendar-save', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminDeleteVendedor(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  const id = body?.id || body?.vendedor_id;
  if (!id) return res.status(400).json({ ok: false, error: 'id requerido' });
  try {
    const result = await deleteVendedorPermanent(id, body?.inmueble_ref || body?.inmuebleRef || null);
    return res.status(200).json(result);
  } catch (err) {
    console.error('admin-delete-vendedor', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminImportIdealistaCompradores(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  const rows = body?.rows;
  if (!Array.isArray(rows) || !rows.length) {
    return res.status(400).json({ ok: false, error: 'Se requiere un array rows con el Excel parseado' });
  }
  if (rows.length > 5000) {
    return res.status(400).json({ ok: false, error: 'Máximo 5000 filas por importación' });
  }
  try {
    const result = await importIdealistaCompradores(rows);
    return res.status(200).json(result);
  } catch (err) {
    console.error('admin-import-idealista-compradores', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminBackfillIdealistaInteres(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const result = await backfillInteresFromCompradorNotas({
      idealista_id: body?.idealista_id ?? body?.idealistaId ?? null,
      inmueble_ref: body?.inmueble_ref ?? body?.inmuebleRef ?? null,
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error('admin-backfill-idealista-interes', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminAgentHealth(req, res) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const health = await adminAgentHealth();
    return res.status(health.ok ? 200 : 503).json({ ok: health.ok, ...health });
  } catch (err) {
    console.error('admin-agent-health', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminAgentChat(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  const message = String(body?.message || '').trim();
  if (!message) return res.status(400).json({ ok: false, error: 'message requerido' });
  try {
    const result = await runAdminAgentChat({
      message,
      history: body?.history,
      context: body?.context || { section: body?.section },
    });
    if (!result.ok) return res.status(503).json(result);
    return res.status(200).json(result);
  } catch (err) {
    console.error('admin-agent-chat', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminInmuebleIdealistaSync(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { syncCompradoresAfterInmuebleIdealistaLink } = await import(
      '../lib/server/sync-compradores-inmueble-idealista.js'
    );
    const ids = [body?.idealista_id, body?.idealista_id_2, body?.idealistaId, body?.idealistaId2]
      .filter(Boolean);
    const result = await syncCompradoresAfterInmuebleIdealistaLink({
      inmuebleId: body?.inmueble_id ?? body?.inmuebleId,
      idealistaIds: ids.length ? ids : body?.idealistaIds,
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error('admin-inmueble-idealista-sync', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminDeleteInmueble(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  const id = body?.inmueble_id ?? body?.inmuebleId ?? body?.id;
  if (!id) return res.status(400).json({ ok: false, error: 'inmueble_id requerido' });
  const { SB_URL, svcHeaders } = await import('../lib/server/supabase-server.js');
  try {
    await fetch(`${SB_URL}/rest/v1/leads?inmueble_id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: svcHeaders('return=minimal'),
      body: JSON.stringify({ inmueble_id: null }),
    });
    await fetch(`${SB_URL}/rest/v1/visitas?inmueble_id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: svcHeaders('return=minimal'),
      body: JSON.stringify({ inmueble_id: null }),
    });
    const del = await fetch(`${SB_URL}/rest/v1/inmuebles?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: svcHeaders('return=minimal'),
    });
    if (!del.ok) {
      const t = await del.text();
      return res.status(500).json({ ok: false, error: t || 'No se pudo eliminar' });
    }
    return res.status(200).json({ ok: true, deleted: id });
  } catch (err) {
    console.error('admin-delete-inmueble', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminSyncPresupuestoCompradores(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { runSyncPresupuestoCompradores } = await import('../lib/server/sync-presupuesto-compradores.js');
    const result = await runSyncPresupuestoCompradores({
      dryRun: body?.dryRun === true,
      all: body?.all === true,
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error('admin-sync-presupuesto-compradores', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminCompradorPrecioPiso(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { batchPrecioPisoCompradores } = await import('../lib/server/comprador-precio-piso.js');
    const result = await batchPrecioPisoCompradores({
      ids: Array.isArray(body?.ids) ? body.ids : undefined,
      onlySinPresupuesto: body?.all !== true,
      limit: body?.limit,
      persist: body?.persist === true,
      skipScrape: body?.skipScrape !== false,
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error('admin-comprador-precio-piso', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminIdealistaPreciosBulk(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { getIdealistaPreciosBulk } = await import('../lib/server/idealista-precios-bulk.js');
    const ids = Array.isArray(body?.idealista_ids) ? body.idealista_ids : body?.ids;
    if (body?.warm === true && ids?.length) {
      const { warmIdealistaPrecioCache } = await import('../lib/server/idealista-listing-snapshot.js');
      await warmIdealistaPrecioCache(ids, {
        maxScrape: Math.min(Number(body?.maxScrape) || 3, 8),
        delayMs: 250,
      });
    }
    const result = await getIdealistaPreciosBulk(ids);
    return res.status(200).json({ ok: true, ...result });
  } catch (err) {
    console.error('admin-idealista-precios-bulk', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminFinalizeIdealistaFichas(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { warmYCompletarFichasIdealista } = await import('../lib/server/idealista-compradores-post-import.js');
    const result = await warmYCompletarFichasIdealista({
      maxScrape: body?.maxScrape ?? body?.max_scrape ?? 50,
      limit: body?.limit ?? 350,
    });
    return res.status(200).json({ ok: true, ...result });
  } catch (err) {
    console.error('admin-finalize-idealista-fichas', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

/** Cron nocturno: fichas Alfredo + inferir criterios (Captador VPS escribe notas). */
async function handleCronCaptadorPipeline(req, res) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers?.authorization || req.headers?.Authorization || '';
  if (secret && auth !== `Bearer ${secret}`) {
    return res.status(401).json({ ok: false, error: 'Unauthorized' });
  }
  try {
    const { enrichAllCompradoresFromNotas } = await import('../lib/server/alfredo-ficha-enrich.js');
    const out = {
      ok: true,
      alfredo_fichas: await enrichAllCompradoresFromNotas({ dryRun: false }),
      infer_criterios: await inferAllCompradoresCriterios({ dryRun: false }),
    };
    return res.status(200).json(out);
  } catch (err) {
    console.error('cron-captador-pipeline', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

/** Scheduler externo (CRON_SECRET); no cuenta como función Vercel aparte. */
async function handleCronPresupuestoCompradores(req, res) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers?.authorization || req.headers?.Authorization || '';
  if (secret && auth !== `Bearer ${secret}`) {
    return res.status(401).json({ ok: false, error: 'Unauthorized' });
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ ok: false, error: 'Sin Supabase' });
  }
  try {
    const { runAutoPresupuestoCompradores } = await import('../lib/server/auto-presupuesto-compradores.js');
    const result = await runAutoPresupuestoCompradores({ maxScrape: 60, limit: 500 });
    return res.status(200).json(result);
  } catch (err) {
    console.error('cron-presupuesto-compradores', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminAutoPresupuestoCompradores(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { runAutoPresupuestoCompradores } = await import('../lib/server/auto-presupuesto-compradores.js');
    const result = await runAutoPresupuestoCompradores({
      dryRun: body?.dryRun === true,
      maxScrape: body?.maxScrape ?? 100,
      limit: body?.limit ?? 500,
      compradorIds: body?.compradorIds || body?.comprador_ids,
      skipLinkInmuebles: body?.skipLinkInmuebles === true,
      skipScrape: body?.skipScrape === true,
      forceAll: body?.forceAll === true || body?.force === true,
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error('admin-auto-presupuesto-compradores', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminLinkIdealistaAuto(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { autoLinkIdealistaInmuebles } = await import('../lib/server/link-idealista-inmuebles.js');
    const result = await autoLinkIdealistaInmuebles({
      dryRun: body?.dryRun === true,
      onlySinId: body?.onlySinId !== false,
      rules: body?.rules,
      minScore: body?.minScore,
    });
    if (!body?.dryRun && body?.syncCompradores !== false) {
      const { runAutoPresupuestoCompradores } = await import('../lib/server/auto-presupuesto-compradores.js');
      result.presupuesto = await runAutoPresupuestoCompradores({
        skipLinkInmuebles: true,
        maxScrape: 80,
        limit: 500,
      });
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error('admin-link-idealista-auto', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminInferCompradorCriterios(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  const dryRun = body?.dryRun === true || body?.dry_run === true;
  const margen = body?.margen != null ? Number(body.margen) : undefined;
  const recalcPresupuesto =
    body?.recalcPresupuesto === true || body?.recalc_presupuesto === true;
  const opts = { dryRun, margen, recalcPresupuesto };
  try {
    if (body?.compradorId || body?.comprador_id) {
      const id = body.compradorId || body.comprador_id;
      const { SB_URL, svcHeaders } = await import('../lib/server/supabase-server.js');
      const r = await fetch(
        `${SB_URL}/rest/v1/compradores?id=eq.${encodeURIComponent(id)}&select=*`,
        { headers: svcHeaders() },
      );
      const rows = await r.json();
      const c = rows?.[0];
      if (!c) return res.status(404).json({ ok: false, error: 'Comprador no encontrado' });
      const result = await inferCompradorCriterios(c, opts);
      return res.status(200).json({ ok: true, ...result });
    }
    const stats = await inferAllCompradoresCriterios(opts);
    return res.status(200).json({ ok: true, stats });
  } catch (err) {
    console.error('admin-infer-comprador-criterios', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

/** Pipeline nocturno / manual: fichas Alfredo + inferencia criterios (compradores bot). */
async function handleCaptadorEventsIngest(req, res) {
  try {
    const auth = verifyPanelApiKey(req);
    if (!auth.ok) {
      const secret = process.env.CRON_SECRET;
      const bearer = req.headers?.authorization || req.headers?.Authorization || '';
      if (!secret || bearer !== `Bearer ${secret}`) {
        return res.status(auth.status || 401).json({ ok: false, error: auth.error || 'No autorizado' });
      }
    } else {
      const rate = checkRateLimit(req);
      if (!rate.ok) return res.status(rate.status).json({ ok: false, error: rate.error });
    }
    // Acepta {events:[...]}, un evento suelto o un array directo.
    const raw = req.body;
    const events = Array.isArray(raw)
      ? raw
      : Array.isArray(raw?.events)
        ? raw.events
        : raw?.agent
          ? [raw]
          : [];
    const { ingestCaptadorEvents } = await import('../lib/server/captador-events-api.js');
    const result = await ingestCaptadorEvents(events);
    if (!result?.ok) {
      return res
        .status(result?.errores?.length ? 400 : 500)
        .json(result ?? { ok: false, error: 'respuesta inválida del ingestor' });
    }
    return res.status(201).json(result);
  } catch (err) {
    // Sin este try/catch, cualquier ReferenceError fuera del flujo (p. ej. una
    // importación que falte) sale como FUNCTION_INVOCATION_FAILED sin detalle.
    console.error('captador-events-ingest', err);
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
}

async function handleAdminBotsWaTimeline(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { buildBotsWaTimeline } = await import('../lib/server/bots-wa-timeline.js');
    const out = await buildBotsWaTimeline(body || {});
    return res.status(200).json(out);
  } catch (err) {
    console.error('admin-bots-wa-timeline', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminCaptadorEventsList(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const since = body?.since || new Date(Date.now() - (Number(body?.days) || 14) * 86400000).toISOString();
    const { listCaptadorEvents } = await import('../lib/server/captador-events-api.js');
    const rows = await listCaptadorEvents({
      since,
      limit: body?.limit ?? 200,
      agent: body?.agent,
      tipo: body?.tipo,
    });
    if (rows === null) {
      return res.status(503).json({
        ok: false,
        error: 'Tabla captador_eventos no existe. Ejecutar migración 076.',
      });
    }
    return res.status(200).json({ ok: true, count: rows.length, events: rows });
  } catch (err) {
    console.error('admin-captador-events-list', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminCaptadorHealth(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const days = Math.min(Number(body?.days) || 7, 14);
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const { listCaptadorEvents, computeCaptadorHealth } = await import('../lib/server/captador-events-api.js');
    const rows = await listCaptadorEvents({ since, limit: body?.limit ?? 1500 });
    if (rows === null) {
      return res.status(503).json({ ok: false, error: 'Tabla captador_eventos no existe. Migración 076.' });
    }
    const health = computeCaptadorHealth(rows, { javierSilentHours: body?.javierSilentHours });
    return res.status(200).json({ ok: true, days, health, sampleSize: rows.length });
  } catch (err) {
    console.error('admin-captador-health', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminCaptadorEntityLast(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const entityId = body?.entity_id || body?.entityId;
    const entityType = body?.entity_type || body?.entityType;
    if (!entityId) return res.status(400).json({ ok: false, error: 'entity_id requerido' });
    const { latestEventForEntity } = await import('../lib/server/captador-events-api.js');
    const row = await latestEventForEntity(entityId, entityType);
    if (row === undefined) {
      return res.status(503).json({ ok: false, error: 'Tabla captador_eventos no disponible' });
    }
    return res.status(200).json({ ok: true, event: row });
  } catch (err) {
    console.error('admin-captador-entity-last', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminBotMetrics(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { computeBotMetrics } = await import('../lib/server/bot-metrics.js');
    const result = await computeBotMetrics({
      days: body?.days ?? 90,
      granularity: body?.granularity || 'day',
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error('admin-bot-metrics', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminBotEstadisticas(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { computeBotEstadisticas } = await import('../lib/server/bot-estadisticas.js');
    const result = await computeBotEstadisticas({
      days: body?.days ?? 90,
      chartMode: body?.chartMode || body?.chart_mode || 'mes',
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error('admin-bot-estadisticas', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminSyncCaptadorPipeline(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  const dryRun = body?.dryRun === true || body?.dry_run === true;
  const out = { ok: true, dryRun };
  try {
    if (body?.enrich !== false) {
      const { enrichAllCompradoresFromNotas } = await import('../lib/server/alfredo-ficha-enrich.js');
      out.alfredo_fichas = await enrichAllCompradoresFromNotas({ dryRun });
    }
    if (body?.infer !== false) {
      out.infer_criterios = await inferAllCompradoresCriterios({ dryRun });
    }
    if (body?.presupuesto === true) {
      const { runSyncPresupuestoCompradores } = await import('../lib/server/sync-presupuesto-compradores.js');
      out.presupuesto = await runSyncPresupuestoCompradores({ dryRun, all: body?.all === true });
    }
    return res.status(200).json(out);
  } catch (err) {
    console.error('admin-sync-captador-pipeline', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminAlfredoParseComprador(req, res, body) {
  const api = verifyPanelApiKey(req);
  if (!api.ok) {
    const admin = await verifyPanelAdmin(req);
    if (!admin) return res.status(401).json({ ok: false, error: 'No autorizado' });
  }
  const id = body?.comprador_id || body?.compradorId;
  const text = body?.text || body?.mensaje || body?.texto;
  if (!id) return res.status(400).json({ ok: false, error: 'comprador_id requerido' });
  if (!text || !String(text).trim()) return res.status(400).json({ ok: false, error: 'text requerido' });
  const dryRun = body?.dryRun === true || body?.dry_run === true;
  try {
    const { enrichCompradorFromAlfredoInbound } = await import('../lib/server/alfredo-ficha-enrich.js');
    const result = await enrichCompradorFromAlfredoInbound(id, String(text), { dryRun });
    if (!result.ok && result.error) {
      const status = result.error?.includes('no encontrado') ? 404 : 500;
      return res.status(status).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error('admin-alfredo-parse-comprador', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminEnrichAlfredoFichas(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  const dryRun = body?.dryRun === true || body?.dry_run === true;
  const opts = { dryRun };
  try {
    if (Array.isArray(body?.rows) && body.rows.length) {
      if (body.rows.length > 500) {
        return res.status(400).json({ ok: false, error: 'Máximo 500 filas por petición' });
      }
      const stats = await enrichFromExcelRows(body.rows, opts);
      return res.status(200).json({ ok: true, mode: 'rows', stats });
    }
    const stats = await enrichAllCompradoresFromNotas(opts);
    return res.status(200).json({ ok: true, mode: 'all', stats });
  } catch (err) {
    console.error('admin-enrich-alfredo-fichas', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleCronPanelTelegramRelay(req, res) {
  const bearer = req.headers?.authorization || req.headers?.Authorization || '';
  const secret = process.env.CRON_SECRET;
  if (!secret || bearer !== `Bearer ${secret}`) {
    return res.status(401).json({ ok: false, error: 'No autorizado' });
  }
  try {
    const { relayPendingTelegramOps } = await import('../lib/server/panel-telegram-relay.js');
    const result = await relayPendingTelegramOps();
    return res.status(200).json(result);
  } catch (err) {
    console.error('cron-panel-telegram-relay', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleCronNhAutopilot(req, res) {
  const auth = await authorizeCronOrPanelKey(req);
  if (!auth.ok) return res.status(auth.status || 401).json({ ok: false, error: auth.error || 'No autorizado' });
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { runNhCronAutopilot } = await import('../lib/server/nh-cron-autopilot.js');
    const result = await runNhCronAutopilot(body);
    return res.status(200).json(result);
  } catch (err) {
    console.error('cron-nh-autopilot', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminCompradoresFichasRotas(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { scanCompradoresFichasRotas } = await import('../lib/server/comprador-fichas-rotas.js');
    const result = await scanCompradoresFichasRotas(body || {});
    return res.status(200).json(result);
  } catch (err) {
    console.error('admin-compradores-fichas-rotas', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminCompradoresFichasRepair(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { runRepairCompradoresFichasRotas } = await import('../lib/server/comprador-fichas-repair.js');
    const result = await runRepairCompradoresFichasRotas(body || {});
    return res.status(200).json(result);
  } catch (err) {
    console.error('admin-compradores-fichas-repair', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminBotsExcepciones(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { listCaptadorEventsExcepciones, listPendingCaptadorEvents } = await import(
      '../lib/server/captador-events-api.js'
    );
    const [excepciones, pending] = await Promise.all([
      listCaptadorEventsExcepciones({ days: body?.days ?? 3, limit: body?.limit ?? 25 }),
      listPendingCaptadorEvents({ limit: body?.pendingLimit ?? 15 }),
    ]);
    return res.status(200).json({
      ok: true,
      excepciones,
      pending: pending.ok ? pending.events : [],
      pending_error: pending.ok ? null : pending.error,
    });
  } catch (err) {
    console.error('admin-bots-excepciones', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleCronAlfredoAlarmDigest(req, res) {
  const bearer = req.headers?.authorization || req.headers?.Authorization || '';
  const secret = process.env.CRON_SECRET;
  if (!secret || bearer !== `Bearer ${secret}`) {
    return res.status(401).json({ ok: false, error: 'No autorizado' });
  }
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const q = req.query || {};
    const limit = Number(body.limit ?? q.limit) || 5;
    const alarmDays = Number(body.alarmDays ?? q.alarmDays) || 14;
    const sanearWa = String(body.sanearWa ?? q.sanearWa ?? '1') !== '0';
    const { runAlfredoAlarmDigest } = await import('../lib/server/alfredo-automation.js');
    const result = await runAlfredoAlarmDigest({
      limit,
      alarmDays,
      sendTelegram: body.sendTelegram !== false,
      dispatchVps: body.dispatchVps !== false,
    });
    let sanear = null;
    if (sanearWa) {
      const { createBotPanelOrder } = await import('../lib/server/bot-panel-orders.js');
      sanear = await createBotPanelOrder({
        intent: 'sanear_compradores',
        limit,
        alarmDays,
        dispatch: true,
        autoExecute: true,
      });
    }
    return res.status(200).json({ ...result, sanear_order: sanear });
  } catch (err) {
    console.error('cron-alfredo-alarm-digest', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminAlfredoAlarmDigest(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { runAlfredoAlarmDigest } = await import('../lib/server/alfredo-automation.js');
    const result = await runAlfredoAlarmDigest({
      limit: body?.limit ?? 5,
      alarmDays: body?.alarmDays ?? (Number(body?.days) || 14),
      sendTelegram: body?.sendTelegram !== false,
      dispatchVps: body?.dispatchVps !== false,
    });
    if (!result.telegram?.ok && result.count > 0) {
      try {
        const { relayPendingTelegramOps } = await import('../lib/server/panel-telegram-relay.js');
        result.telegram_relay = await relayPendingTelegramOps({ limit: 5 });
      } catch {
        /* best effort */
      }
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error('admin-alfredo-alarm-digest', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function authorizeCronOrPanelKey(req) {
  const secret = process.env.CRON_SECRET;
  const bearer = req.headers?.authorization || req.headers?.Authorization || '';
  if (secret && bearer === `Bearer ${secret}`) return { ok: true };
  const api = verifyPanelApiKey(req);
  return api;
}

async function handleCaptadorEventsPending(req, res) {
  const auth = await authorizeCronOrPanelKey(req);
  if (!auth.ok) return res.status(auth.status || 401).json({ ok: false, error: auth.error || 'No autorizado' });
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { listPendingCaptadorEvents } = await import('../lib/server/captador-events-api.js');
    const result = await listPendingCaptadorEvents({
      limit: body.limit ?? 50,
      tipos: body.tipos,
    });
    if (!result.ok) return res.status(503).json(result);
    return res.status(200).json(result);
  } catch (err) {
    console.error('captador-events-pending', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleCaptadorEventsStatus(req, res) {
  const auth = await authorizeCronOrPanelKey(req);
  if (!auth.ok) return res.status(auth.status || 401).json({ ok: false, error: auth.error || 'No autorizado' });
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { patchCaptadorEventStatus } = await import('../lib/server/captador-events-api.js');
    const result = await patchCaptadorEventStatus(body.event_id || body.id, {
      status: body.status,
      attempts: body.attempts,
    });
    if (!result.ok) return res.status(400).json(result);
    return res.status(200).json(result);
  } catch (err) {
    console.error('captador-events-status', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleCronRebajaWaAuto(req, res) {
  const auth = await authorizeCronOrPanelKey(req);
  if (!auth.ok) return res.status(auth.status || 401).json({ ok: false, error: auth.error || 'No autorizado' });
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { runRebajaAutoDispatchCron } = await import('../lib/server/rebaja-auto-cron.js');
    const result = await runRebajaAutoDispatchCron(body);
    return res.status(200).json(result);
  } catch (err) {
    console.error('cron-rebaja-wa-auto', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminRebajaWaAudiencia(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { dispatchRebajaAudienciaWa } = await import('../lib/server/rebaja-audiencia-wa.js');
    const inmuebleId = body?.inmuebleId || body?.inmueble_id;
    if (!inmuebleId) return res.status(400).json({ ok: false, error: 'inmuebleId requerido' });
    const result = await dispatchRebajaAudienciaWa({
      inmuebleId,
      precioAnterior: body?.precio_anterior ?? body?.precioAnterior,
      precioNuevo: body?.precio_nuevo ?? body?.precioNuevo,
      visitantes: body?.visitantes,
      matchOpts: body?.matchOpts || body?.match_opts,
      from_modal_filters: body?.visitantes?.length ? false : true,
      agent: body?.agent || 'alfredo',
      maxRecipients: body?.maxRecipients ?? 50,
      min_gap_minutes: body?.min_gap_minutes ?? 5,
    });
    if (!result.ok) return res.status(400).json(result);
    return res.status(200).json(result);
  } catch (err) {
    console.error('admin-rebaja-wa-audiencia', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminRebajaWaAutoPlan(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { planRebajaCompatiblesWa, dispatchRebajaWaPlanToVps } = await import('../lib/server/rebaja-compatibles-auto.js');
    const inmuebleId = body?.inmuebleId || body?.inmueble_id;
    if (!inmuebleId) return res.status(400).json({ ok: false, error: 'inmuebleId requerido' });
    const plan = await planRebajaCompatiblesWa({
      inmuebleId,
      precioAnterior: body?.precio_anterior ?? body?.precioAnterior,
      precioNuevo: body?.precio_nuevo ?? body?.precioNuevo,
      minScore: body?.minScore ?? 85,
      strict: body?.strict !== false,
      agent: body?.agent || 'alfredo',
    });
    if (!plan.ok) return res.status(400).json(plan);
    let dispatch = null;
    if (body?.dispatch) {
      const precioN = Number(body?.precio_nuevo ?? body?.precioNuevo ?? plan.precio ?? plan.plan?.[0]?.precio);
      const idem =
        precioN > 0 && plan.inmueble_id
          ? `rebaja_dispatch:${plan.inmueble_id}:${Math.round(precioN)}`
          : undefined;
      dispatch = await dispatchRebajaWaPlanToVps(plan, { ...body, idempotencyKey: idem });
    }
    return res.status(200).json({ ...plan, dispatch });
  } catch (err) {
    console.error('admin-rebaja-wa-auto', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminBotPanelOrder(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { createBotPanelOrder } = await import('../lib/server/bot-panel-orders.js');
    const result = await createBotPanelOrder({
      intent: body?.intent,
      agent: body?.agent,
      limit: body?.limit,
      alarmDays: body?.alarmDays ?? body?.days,
      partAlarmDays: body?.partAlarmDays,
      dispatch: body?.dispatch !== false,
      autoExecute: body?.autoExecute !== false,
    });
    if (!result.ok) return res.status(400).json(result);
    return res.status(200).json(result);
  } catch (err) {
    console.error('admin-bot-panel-order', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminSyncParticularCaptado(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const inmuebleId = body?.inmuebleId || body?.inmueble_id;
    if (!inmuebleId) return res.status(400).json({ ok: false, error: 'inmuebleId requerido' });
    const { SB_URL, svcHeaders } = await import('../lib/server/supabase-server.js');
    const { syncParticularCaptadoForInmueble } = await import('../lib/server/particular-captado-sync.js');
    const r = await fetch(
      `${SB_URL}/rest/v1/inmuebles?id=eq.${encodeURIComponent(inmuebleId)}&select=id,ref,estado,propietario_telefono,cartera_privada&limit=1`,
      { headers: svcHeaders() },
    );
    const rows = await r.json();
    const inm = rows?.[0];
    if (!inm) return res.status(404).json({ ok: false, error: 'Inmueble no encontrado' });
    const result = await syncParticularCaptadoForInmueble(inm);
    return res.status(200).json({ ok: true, ...result });
  } catch (err) {
    console.error('admin-sync-particular-captado', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminNuevoInmuebleWaAuto(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { planNuevoInmuebleCompatiblesWa, dispatchWaPlanToVps } = await import('../lib/server/inmueble-compatibles-wa-auto.js');
    const inmuebleId = body?.inmuebleId || body?.inmueble_id;
    if (!inmuebleId) return res.status(400).json({ ok: false, error: 'inmuebleId requerido' });
    const plan = await planNuevoInmuebleCompatiblesWa({
      inmuebleId,
      minScore: body?.minScore ?? 85,
      strict: body?.strict !== false,
      maxRecipients: body?.maxRecipients ?? 25,
      agent: body?.agent || 'alfredo',
    });
    if (!plan.ok) return res.status(400).json(plan);
    let dispatch = null;
    if (body?.dispatch) {
      dispatch = await dispatchWaPlanToVps(plan, {
        ...body,
        idempotencyKey: plan.inmueble_id ? `nuevo_dispatch:${plan.inmueble_id}` : undefined,
      });
    }
    return res.status(200).json({ ...plan, dispatch });
  } catch (err) {
    console.error('admin-nuevo-inmueble-wa-auto', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminCompradorSeguimientoBot(req, res, body) {
  const api = verifyPanelApiKey(req);
  if (!api.ok) {
    const adminJwt = await verifyPanelAdmin(req);
    if (!adminJwt) return res.status(401).json({ ok: false, error: 'No autorizado' });
  }
  try {
    const { registerCompradorSeguimientoBot } = await import('../lib/server/alfredo-automation.js');
    const { ingestCaptadorEvents } = await import('../lib/server/captador-events-api.js');
    const id = body?.comprador_id || body?.compradorId;
    const r = await registerCompradorSeguimientoBot(id, body?.comentario || body?.mensaje, {
      agent: body?.agent || 'alfredo',
      alarmDays: body?.alarmDays,
    });
    if (!r.ok) return res.status(r.error?.includes('no encontrado') ? 404 : 500).json(r);
    if (body?.logEvent !== false) {
      await ingestCaptadorEvents([
        {
          agent: body?.agent || 'alfredo',
          tipo: 'contacto_comprador',
          channel: body?.channel || 'whatsapp',
          entity_type: 'comprador',
          entity_id: id,
          payload: { source: 'panel_api', comentario: (body?.comentario || '').slice(0, 200) },
          idempotency_key: body?.idempotency_key || `seg:${id}:${Date.now()}`,
        },
      ]);
    }
    return res.status(200).json({ ok: true, ...r });
  } catch (err) {
    console.error('admin-comprador-seguimiento-bot', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleInmuebleRebajaVisitantes(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  const inmuebleId = body?.inmuebleId || body?.inmueble_id;
  const precioNuevo = body?.precio_nuevo != null ? Number(body.precio_nuevo) : null;
  if (!inmuebleId) return res.status(400).json({ ok: false, error: 'inmuebleId requerido' });
  try {
    const matchOpts = {
      idealista_id: body?.idealista_id ?? body?.idealistaId ?? null,
      inmueble_ref: body?.inmueble_ref ?? body?.inmuebleRef ?? null,
      include_visitas: body?.include_visitas !== false && body?.includeVisitas !== false,
      include_interes_idealista: body?.include_interes_idealista !== false && body?.includeInteresIdealista !== false,
      include_interes_nh_ref: body?.include_interes_nh_ref !== false && body?.includeInteresNhRef !== false,
      include_compatibles: body?.include_compatibles !== false && body?.includeCompatibles !== false,
    };
    const idealistaId = matchOpts.idealista_id;
    if (idealistaId || matchOpts.inmueble_ref) {
      try {
        await backfillInteresFromCompradorNotas({
          idealista_id: idealistaId || undefined,
          inmueble_ref: matchOpts.inmueble_ref,
        });
      } catch (e) {
        console.warn('rebaja backfill', e.message);
      }
    }
    const { visitantes, meta } = await listRebajaRecipients(inmuebleId, matchOpts);
    if (!meta.serviceRole) {
      meta.warn =
        (meta.warn ? meta.warn + ' · ' : '') +
        'Falta SUPABASE_SERVICE_ROLE_KEY en Vercel — revisa variables del proyecto.';
    }
    let sent = { email: [], whatsapp: [] };
    if (precioNuevo != null && !Number.isNaN(precioNuevo)) {
      sent = await fetchRebajaAvisosSent(inmuebleId, precioNuevo);
    }
    return res.status(200).json({
      ok: true,
      visitantes,
      meta,
      alreadySent: { email: [...sent.email], whatsapp: [...sent.whatsapp] },
    });
  } catch (err) {
    console.error('inmueble-rebaja-visitantes', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleInmuebleRebajaEmail(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return res.status(503).json({ ok: false, error: 'RESEND_API_KEY no configurada' });

  const inmuebleId = body?.inmuebleId || body?.inmueble_id;
  const precio_anterior = body?.precio_anterior != null ? Number(body.precio_anterior) : null;
  const precio_nuevo = body?.precio_nuevo != null ? Number(body.precio_nuevo) : null;
  const titulo = body?.titulo || '';
  const ref = body?.ref || '';
  const url = body?.url || (inmuebleId ? `https://www.nuevahabitat.com/inmueble-detalle?id=${inmuebleId}` : 'https://www.nuevahabitat.com/inmuebles');
  const recipients = Array.isArray(body?.recipients) ? body.recipients : [];
  if (!inmuebleId || precio_nuevo == null || !recipients.length) {
    return res.status(400).json({ ok: false, error: 'inmuebleId, precio_nuevo y recipients requeridos' });
  }

  const ahorro = precio_anterior && precio_nuevo ? precio_anterior - precio_nuevo : null;
  let sent = 0;
  const errors = [];

  async function sendOne(to, tpl) {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM_NOREPLY, to: [to], ...tpl }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.message || `Resend ${r.status}`);
    return j;
  }

  for (const rec of recipients) {
    const email = String(rec.email || '').trim();
    if (!email) continue;
    try {
      const tpl = tplInmuebleRebajado({
        nombre: rec.nombre,
        titulo,
        ref,
        precio_anterior,
        precio_nuevo,
        url,
        ahorro,
      });
      await sendOne(email, tpl);
      await insertRebajaAviso({
        inmueble_id: inmuebleId,
        visita_id: rec.visita_id || null,
        comprador_id: rec.comprador_id || null,
        nombre: rec.nombre || null,
        email,
        telefono: rec.telefono || null,
        canal: 'email',
        precio_anterior,
        precio_nuevo,
      });
      sent++;
    } catch (e) {
      errors.push({ email, error: e.message });
    }
  }

  return res.status(200).json({ ok: true, sent, errors });
}

async function handleAdminSyncGmailLeads(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { syncGmailInboundLeads } = await import('../lib/server/gmail-inbound-leads.js');
    const result = await syncGmailInboundLeads({
      maxMessages: body?.maxMessages ?? 30,
      q: body?.q,
    });
    if (result.ok === false) return res.status(result.gmailStatus === 403 ? 503 : 500).json(result);
    return res.status(200).json(result);
  } catch (err) {
    console.error('admin-sync-gmail-leads', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminSyncResendInbound(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { syncResendInboundLeads } = await import('../lib/server/resend-inbound-leads.js');
    const result = await syncResendInboundLeads({ maxMessages: body?.maxMessages ?? 50 });
    if (result.ok === false) return res.status(503).json(result);
    return res.status(200).json(result);
  } catch (err) {
    console.error('admin-sync-resend-inbound', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

/** Resend + Gmail (prioridad Resend). */
async function handleAdminSyncInboundLeads(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const { syncResendInboundLeads } = await import('../lib/server/resend-inbound-leads.js');
    const { syncGmailInboundLeads } = await import('../lib/server/gmail-inbound-leads.js');
    const resend = await syncResendInboundLeads({ maxMessages: body?.maxMessages ?? 50 });
    let gmail = { ok: false, skipped: true, creados: 0, revisados: 0 };
    if (body?.gmail !== false) {
      gmail = await syncGmailInboundLeads({ maxMessages: body?.gmailMax ?? 25 });
    }
    const creados = (resend.creados || 0) + (gmail.creados || 0);
    return res.status(200).json({
      ok: true,
      creados,
      resend,
      gmail,
    });
  } catch (err) {
    console.error('admin-sync-inbound-leads', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function readRawBody(req) {
  if (typeof req.body === 'string') return Buffer.from(req.body);
  if (Buffer.isBuffer(req.body)) return req.body;
  if (req.body && typeof req.body === 'object') return Buffer.from(JSON.stringify(req.body));
  const chunks = [];
  for await (const chunk of req) chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  return Buffer.concat(chunks);
}

/** Webhook Resend `email.received` → lead (configurar en dashboard Resend). */
async function handleResendInboundWebhook(req, res) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return res.status(503).json({ ok: false, error: 'RESEND_API_KEY missing' });
  let event;
  try {
    const raw = await readRawBody(req);
    const payload = raw.toString('utf8');
    const secret = process.env.RESEND_WEBHOOK_SECRET;
    if (secret && req.headers['svix-signature']) {
      try {
        const { Webhook } = await import('svix');
        const wh = new Webhook(secret);
        event = wh.verify(payload, {
          'svix-id': req.headers['svix-id'],
          'svix-timestamp': req.headers['svix-timestamp'],
          'svix-signature': req.headers['svix-signature'],
        });
      } catch (e) {
        console.error('resend-webhook verify', e.message);
        return res.status(400).json({ ok: false, error: 'Invalid webhook signature' });
      }
    } else {
      event = JSON.parse(payload);
    }
  } catch (e) {
    return res.status(400).json({ ok: false, error: e.message });
  }
  if (event?.type !== 'email.received') {
    return res.status(200).json({ ok: true, ignored: event?.type });
  }
  const emailId = event.data?.email_id;
  if (!emailId) return res.status(200).json({ ok: true, ignored: 'no email_id' });
  try {
    const { processResendWebhookReceived } = await import('../lib/server/resend-inbound-leads.js');
    const result = await processResendWebhookReceived(emailId);
    return res.status(200).json(result);
  } catch (err) {
    console.error('resend-inbound-webhook', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminLeads(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });

  try {
    let gmail = null;
    if (body?.syncGmail === true) {
      try {
        const { syncGmailInboundLeads } = await import('../lib/server/gmail-inbound-leads.js');
        gmail = await syncGmailInboundLeads({ maxMessages: 20 });
      } catch (e) {
        gmail = { ok: false, error: e.message };
      }
    }
    let purge = null;
    if (body?.purge) {
      purge = await purgeNonFormularioLeadsServer();
    }
    const limit = Math.min(Number(body?.limit) || 500, 1000);
    let leads = await listLeadsServer({ limit, formularioOnly: true });
    try {
      leads = await syncManualAlquilerLeadsExpedientes(leads);
    } catch (syncErr) {
      console.error('syncManualAlquilerLeadsExpedientes', syncErr);
    }
    const propietarios = await listPropietariosAlquilerServer();
    const data = mergePropietariosIntoLeads(leads, propietarios);
    return res.status(200).json({ ok: true, data, purge, gmail });
  } catch (err) {
    console.error('admin-leads', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function deliverLeadAdminEmail(apiKey, fields) {
  if (!apiKey) return { ok: false, skipped: true, reason: 'no_api_key' };
  const tpl = tplLeadAdmin(fields);
  const recipients = getNotifyRecipients();
  const resendIds = [];
  const errors = [];
  for (const to of recipients) {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM_NOREPLY, to: [to], subject: tpl.subject, html: tpl.html }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error('deliverLeadAdminEmail', to, r.status, data);
      errors.push({ to, error: data?.message || data?.error || `HTTP ${r.status}` });
    } else if (data?.id) {
      resendIds.push({ to, id: data.id });
    }
  }
  if (!resendIds.length) {
    return { ok: false, error: errors[0]?.error || 'No se pudo enviar a ningún destinatario', errors };
  }
  return {
    ok: errors.length === 0,
    partial: errors.length > 0,
    resendIds,
    recipients,
    errors: errors.length ? errors : undefined,
  };
}

async function handleInsertLead(req, res, body) {
  const nombre = String(body.nombre || '').trim();
  const telefono = String(body.telefono || '').trim();
  if (!nombre || !telefono) {
    return res.status(400).json({ error: 'nombre y telefono son obligatorios' });
  }
  try {
    const tipoN = normalizeLeadTipo(body.tipo);
    const origen = body.origen || 'web_api';
    const inserted = await insertLeadServer({
      nombre,
      telefono,
      email: body.email,
      mensaje: body.mensaje,
      tipo: tipoN,
      origen,
      inmueble_id: body.inmueble_id,
      perfil_id: body.perfil_id,
      utm_source: body.utm_source,
      utm_medium: body.utm_medium,
      utm_campaign: body.utm_campaign,
    });
    if (!inserted?.id) return res.status(503).json({ error: 'No se pudo guardar el lead' });

    const apiKey = process.env.RESEND_API_KEY;
    let emailSent = false;
    let emailError = null;
    if (body.sendAdminEmail !== false) {
      const mail = await deliverLeadAdminEmail(apiKey, {
        nombre,
        telefono,
        email: body.email,
        mensaje: body.mensaje,
        tipo: tipoN,
        inmueble: body.inmueble,
        origen,
      });
      emailSent = !!(mail.ok || mail.partial);
      if (!emailSent && !mail.skipped) emailError = mail.error || 'Error Resend';
      if (mail.skipped) emailError = 'RESEND_API_KEY no configurada en Vercel';
    }

    return res.status(200).json({
      ok: true,
      id: inserted.id,
      emailSent,
      emailSkipped: !apiKey,
      emailError,
    });
  } catch (err) {
    console.error('api/leads', err);
    return res.status(500).json({ error: err.message });
  }
}

async function handleAdminPropietarioAlquilerUpdate(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  const id = body?.id || body?.propietarioId;
  if (!id) return res.status(400).json({ ok: false, error: 'id requerido' });
  try {
    const patchKeys = [
      'estado_gestion', 'activo', 'notas_propietario', 'procedencia', 'ultimo_contacto_at',
      'inmueble_direccion', 'servicio', 'nombre', 'dni', 'telefono', 'email', 'direccion_propietario',
      'iban_cobro', 'inmueble_ref', 'inmueble_ref_catastral', 'inmueble_notas', 'renta_mensual',
      'inquilino_nombre', 'inquilino_telefono', 'inquilino_email', 'contrato_inicio', 'contrato_fin',
    ];
    const patch = {};
    for (const k of patchKeys) {
      if (body[k] !== undefined) patch[k] = body[k];
    }
    const result = await patchPropietarioAlquilerAdmin(id, patch);
    if (!result.ok) {
      const status = result.error?.includes('no encontrado') ? 404 : 400;
      return res.status(status).json({ ok: false, error: result.error || 'No se pudo actualizar' });
    }
    return res.status(200).json({ ok: true, row: result.row });
  } catch (err) {
    console.error('admin-propietario-alquiler-update', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminPropietarioAlquilerDelete(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  const id = body?.id || body?.propietarioId;
  if (!id) return res.status(400).json({ ok: false, error: 'id requerido' });
  try {
    const result = await deletePropietarioAlquilerAdmin(id);
    if (!result.ok) {
      const status = result.error?.includes('no encontrado') ? 404 : 400;
      return res.status(status).json({ ok: false, error: result.error || 'No se pudo eliminar' });
    }
    return res.status(200).json({ ok: true, deleted: result.deleted });
  } catch (err) {
    console.error('admin-propietario-alquiler-delete', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminAlqPromoteLead(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  const leadId = body?.leadId || body?.id;
  if (!leadId) return res.status(400).json({ ok: false, error: 'leadId requerido' });
  try {
    const result = await promoteManualAlquilerLeadToExpediente(leadId);
    if (!result.ok) {
      const status = result.error?.includes('no encontrado') ? 404 : 400;
      return res.status(status).json({ ok: false, error: result.error || 'No se pudo registrar' });
    }
    return res.status(200).json({
      ok: true,
      propietario_alquiler_id: result.propietario_alquiler_id,
      row: result.lead,
    });
  } catch (err) {
    console.error('admin-alq-promote-lead', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminLeadCreate(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  try {
    const result = await createLeadAdminServer({
      nombre: body?.nombre,
      telefono: body?.telefono,
      email: body?.email,
      mensaje: body?.mensaje,
      tipo: body?.tipo,
      procedencia: body?.procedencia,
      inmueble_direccion: body?.inmueble_direccion,
      crear_expediente: body?.crear_expediente === true,
    });
    if (!result.ok) return res.status(400).json({ ok: false, error: result.error || 'No se pudo crear' });
    const row = await getLeadByIdServer(result.id);
    return res.status(200).json({ ok: true, id: result.id, row });
  } catch (err) {
    console.error('admin-lead-create', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminLeadUpdate(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  const leadId = body?.leadId || body?.id;
  if (!leadId) return res.status(400).json({ ok: false, error: 'leadId requerido' });
  try {
    const result = await updateLeadServer(leadId, {
      estado: body.estado,
      tipo: body.tipo,
      notas: body.notas,
      ultimo_contacto_at: body.ultimo_contacto_at,
      proxima_alarma_at: body.proxima_alarma_at,
      procedencia: body.procedencia,
    });
    if (!result.ok) {
      const status = result.error?.includes('no encontrado') ? 404 : 400;
      return res.status(status).json({ ok: false, error: result.error || 'No se pudo actualizar' });
    }
    return res.status(200).json({ ok: true, row: result.row, onboarding: result.onboarding || null });
  } catch (err) {
    console.error('admin-lead-update', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleAdminLeadDelete(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  const leadId = body?.leadId || body?.id;
  if (!leadId) return res.status(400).json({ ok: false, error: 'leadId requerido' });
  try {
    const result = await deleteLeadServer(leadId);
    if (!result.ok) {
      const status = result.error?.includes('no encontrado') ? 404 : 400;
      return res.status(status).json({ ok: false, error: result.error || 'No se pudo eliminar' });
    }
    return res.status(200).json({ ok: true, deleted: result.deleted });
  } catch (err) {
    console.error('admin-lead-delete', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function handleResendLeadAdmin(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  const leadId = body?.leadId || body?.id;
  if (!leadId) return res.status(400).json({ ok: false, error: 'leadId requerido' });
  const lead = await getLeadByIdServer(leadId);
  if (!lead) return res.status(404).json({ ok: false, error: 'Lead no encontrado' });
  const apiKey = process.env.RESEND_API_KEY;
  const mail = await deliverLeadAdminEmail(apiKey, {
    nombre: lead.nombre,
    telefono: lead.telefono,
    email: lead.email,
    mensaje: lead.mensaje,
    tipo: lead.tipo,
    origen: lead.origen,
  });
  if (!mail.ok) {
    return res.status(mail.skipped ? 503 : 502).json({
      ok: false,
      error: mail.error || mail.reason || 'No se pudo enviar el email',
    });
  }
  return res.status(200).json({
    ok: true,
    emailSent: true,
    resendIds: mail.resendIds,
    recipients: mail.recipients,
  });
}

async function handleSendLeadFollowup(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  const leadId = body?.leadId || body?.id;
  if (!leadId) return res.status(400).json({ ok: false, error: 'leadId requerido' });
  const lead = await getLeadByIdServer(leadId);
  if (!lead) return res.status(404).json({ ok: false, error: 'Lead no encontrado' });
  const to = String(lead.email || '').trim();
  if (!to || !to.includes('@') || to.toLowerCase().includes('@leads.nuevahabitat.local')) {
    return res.status(400).json({ ok: false, error: 'El lead no tiene un email válido' });
  }
  const subject = String(body?.subject || '').trim();
  const bodyPlain = String(body?.bodyPlain || '').trim();
  if (!subject || !bodyPlain) {
    return res.status(400).json({ ok: false, error: 'Asunto y cuerpo son obligatorios' });
  }
  if (bodyPlain.length > 12000) {
    return res.status(400).json({ ok: false, error: 'El mensaje es demasiado largo' });
  }
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ ok: false, error: 'RESEND_API_KEY no configurada' });
  }
  const tpl = tplLeadFollowup({ subject, bodyPlain });
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: FROM_NOREPLY,
      to: [to],
      subject: tpl.subject,
      html: tpl.html,
      reply_to: tpl.reply_to,
    }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    console.error('send-lead-followup', r.status, data);
    return res.status(502).json({ ok: false, error: data?.message || data?.error || 'No se pudo enviar' });
  }
  return res.status(200).json({ ok: true, emailSent: true, resendId: data?.id, to });
}

async function handleResendAllFormLeadsAdmin(req, res, body) {
  const admin = await verifyPanelAdmin(req);
  if (!admin) return res.status(403).json({ ok: false, error: 'No autorizado' });
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ ok: false, error: 'RESEND_API_KEY no configurada' });
  }
  try {
    const all = await listLeadsServer({ limit: 1000, formularioOnly: true });
    const leads = (all || []).filter(isFormularioWebLead);
    let sent = 0;
    let failed = 0;
    const details = [];
    for (const lead of leads) {
      const mail = await deliverLeadAdminEmail(apiKey, {
        nombre: lead.nombre,
        telefono: lead.telefono,
        email: lead.email,
        mensaje: lead.mensaje,
        tipo: lead.tipo,
        origen: lead.origen,
      });
      if (mail.ok || mail.partial) {
        sent += 1;
        details.push({ id: lead.id, nombre: lead.nombre, ok: true, recipients: mail.recipients });
      } else {
        failed += 1;
        details.push({ id: lead.id, nombre: lead.nombre, ok: false, error: mail.error });
      }
    }
    return res.status(200).json({
      ok: true,
      total: leads.length,
      sent,
      failed,
      recipients: getNotifyRecipients(),
      details,
    });
  } catch (err) {
    console.error('resend-all-form-leads', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}

/** Borrado de cuenta (cliente o admin) — antes /api/account */
async function handleAccount(req, res, body) {
  const authHeader = req.headers.authorization || '';
  const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const user = await getUserFromJwt(jwt);
  if (!user?.id) return res.status(401).json({ ok: false, error: 'No autenticado' });
  const email = String(user.email || '').trim().toLowerCase();
  const isAdmin = email === PANEL_ADMIN_EMAIL;
  const sub = body?.action || 'delete-self';

  if (sub === 'delete-self') {
    const confirm = String(body.confirm || '').trim().toUpperCase();
    if (confirm !== 'ELIMINAR') {
      return res.status(400).json({ ok: false, error: 'Escribe ELIMINAR para confirmar' });
    }
    const result = await purgeClientAccount({ userId: user.id, email, deleteAuth: true });
    if (!result.ok) return res.status(500).json({ ok: false, error: result.error });
    return res.status(200).json({ ok: true, deleted: true });
  }

  if (sub === 'admin-delete-propietario') {
    if (!isAdmin) return res.status(403).json({ ok: false, error: 'No autorizado' });
    const propId = body.propietarioId || body.id;
    let targetUserId = body.userId || body.perfil_id;
    let targetEmail = body.email ? String(body.email).trim() : '';
    if (propId) {
      const row = await getPropietarioAlquilerById(propId);
      if (!row) return res.status(404).json({ ok: false, error: 'Propietario no encontrado' });
      targetEmail = targetEmail || row.email;
      targetUserId = targetUserId || row.perfil_id;
      const delRow = await deletePropietarioAlquilerAdmin(propId);
      if (!delRow.ok) {
        return res.status(500).json({ ok: false, error: delRow.error || 'No se pudo eliminar expediente' });
      }
    }
    if (!targetEmail) {
      return res.status(400).json({ ok: false, error: 'propietarioId o email requerido' });
    }
    const purge = await purgeClientAccount({
      userId: targetUserId,
      email: targetEmail,
      deleteAuth: body.deleteAuth !== false,
    });
    if (!purge.ok) return res.status(500).json({ ok: false, error: purge.error });
    return res.status(200).json({ ok: true, deleted: true });
  }

  return res.status(400).json({ ok: false, error: 'Acción no válida' });
}

/* ══════════════════════════════════════════════════════════════════════
   HANDLER PRINCIPAL
══════════════════════════════════════════════════════════════════════ */
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const action = req.query?.__action || req.query?.action;
  if (action === 'google-calendar-oauth' && req.method === 'GET') {
    return handleGoogleCalendarOAuth(req, res);
  }
  if (action === 'seo-canonical' && req.method === 'GET') {
    return handleSeoCanonical(req, res);
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const body = req.body || {};
  // Relay de Kelify (Vercel no está bloqueado por el WAF; el captador sí).
  if (action === 'kelify-relay') return handleKelifyRelay(req, res, body);
  if (action === 'fotocasa-relay') return handleFotocasaRelay(req, res, body);
  if (action === 'yaencontre-relay') return handleYaencontreRelay(req, res, body);
  if (action === 'insert-lead') return handleInsertLead(req, res, body);
  if (action === 'resend-inbound-webhook') return handleResendInboundWebhook(req, res);
  if (action === 'admin-sync-inbound-leads') return handleAdminSyncInboundLeads(req, res, body);
  if (action === 'admin-sync-resend-inbound') return handleAdminSyncResendInbound(req, res, body);
  if (action === 'admin-sync-gmail-leads') return handleAdminSyncGmailLeads(req, res, body);
  if (action === 'admin-leads') return handleAdminLeads(req, res, body);
  if (action === 'admin-lead-create') return handleAdminLeadCreate(req, res, body);
  if (action === 'admin-alq-promote-lead') return handleAdminAlqPromoteLead(req, res, body);
  if (action === 'admin-lead-update') return handleAdminLeadUpdate(req, res, body);
  if (action === 'admin-lead-delete') return handleAdminLeadDelete(req, res, body);
  if (action === 'admin-propietario-alquiler-update') return handleAdminPropietarioAlquilerUpdate(req, res, body);
  if (action === 'admin-propietario-alquiler-delete') return handleAdminPropietarioAlquilerDelete(req, res, body);
  if (action === 'admin-visitas') return handleAdminVisitas(req, res, body);
  if (action === 'admin-calendar-ical-get') return handleAdminCalendarIcalGet(req, res);
  if (action === 'admin-calendar-ical-save') return handleAdminCalendarIcalSave(req, res, body);
  if (action === 'admin-google-calendar-save') return handleAdminGoogleCalendarSave(req, res, body);
  if (action === 'admin-google-calendar-clear') return handleAdminGoogleCalendarClear(req, res);
  if (action === 'admin-delete-vendedor') return handleAdminDeleteVendedor(req, res, body);
  if (action === 'admin-import-idealista-compradores') return handleAdminImportIdealistaCompradores(req, res, body);
  if (action === 'admin-backfill-idealista-interes') return handleAdminBackfillIdealistaInteres(req, res, body);
  if (action === 'captador-events-ingest') return handleCaptadorEventsIngest(req, res);
  if (action === 'captador-events-pending') return handleCaptadorEventsPending(req, res);
  if (action === 'captador-events-status') return handleCaptadorEventsStatus(req, res);
  if (action === 'admin-bots-wa-timeline') return handleAdminBotsWaTimeline(req, res, body);
  if (action === 'admin-captador-events-list') return handleAdminCaptadorEventsList(req, res, body);
  if (action === 'admin-captador-health') return handleAdminCaptadorHealth(req, res, body);
  if (action === 'admin-captador-entity-last') return handleAdminCaptadorEntityLast(req, res, body);
  if (action === 'admin-alfredo-alarm-digest') return handleAdminAlfredoAlarmDigest(req, res, body);
  if (action === 'admin-rebaja-wa-auto') return handleAdminRebajaWaAutoPlan(req, res, body);
  if (action === 'admin-rebaja-wa-audiencia') return handleAdminRebajaWaAudiencia(req, res, body);
  if (action === 'admin-nuevo-inmueble-wa-auto') return handleAdminNuevoInmuebleWaAuto(req, res, body);
  if (action === 'admin-sync-particular-captado') return handleAdminSyncParticularCaptado(req, res, body);
  if (action === 'admin-bot-panel-order') return handleAdminBotPanelOrder(req, res, body);
  if (action === 'admin-comprador-seguimiento-bot') return handleAdminCompradorSeguimientoBot(req, res, body);
  if (action === 'cron-alfredo-alarm-digest') return handleCronAlfredoAlarmDigest(req, res);
  if (action === 'cron-nh-autopilot') return handleCronNhAutopilot(req, res);
  if (action === 'cron-rebaja-wa-auto') return handleCronRebajaWaAuto(req, res);
  if (action === 'cron-panel-telegram-relay') return handleCronPanelTelegramRelay(req, res);
  if (action === 'admin-compradores-fichas-rotas') return handleAdminCompradoresFichasRotas(req, res, body);
  if (action === 'admin-compradores-fichas-repair') return handleAdminCompradoresFichasRepair(req, res, body);
  if (action === 'admin-bots-excepciones') return handleAdminBotsExcepciones(req, res, body);
  if (action === 'admin-bot-metrics') return handleAdminBotMetrics(req, res, body);
  if (action === 'admin-bot-estadisticas') return handleAdminBotEstadisticas(req, res, body);
  if (action === 'admin-sync-captador-pipeline') return handleAdminSyncCaptadorPipeline(req, res, body);
  if (action === 'admin-alfredo-parse-comprador') return handleAdminAlfredoParseComprador(req, res, body);
  if (action === 'admin-enrich-alfredo-fichas') return handleAdminEnrichAlfredoFichas(req, res, body);
  if (action === 'admin-inmueble-idealista-sync') return handleAdminInmuebleIdealistaSync(req, res, body);
  if (action === 'admin-delete-inmueble') return handleAdminDeleteInmueble(req, res, body);
  if (action === 'admin-sync-presupuesto-compradores') return handleAdminSyncPresupuestoCompradores(req, res, body);
  if (action === 'admin-comprador-precio-piso') return handleAdminCompradorPrecioPiso(req, res, body);
  if (action === 'admin-idealista-precios-bulk') return handleAdminIdealistaPreciosBulk(req, res, body);
  if (action === 'admin-finalize-idealista-fichas') return handleAdminFinalizeIdealistaFichas(req, res, body);
  if (action === 'admin-link-idealista-auto') return handleAdminLinkIdealistaAuto(req, res, body);
  if (action === 'cron-captador-pipeline') return handleCronCaptadorPipeline(req, res);
  if (action === 'cron-presupuesto-compradores') return handleCronPresupuestoCompradores(req, res);
  if (action === 'admin-auto-presupuesto-compradores') return handleAdminAutoPresupuestoCompradores(req, res, body);
  if (action === 'admin-infer-comprador-criterios') return handleAdminInferCompradorCriterios(req, res, body);
  if (action === 'admin-agent-chat') return handleAdminAgentChat(req, res, body);
  if (action === 'admin-agent-health') return handleAdminAgentHealth(req, res);
  if (action === 'inmueble-rebaja-visitantes') return handleInmuebleRebajaVisitantes(req, res, body);
  if (action === 'inmueble-rebaja-email') return handleInmuebleRebajaEmail(req, res, body);
  if (action === 'resend-lead-admin') return handleResendLeadAdmin(req, res, body);
  if (action === 'send-lead-followup') return handleSendLeadFollowup(req, res, body);
  if (action === 'resend-all-form-leads') return handleResendAllFormLeadsAdmin(req, res, body);
  if (action === 'account') return handleAccount(req, res, body);

  const apiKey = process.env.RESEND_API_KEY;
  let { nombre, telefono, email, mensaje, tipo, inmueble, template, extra, calendar, leadId, origen, skipAdminNotification } = body;

  async function send(to, tpl) {
    const list = Array.isArray(to) ? to : [to];
    const outs = [];
    for (const addr of list) {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: FROM_NOREPLY, to: [addr], ...tpl }),
      });
      outs.push(await r.json());
    }
    return outs.length === 1 ? outs[0] : outs;
  }

  try {
    const jobs = [];

    if (apiKey) {
      const ics = template === 'disponibilidad'
        ? buildIcsAttachment({ nombre, mensaje, telefono, email, extra: extra || {}, calendar })
        : null;

      /* 1. Notificación interna a admin + contacto corporativo */
      if (template === 'disponibilidad') {
        const adminTpl = tplDisponibilidadCalendario({ nombre, telefono, email, mensaje, extra: extra || {} });
        if (ics) adminTpl.attachments = [ics];
        jobs.push(send(getNotifyRecipients(), adminTpl));
      } else if (template === 'honorarios_pago') {
        jobs.push(send(getNotifyRecipients(), tplHonorariosPagadoAdmin({ nombre, email, extra: extra || {} })));
      } else if (template === 'honorarios_transferencia_pendiente') {
        jobs.push(send(getNotifyRecipients(), tplTransferenciaPendienteAdmin({ nombre, email, extra: extra || {} })));
      } else if (template === 'visita_confirmada' || template === 'visita_cancelada') {
        jobs.push(send(getNotifyRecipients(), tplVisitaEstadoAdmin({ nombre, email, telefono, inmueble, mensaje, extra: extra || {} })));
      } else if (template === 'documento_subido_cliente') {
        jobs.push(send(getNotifyRecipients(), tplDocumentoSubidoClienteAdmin({ nombre, email, extra: extra || {} })));
      } else if (template !== 'bienvenida' && template !== 'newsletter') {
        if (!leadId && nombre && telefono) {
          try {
            const ins = await insertLeadServer({
              nombre,
              telefono,
              email,
              mensaje,
              tipo: normalizeLeadTipo(tipo || template),
              origen: origen || extra?.landing || 'web_notify',
            });
            if (ins?.id) leadId = ins.id;
          } catch (persistErr) {
            console.error('notify lead persist', persistErr);
          }
        }
        if (!skipAdminNotification) {
          jobs.push(send(getNotifyRecipients(), tplLeadAdmin({ nombre, telefono, email, mensaje, tipo, inmueble, origen })));
        }
      }

      /* 2. Email al cliente según plantilla */
      if (email) {
        const tmpl = template || tipo;
        if      (tmpl === 'bienvenida')  jobs.push(send(email, tplBienvenida({ nombre, email, tipo: extra?.tipo || tipo })));
        else if (tmpl === 'visita')      jobs.push(send(email, tplConfirmacionVisita({ nombre, mensaje, inmueble })));
        else if (tmpl === 'disponibilidad') {
          const clientTpl = tplConfirmacionDisponibilidad({ nombre, mensaje, extra: extra || {} });
          if (ics) clientTpl.attachments = [ics];
          jobs.push(send(email, clientTpl));
        }
        else if (tmpl === 'contacto')    jobs.push(send(email, tplConfirmacionContacto({ nombre, inmueble })));
        else if (tmpl === 'valoracion' || tmpl === 'vender' || tmpl === 'venta') jobs.push(send(email, tplValoracion({ nombre })));
        else if (tmpl === 'compra' || tmpl === 'comprar') jobs.push(send(email, tplCompra({ nombre })));
        else if (tmpl === 'hipoteca')    jobs.push(send(email, tplHipoteca({ nombre, ...(extra||{}) })));
        else if (tmpl === 'newsletter')  jobs.push(send(email, tplNewsletter({ email })));
        else if (tmpl === 'documentos')  jobs.push(send(email, tplDocumentosListos({ nombre, documentos: extra?.documentos })));
        else if (tmpl === 'honorarios_pago') jobs.push(send(email, tplHonorariosPagadoCliente({ nombre, extra: extra || {} })));
        else if (tmpl === 'honorarios_transferencia_pendiente') jobs.push(send(email, tplTransferenciaPendienteCliente({ nombre, extra: extra || {} })));
        else if (tmpl === 'visita_confirmada') jobs.push(send(email, tplVisitaConfirmada({ nombre, inmueble, mensaje })));
        else if (tmpl === 'visita_cancelada') jobs.push(send(email, tplVisitaCancelada({ nombre, inmueble, mensaje })));
      }
    }

    const results = apiKey ? await Promise.allSettled(jobs) : [];

    let calendarResult = null;
    const hasGoogleCal = process.env.GOOGLE_REFRESH_TOKEN || process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    if (hasGoogleCal && template === 'disponibilidad' && calendar?.start) {
      try {
        calendarResult = await createAvailabilityEvents({
          nombre, email, telefono, mensaje, extra: extra || {}, calendar,
        });
        if (calendarResult?.ok && calendar?.start) {
          const esVendedor = extra?.rol === 'vendedor';
          const tipoSol = esVendedor ? 'disponibilidad_vendedor' : 'disponibilidad_comprador';
          const firstEv = calendarResult.events?.[0];
          await insertVisitaFromDisponibilidad({
            fecha_hora: new Date(calendar.start).toISOString(),
            notas: mensaje || `[NH] Disponibilidad — ${nombre || 'Cliente'}`,
            tipo_solicitud: tipoSol,
            google_event_id: firstEv?.id,
            html_link: firstEv?.htmlLink,
          }).catch((e) => console.warn('insertVisitaFromDisponibilidad', e.message));
        }
      } catch (calErr) {
        console.error('google calendar:', calErr);
        calendarResult = { ok: false, error: calErr.message };
      }
    } else if (template === 'disponibilidad' && calendar?.start) {
      const esVendedor = extra?.rol === 'vendedor';
      const tipoSol = esVendedor ? 'disponibilidad_vendedor' : 'disponibilidad_comprador';
      await insertVisitaFromDisponibilidad({
        fecha_hora: new Date(calendar.start).toISOString(),
        notas: mensaje || `[NH] Disponibilidad — ${nombre || 'Cliente'}`,
        tipo_solicitud: tipoSol,
      }).catch((e) => console.warn('insertVisitaFromDisponibilidad', e.message));
    }

    return res.status(200).json({
      ok: true,
      sent: results.length,
      emailSkipped: !apiKey,
      calendar: calendarResult,
    });
  } catch (err) {
    console.error('notify error:', err);
    return res.status(500).json({ error: err.message });
  }
}
