'use strict';
// Cliente de RutaComún. Todas las reglas se aplican en el servidor; aquí solo se muestra y se envía.
const $app = document.getElementById('app');
const KEY = 'rutacomun-token';
let token = null; try { token = localStorage.getItem(KEY); } catch {}
let yo = null, vista = 'inicio', sel = null, cargando = false;
let filtro = null;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const soles = c => 'S/ ' + Math.floor(c / 100) + '.' + String(c % 100).padStart(2, '0');
const fechaTxt = f => f.split('-').reverse().join('/');
const hora = t => new Date(t).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' });
const ESTADO = { PUBLISHED: ['Abierto', ''], COORDINATING: ['Grupo cerrado · acordando tarifa', ''], CONFIRMED: ['Confirmado', 'ok'], IN_PROGRESS: ['En curso', 'ok'], COMPLETED: ['Finalizado', 'ok'], CANCELLED: ['Cancelado', 'no'] };
const activo = v => !['COMPLETED', 'CANCELLED'].includes(v.estado);
const opc = (l, s) => l.map(([v, t]) => `<option value="${esc(v)}" ${v === s ? 'selected' : ''}>${esc(t)}</option>`).join('');

let tAviso;
function avisar(m, err) {
  const a = document.getElementById('aviso'); a.textContent = m; a.className = err ? 'err' : ''; a.style.display = 'block';
  clearTimeout(tAviso); tAviso = setTimeout(() => a.style.display = 'none', 3600);
}
async function api(metodo, ruta, cuerpo) {
  const r = await fetch('/api' + ruta, { method: metodo, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.error || 'Ocurrió un error.'); e.estado = r.status; throw e; }
  return d;
}
async function intentar(fn, ok) {
  try { const r = await fn(); if (ok) avisar(ok); return r; }
  catch (e) { if (e.estado === 401) { salirSesion(); return; } avisar(e.message, true); }
}
function salirSesion() { try { localStorage.removeItem(KEY); } catch {} token = null; yo = null; pintar(); }

