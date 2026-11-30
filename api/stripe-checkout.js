/**
 * POST /api/stripe-checkout — Stripe Checkout (tarjeta comprador/vendedor)
 * GET/POST /api/stripe-checkout?transfer=1 — Transferencia honorarios compra/venta
 * POST /api/stripe-verify-session — rewrite → __action=verify-session
 * Alquiler propietario (misma función, límite 12 Hobby):
 *   POST ?__action=alquiler-subscribe | alquiler-verify-session | alquiler-portal
 *   GET/POST ?transfer=1&alquiler=1 — cuota mensual por transferencia
 */
import Stripe from 'stripe';
import { getBankConfig, paymentReference } from '../lib/server/bank-config.js';
import {
  SB_SERVICE,
  getUserFromJwt,
  fetchClienteRowAsUser,
  fetchClienteRow,
  markTransferenciaPendiente,
  markHonorariosPaid,
  fetchPropietarioAlquilerAsUser,
  fetchPropietarioAlquilerRow,
  markAlquilerSubscription,
  markCuotaAlquilerTransferenciaPendiente,
  markIntegralAlquilerPaid,
  markIntegralTransferenciaPendiente,
} from '../lib/server/supabase-server.js';
import { notifyTransferenciaPendiente, notifyHonorariosPaid } from '../lib/server/payment-notify.js';
import { mitadImporteEur } from '../lib/server/venta-planes.js';
import { handlePanelPropietarioApi } from '../lib/server/panel-propietario-api.js';
import {
  ALQUILER_INTEGRAL_EUR,
  COMPRADOR_HONORARIOS_TOTAL_IVA_EUR,
  VENTA_HONORARIOS_TOTAL_IVA_EUR,
} from '../lib/server/pricing.js';
import {
  mitadImporteCents,
  vendedorPuedePagarFase2,
} from '../lib/server/venta-planes.js';

const DEFAULT_HONORARIOS = {
  comprador: COMPRADOR_HONORARIOS_TOTAL_IVA_EUR,
  vendedor: VENTA_HONORARIOS_TOTAL_IVA_EUR,
};
const DEFAULT_CUOTA_ALQUILER_EUR = 60;
const DEFAULT_INTEGRAL_ALQUILER_EUR = ALQUILER_INTEGRAL_EUR;

function isAlquilerRequest(req) {
  return req.query?.alquiler === '1' || req.body?.alquiler === true;
}

function isIntegralAlquilerRequest(req) {
  return req.query?.integral === '1' || req.body?.integral === true;
}

function siteOrigin(req) {
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'www.nuevahabitat.com';
  return `${proto}://${host}`;
}

function eurosToCents(amount) {
  return Math.round(Number(amount) * 100);
}

function isTransferRequest(req) {
  return req.query?.transfer === '1' || req.body?.transfer === true;
}

async function handleTransfer(req, res) {
  if (!SB_SERVICE) {
    return res.status(503).json({ ok: false, error: 'Servicio no configurado', code: 'NO_SERVICE_KEY' });
  }

  const auth = req.headers.authorization || '';
  const jwt = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const user = await getUserFromJwt(jwt);
  if (!user?.email || !jwt) return res.status(401).json({ ok: false, error: 'Not authenticated' });

  const tipoParam = req.method === 'GET'
    ? (req.query?.tipo || 'comprador')
    : (req.body?.tipo || 'comprador');
  const tipo = tipoParam === 'vendedor' ? 'vendedor' : 'comprador';

  try {
    const row = await fetchClienteRowAsUser(tipo, user.email, jwt);
    if (!row) return res.status(404).json({ ok: false, error: 'Expediente no encontrado' });

    const bank = getBankConfig();
    const totalEur = Number(row.honorarios) || DEFAULT_HONORARIOS[tipo];
    const reference = paymentReference(tipo, row.id);
    const concept = `${bank.conceptPrefix} ${reference}`;

    if (req.method === 'GET') {
      return res.status(200).json({
        ok: true,
        bank: {
          holders: bank.holders,
          iban: bank.ibanFormatted,
          ibanRaw: bank.iban,
          bic: bank.bic || null,
          entity: bank.entity,
        },
        payment: { totalEur, reference, concept, tipo, recordId: row.id },
        status: {
          paid: !!row.honorarios_pagado,
          transferPending: !!row.honorarios_transferencia_pendiente,
          transferAt: row.honorarios_transferencia_at || null,
          metodoPago: row.honorarios_metodo_pago || null,
        },
      });
    }

    if (row.honorarios_pagado) {
      return res.status(400).json({ ok: false, error: 'Los honorarios ya están pagados', code: 'ALREADY_PAID' });
    }
    if (row.honorarios_transferencia_pendiente) {
      return res.status(200).json({ ok: true, alreadyPending: true, reference, concept });
    }

    await markTransferenciaPendiente({ tipo, recordId: row.id });
    await notifyTransferenciaPendiente({
      email: user.email,
      nombre: row.nombre || user.email.split('@')[0],
      tipo,
      amount: totalEur,
      reference,
      concept,
    });

    return res.status(200).json({ ok: true, pending: true, reference, concept });
  } catch (err) {
    console.error('stripe-checkout transfer:', err);
    return res.status(500).json({ ok: false, error: err.message || 'Error' });
  }
}

