// Reglas de negocio de RutaComún (sin dependencias; se usan en la app y en las pruebas)
const MAX_PASAJEROS = 4;
const TOLERANCIA_MIN = 15;
class ReglaError extends Error {}
const exigir = (c, m) => { if (!c) throw new ReglaError(m); };

function aCentimos(texto) {
  const t = String(texto).trim().replace(',', '.');
  exigir(/^\d{1,4}(\.\d{1,2})?$/.test(t), 'Escribe un monto válido, por ejemplo 10 o 10.50.');
  const [s, d = ''] = t.split('.');
  const c = Number(s) * 100 + Number((d + '00').slice(0, 2));
  exigir(c > 0, 'La tarifa debe ser mayor que cero.');
  return c;
}
const soles = c => 'S/ ' + Math.floor(c / 100) + '.' + String(c % 100).padStart(2, '0');

// Partes iguales; los céntimos sobrantes los asume quien creó el grupo.
function repartir(total, miembros, creador) {
  exigir(Number.isInteger(total) && total > 0, 'Tarifa inválida.');
  exigir(miembros.includes(creador), 'El creador debe estar en el grupo.');
  const base = Math.floor(total / miembros.length), resto = total - base * miembros.length;
  return Object.fromEntries(miembros.map(m => [m, base + (m === creador ? resto : 0)]));
}

const minutos = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const activo = v => !['COMPLETED', 'CANCELLED'].includes(v.estado);
const esElegible = (v, u) => !v.soloMujeres || u.genero === 'mujer';

function buscar(viajes, u, f) {
  return viajes.filter(v => v.estado === 'PUBLISHED' && !v.miembros.includes(u.id)
      && v.miembros.length < v.cupo && esElegible(v, u)
      && v.sentido === f.sentido && v.zona === f.zona && v.fecha === f.fecha
      && Math.abs(minutos(v.hora) - minutos(f.hora)) <= TOLERANCIA_MIN)
    .sort((a, b) => Math.abs(minutos(a.hora) - minutos(f.hora)) - Math.abs(minutos(b.hora) - minutos(f.hora)));
}

function crearViaje(id, u, d) {
  exigir(d.zona && d.sentido && d.fecha && d.hora, 'Completa zona, fecha y hora.');
  exigir(d.punto && d.punto.trim().length >= 4, 'Describe el punto de encuentro.');
  const cupo = Number(d.cupo);
  exigir(Number.isInteger(cupo) && cupo >= 2 && cupo <= MAX_PASAJEROS, 'El grupo admite de 2 a 4 pasajeros.');
  exigir(!d.soloMujeres || u.genero === 'mujer', 'Solo una usuaria puede crear un grupo entre mujeres.');
  return { id, creador: u.id, zona: d.zona, sentido: d.sentido, fecha: d.fecha, hora: d.hora,
    punto: d.punto.trim(), cupo, soloMujeres: !!d.soloMujeres, estado: 'PUBLISHED',
    miembros: [u.id], solicitudes: [], tarifa: null, version: 0, aceptan: [], codigo: null, eventos: [] };
}

function solicitar(v, u) {
  exigir(v.estado === 'PUBLISHED', 'El grupo ya no recibe solicitudes.');
  exigir(!v.miembros.includes(u.id), 'Ya formas parte del grupo.');
  exigir(esElegible(v, u), 'Este grupo es solo entre mujeres.');
  exigir(!v.solicitudes.includes(u.id), 'Tu solicitud ya está pendiente.');
  exigir(v.miembros.length < v.cupo, 'El grupo está completo.');
  v.solicitudes.push(u.id);
}
function responder(v, actor, id, acepta) {
  exigir(actor === v.creador, 'Solo quien creó el grupo puede responder.');
  exigir(v.estado === 'PUBLISHED', 'El grupo ya está cerrado.');
  exigir(v.solicitudes.includes(id), 'La solicitud ya no existe.');
  if (acepta) { exigir(v.miembros.length < v.cupo, 'El grupo está completo.'); v.miembros.push(id); }
  v.solicitudes = v.solicitudes.filter(x => x !== id);
}
const retirarSolicitud = (v, id) => { v.solicitudes = v.solicitudes.filter(x => x !== id); };

function cerrar(v, actor) {
  exigir(actor === v.creador, 'Solo quien creó el grupo puede cerrarlo.');
  exigir(v.estado === 'PUBLISHED', 'El grupo no se puede cerrar ahora.');
  exigir(v.miembros.length >= 2, 'Se necesitan al menos 2 pasajeros.');
  v.estado = 'COORDINATING'; v.solicitudes = [];
}
function anularAcuerdo(v) { v.aceptan = []; v.codigo = null; }
function registrarTarifa(v, actor, texto) {
  exigir(v.miembros.includes(actor), 'Solo un integrante puede registrar la tarifa.');
  exigir(['COORDINATING', 'CONFIRMED'].includes(v.estado), 'Primero hay que cerrar el grupo.');
  const c = aCentimos(texto);
  exigir(c !== v.tarifa, 'Esa ya es la tarifa registrada.');
  v.tarifa = c; v.version++; anularAcuerdo(v); v.estado = 'COORDINATING';
}
function aceptarTarifa(v, actor, version, generarCodigo) {
  exigir(v.miembros.includes(actor), 'No eres integrante.');
  exigir(v.estado === 'COORDINATING' && v.tarifa, 'No hay una tarifa por aceptar.');
  exigir(version === v.version, 'La tarifa cambió. Revísala de nuevo.');
  if (!v.aceptan.includes(actor)) v.aceptan.push(actor);
  if (v.miembros.every(m => v.aceptan.includes(m))) { v.estado = 'CONFIRMED'; v.codigo = generarCodigo(); }
}
function iniciar(v, actor, codigo) {
  exigir(actor === v.creador, 'Solo quien creó el grupo inicia el viaje.');
  exigir(v.estado === 'CONFIRMED', 'Faltan aceptaciones de la tarifa.');
  exigir(String(codigo).trim().toUpperCase() === v.codigo, 'El código no coincide.');
  v.estado = 'IN_PROGRESS'; v.codigo = null;
}
function finalizar(v, actor) {
  exigir(actor === v.creador, 'Solo quien creó el grupo finaliza el viaje.');
  exigir(v.estado === 'IN_PROGRESS', 'El viaje no está en curso.');
  v.estado = 'COMPLETED';
}
// Salir antes de iniciar. Regla provisional: si sale el creador, se cancela el viaje.
function salir(v, actor) {
  exigir(v.miembros.includes(actor), 'No eres integrante.');
  exigir(activo(v) && v.estado !== 'IN_PROGRESS', 'Ya no se puede salir.');
  if (actor === v.creador) { v.estado = 'CANCELLED'; v.solicitudes = []; anularAcuerdo(v); return; }
  v.miembros = v.miembros.filter(m => m !== actor);
  if (v.estado !== 'PUBLISHED') {
    anularAcuerdo(v);
    if (v.miembros.length < 2) { v.estado = 'PUBLISHED'; v.tarifa = null; } else v.estado = 'COORDINATING';
  }
}
const puedeVerPunto = (v, u) => v.miembros.includes(u) && ['CONFIRMED', 'IN_PROGRESS'].includes(v.estado);

if (typeof module !== 'undefined') module.exports = { MAX_PASAJEROS, ReglaError, aCentimos, soles, repartir, buscar,
  crearViaje, solicitar, responder, retirarSolicitud, cerrar, registrarTarifa, aceptarTarifa, iniciar, finalizar, salir, puedeVerPunto };