// ---------- Presentación ----------
function landing() {
  return `<div class="hero"><div class="cont">
  <div class="top"><div class="marca">Ruta<span>Común</span></div><button class="btn claro" data-a="entrar">Probar la demostración</button></div>
  <span class="etiqueta">Piloto · UNA Puno · Demostración pública</span>
  <h1>Comparte el taxi. <em>Divide el costo.</em> Llega a tiempo.</h1>
  <p class="lead">RutaComún ayuda a estudiantes con trayectos compatibles a formar grupos de hasta cuatro personas para compartir un taxi convencional, acordar la tarifa antes de subir y repartirla exactamente, al céntimo.</p>
  <button class="btn oro" data-a="entrar">Probar la demostración</button>
  </div></div>
<main id="principal">
<section class="bloque"><div class="cont"><h2>El problema</h2>
  <div class="rejilla"><div class="card"><h3>El taxi es caro si vas solo</h3><p class="mut">Quien vive lejos de la universidad paga mucho más que quien comparte, o pierde tiempo en transporte lento.</p></div>
  <div class="card"><h3>Encontrar compañeros es informal</h3><p class="mut">Hoy se coordina por casualidad o por chats sueltos: sin horarios compatibles ni reglas claras.</p></div>
  <div class="card"><h3>Falta claridad antes del viaje</h3><p class="mut">Sin acuerdo previo sobre la tarifa, aparecen discusiones sobre quién paga cuánto.</p></div></div></div></section>
<section class="bloque"><div class="cont"><h2>Cómo funciona</h2>
  <div class="rejilla">
  <div class="card paso"><div class="num">1</div><div><h3>Busca o crea un grupo</h3><p class="mut">Por zona, sentido, fecha y hora (±15 min). Máximo 4 personas, incluido quien crea el grupo.</p></div></div>
  <div class="card paso"><div class="num">2</div><div><h3>Quien creó el grupo lo cierra</h3><p class="mut">Acepta o rechaza solicitudes. El punto de encuentro exacto solo lo ve el grupo confirmado.</p></div></div>
  <div class="card paso"><div class="num">3</div><div><h3>Todos aceptan la tarifa</h3><p class="mut">El taxista fija el precio; un integrante lo registra. Si cambia, todos aceptan de nuevo.</p></div></div>
  <div class="card paso"><div class="num">4</div><div><h3>Viajan con un código</h3><p class="mut">Se genera un código de confirmación y quien creó el grupo inicia y finaliza el viaje.</p></div></div></div></div></section>
<section class="bloque"><div class="cont"><h2>Reparto exacto, sin discusiones</h2>
  <div class="card"><p>Una tarifa de <b>S/ 10.00</b> entre 3 pasajeros no se divide en partes iguales exactas. RutaComún reparte los céntimos para que <b>la suma siempre coincida con el total</b>; el sobrante lo asume quien creó el grupo.</p>
  <div class="reparto"><div class="pieza o"><b>S/ 3.34</b><span class="mut">quien creó el grupo</span></div><div class="pieza"><b>S/ 3.33</b><span class="mut">pasajero 2</span></div><div class="pieza"><b>S/ 3.33</b><span class="mut">pasajero 3</span></div></div>
  <p class="mut">La regla está verificada con pruebas automáticas para todas las tarifas de S/ 0.01 a S/ 200.00 y grupos de 2 a 4 personas. RutaComún no cobra ni verifica la tarifa: coordina el acuerdo.</p></div></div></section>
<section class="bloque"><div class="cont"><h2>Estado real del producto</h2>
  <div class="card"><table><thead><tr><th>Componente</th><th>Estado</th></tr></thead><tbody>
  <tr><td>Reglas de grupos, tarifa, aceptación y reparto</td><td><span class="tag ok">Funciona</span> en el servidor, con pruebas automáticas</td></tr>
  <tr><td>Datos compartidos entre visitantes</td><td><span class="tag ok">Funciona</span> (archivo del servidor; puede reiniciarse en el alojamiento gratuito)</td></tr>
  <tr><td>Privacidad del punto de encuentro</td><td><span class="tag ok">Funciona</span>: el servidor solo lo envía al grupo confirmado</td></tr>
  <tr><td>Personas del ejemplo</td><td><span class="tag s">Ficticias</span> y marcadas; la simulación permite recorrer el flujo a solas</td></tr>
  <tr><td>Verificación de estudiante UNA</td><td><span class="tag s">Simulada</span>: no hay conexión con la universidad</td></tr>
  <tr><td>GPS y mapa</td><td><span class="tag no">Pendiente</span>: hoy se elige zona y se describe el punto</td></tr>
  <tr><td>App móvil y Google Play</td><td><span class="tag no">Pendiente</span>: la app Expo/Supabase se construye por etapas</td></tr>
  <tr><td>Pagos, notificaciones, revisión legal</td><td><span class="tag no">Pendiente</span></td></tr></tbody></table>
  <p class="mut">Sin usuarios reales ni cifras de mercado: es un piloto en desarrollo.</p></div></div></section>
<section class="bloque"><div class="cont centro"><h2>Pruébalo en un minuto</h2><p class="mut">Crea un grupo, usa los botones de simulación y recorre todo el flujo hasta finalizar el viaje.</p><button class="btn" data-a="entrar">Entrar a la demostración</button></div></section>
</main>
<footer class="pie"><div class="cont"><b>RutaComún</b> · Idea y proyecto de Blanca Beatriz Flores Aycaya · Estudiante de Ingeniería Estadística e Informática, UNA Puno.<br>Demostración técnica: no uses datos personales reales ni la uses para organizar viajes reales.</div></footer>`;
}
function registro() {
  return `<div class="app"><header class="v"><div class="marca az">Ruta<span>Común</span></div><h1>Entrar a la demostración</h1>
  <p class="mut">No pedimos correo ni contraseña. Usa un apodo: cualquiera que visite la demo podrá ver los grupos que crees.</p></header>
  <form class="card" data-f="registro"><label>Apodo<input name="nombre" maxlength="30" required autocomplete="off" placeholder="Ej. Beatriz"></label>
  <label>Género (solo para los grupos entre mujeres)<select name="genero" required><option value="">Elige</option><option value="mujer">Mujer</option><option value="hombre">Hombre</option><option value="nd">Prefiero no decirlo</option></select></label>
  <label class="check"><input type="checkbox" required><span>Entiendo que es una demostración pública: la verificación universitaria es <b>simulada</b>, no escribiré datos personales reales y no se organizan viajes reales.</span></label>
  <button class="btn blk">Entrar</button></form><button class="btn sec blk" data-a="landing">‹ Volver a la presentación</button></div>`;
}

