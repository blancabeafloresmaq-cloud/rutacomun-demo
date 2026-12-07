'use strict';
// RutaComún · servidor de la demostración pública (sin dependencias externas).
// Las reglas críticas se ejecutan aquí, no en el navegador.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const R = require('./reglas.js');

const PUERTO = Number(process.env.PORT) || 3000;
const ARCHIVO = process.env.DATA_FILE || path.join(__dirname, 'data', 'db.json');
const PUBLICO = __dirname;
const PUBLICOS = new Set(['index.html', 'app.js', 'estilo.css', 'icono.svg', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'og.png']);  // solo estos archivos se sirven
const LIMITES = { usuarios: 300, viajes: 400, reportes: 500, cuerpo: 10_000, porMinuto: 120 };
const ZONAS = ['Salcedo', 'Alto Puno', 'Jayllihuaya', 'Terminal Terrestre', 'Centro de Puno'];

const limaHoy = (suma = 0) => {
  const d = new Date(Date.now() + suma * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(d);
};
const hash = t => crypto.createHash('sha256').update(t).digest('hex');
const codigoViaje = () => Array.from(crypto.randomBytes(6), b => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');
const ahora = () => new Date().toISOString();

// ---------- Datos ----------
let S;
function semilla() {
  const f = (id, nombre, genero) => ({ id, nombre, genero, ficticio: true });
  const users = { lu: f('lu', 'Lucía (ficticia)', 'mujer'), ma: f('ma', 'María (ficticia)', 'mujer'),
    ca: f('ca', 'Carlos (ficticio)', 'hombre'), di: f('di', 'Diego (ficticio)', 'hombre') };
  const base = { sentido: 'ida', fecha: limaHoy(1), cupo: 4 };
  const v1 = R.crearViaje('v1', users.lu, { ...base, zona: 'Salcedo', hora: '07:30', punto: 'Paradero de ejemplo A', soloMujeres: true });
  R.solicitar(v1, users.ma); R.responder(v1, 'lu', 'ma', true);
  const v2 = R.crearViaje('v2', users.ca, { ...base, zona: 'Salcedo', hora: '07:40', punto: 'Esquina de ejemplo B' });
  const v3 = R.crearViaje('v3', users.di, { ...base, zona: 'Alto Puno', hora: '07:15', punto: 'Parque de ejemplo C' });
  for (const v of [v1, v2, v3]) v.ficticio = true;
  return { users, viajes: [v1, v2, v3], reportes: [], n: 4 };
}
function cargar() {
  try { S = JSON.parse(fs.readFileSync(ARCHIVO, 'utf8')); if (!S.users || !S.viajes) throw 0; }
  catch { S = semilla(); guardar(); }
}
let pendiente = null;
function guardar() {
  clearTimeout(pendiente);
  pendiente = setTimeout(() => {
    try {
      fs.mkdirSync(path.dirname(ARCHIVO), { recursive: true });
      const tmp = ARCHIVO + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(S)); fs.renameSync(tmp, ARCHIVO);
    } catch (e) { console.error('No se pudo guardar:', e.message); }
  }, 150);
}
const log = (v, uid, msg) => v.eventos.push({ t: ahora(), q: S.users[uid]?.nombre || 'Alguien', m: msg });

// ---------- Vistas: cada persona recibe solo lo que le corresponde ----------
const persona = id => ({ id, nombre: S.users[id]?.nombre || '—', ficticio: !!S.users[id]?.ficticio });
function vista(v, uid) {
  const miembro = v.miembros.includes(uid), jefe = v.creador === uid;
  const o = { id: v.id, creador: persona(v.creador), zona: v.zona, sentido: v.sentido, fecha: v.fecha, hora: v.hora,
    cupo: v.cupo, soloMujeres: v.soloMujeres, estado: v.estado, ficticio: !!v.ficticio, nMiembros: v.miembros.length,
    soyMiembro: miembro, soyCreador: jefe, solicitudPendiente: v.solicitudes.includes(uid) };
  if (R.puedeVerPunto(v, uid)) o.punto = v.punto;           // protección de la ubicación
  if (miembro) {
    o.miembros = v.miembros.map(persona); o.tarifa = v.tarifa; o.version = v.version; o.aceptan = v.aceptan;
    o.eventos = v.eventos;
    if (v.tarifa) o.reparto = R.repartir(v.tarifa, v.miembros, v.creador);
    if (v.estado === 'CONFIRMED') o.codigo = v.codigo;
  }
  if (jefe) o.solicitudes = v.solicitudes.map(persona);
  return o;
}
const activoParaMi = (v, uid) => v.miembros.includes(uid) || v.solicitudes.includes(uid) || v.estado === 'PUBLISHED';

// ---------- Acciones ----------
class HttpError extends Error { constructor(c, m) { super(m); this.c = c; } }
const buscarViaje = id => S.viajes.find(v => v.id === id) || (() => { throw new HttpError(404, 'El grupo no existe.'); })();
const texto = (s, max) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);