async function handleAlquilerVerifySession(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey || !SB_SERVICE) {
    return res.status(503).json({ ok: false, error: 'Servicio no configurado' });
  }

  const auth = req.headers.authorization || '';
  const jwt = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const user = await getUserFromJwt(jwt);
  if (!user?.email) return res.status(401).json({ ok: false, error: 'Not authenticated' });

  const sessionId = (req.body?.sessionId || '').trim();
  if (!sessionId) return res.status(400).json({ ok: false, error: 'sessionId required' });

  try {
    const stripe = new Stripe(secretKey, { apiVersion: '2024-11-20.acacia' });
    const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ['subscription'] });
    const meta = session.metadata || {};
    const metaEmail = (meta.nh_email || '').toLowerCase();
    if (metaEmail && metaEmail !== user.email.toLowerCase()) {
      return res.status(403).json({ ok: false, error: 'Sesión no pertenece a este usuario' });
    }

    const row = await fetchPropietarioAlquilerRow(user.email);
    if (!row?.id) return res.status(404).json({ ok: false, error: 'Expediente no encontrado' });
    if (row.suscripcion_activa && row.stripe_subscription_id) {
      return res.status(200).json({ ok: true, alreadyActive: true });
    }

    const subId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
    let sub = session.subscription;
    if (subId && typeof sub !== 'object') sub = await stripe.subscriptions.retrieve(subId);

    const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id;
    const periodEnd = sub?.current_period_end
      ? new Date(sub.current_period_end * 1000).toISOString()
      : null;

    await markAlquilerSubscription({
      recordId: row.id,
      customerId,
      subscriptionId: subId,
      status: sub?.status || 'active',
      periodEnd,
      active: sub?.status === 'active' || sub?.status === 'trialing',
    });

    return res.status(200).json({ ok: true, active: true, status: sub?.status });
  } catch (err) {
    console.error('stripe alquiler verify:', err);
    return res.status(500).json({ ok: false, error: err.message || 'Error al verificar' });
  }
}

async function handleAlquilerPortal(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey || !SB_SERVICE) {
    return res.status(503).json({ ok: false, error: 'Servicio no configurado' });
  }

  const auth = req.headers.authorization || '';
  const jwt = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const user = await getUserFromJwt(jwt);
  if (!user?.email) return res.status(401).json({ ok: false, error: 'Not authenticated' });

  try {
    const row = await fetchPropietarioAlquilerAsUser(user.email, jwt);
    if (!row?.stripe_customer_id) {
      return res.status(400).json({ ok: false, error: 'Aún no hay domiciliación activa' });
    }
    const stripe = new Stripe(secretKey, { apiVersion: '2024-11-20.acacia' });
    const origin = siteOrigin(req);
    const portal = await stripe.billingPortal.sessions.create({
      customer: row.stripe_customer_id,
      return_url: `${origin}/panel-propietario?sec=honorarios`,
    });
    return res.status(200).json({ ok: true, url: portal.url });
  } catch (err) {
    console.error('stripe alquiler portal:', err);
    return res.status(500).json({ ok: false, error: err.message || 'Error portal' });
  }
}