// ---------- App ----------
const ruta = v => `<div class="ruta"><div>${v.sentido === 'ida' ? 'Zona ' + esc(v.zona) : 'UNA Puno'}</div><div>${v.sentido === 'ida' ? 'UNA Puno' : 'Zona ' + esc(v.zona)}</div></div>`;
const etiquetas = v => `<span class="tag ${ESTADO[v.estado][1]}">${ESTADO[v.estado][0]}</span>${v.soloMujeres ? '<span class="tag m">Entre mujeres</span>' : ''}${v.ficticio ? '<span class="tag s">Ejemplo ficticio</span>' : ''}`;
const tarjeta = v => `<div class="card">${etiquetas(v)}${ruta(v)}<p class="mut">${fechaTxt(v.fecha)} · ${esc(v.hora)} · ${v.nMiembros} de ${v.cupo} pasajeros · crea ${esc(v.creador.nombre)}</p><button class="btn sec blk" data-a="ver" data-id="${esc(v.id)}">Ver grupo</button></div>`;
const campos = f => `<label>Sentido<select name="sentido">${opc([['ida', 'Hacia la universidad'], ['vuelta', 'Desde la universidad']], f.sentido)}</select></label>
<label>Zona<select name="zona">${opc(yo.zonas.map(z => [z, z]), f.zona)}</select></label>
<div class="dos"><label>Fecha<input type="date" name="fecha" value="${esc(f.fecha)}" min="${esc(yo.hoy)}" required></label><label>Hora<input type="time" name="hora" value="${esc(f.hora)}" required></label></div>`;


const GUIA = `<div class="card guia"><b>Recorrido de 1 minuto</b><ol><li>Toca <b>Crear</b> y publica un grupo.</li><li>Usa <b>Simular que alguien pide unirse</b> y acéptalo.</li><li><b>Cierra el grupo</b> y registra una tarifa (ej. 10).</li><li>Toca <b>Acepto pagar</b> y luego <b>Simular aceptación</b>.</li><li>Usa el código para <b>iniciar</b> y <b>finalizar</b> el viaje.</li></ol><p class="mut">Las personas simuladas son ficticias y pasan por las mismas reglas del servidor.</p></div>`;
async function cuerpoInicio() {
  const r = await api('GET', '/buscar?' + new URLSearchParams(filtro));
  return `<header class="v"><h1>Hola, ${esc(yo.nombre)}</h1><span class="tag s">Verificación de estudiante: simulada</span></header>
  ${GUIA}<form class="card" data-f="buscar"><b>¿A dónde vas?</b>${campos(filtro)}<button class="btn blk">Buscar compañeros</button></form>
  <h2 class="mt">Coincidencias (±15 min)</h2>${r.viajes.map(tarjeta).join('') || `<div class="card vacio"><p>Todavía no hay grupos con esa ruta y hora.</p><button class="btn blk" data-a="ir" data-v="publicar">Crear mi grupo</button></div>`}`;
}
const cuerpoPublicar = () => `<header class="v"><h1>Crear grupo</h1></header><form class="card" data-f="publicar">${campos(filtro)}
 <label>Punto de encuentro (descríbelo; no uses ubicación exacta de tu casa)<input name="punto" maxlength="80" required placeholder="Ej. frente a la farmacia"></label><p class="mut">Solo lo verá tu grupo cuando todos confirmen.</p>
 <label>Pasajeros en total, contándote<select name="cupo">${opc([['2', '2'], ['3', '3'], ['4', '4']], '4')}</select></label>
 ${yo.genero === 'mujer' ? '<label class="check"><input type="checkbox" name="soloMujeres"><span>Grupo solo entre mujeres (género declarado, sin verificar en la demo)</span></label>' : ''}<button class="btn blk">Publicar grupo</button></form>`;