const acciones = {
  solicitar: (v, u) => { R.solicitar(v, u); log(v, u.id, 'pidió unirse'); },
  retirar: (v, u) => { R.retirarSolicitud(v, u.id); },
  responder: (v, u, b) => { R.responder(v, u.id, String(b.quien), !!b.acepta);
    log(v, u.id, (b.acepta ? 'aceptó a ' : 'rechazó a ') + (S.users[b.quien]?.nombre || '—')); },
  cerrar: (v, u) => { R.cerrar(v, u.id); log(v, u.id, 'cerró el grupo'); },
  tarifa: (v, u, b) => { R.registrarTarifa(v, u.id, String(b.monto)); log(v, u.id, 'registró la tarifa ' + R.soles(v.tarifa)); },
  aceptar: (v, u, b) => { R.aceptarTarifa(v, u.id, Number(b.version), codigoViaje); log(v, u.id, 'aceptó ' + R.soles(v.tarifa)); },
  iniciar: (v, u, b) => { R.iniciar(v, u.id, b.codigo); log(v, u.id, 'inició el viaje'); },
  finalizar: (v, u) => { R.finalizar(v, u.id); log(v, u.id, 'finalizó el viaje'); },
  salir: (v, u) => { R.salir(v, u.id); log(v, u.id, 'salió o canceló'); },
  reporte: (v, u, b) => {
    if (!v.miembros.includes(u.id)) throw new HttpError(403, 'Solo integrantes pueden reportar.');
    if (S.reportes.length >= LIMITES.reportes) throw new R.ReglaError('Límite de reportes de la demo alcanzado.');
    const tipos = ['Alguien no llegó', 'Problema con la tarifa o el pago', 'Conducta inapropiada', 'Otro'];
    const tipo = tipos.includes(b.tipo) ? b.tipo : 'Otro';
    const ref = 'RC-' + String(S.reportes.length + 1).padStart(4, '0');
    S.reportes.push({ ref, autor: u.id, viaje: v.id, tipo }); log(v, u.id, 'registró el reporte ' + ref);
    return { ref };
  },
  // Simulación etiquetada: personas ficticias actúan para que una sola persona pueda recorrer todo el flujo.
  simular: (v, u, b) => {
    if (!v.miembros.includes(u.id)) throw new HttpError(403, 'Solo integrantes pueden usar la simulación.');
    const fict = Object.values(S.users).filter(x => x.ficticio);
    if (b.que === 'solicitud') {
      const x = fict.find(f => !v.miembros.includes(f.id) && !v.solicitudes.includes(f.id) && (!v.soloMujeres || f.genero === 'mujer'));
      if (!x) throw new R.ReglaError('No hay más personas ficticias disponibles para este grupo.');
      R.solicitar(v, x); log(v, x.id, 'pidió unirse (simulado)');
    } else if (b.que === 'aceptar') {
      let n = 0;
      for (const m of [...v.miembros]) if (S.users[m].ficticio && !v.aceptan.includes(m) && v.estado === 'COORDINATING') {
        R.aceptarTarifa(v, m, v.version, codigoViaje); log(v, m, 'aceptó ' + R.soles(v.tarifa) + ' (simulado)'); n++; }
      if (!n) throw new R.ReglaError('No hay personas ficticias con aceptación pendiente.');
    } else throw new R.ReglaError('Simulación desconocida.');
  },
};