async function handleIntegralAlquilerCheckout(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey || !SB_SERVICE) {
    return res.status(503).json({ ok: false, error: 'Stripe no configurado', code: 'NO_STRIPE' });
  }

  const auth = req.headers.authorization || '';
  const jwt = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const user = await getUserFromJwt(jwt);
  if (!user?.email || !jwt) return res.status(401).json({ ok: false, error: 'Not authenticated' });

  try {
    const row = await fetchPropietarioAlquilerAsUser(user.email, jwt);
    if (!row) return res.status(404).json({ ok: false, error: 'Expediente no encontrado' });
    if (row.servicio !== 'integral') {
      return res.status(400).json({ ok: false, error: 'Este pago es solo para alquiler integral', code: 'NOT_INTEGRAL' });
    }
    if (row.integral_pagado) {
      return res.status(400).json({ ok: false, error: 'El servicio integral ya está pagado', code: 'ALREADY_PAID' });
    }

    const totalEur = Number(row.integral_tarifa) || DEFAULT_INTEGRAL_ALQUILER_EUR;
    const amountCents = eurosToCents(totalEur);
    const stripe = new Stripe(secretKey, { apiVersion: '2024-11-20.acacia' });
    const origin = siteOrigin(req);

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: user.email.trim(),
      line_items: [{
        quantity: 1,
        price_data: {
          currency: 'eur',
          unit_amount: amountCents,
          product_data: {
            name: 'Alquiler integral NuevaHabitat',
            description: `${totalEur.toLocaleString('es-ES')} € IVA incl. · de anuncio a llaves`,
          },
        },
      }],
      metadata: {
        nh_tipo: 'propietario_alquiler_integral',
        nh_mode: 'integral',
        nh_record_id: row.id,
        nh_user_id: user.id,
        nh_email: user.email,
      },
      success_url: `${origin}/panel-propietario?session_id={CHECKOUT_SESSION_ID}&sec=honorarios&pago=integral`,
      cancel_url: `${origin}/panel-propietario?pago=cancel&sec=honorarios`,
    });

    return res.status(200).json({ ok: true, url: session.url, sessionId: session.id });
  } catch (err) {
    console.error('stripe integral checkout:', err);
    return res.status(500).json({ ok: false, error: err.message || 'Error al crear pago' });
  }
}

async function handleIntegralAlquilerVerifySession(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey || !SB_SERVICE) {
    return res.status(503).json({ ok: false, error: 'Servicio no configurado' });
  }

  const auth = req.headers.authorization || '';
  const jwt = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const user = await getUserFromJwt(jwt);
  if (!user?.email) return res.status(401).json({ ok: false, error: 'Not authenticated' });

  const sessionId = (req.body?.sessionId || '').trim();
  if (!sessionId) return res.status(400).json({ ok: false, error: 'sessionId required' });

  try {
    const stripe = new Stripe(secretKey, { apiVersion: '2024-11-20.acacia' });
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.payment_status !== 'paid') {
      return res.status(400).json({ ok: false, error: 'Pago no completado', status: session.payment_status });
    }

    const meta = session.metadata || {};
    const metaEmail = (meta.nh_email || '').toLowerCase();
    if (metaEmail && metaEmail !== user.email.toLowerCase()) {
      return res.status(403).json({ ok: false, error: 'Sesión no pertenece a este usuario' });
    }

    const row = await fetchPropietarioAlquilerRow(user.email);
    if (!row?.id) return res.status(404).json({ ok: false, error: 'Expediente no encontrado' });
    if (row.integral_pagado) {
      return res.status(200).json({ ok: true, alreadyPaid: true });
    }

    await markIntegralAlquilerPaid({
      recordId: row.id,
      sessionId: session.id,
      paymentIntentId: typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id,
    });

    return res.status(200).json({ ok: true, paid: true });
  } catch (err) {
    console.error('stripe integral verify:', err);
    return res.status(500).json({ ok: false, error: err.message || 'Error al verificar' });
  }
}