async function cuerpoMis() {
  const r = await api('GET', '/mis'), a = r.viajes.filter(activo), h = r.viajes.filter(v => !activo(v));
  return `<header class="v"><h1>Mis viajes</h1></header>${a.map(tarjeta).join('') || '<p class="vacio">No tienes viajes activos.</p>'}${h.length ? '<h2>Historial</h2>' + h.map(tarjeta).join('') : ''}`;
}
async function cuerpoPerfil() {
  const r = await api('GET', '/mis');
  return `<header class="v"><h1>Perfil</h1></header><div class="card"><b>${esc(yo.nombre)}</b><p class="mut">Verificación universitaria: simulada. Datos personales guardados: apodo y género declarado.</p></div>
  <h2>Mis reportes</h2><div class="card">${r.reportes.map(x => `<div class="fila"><span>${esc(x.tipo)}</span><b>${esc(x.ref)}</b></div>`).join('') || '<p class="mut">Sin reportes.</p>'}</div>
  <h2>Acerca de</h2><div class="card mut">RutaComún · Idea y proyecto de Blanca Beatriz Flores Aycaya. Esta demostración usa un servidor propio con las reglas del producto; GPS, mapa, verificación real y app móvil están pendientes.</div>
  <button class="btn sec blk" data-a="landing">Ver la presentación</button><button class="btn rojo blk" data-a="borrar">Borrar mis datos y salir</button>`;
}
function guia(v) {
  const jefe = v.soyCreador, yoAcepte = v.aceptan && v.aceptan.includes(yo.id);
  let t = '';
  if (v.estado === 'PUBLISHED') t = !jefe ? 'Esperando que quien creó el grupo responda tu solicitud.' : v.solicitudes.length ? 'Paso 2 de 7 · Acepta la solicitud que llegó.' : v.miembros.length >= 2 ? 'Paso 3 de 7 · Ya son al menos 2: toca «Cerrar grupo».' : 'Paso 1 de 7 · Usa «Simular que alguien pide unirse» (más abajo) para probar a solas.';
  else if (v.estado === 'COORDINATING') t = !v.tarifa ? 'Paso 4 de 7 · Registra la tarifa que dijo el taxista, por ejemplo 10.' : !yoAcepte ? 'Paso 5 de 7 · Revisa tu parte y toca «Acepto pagar».' : 'Paso 5 de 7 · Faltan aceptaciones: usa «Simular aceptación» (más abajo).';
  else if (v.estado === 'CONFIRMED') t = jefe ? 'Paso 6 de 7 · Escribe el código que ves para iniciar el viaje.' : 'Todos aceptaron. Quien creó el grupo inicia el viaje con el código.';
  else if (v.estado === 'IN_PROGRESS') t = jefe ? 'Paso 7 de 7 · Toca «Finalizar viaje».' : 'Viaje en curso.';
  else if (v.estado === 'COMPLETED' && v.tarifa) {
    const mia = v.reparto[yo.id], ahorro = v.tarifa - mia;
    return `<div class="card guia"><b>¡Recorrido completo!</b><p>Pagaste <b>${soles(mia)}</b> en lugar de <b>${soles(v.tarifa)}</b>: un ahorro estimado de <b>${soles(ahorro)}</b> frente a hacer el mismo viaje solo.</p><p class="mut">Estimación con la tarifa registrada en esta demo; no es una cotización real de un taxista.</p></div>`;
  }
  return t ? `<div class="card guia"><span class="tag s">Guía de la demo</span><p>${esc(t)}</p></div>` : '';
}
async function cuerpoDetalle() {
  const v = await api('GET', '/viajes/' + sel), soy = v.soyMiembro, jefe = v.soyCreador;
  let h = `<header class="v"><button class="btn sec" data-a="ir" data-v="mis">‹ Mis viajes</button><h1 class="mt">Tu grupo</h1></header>
  <div class="card">${etiquetas(v)}${ruta(v)}<p class="mut">${fechaTxt(v.fecha)} · ${esc(v.hora)}</p>
  <p><b>Punto de encuentro:</b> ${v.punto ? esc(v.punto) : `<span class="mut">oculto hasta que el grupo confirme. Zona aproximada: ${esc(v.zona)}.</span>`}</p></div>`;
  if (soy) h += `<h2>Pasajeros (${v.miembros.length}/${v.cupo})</h2><div class="card">${v.miembros.map(m => `<div class="fila"><span>${esc(m.nombre)}${m.id === v.creador.id ? ' · creó el grupo' : ''}</span>${v.estado === 'COORDINATING' && v.tarifa ? (v.aceptan.includes(m.id) ? '<span class="tag ok">Aceptó</span>' : '<span class="tag">Pendiente</span>') : ''}</div>`).join('')}</div>`;
  if (v.estado === 'PUBLISHED') {
    if (jefe) {
      h += v.solicitudes.map(s => `<div class="card"><b>${esc(s.nombre)}</b> quiere unirse<div class="dos"><button class="btn" data-a="responder" data-q="${esc(s.id)}" data-ok="1">Aceptar</button><button class="btn rojo" data-a="responder" data-q="${esc(s.id)}" data-ok="0">Rechazar</button></div></div>`).join('');
      h += v.miembros.length >= 2 ? '<button class="btn blk" data-a="cerrar">Cerrar grupo</button>' : '<p class="mut">Cuando haya al menos 2 pasajeros podrás cerrar el grupo.</p>';
    } else if (v.solicitudPendiente) h += `<p>Solicitud enviada. ${esc(v.creador.nombre)} debe responder.</p><button class="btn sec blk" data-a="retirar">Retirar solicitud</button>`;
    else if (!soy && v.nMiembros < v.cupo) h += '<button class="btn blk" data-a="solicitar">Solicitar unirme</button>';
    else if (!soy) h += '<p class="mut">El grupo está completo.</p>';
  }
  if (soy) h += guia(v);
  if (soy && v.tarifa && v.estado !== 'CANCELLED') {
    const miParte = v.reparto[yo.id];
    h += `<h2>Tarifa registrada</h2><div class="card"><div class="grande">${soles(v.tarifa)}</div><p class="mut">Acordada con el taxista e ingresada por el grupo. RutaComún no la verifica ni cobra.</p>${v.miembros.map(m => `<div class="fila"><span>${esc(m.nombre)}</span><b>${soles(v.reparto[m.id])}</b></div>`).join('')}<p class="mut">Los céntimos que no se dividen los asume quien creó el grupo.</p>
    ${v.estado === 'COORDINATING' ? (v.aceptan.includes(yo.id) ? '<p><span class="tag ok">Ya aceptaste</span></p>' : `<button class="btn blk" data-a="aceptar" data-ver="${v.version}">Acepto pagar ${soles(miParte)}</button><p class="mut">Si no estás de acuerdo, registren otra tarifa o sal del grupo.</p>`) : ''}</div>`;
  }
  if (soy && ['COORDINATING', 'CONFIRMED'].includes(v.estado)) h += `<form class="card" data-f="tarifa"><label>${v.tarifa ? '¿Cambió la tarifa? Regístrala' : 'Tarifa total que dijo el taxista (S/)'}<input name="monto" inputmode="decimal" required placeholder="10.00"></label><button class="btn blk ${v.tarifa ? 'sec' : ''}">${v.tarifa ? 'Cambiar y pedir nueva aceptación' : 'Registrar tarifa'}</button></form>`;
  if (soy && v.estado === 'CONFIRMED') h += `<div class="card"><b>Código del viaje</b><div class="codigo">${esc(v.codigo)}</div><p class="mut">Compárenlo en persona. No reemplaza revisar quién sube ni la placa del taxi.</p>${jefe ? '<form data-f="iniciar"><label>Escribe el código para iniciar<input name="codigo" maxlength="6" autocapitalize="characters" required></label><button class="btn blk">Iniciar viaje</button></form>' : ''}</div>`;
  if (v.estado === 'IN_PROGRESS' && jefe) h += '<button class="btn blk" data-a="finalizar">Finalizar viaje</button>';
  if (soy && ['PUBLISHED', 'COORDINATING'].includes(v.estado) && jefe) {
    h += `<div class="card sim"><b>Simulación (personas ficticias)</b><p class="mut">Para probar el flujo a solas. Estas acciones las hacen personas ficticias, pasan por las mismas reglas del servidor y quedan marcadas en el registro.</p>
    ${v.estado === 'PUBLISHED' ? '<button class="btn sec blk" data-a="simular" data-que="solicitud">Simular que alguien pide unirse</button>' : ''}
    ${v.estado === 'COORDINATING' && v.tarifa ? '<button class="btn sec blk" data-a="simular" data-que="aceptar">Simular aceptación de las personas ficticias</button>' : ''}</div>`;
  }
  if (soy) {
    if (activo(v) && v.estado !== 'IN_PROGRESS') h += `<button class="btn rojo blk" data-a="salir">${jefe ? 'Cancelar el viaje' : 'Salir del grupo'}</button>`;
    h += `<form class="card" data-f="reporte"><b>Reportar una incidencia</b><label>Tipo<select name="tipo">${opc(['Alguien no llegó', 'Problema con la tarifa o el pago', 'Conducta inapropiada', 'Otro'].map(x => [x, x]), '')}</select></label><button class="btn sec blk">Registrar reporte</button><p class="mut">En la demo el reporte no se envía a nadie. En una emergencia, llama a la Policía (105).</p></form>
    <h2>Registro del viaje</h2><div class="card mut">${v.eventos.map(e => `<div class="fila"><span>${hora(e.t)} · ${esc(e.q)} ${esc(e.m)}</span></div>`).join('') || 'Sin eventos.'}</div>`;
  }
  return h;
}

