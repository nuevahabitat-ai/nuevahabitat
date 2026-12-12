/**
 * Ejecuta handlers estilo Vercel (req, res) sobre Request/Response de Workers.
 */

function headersToObject(request) {
  const out = {};
  for (const [k, v] of request.headers.entries()) {
    const key = k.toLowerCase();
    if (out[key]) out[key] = `${out[key]}, ${v}`;
    else out[key] = v;
  }
  return out;
}

function searchParamsToQuery(url) {
  const query = {};
  for (const [k, v] of url.searchParams.entries()) {
    if (query[k] === undefined) query[k] = v;
    else if (Array.isArray(query[k])) query[k].push(v);
    else query[k] = [query[k], v];
  }
  return query;
}

async function readBody(request, { raw = false } = {}) {
  if (request.method === 'GET' || request.method === 'HEAD') return undefined;
  const buf = await request.arrayBuffer();
  if (!buf.byteLength) return undefined;
  if (raw) return Buffer.from(buf);
  const ct = (request.headers.get('content-type') || '').toLowerCase();
  const text = new TextDecoder().decode(buf);
  if (ct.includes('application/json')) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  if (ct.includes('application/x-www-form-urlencoded')) {
    return Object.fromEntries(new URLSearchParams(text));
  }
  return text;
}

function createMockRes() {
  let statusCode = 200;
  const headers = new Headers();
  let body;
  let ended = false;

  const res = {
    statusCode: 200,
    setHeader(name, value) {
      if (value === undefined) return res;
      headers.set(String(name), String(value));
      return res;
    },
    getHeader(name) {
      return headers.get(String(name));
    },
    writeHead(code, hdrs) {
      statusCode = code;
      if (hdrs) {
        for (const [k, v] of Object.entries(hdrs)) res.setHeader(k, v);
      }
      return res;
    },
    status(code) {
      statusCode = code;
      res.statusCode = code;
      return res;
    },
    json(obj) {
      if (!headers.has('content-type')) {
        headers.set('content-type', 'application/json; charset=utf-8');
      }
      body = JSON.stringify(obj);
      ended = true;
      return res;
    },
    send(data) {
      body = data;
      ended = true;
      return res;
    },
    end(data) {
      if (data !== undefined) body = data;
      ended = true;
      return res;
    },
  };

  return {
    res,
    toResponse() {
      if (!ended && body === undefined) body = '';
      const init = { status: statusCode, headers };
      if (body === undefined || body === null) return new Response(null, init);
      if (body instanceof Uint8Array || body instanceof ArrayBuffer) {
        return new Response(body, init);
      }
      if (typeof body === 'object' && !(body instanceof String)) {
        headers.set('content-type', 'application/json; charset=utf-8');
        return new Response(JSON.stringify(body), init);
      }
      return new Response(String(body), init);
    },
  };
}

/**
 * @param {(req: any, res: any) => any} handler
 * @param {Request} request
 * @param {{ query?: Record<string, string>, rawBody?: boolean }} [opts]
 */
export async function runVercelHandler(handler, request, opts = {}) {
  const url = new URL(request.url);
  const query = { ...searchParamsToQuery(url), ...(opts.query || {}) };
  const body = await readBody(request, { raw: opts.rawBody });

  const req = {
    method: request.method,
    url: url.pathname + url.search,
    headers: headersToObject(request),
    query,
    body,
  };

  const { res, toResponse } = createMockRes();

  await handler(req, res);
  return toResponse();
}