async function handleIntegralAlquilerTransfer(req, res) {
  if (!SB_SERVICE) {
    return res.status(503).json({ ok: false, error: 'Servicio no configurado', code: 'NO_SERVICE_KEY' });
  }

  const auth = req.headers.authorization || '';
  const jwt = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const user = await getUserFromJwt(jwt);
  if (!user?.email || !jwt) return res.status(401).json({ ok: false, error: 'Not authenticated' });

  try {
    const row = await fetchPropietarioAlquilerAsUser(user.email, jwt);
    if (!row) return res.status(404).json({ ok: false, error: 'Expediente no encontrado' });
    if (row.servicio !== 'integral') {
      return res.status(400).json({ ok: false, error: 'Transferencia integral solo para servicio alquiler integral' });
    }

    const bank = getBankConfig();
    const totalEur = Number(row.integral_tarifa) || DEFAULT_INTEGRAL_ALQUILER_EUR;
    const reference = paymentReference('alquiler_integral', row.id);
    const concept = `${bank.conceptPrefix} ${reference} INTEGRAL`;

    if (req.method === 'GET') {
      return res.status(200).json({
        ok: true,
        bank: {
          holders: bank.holders,
          iban: bank.ibanFormatted,
          ibanRaw: bank.iban,
          bic: bank.bic || null,
          entity: bank.entity,
        },
        payment: { totalEur, reference, concept, recordId: row.id },
        status: {
          paid: !!row.integral_pagado,
          transferPending: !!row.integral_transferencia_pendiente,
          transferAt: row.integral_transferencia_at || null,
        },
      });
    }

    if (row.integral_pagado) {
      return res.status(400).json({ ok: false, error: 'El servicio ya está pagado', code: 'ALREADY_PAID' });
    }
    if (row.integral_transferencia_pendiente) {
      return res.status(200).json({ ok: true, alreadyPending: true, reference, concept });
    }

    await markIntegralTransferenciaPendiente({ recordId: row.id });
    return res.status(200).json({ ok: true, pending: true, reference, concept });
  } catch (err) {
    console.error('stripe integral transfer:', err);
    return res.status(500).json({ ok: false, error: err.message || 'Error' });
  }
}

async function handleAlquilerTransfer(req, res) {
  if (!SB_SERVICE) {
    return res.status(503).json({ ok: false, error: 'Servicio no configurado', code: 'NO_SERVICE_KEY' });
  }

  const auth = req.headers.authorization || '';
  const jwt = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const user = await getUserFromJwt(jwt);
  if (!user?.email || !jwt) return res.status(401).json({ ok: false, error: 'Not authenticated' });

  try {
    const row = await fetchPropietarioAlquilerAsUser(user.email, jwt);
    if (!row) return res.status(404).json({ ok: false, error: 'Expediente no encontrado' });

    const bank = getBankConfig();
    const totalEur = Number(row.cuota_mensual) || DEFAULT_CUOTA_ALQUILER_EUR;
    const reference = paymentReference('propietario_alquiler', row.id);
    const concept = `${bank.conceptPrefix} ${reference} CUOTA`;

    if (req.method === 'GET') {
      return res.status(200).json({
        ok: true,
        bank: {
          holders: bank.holders,
          iban: bank.ibanFormatted,
          ibanRaw: bank.iban,
          bic: bank.bic || null,
          entity: bank.entity,
        },
        payment: { totalEur, reference, concept, recordId: row.id },
        status: {
          subscribed: !!row.suscripcion_activa,
          transferPending: !!row.cuota_transferencia_pendiente,
          transferAt: row.cuota_transferencia_at || null,
        },
      });
    }

    if (row.suscripcion_activa) {
      return res.status(400).json({ ok: false, error: 'Ya tienes domiciliación activa', code: 'ALREADY_ACTIVE' });
    }
    if (row.cuota_transferencia_pendiente) {
      return res.status(200).json({ ok: true, alreadyPending: true, reference, concept });
    }

    await markCuotaAlquilerTransferenciaPendiente({ recordId: row.id });
    return res.status(200).json({ ok: true, pending: true, reference, concept });
  } catch (err) {
    console.error('stripe alquiler transfer:', err);
    return res.status(500).json({ ok: false, error: err.message || 'Error' });
  }
}