async function pintar() {
  if (!yo) { $app.innerHTML = vistaPublica === 'registro' ? registro() : landing(); window.scrollTo(0, 0); return; }
  const mio = ++cargas;
  $app.innerHTML = '<div class="app"><div class="cargando">Cargando…</div></div>';
  try {
    const cuerpos = { inicio: cuerpoInicio, publicar: async () => cuerpoPublicar(), mis: cuerpoMis, perfil: cuerpoPerfil, detalle: cuerpoDetalle };
    const html = await cuerpos[vista]();
    if (mio !== cargas) return;
    $app.innerHTML = `<div class="app"><div class="demo"><b>DEMO · datos de prueba</b><button data-a="landing">Presentación</button></div>${html}</div>
    <nav class="nav">${[['inicio', 'Inicio'], ['publicar', 'Crear'], ['mis', 'Mis viajes'], ['perfil', 'Perfil']].map(([k, t]) => `<button data-a="ir" data-v="${k}" class="${vista === k ? 'on' : ''}">${t}</button>`).join('')}</nav>`;
  } catch (e) {
    if (e.estado === 401) return salirSesion();
    $app.innerHTML = `<div class="app"><div class="card vacio"><p>${esc(e.message)}</p><button class="btn blk" data-a="ir" data-v="inicio">Volver al inicio</button></div></div>`;
  }
}
let cargas = 0, vistaPublica = 'landing', armado = null;