// ---------- HTTP ----------
const visitas = new Map();
setInterval(() => visitas.clear(), 60_000).unref();
const ipDe = req => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

function responder(res, c, o, extra = {}) {
  res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CABECERAS, ...extra });
  res.end(JSON.stringify(o));
}
const CABECERAS = {
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY',
  'permissions-policy': 'geolocation=(), camera=(), microphone=()',
  'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
const leerCuerpo = req => new Promise((ok, no) => {
  let n = 0; const partes = [];
  req.on('data', d => { n += d.length; if (n > LIMITES.cuerpo) { no(new HttpError(413, 'Solicitud demasiado grande.')); req.destroy(); } else partes.push(d); });
  req.on('end', () => { try { ok(partes.length ? JSON.parse(Buffer.concat(partes)) : {}); } catch { no(new HttpError(400, 'JSON inválido.')); } });
  req.on('error', no);
});
function usuario(req) {
  const t = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (!t) return null;
  const h = hash(t);
  return Object.values(S.users).find(u => u.token === h) || null;
}
const exigirUsuario = req => usuario(req) || (() => { throw new HttpError(401, 'Primero entra a la demostración.'); })();

async function api(req, res, url) {
  const m = req.method, p = url.pathname;
  if (m === 'POST' && p === '/api/registro') {
    const b = await leerCuerpo(req);
    const nombre = texto(b.nombre, 30), genero = ['mujer', 'hombre', 'nd'].includes(b.genero) ? b.genero : null;
    if (nombre.length < 2) throw new R.ReglaError('Escribe un nombre o apodo (mínimo 2 letras). No uses tu nombre completo ni datos reales.');
    if (!genero) throw new R.ReglaError('Elige una opción de género.');
    if (Object.keys(S.users).length >= LIMITES.usuarios) throw new R.ReglaError('La demostración alcanzó su límite de visitantes. Intenta más tarde.');
    const id = 'u' + crypto.randomBytes(6).toString('hex'), token = crypto.randomBytes(24).toString('hex');
    S.users[id] = { id, nombre, genero, ficticio: false, token: hash(token), creado: ahora() };
    guardar(); return responder(res, 201, { token, id });
  }
  if (m === 'GET' && p === '/api/salud') return responder(res, 200, { ok: true, usuarios: Object.keys(S.users).length, viajes: S.viajes.length });
  const u = exigirUsuario(req);

  if (m === 'GET' && p === '/api/yo') return responder(res, 200, { id: u.id, nombre: u.nombre, genero: u.genero, hoy: limaHoy(0), zonas: ZONAS });
  if (m === 'GET' && p === '/api/mis') {
    const l = S.viajes.filter(v => v.miembros.includes(u.id) || v.solicitudes.includes(u.id));
    return responder(res, 200, { viajes: l.map(v => vista(v, u.id)), reportes: S.reportes.filter(r => r.autor === u.id) });
  }
  if (m === 'GET' && p === '/api/buscar') {
    const f = Object.fromEntries(url.searchParams);
    if (!f.hora || !f.fecha || !ZONAS.includes(f.zona) || !['ida', 'vuelta'].includes(f.sentido)) throw new R.ReglaError('Completa sentido, zona, fecha y hora.');
    return responder(res, 200, { viajes: R.buscar(S.viajes, u, f).map(v => vista(v, u.id)) });
  }
  let r;
  if (m === 'GET' && (r = p.match(/^\/api\/viajes\/([\w-]+)$/))) {
    const v = buscarViaje(r[1]);
    if (!activoParaMi(v, u.id)) throw new HttpError(404, 'El grupo no existe.');
    return responder(res, 200, vista(v, u.id));
  }
  if (m === 'POST' && p === '/api/viajes') {
    const b = await leerCuerpo(req);
    if (S.viajes.length >= LIMITES.viajes) throw new R.ReglaError('La demostración alcanzó su límite de grupos.');
    if (!ZONAS.includes(b.zona) || !['ida', 'vuelta'].includes(b.sentido)) throw new R.ReglaError('Zona o sentido inválidos.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.fecha)) || String(b.fecha) < limaHoy(0)) throw new R.ReglaError('Elige una fecha desde hoy.');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(b.hora))) throw new R.ReglaError('Hora inválida.');
    const propios = S.viajes.filter(v => v.creador === u.id && !['COMPLETED', 'CANCELLED'].includes(v.estado)).length;
    if (propios >= 3) throw new R.ReglaError('Puedes tener hasta 3 grupos activos creados por ti.');
    const v = R.crearViaje('v' + S.n++, u, { ...b, punto: texto(b.punto, 80), soloMujeres: !!b.soloMujeres });
    log(v, u.id, 'creó el grupo'); S.viajes.push(v); guardar();
    return responder(res, 201, vista(v, u.id));
  }
  if (m === 'POST' && (r = p.match(/^\/api\/viajes\/([\w-]+)\/(\w+)$/))) {
    const v = buscarViaje(r[1]), fn = acciones[r[2]];
    if (!fn) throw new HttpError(404, 'Acción desconocida.');
    const b = await leerCuerpo(req);
    const copia = JSON.stringify(v);                 // si una regla falla, nada cambia
    try { const extra = fn(v, u, b) || {}; guardar(); return responder(res, 200, { ...extra, viaje: vista(v, u.id) }); }
    catch (e) { Object.assign(v, JSON.parse(copia)); throw e; }
  }
  if (m === 'POST' && p === '/api/reiniciar-mi-sesion') {  // borra los datos de quien lo pide
    S.viajes = S.viajes.filter(v => v.creador !== u.id);
    for (const v of S.viajes) { v.solicitudes = v.solicitudes.filter(x => x !== u.id); }
    for (const v of S.viajes) if (v.miembros.includes(u.id) && v.estado !== 'IN_PROGRESS') { try { R.salir(v, u.id); } catch {} }
    delete S.users[u.id]; guardar(); return responder(res, 200, { ok: true });
  }
  throw new HttpError(404, 'Ruta no encontrada.');
}

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
function estatico(req, res, url) {
  let rel = decodeURIComponent(url.pathname); if (rel === '/') rel = '/index.html';
  const f = path.normalize(path.join(PUBLICO, rel));
  if (!PUBLICOS.has(path.basename(f)) || path.dirname(f) !== PUBLICO || !fs.existsSync(f)) { res.writeHead(404, CABECERAS); return res.end('No encontrado'); }
  res.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache', ...CABECERAS });
  fs.createReadStream(f).pipe(res);
}

const servidor = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) {
      const ip = ipDe(req), n = (visitas.get(ip) || 0) + 1; visitas.set(ip, n);
      if (n > LIMITES.porMinuto) throw new HttpError(429, 'Demasiadas solicitudes. Espera un minuto.');
      return await api(req, res, url);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Método no permitido.');
    estatico(req, res, url);
  } catch (e) {
    if (e instanceof R.ReglaError) return responder(res, 400, { error: e.message });
    if (e instanceof HttpError) return responder(res, e.c, { error: e.message });
    console.error(e); responder(res, 500, { error: 'Error interno.' });
  }
});

if (require.main === module) { cargar(); servidor.listen(PUERTO, () => console.log('RutaComún en el puerto ' + PUERTO)); }
module.exports = { servidor, cargar, limaHoy, estado: () => S };