async function handleAlquilerSubscribe(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey || !SB_SERVICE) {
    return res.status(503).json({ ok: false, error: 'Stripe no configurado', code: 'NO_STRIPE' });
  }

  const auth = req.headers.authorization || '';
  const jwt = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const user = await getUserFromJwt(jwt);
  if (!user?.email || !jwt) return res.status(401).json({ ok: false, error: 'Not authenticated' });

  const email = user.email.trim();

  try {
    const row = await fetchPropietarioAlquilerAsUser(email, jwt);
    if (!row) return res.status(404).json({ ok: false, error: 'Expediente de alquiler no encontrado' });
    if (row.suscripcion_activa && row.stripe_subscription_id) {
      return res.status(400).json({ ok: false, error: 'La domiciliación ya está activa', code: 'ALREADY_ACTIVE' });
    }

    const totalEur = Number(row.cuota_mensual) || DEFAULT_CUOTA_ALQUILER_EUR;
    const amountCents = eurosToCents(totalEur);
    const priceId = process.env.STRIPE_ALQUILER_PRICE_ID;
    const stripe = new Stripe(secretKey, { apiVersion: '2024-11-20.acacia' });
    const origin = siteOrigin(req);

    const lineItems = priceId
      ? [{ price: priceId, quantity: 1 }]
      : [{
        quantity: 1,
        price_data: {
          currency: 'eur',
          unit_amount: amountCents,
          recurring: { interval: 'month' },
          product_data: {
            name: 'Administración de alquiler NuevaHabitat',
            description: `${totalEur.toLocaleString('es-ES')} €/mes IVA incluido · gestión sin contacto con el inquilino`,
          },
        },
      }];

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer_email: email,
      line_items: lineItems,
      metadata: {
        nh_tipo: 'propietario_alquiler',
        nh_record_id: row.id,
        nh_user_id: user.id,
        nh_email: email,
      },
      subscription_data: {
        metadata: {
          nh_tipo: 'propietario_alquiler',
          nh_record_id: row.id,
          nh_email: email,
        },
      },
      success_url: `${origin}/panel-propietario?session_id={CHECKOUT_SESSION_ID}&sec=honorarios`,
      cancel_url: `${origin}/panel-propietario?pago=cancel&sec=honorarios`,
    });

    return res.status(200).json({ ok: true, url: session.url, sessionId: session.id });
  } catch (err) {
    console.error('stripe alquiler subscribe:', err);
    return res.status(500).json({ ok: false, error: err.message || 'Error al crear suscripción' });
  }
}