async function iniciarApp() {
  if (token) { try { yo = await api('GET', '/yo'); filtro = { sentido: 'ida', zona: 'Salcedo', fecha: nextDia(yo.hoy), hora: '07:30' }; } catch { salirSesion(); return; } }
  pintar();
}
const nextDia = h => { const d = new Date(h + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, D = b.dataset;
  if (a === 'entrar') { if (yo) { vista = 'inicio'; pintar(); } else { vistaPublica = 'registro'; pintar(); } return; }
  if (a === 'landing') { const r = yo; yo = null; vistaPublica = 'landing'; await pintar(); yo = r; return; }
  if (a === 'ir') { vista = D.v; armado = null; pintar(); window.scrollTo(0, 0); return; }
  if (a === 'ver') { sel = D.id; vista = 'detalle'; pintar(); window.scrollTo(0, 0); return; }
  if (['salir', 'borrar'].includes(a)) { if (armado !== a) { armado = a; b.textContent = 'Toca otra vez para confirmar'; return; } armado = null; }
  const post = (ruta, cuerpo, ok) => intentar(() => api('POST', '/viajes/' + sel + '/' + ruta, cuerpo || {}), ok).then(r => { if (r) pintar(); return r; });
  if (a === 'borrar') { await intentar(() => api('POST', '/reiniciar-mi-sesion')); salirSesion(); vistaPublica = 'landing'; pintar(); return; }
  if (a === 'solicitar') return post('solicitar');
  if (a === 'retirar') return post('retirar');
  if (a === 'responder') return post('responder', { quien: D.q, acepta: D.ok === '1' });
  if (a === 'cerrar') return post('cerrar', {}, 'Grupo cerrado.');
  if (a === 'aceptar') return post('aceptar', { version: Number(D.ver) });
  if (a === 'finalizar') return post('finalizar', {}, 'Viaje finalizado.');
  if (a === 'simular') return post('simular', { que: D.que }, 'Simulación aplicada.');
  if (a === 'salir') { const r = await intentar(() => api('POST', '/viajes/' + sel + '/salir', {}), 'Listo.'); if (r) { vista = 'mis'; pintar(); } }
});
document.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target.dataset.f, d = Object.fromEntries(new FormData(e.target));
  if (f === 'registro') {
    const r = await intentar(() => api('POST', '/registro', { nombre: d.nombre, genero: d.genero })); if (!r) return;
    token = r.token; try { localStorage.setItem(KEY, token); } catch {} await iniciarApp(); return;
  }
  if (f === 'buscar') { filtro = d; pintar(); return; }
  if (f === 'publicar') { const r = await intentar(() => api('POST', '/viajes', d), 'Grupo publicado.'); if (r) { sel = r.id; vista = 'detalle'; pintar(); window.scrollTo(0, 0); } return; }
  const r = await intentar(() => api('POST', '/viajes/' + sel + '/' + ({ tarifa: 'tarifa', iniciar: 'iniciar', reporte: 'reporte' })[f], d),
    { tarifa: 'Todos deben aceptar la tarifa.', iniciar: 'Viaje iniciado.', reporte: 'Reporte guardado en la demo.' }[f]);
  if (r) pintar();
});
iniciarApp();