async function handleVerifySession(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey || !SB_SERVICE) {
    return res.status(503).json({ ok: false, error: 'Servicio no configurado' });
  }

  const auth = req.headers.authorization || '';
  const jwt = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const user = await getUserFromJwt(jwt);
  if (!user?.email) return res.status(401).json({ ok: false, error: 'Not authenticated' });

  const sessionId = (req.body?.sessionId || '').trim();
  if (!sessionId) return res.status(400).json({ ok: false, error: 'sessionId required' });

  try {
    const stripe = new Stripe(secretKey, { apiVersion: '2024-11-20.acacia' });
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (session.payment_status !== 'paid') {
      return res.status(400).json({ ok: false, error: 'Pago no completado', status: session.payment_status });
    }

    const meta = session.metadata || {};
    const tipo = meta.nh_tipo === 'vendedor' ? 'vendedor' : 'comprador';
    const metaEmail = (meta.nh_email || '').toLowerCase();
    if (metaEmail && metaEmail !== user.email.toLowerCase()) {
      return res.status(403).json({ ok: false, error: 'Sesión no pertenece a este usuario' });
    }

    const fresh = await fetchClienteRow(tipo, user.email);
    if (!fresh?.id) return res.status(404).json({ ok: false, error: 'Expediente no encontrado' });

    const pagoFase = meta.nh_pago_fase ? Number(meta.nh_pago_fase) : null;

    if (tipo === 'vendedor' && pagoFase === 1) {
      if (fresh.honorarios_pago_inicial_pagado) {
        return res.status(200).json({ ok: true, alreadyPaid: true, fase: 1 });
      }
      await markHonorariosPaid({
        tipo,
        recordId: fresh.id,
        sessionId: session.id,
        paymentIntentId: typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id,
        fase: 1,
      });
      const totalEur = Number(fresh.honorarios) || DEFAULT_HONORARIOS.vendedor;
      await notifyHonorariosPaid({
        email: user.email,
        nombre: fresh.nombre || user.user_metadata?.nombre,
        tipo,
        amount: mitadImporteEur(totalEur, 1),
        sessionId: session.id,
        fase: 1,
      });
      return res.status(200).json({ ok: true, paid: true, fase: 1 });
    }

    if (tipo === 'vendedor' && pagoFase === 2) {
      if (fresh.honorarios_pago_final_pagado || fresh.honorarios_pagado) {
        return res.status(200).json({ ok: true, alreadyPaid: true, fase: 2 });
      }
      await markHonorariosPaid({
        tipo,
        recordId: fresh.id,
        sessionId: session.id,
        paymentIntentId: typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id,
        fase: 2,
      });
      const totalEur = Number(fresh.honorarios) || DEFAULT_HONORARIOS.vendedor;
      await notifyHonorariosPaid({
        email: user.email,
        nombre: fresh.nombre || user.user_metadata?.nombre,
        tipo,
        amount: mitadImporteEur(totalEur, 2),
        sessionId: session.id,
        fase: 2,
      });
      return res.status(200).json({ ok: true, paid: true, fase: 2 });
    }

    if (fresh.honorarios_pagado) {
      return res.status(200).json({ ok: true, alreadyPaid: true });
    }

    await markHonorariosPaid({
      tipo,
      recordId: fresh.id,
      sessionId: session.id,
      paymentIntentId: typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id,
    });

    const totalEur = Number(fresh.honorarios) || DEFAULT_HONORARIOS[tipo];
    await notifyHonorariosPaid({
      email: user.email,
      nombre: fresh.nombre || user.user_metadata?.nombre,
      tipo,
      amount: totalEur,
      sessionId: session.id,
    });

    return res.status(200).json({ ok: true, paid: true });
  } catch (err) {
    console.error('stripe-verify-session:', err);
    return res.status(500).json({ ok: false, error: err.message || 'Error al verificar pago' });
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.query?.__action === 'panel-propietario') {
    return handlePanelPropietarioApi(req, res);
  }

  if (req.query?.__action === 'verify-session') {
    return handleVerifySession(req, res);
  }

  if (req.query?.__action === 'alquiler-verify-session') {
    return handleAlquilerVerifySession(req, res);
  }

  if (req.query?.__action === 'alquiler-portal') {
    return handleAlquilerPortal(req, res);
  }

  if (req.query?.__action === 'alquiler-subscribe') {
    return handleAlquilerSubscribe(req, res);
  }

  if (req.query?.__action === 'integral-checkout') {
    return handleIntegralAlquilerCheckout(req, res);
  }

  if (req.query?.__action === 'integral-verify-session') {
    return handleIntegralAlquilerVerifySession(req, res);
  }

  if (isTransferRequest(req)) {
    if (req.method !== 'GET' && req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }
    if (isAlquilerRequest(req) && isIntegralAlquilerRequest(req)) return handleIntegralAlquilerTransfer(req, res);
    if (isAlquilerRequest(req)) return handleAlquilerTransfer(req, res);
    return handleTransfer(req, res);
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    return res.status(503).json({ ok: false, error: 'Stripe no configurado', code: 'NO_STRIPE' });
  }
  const auth = req.headers.authorization || '';
  const jwt = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const user = await getUserFromJwt(jwt);
  if (!user?.email || !jwt) return res.status(401).json({ ok: false, error: 'Not authenticated' });

  const body = req.body || {};
  const tipo = body.tipo === 'vendedor' ? 'vendedor' : 'comprador';
  const email = user.email.trim();
  const faseReq = body.fase != null ? Number(body.fase) : 1;

  try {
    const row = await fetchClienteRowAsUser(tipo, email, jwt);
    if (!row) {
      return res.status(404).json({ ok: false, error: 'Expediente no encontrado' });
    }

    const totalEur = Number(row.honorarios) || DEFAULT_HONORARIOS[tipo];
    let amountCents = eurosToCents(totalEur);
    let pagoFaseMeta = null;
    let productLabel = tipo === 'vendedor'
      ? 'Honorarios NuevaHabitat — Venta de inmueble'
      : 'Honorarios NuevaHabitat — Acompañamiento compra';
    let desc = `Pago seguro con tarjeta · ${totalEur.toLocaleString('es-ES')} € IVA incluido`;

    if (tipo === 'vendedor') {
      if (row.honorarios_pagado && row.honorarios_pago_final_pagado) {
        return res.status(400).json({ ok: false, error: 'Los honorarios ya están pagados', code: 'ALREADY_PAID' });
      }
      const fase = faseReq === 2 ? 2 : 1;
      if (fase === 1) {
        if (row.honorarios_pago_inicial_pagado) {
          return res.status(400).json({ ok: false, error: 'El primer pago ya está realizado', code: 'ALREADY_PAID' });
        }
        amountCents = mitadImporteCents(totalEur, 1);
        pagoFaseMeta = '1';
        productLabel = 'NuevaHabitat — 50 % al contratar (venta)';
        desc = `Primer pago (50 %) · ${(amountCents / 100).toLocaleString('es-ES')} € IVA incluido`;
      } else {
        if (!row.honorarios_pago_inicial_pagado) {
          return res.status(400).json({ ok: false, error: 'Debes completar el primer pago antes', code: 'NEEDS_PHASE_1' });
        }
        if (!vendedorPuedePagarFase2(row)) {
          return res.status(400).json({ ok: false, error: 'El pago en escritura aún no está habilitado', code: 'PHASE_2_LOCKED' });
        }
        if (row.honorarios_pago_final_pagado) {
          return res.status(400).json({ ok: false, error: 'El segundo pago ya está realizado', code: 'ALREADY_PAID' });
        }
        amountCents = mitadImporteCents(totalEur, 2);
        pagoFaseMeta = '2';
        productLabel = 'NuevaHabitat — 50 % en escritura (venta)';
        desc = `Segundo pago (50 %) · ${(amountCents / 100).toLocaleString('es-ES')} € IVA incluido`;
      }
    } else if (row.honorarios_pagado) {
      return res.status(400).json({ ok: false, error: 'Los honorarios ya están pagados', code: 'ALREADY_PAID' });
    }

    if (amountCents < 100) {
      return res.status(400).json({ ok: false, error: 'Importe inválido' });
    }

    const stripe = new Stripe(secretKey, { apiVersion: '2024-11-20.acacia' });
    const origin = siteOrigin(req);

    const metadata = {
      nh_tipo: tipo,
      nh_record_id: row.id,
      nh_user_id: user.id,
      nh_email: email,
    };
    if (pagoFaseMeta) metadata.nh_pago_fase = pagoFaseMeta;

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: email,
      line_items: [{
        quantity: 1,
        price_data: {
          currency: 'eur',
          unit_amount: amountCents,
          product_data: {
            name: productLabel,
            description: desc,
          },
        },
      }],
      metadata,
      success_url: `${origin}/panel?tipo=${tipo}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/panel?tipo=${tipo}&pago=cancel`,
    });

    return res.status(200).json({ ok: true, url: session.url, sessionId: session.id, fase: pagoFaseMeta ? Number(pagoFaseMeta) : null });
  } catch (err) {
    console.error('stripe-checkout:', err);
    return res.status(500).json({ ok: false, error: err.message || 'Error al crear pago' });
  }
}

export const config = {
  api: { bodyParser: { sizeLimit: '52mb' } },
};
