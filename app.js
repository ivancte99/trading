{
const $ = i => document.getElementById(i), e = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const S = { ops: [], dias: {}, aj: null, not: null, listo: false, error: null, demo: null, vista: 'hoy', mes: null, periodo: '30', filtro: 'todas', ver: 40 };
let abierta = null, leidas = [], ajLleno = false;

// ---------- formato ----------
const num = (x, d = 2, min = 0) => (Object.is(x, -0) ? 0 : x).toLocaleString('es-ES', { minimumFractionDigits: min, maximumFractionDigits: d, useGrouping: 'always' });
const sim = () => ({ USD: '$', EUR: '€', GBP: '£' })[aj().moneda] || aj().moneda;
const din = (x, d = Math.abs(x) < 1000 ? 2 : 0) => { const r = +x.toFixed(d); return `${r < 0 ? '−' : ''}${num(Math.abs(r), d, d && r % 1 ? 2 : 0)}\u00a0${sim()}`; };
const res = (x, d) => (x > 0.004 ? '+' : '') + din(x, d);
const pc = (x, d = 1) => `${x < 0 ? '−' : ''}${num(Math.abs(x), d)}\u00a0%`;
const cl = x => x > 0.004 ? 'g' : x < -0.004 ? 'p' : '';
const hora = t => new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const deDia = d => { const [y, m, x] = d.split('-').map(Number); return new Date(y, m - 1, x); };
const largo = d => deDia(d).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const corto = t => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
const may = s => s[0].toUpperCase() + s.slice(1);
const hace = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'ahora mismo' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`; };
const dura = ms => { const m = Math.round(ms / 6e4); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const leeNum = i => { const v = parseFloat($(i).value); return Number.isFinite(v) ? v : null; };

// ---------- datos ----------
const ahora = () => Date.now();
const aj = () => C.vigentes(S.demo ? S.demo.ajustes : S.aj, ahora());
const ops = () => S.demo ? S.demo.ops : S.ops;
const est = () => C.estado(ops(), aj(), ahora());
const CAMPOS = ['estado', 'simbolo', 'lado', 'lotes', 'entrada', 'stop', 'objetivo', 'salida', 'riesgo', 't0', 't1', 'neto', 'setup', 'plan', 'errores', 'texto', 'ticket', 'origen', 'alta'];
const limpia = o => Object.fromEntries(CAMPOS.filter(k => o[k] != null && o[k] !== '').map(k => [k, o[k]]));

async function guardaOp(o) {
  if (S.demo) { const i = S.demo.ops.findIndex(x => x.id === o.id); if (i < 0) S.demo.ops.push({ ...limpia(o), id: 'n' + ahora() + Math.random() }); else S.demo.ops[i] = { ...limpia(o), id: o.id }; return pinta(); }
  Datos.guardaOp(o.id, limpia(o));
}
const falla = x => x?.code === 'lleno' ? 'No queda espacio en este navegador, o está en modo privado y no deja guardar.' : 'No se ha guardado. Vuelve a intentarlo.';
function trae() {
  const d = Datos.ver(); S.ops = Datos.ops(); S.aj = d.ajustes; S.dias = Object.fromEntries(Object.entries(d.dias).map(([k, x]) => [k, x.texto]));
}
function arranca() {
  S.listo = true; trae();
  Datos.escucha(q => { if (q === 'sync') { estadoSync(); if (S.vista !== 'ajuste') pinta(); return; } trae(); pinta(); });
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  Datos.sincroniza(); traeNoticias(); leePrecio();
  setInterval(() => { if (!document.hidden) leePrecio(); }, 15000);
  setInterval(() => { if (!document.hidden) { Datos.sincroniza(); traeNoticias(); } }, 120000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { Datos.sincroniza(); leePrecio(); if (!S.not || ahora() - S.not.t > 18e5) traeNoticias(); } });
}

// ---------- precio en directo (Coinbase) ----------
let px = null;
async function leePrecio() {
  try {
    const x = await (await fetch('https://api.exchange.coinbase.com/products/BTC-USD/stats', { cache: 'no-store' })).json(), p = +x.last, o = +x.open;
    if (p > 0) px = { p, c: o > 0 ? (p / o - 1) * 100 : null, t: ahora() };
  } catch {}
  pintaPrecio();
}
const vivo = () => px && ahora() - px.t < 9e4;
const flota = o => { const v = aj().contratos[o.simbolo]; return vivo() && v && o.lotes && o.entrada && /^(BTC|XBT)USD/.test(o.simbolo) ? (px.p - o.entrada) * (o.lado === 'compra' ? 1 : -1) * o.lotes * v : null; };
const tocado = o => vivo() && /^(BTC|XBT)USD/.test(o.simbolo) && ((o.stop && (o.lado === 'compra' ? px.p <= o.stop : px.p >= o.stop)) ? 'stop' : (o.objetivo && (o.lado === 'compra' ? px.p >= o.objetivo : px.p <= o.objetivo)) ? 'objetivo' : null);
function pintaPrecio() {
  $('precio').innerHTML = vivo() ? `<b>${num(px.p, 0)} $</b>${px.c != null ? `<small class="${cl(px.c)}">${px.c > 0 ? '+' : ''}${pc(px.c)}</small>` : ''}` : ''; $('precio').title = 'Bitcoin en Coinbase. El cambio es de las últimas 24 horas.';
  $('usaPrecio').hidden = !vivo();
  const ab = ops().filter(o => o.estado === 'abierta');
  for (const o of ab) { const q = document.querySelector(`[data-flota="${CSS.escape(o.id)}"]`), f = flota(o), t = tocado(o); if (!q) continue; if (f != null) { q.textContent = '≈ ' + res(f, 0); q.className = cl(f); } const w = q.closest('button').querySelector('[data-toca]'); w.textContent = t ? `El precio ya ha pasado tu ${t}. ¿Está cerrada?` : ''; }
  const fs = ab.map(flota), z = $('flotante'); if (z) z.textContent = ab.length && fs.every(x => x != null) ? `Abierto ahora: ≈ ${res(C.suma(fs), 0)}` : '';
}

// ---------- navegacion ----------
const V = { hoy: ['Hoy', 'M4 11l8-7 8 7v9h-5v-6H9v6H4z'], diario: ['Diario', 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4'], numeros: ['Números', 'M5 20v-7M12 20V5M19 20v-10'], noticias: ['Noticias', 'M4 5h13v14H6a2 2 0 01-2-2zM17 9h3v8a2 2 0 01-2 2M7 9h7M7 13h7'] };
const boton = k => `<button data-ir="${k}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${V[k][1]}"/></svg>${V[k][0]}</button>`;
$('nav').innerHTML = Object.keys(V).map(boton).join('');
$('pie').innerHTML = boton('hoy') + boton('diario') + `<button class="mas" data-nueva aria-label="Nueva operación"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button>` + boton('numeros') + boton('noticias');
const ruta = () => { const h = location.hash.slice(1); S.vista = V[h] || h === 'ajuste' ? h : 'hoy'; ajLleno = false; pinta(); scrollTo(0, 0); };
const ir = v => { if (location.hash === '#' + v) ruta(); else location.hash = v; };
addEventListener('hashchange', ruta);

// ---------- piezas ----------
const filaOp = o => `<li><button class="fila" data-op="${e(o.id)}"><span><b>${may(e(o.lado))} ${o.lotes ? num(o.lotes) + ' lotes' : ''}</b> <small>${e(o.simbolo)}</small><br><small>${corto(o.t1 || o.t0)}, ${hora(o.t1 || o.t0)}${o.setup ? ' · ' + e(o.setup) : ''}${o.errores?.length ? ' · ' + e(o.errores.join(', ')) : ''}</small>${o.estado === 'abierta' ? '<small class="p" data-toca style="display:block;font-weight:700;color:var(--loss)"></small>' : ''}</span>${o.estado === 'abierta'
  ? `<span class="v"><span data-flota="${e(o.id)}">Abierta</span><small>${o.riesgo ? 'arriesga ' + din(o.riesgo) : 'sin stop'}</small></span>`
  : `<span class="v ${cl(o.neto)}">${res(o.neto)}${o.r != null ? `<small class="dim">${o.r > 0 ? '+' : '−'}${num(Math.abs(o.r), 1)} R</small>` : ''}</span>`}</button></li>`;
const columnas = (xs, tip) => { const m = Math.max(...xs.map(x => Math.abs(x.neto)), 1); return `<div class="col">${xs.map(x => `<div class="${x.neto < 0 ? 'neg' : x.neto ? '' : 'cero'}" data-tip="${e(tip(x))}"><i style="height:${x.neto ? Math.max(3, Math.abs(x.neto) / m * 100) : 0}%"></i></div>`).join('')}</div>`; };
const barras = (xs, nombre) => { const m = Math.max(...xs.map(x => Math.abs(x.neto)), 1); return xs.map(x => `<div class="hb"><span>${e(nombre(x.k))}<small>${x.n} op. · ${pc(x.acierto, 0)}</small></span><div class="t"><i class="${x.neto < 0 ? 'neg' : ''}" style="width:${Math.abs(x.neto) / m * 50}%"></i></div><b>${res(x.neto, 0)}</b></div>`).join(''); };

function pinta() {
  document.querySelectorAll('[data-ir]').forEach(b => b.dataset.ir === S.vista ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  const er = Datos.est.error && Datos.sync(), copia = +(localStorage.getItem('ct-copia') || 0);
  const av = S.demo ? ['Estás viendo datos de ejemplo. Nada de esto se guarda.', 'Salir del ejemplo', 'data-demo'] : er && Datos.est.error !== 'red' ? [ERR[Datos.est.error] || ERR.red, 'Revisar', 'data-ir="ajuste"'] : !Datos.sync() && S.ops.length >= 5 && ahora() - copia > 7 * 864e5 ? ['Tus datos solo están en este dispositivo. Si se borra el navegador, se pierden.', 'Protegerlos', 'data-ir="ajuste"'] : null;
  $('aviso').hidden = !av;
  if (av) $('aviso').firstElementChild.innerHTML = `<span>${av[0]}</span>${av[1] ? `<button ${av[2]}>${av[1]}</button>` : ''}`;
  $('ajustes').hidden = S.vista !== 'ajuste';
  $('main').hidden = S.vista === 'ajuste';
  if (S.vista === 'ajuste') { if (!ajLleno && (S.listo || S.demo)) llenaAjustes(); return; }
  $('main').innerHTML = ({ hoy: vHoy, diario: vDiario, numeros: vNumeros, noticias: vNoticias })[S.vista]();
  if (S.vista === 'numeros') curva();
  pintaPrecio(); vigila();
}

// ---------- Hoy ----------
function vHoy() {
  const a = aj(), s = est(), conf = a.configurado, quedan = Math.max(0, s.limite - s.usado);
  const clase = s.bloqueo === 'limite' ? 'para' : s.realizado > .004 ? 'gana' : s.realizado < -.004 ? 'pierde' : '';
  const w = x => Math.min(100, x / (s.limite || 1) * 100);
  const der = !conf ? `<p class="q">Pon tus límites</p><p style="margin:10px 0 16px">Sin un máximo de pérdida al día no hay nada que controlar.</p><button class="b" style="background:#fff;color:#131513" data-ir="ajuste">Poner mis límites</button>`
    : `<p class="q">${s.bloqueo === 'limite' ? 'Para por hoy. Has llegado a tu límite.' : s.bloqueo === 'ops' ? 'No abras más. Has hecho todas las de hoy.' : `Hoy puedes perder ${din(quedan)} más`}</p>
      <div class="barra" role="img" aria-label="Límite usado: ${Math.round(w(s.usado))} %"><i style="width:${w(s.usado)}%"></i><i style="width:${w(Math.min(s.enRiesgo, quedan))}%"></i></div>
      <p>${din(s.usado)} perdidos de ${din(s.limite)}${s.enRiesgo ? `, y ${din(s.enRiesgo)} en juego en lo abierto` : ''}</p>
      <div class="fichas" aria-hidden="true">${Array.from({ length: Math.min(20, Math.max(a.maxOps, s.opsHoy)) }, (_, i) => `<i class="${i < s.opsHoy ? 'on' : ''}"></i>`).join('')}</div>
      <p>${s.opsHoy} de ${a.maxOps} operaciones${s.maxRiesgo ? `. En la siguiente, arriesga como mucho ${din(s.maxRiesgo)}` : ''}</p>`;
  const g = C.porDia(s.cerradas, a), sem = Array.from({ length: 7 }, (_, i) => { const k = C.mueve(s.hoy, i - 6); return { k, neto: g[k]?.neto || 0, n: g[k]?.ops || 0 }; }), ts = C.suma(sem.map(x => x.neto));
  const prox = (S.not?.eventos || []).filter(x => x.t > ahora() && x.t < ahora() + 3 * 864e5 && x.impacto !== 'festivo').slice(0, 3), sin = s.sinStop;
  const hoyOps = [...s.abiertas, ...[...s.deHoy].reverse()];
  return `<div class="hero ${clase}"><div class="w"><div><p>${may(largo(s.hoy))}</p><h1 class="n">${res(s.realizado, Math.abs(s.realizado) < 1000 && s.realizado % 1 ? 2 : 0)}</h1><p>${s.base > 0 && conf ? `${s.realizado > 0 ? '+' : ''}${pc(s.realizado / s.base * 100, 2)} · saldo ${din(s.saldo)}` : 'Resultado de las operaciones cerradas'}${s.abiertas.length && !sin ? `<br>Si saltan los stops abiertos, acabas en ${res(s.siStops)}` : ''}</p><p id="flotante"></p></div><div>${der}</div></div></div>
  ${sin ? `<div class="av"><div class="w"><b class="p">${sin === 1 ? 'Una operación abierta no tiene stop' : sin + ' operaciones abiertas no tienen stop'}.</b><span>Tu límite diario no cubre esa pérdida.</span></div></div>` : ''}
  <section class="w dos"><div><div class="cab"><h2>${s.abiertas.length ? 'Abiertas y de hoy' : 'Operaciones de hoy'}</h2></div>${hoyOps.length ? `<ul class="lista">${hoyOps.map(filaOp).join('')}</ul>` : ops().length
      ? `<div class="vacio"><h3>Hoy no has apuntado ninguna</h3><p class="dim">Antes de entrar, pon tu entrada y tu stop y te digo cuántos lotes caben.</p><div class="acc"><button class="b" data-nueva>Calcular y registrar</button></div></div>`
      : `<div class="vacio"><h3>Empieza con tu primera operación</h3><p class="dim">Apúntala antes de entrar, o sube una captura del historial de MT5 y se rellena sola.</p><div class="acc"><button class="b" data-nueva>Apuntar operación</button><button class="b s" data-demo>Ver un ejemplo</button></div></div>`}</div>
  <div><div class="cab"><h2>Últimos 7 días</h2><span class="tot ${cl(ts)}">${res(ts, 0)}</span></div>${columnas(sem, x => `${largo(x.k)}: ${res(x.neto)} en ${x.n} op.`)}
  <div class="ejes">${sem.map(x => `<span>${deDia(x.k).toLocaleDateString('es-ES', { weekday: 'short' })}<b>${x.n ? (x.neto > 0 ? '+' : x.neto < 0 ? '−' : '') + num(Math.abs(x.neto), 0) : '·'}</b></span>`).join('')}</div>
  ${prox.length ? `<h3 style="margin:26px 0 6px">Lo próximo que puede mover el precio</h3><ul class="lista">${prox.map(evento).join('')}</ul>` : ''}</div></section>`;
}
const evento = x => `<li class="fila"><span><b>${e(x.titulo)}</b><br><small>${may(new Date(x.t).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' }))}${x.impacto === 'festivo' ? '' : ', ' + hora(x.t)}${x.previsto ? ` · se espera ${e(x.previsto)}, antes ${e(x.anterior)}` : ''}</small></span><span class="imp ${x.impacto === 'alto' ? 'alta' : ''}">${x.impacto === 'festivo' ? 'Festivo' : 'Impacto ' + e(x.impacto)}</span></li>`;

// ---------- Diario ----------
function vDiario() {
  const a = aj(), s = est(), g = C.porDia(s.cerradas, a), m = S.mes ||= s.hoy.slice(0, 7), [y, mm] = m.split('-').map(Number);
  const ini = new Date(y, mm - 1, 1), n = new Date(y, mm, 0).getDate(), hueco = (ini.getDay() + 6) % 7, k = i => `${m}-${String(i).padStart(2, '0')}`;
  const del = Array.from({ length: n }, (_, i) => g[k(i + 1)]).filter(Boolean), tot = C.suma(del.map(d => d.neto)), mx = Math.max(...del.map(d => Math.abs(d.neto)), 1);
  let h = '', sem = 0, so = 0;
  for (let i = 0; i < Math.ceil((hueco + n) / 7) * 7; i++) {
    const d = i - hueco + 1, x = g[k(d)], v = d > 0 && d <= n;
    if (v && x) { sem += x.neto; so += x.ops; }
    h += v ? `<button class="d ${k(d) === s.hoy ? 'hoy' : ''}" data-dia="${k(d)}" aria-label="${largo(k(d))}: ${x ? `${res(x.neto)}, ${x.ops} operaciones` : 'sin operaciones'}" style="${x ? `background:color-mix(in srgb,var(--${x.neto < 0 ? 'loss' : 'win'}) ${16 + 34 * Math.abs(x.neto) / mx}%,var(--bg))` : ''}"><small>${d}${x?.pasado ? ' · límite' : ''}</small>${x ? `<span><b><span class="lg">${res(x.neto, 0)}</span><span class="cr">${x.neto < 0 ? '−' : '+'}${Math.abs(x.neto) >= 9999.5 ? num(Math.abs(x.neto) / 1000, 0) + 'k' : Math.round(Math.abs(x.neto))}</span></b><br><span class="o">${x.ops} op.</span></span>` : ''}</button>` : '<span class="d f"></span>';
    if (i % 7 === 6) { h += `<div class="sem">${so ? `<small>Semana</small><b class="${cl(sem)}">${res(sem, 0)}</b>` : ''}</div>`; sem = so = 0; }
  }
  const F = { todas: ['Todas', () => 1], gana: ['Ganadas', o => o.neto > 0], pierde: ['Perdidas', o => o.neto < 0], sin: ['Sin anotar', o => !o.plan] };
  const xs = [...s.abiertas, ...[...s.cerradas].reverse()].filter(F[S.filtro][1]);
  return `<section class="w"><div class="cab"><div class="mes"><button data-mes="-1" aria-label="Mes anterior">‹</button><h2>${may(ini.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }))}</h2><button data-mes="1" aria-label="Mes siguiente">›</button></div>
  <div><span class="tot ${cl(tot)}">${res(tot, 0)}</span> <span class="dim">${del.filter(d => d.neto > 0).length} días en verde de ${del.length}</span></div></div>
  <div class="cal cab7">${['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom', ''].map(x => `<span>${x}</span>`).join('')}</div><div class="cal">${h}</div></section>
  <section class="w"><div class="cab"><h2>Operaciones</h2><div class="chips">${Object.entries(F).map(([q, v]) => `<button data-filtro="${q}" aria-pressed="${q === S.filtro}">${v[0]}</button>`).join('')}</div></div>
  ${xs.length ? `<ul class="lista">${xs.slice(0, S.ver).map(filaOp).join('')}</ul>${xs.length > S.ver ? `<div class="acc"><button class="b s" data-mas>Ver más (${xs.length - S.ver})</button></div>` : ''}` : '<div class="vacio"><p>No hay operaciones con este filtro.</p></div>'}</section>`;
}

// ---------- Numeros ----------
const PER = { 7: '7 días', mes: 'Este mes', 30: '30 días', 90: '90 días', todo: 'Todo' };
let pts = [];
function vNumeros() {
  const a = aj(), s = est(), d = C.desde(S.periodo, s.hoy), xs = s.cerradas.filter(o => o.dia >= d), g = C.porDia(s.cerradas, a);
  const t = C.stats(xs, Object.fromEntries(Object.entries(g).filter(([k]) => k >= d)), a);
  const chips = `<div class="chips">${Object.entries(PER).map(([k, v]) => `<button data-per="${k}" aria-pressed="${k === S.periodo}">${v}</button>`).join('')}</div>`;
  if (!t) return `<section class="w"><div class="cab"><h2>Tus números</h2>${chips}</div><div class="vacio"><h3>No hay operaciones cerradas en este periodo</h3><p class="dim">Elige otro periodo o apunta la primera.</p></div></section>`;
  pts = t.curva;
  const c = (n, v, x, k = '') => `<div><dt>${n}</dt><dd><span class="${k}">${v}</span><small>${x}</small></dd></div>`;
  const N = { mal: 'Ojo aquí', ojo: 'Prudencia', bien: 'Bien' }, SEM = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const ho = t.porHora.filter(x => x.n), h0 = ho[0].k, h1 = ho.at(-1).k, hs = t.porHora.slice(h0, h1 + 1), paso = Math.ceil(hs.length / 9);
  return `<section class="w"><div class="cab"><h2>Tus números</h2>${chips}</div><dl class="cif" style="margin:0">
  ${c('Resultado', res(t.neto, 0), `${t.n} operaciones en ${t.dias} días`, cl(t.neto))}${c('Aciertos', pc(t.acierto, 0), t.equilibrio != null && t.perdidas && t.ganadas ? `necesitas ${pc(t.equilibrio, 0)} para no perder` : `${t.ganadas} ganadas`)}
  ${c('Media por operación', res(t.media), t.rMedia != null ? `${t.rMedia < 0 ? '−' : ''}${num(Math.abs(t.rMedia), 2)} veces lo arriesgado` : 'comisiones incluidas', cl(t.media))}${c('Factor de beneficio', t.factor != null ? num(t.factor, 2) : '—', 'ganado por cada 1 perdido')}
  ${c('Peor bache', din(-t.caida, 0), 'desde tu máximo hasta el mínimo siguiente')}${c('Peor racha', t.peorRacha + ' seguidas', 'operaciones perdidas')}
  ${c('Ganadora y perdedora', t.ratio != null ? num(t.ratio, 2) + ' a 1' : '—', `${din(t.mg, 0)} frente a ${din(t.mp, 0)}`)}${c('Mejor y peor día', `${res(t.mejor, 0)}`, `peor: ${res(t.peor, 0)}`)}</dl></section>
  <section class="w"><div class="cab"><h2>Lo que dicen</h2></div><ul class="lec">${C.lecturas(xs, t, a, res, pc).map(([k, x]) => `<li class="${k}"><b>${N[k]}</b><span>${e(x)}</span></li>`).join('')}</ul></section>
  <section class="w"><div class="cab"><h2>Resultado acumulado</h2></div><svg id="curva" role="img" aria-label="Resultado acumulado: termina en ${res(t.neto, 0)}"></svg></section>
  <section class="w dos"><div><h2>Según el orden en el día</h2><p class="dim" style="margin:4px 0 10px">Si a partir de la tercera todo es rojo, te sobran operaciones.</p>${barras(t.porOrden.filter(x => x.n), k => k === 5 ? '5.ª o más' : k + '.ª del día')}</div>
  <div><h2>Según el día</h2><p class="dim" style="margin:4px 0 10px">Con pocas operaciones por día, no saques conclusiones.</p>${barras(t.porSemana.filter(x => x.n), k => SEM[k])}</div>
  <div><h2>Según el motivo de entrada</h2><div style="margin-top:10px">${barras([...t.porSetup].reverse(), k => k)}</div></div>
  <div><h2>Lo que te cuestan los errores</h2><div style="margin-top:10px">${t.porError.length ? barras(t.porError, k => k) : '<p class="dim">Marca los errores en cada operación y aquí verás cuánto te cuesta cada uno.</p>'}</div></div></section>
  <section class="w"><div class="cab"><h2>Según la hora de entrada</h2></div>${columnas(hs, x => `${x.k}:00: ${res(x.neto)} en ${x.n} op.`)}<div class="ejes">${hs.map((x, i) => `<span>${i % paso ? '' : x.k + ' h'}</span>`).join('')}</div></section>`;
}
function curva() {
  const g = $('curva'); if (!g) return;
  const W = g.clientWidth, H = 260, ys = [0, ...pts.map(p => p[1])], a = Math.min(...ys), b = Math.max(...ys), r = (b - a) || 1, bruto = r / 3, p10 = 10 ** Math.floor(Math.log10(bruto)), paso = [1, 2, 5, 10].map(x => x * p10).find(x => x >= bruto);
  const lo = Math.floor(a / paso) * paso, hi = Math.ceil(b / paso) * paso || paso, M = 64, X = i => M + (W - M - 10) * i / Math.max(1, pts.length), Y = v => 12 + (H - 42) * (hi - v) / (hi - lo);
  const all = [[null, 0], ...pts], L = all.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join(''), fin = pts.at(-1), col = fin[1] < 0 ? 'var(--loss)' : 'var(--win)';
  let ej = ''; for (let v = lo; v <= hi + 1e-9; v += paso) ej += `<line x1="${M}" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" stroke="${Math.abs(v) < 1e-9 ? 'var(--dim)' : 'var(--line)'}"/><text x="${M - 10}" y="${Y(v) + 4}" text-anchor="end">${(v < -1e-9 ? '−' : '') + num(Math.abs(v), 0)}</text>`;
  g.innerHTML = `${ej}<path d="${L}L${X(pts.length)} ${Y(0)}L${M} ${Y(0)}Z" fill="${col}" opacity=".12"/><path d="${L}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${X(pts.length)}" cy="${Y(fin[1])}" r="5" fill="${col}" stroke="var(--bg)" stroke-width="2"/><text x="${M}" y="${H - 6}">${corto(pts[0][0])}</text><text x="${W}" y="${H - 6}" text-anchor="end">${corto(fin[0])}</text><line id="cruz" y1="8" y2="${H - 30}" stroke="var(--ink)" hidden/>`;
  g.onpointermove = ev => { const i = Math.max(1, Math.min(pts.length, Math.round((ev.clientX - g.getBoundingClientRect().left - M) / (W - M - 10) * pts.length))), c = $('cruz'); c.removeAttribute('hidden'); c.setAttribute('x1', X(i)); c.setAttribute('x2', X(i)); tip(`${corto(pts[i - 1][0])}: ${res(pts[i - 1][1])}`, ev); };
  g.onpointerleave = () => { $('cruz')?.setAttribute('hidden', ''); $('tip').hidden = true; };
}
const ro = new ResizeObserver(() => curva()); ro.observe($('main'));
function tip(t, ev) { const q = $('tip'); q.textContent = t; q.hidden = false; q.style.left = Math.min(innerWidth - q.offsetWidth - 8, Math.max(8, ev.clientX - q.offsetWidth / 2)) + 'px'; q.style.top = Math.max(8, ev.clientY - q.offsetHeight - 16) + 'px'; }
for (const x of ['pointermove', 'pointerdown']) document.addEventListener(x, ev => { const d = ev.target.closest?.('[data-tip]'); if (d) tip(d.dataset.tip, ev); else if (!ev.target.closest?.('#curva')) $('tip').hidden = true; });

// ---------- Noticias ----------
let notErr = '', tema = 'clave';
async function traeNoticias() {
  const m = location.hostname.match(/^([\w-]+)\.github\.io$/i), rep = m && (location.pathname.split('/')[1] || location.hostname);
  try {
    const q = await fetch(m ? `https://raw.githubusercontent.com/${m[1]}/${rep}/noticias/noticias.json` : 'noticias.json', { cache: 'no-store' });
    if (!q.ok) throw 0; const j = await q.json();
    S.not = { t: j.t * 1000, articulos: j.articulos || [], miedo: j.miedo || [], fallan: j.fallan || [], eventos: (j.calendario || []).map(x => ({ ...x, t: x.t * 1000 })) }; notErr = '';
  } catch { notErr = 'x'; }
  if (S.vista === 'noticias' || S.vista === 'hoy') { const y = scrollY; pinta(); scrollTo(0, y); }
}
function vNoticias() {
  const n = S.not;
  if (!n) return `<section class="w"><div class="cab"><h2>Noticias de bitcoin</h2></div><div class="vacio"><p>${notErr ? 'Todavía no hay noticias. Aparecen unos minutos después de poner la página en GitHub, si está activado el paso de «Noticias» de la guía.' : 'Cargando…'}</p></div></section>`;
  const T = { clave: ['Bitcoin y macro', x => x.temas?.some(t => ['Bitcoin', 'ETF', 'Macro'].includes(t))], reg: ['Regulación', x => x.temas?.includes('Regulación')], seg: ['Seguridad', x => x.temas?.includes('Seguridad')], todo: ['Todo', () => 1] };
  const xs = n.articulos.filter(T[tema][1]).slice(0, 30), ev = n.eventos.filter(x => x.t > ahora() - 36e5), mi = n.miedo, m = mi.at(-1), viejo = ahora() - n.t > 3 * 36e5;
  const N = v => v < 25 ? 'Miedo extremo' : v < 45 ? 'Miedo' : v < 56 ? 'Neutral' : v < 76 ? 'Codicia' : 'Codicia extrema';
  return `<section class="w"><div class="cab"><div><h2>Noticias de bitcoin</h2><p class="dim">Actualizadas ${hace(n.t)}${viejo ? '. Llevan un rato sin renovarse' : ''}${n.fallan.length ? `. Hoy no responde ${e(n.fallan.join(' ni '))}` : ''}</p></div><div class="chips">${Object.entries(T).map(([k, v]) => `<button data-tema="${k}" aria-pressed="${k === tema}">${v[0]}</button>`).join('')}</div></div></section>
  <section class="w dos" style="padding-top:0"><div class="not">${xs.length ? `<ul class="lista">${xs.map(x => `<li><a ${/^https?:\/\//.test(x.url || '') ? `href="${e(x.url)}"` : ''} target="_blank" rel="noopener noreferrer"><h3>${e(x.titulo)}</h3><small class="dim">${e(x.fuente)} · ${hace(x.t * 1000)}${x.idioma === 'en' ? ' · en inglés' : ''}</small></a></li>`).join('')}</ul>` : '<p class="dim">No hay titulares de este tema en los últimos tres días.</p>'}</div>
  <div>${m ? `<h2>Ánimo del mercado</h2><p class="tot" style="margin:8px 0 2px">${m.v} de 100: ${N(m.v).toLowerCase()}</p><p class="dim">Últimos ${mi.length} días. No sirve como señal de entrada.</p><div class="col" style="height:90px;margin:12px 0 30px">${mi.map(x => `<div data-tip="${corto(x.t * 1000)}: ${+x.v}, ${N(x.v).toLowerCase()}" style="grid-template-rows:1fr"><i style="height:${+x.v}%;background:var(--ink)"></i></div>`).join('')}</div>` : ''}
  <h2 style="margin-bottom:12px">Datos económicos de esta semana</h2>${ev.length ? `<ul class="lista">${ev.map(evento).join('')}</ul>` : '<p class="dim">No quedan datos importantes de EE. UU. esta semana.</p>'}<p class="dim" style="margin-top:14px"><small>Horas de tu dispositivo. Los datos de impacto alto suelen ensanchar el spread y saltarse stops.</small></p></div></section>`;
}

// ---------- aviso de limite ----------
function vigila() {
  if (S.demo || !S.listo) return;
  const s = est(), k = 'parado-' + s.hoy; let visto = null;
  document.title = (s.bloqueo === 'limite' ? 'PARA · ' : '') + 'Control de trading';
  try { visto = localStorage.getItem(k); } catch {}
  if (s.bloqueo !== 'limite' || visto || S.parado === k || $('dStop').open) return;
  $('stopTxt').textContent = `Hoy llevas ${res(s.realizado)} y tu límite es ${din(s.limite)}. No abras nada más. ${s.abiertas.length ? `Tienes ${s.abiertas.length === 1 ? 'una operación abierta' : s.abiertas.length + ' operaciones abiertas'}: decide qué haces con ${s.abiertas.length === 1 ? 'ella' : 'ellas'} antes de irte.` : 'Mañana empiezas de cero.'}`;
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  $('dStop').showModal();
}
$('stopOk').onclick = () => { S.parado = 'parado-' + est().hoy; try { localStorage.setItem(S.parado, '1'); } catch {} $('dStop').close(); };

// ---------- nueva operacion ----------
const modo = () => document.querySelector('[name=modo]:checked').value, dato = n => document.querySelector(`[name=${n}]:checked`)?.value;
const err = (i, t) => { $(i).textContent = t || ''; $(i).hidden = !t; };
const opciones = (id, xs, v) => { $(id).innerHTML = `<option value="">Sin anotar</option>` + [...new Set([...xs, ...(v ? [v] : [])])].map(x => `<option>${e(x)}</option>`).join(''); $(id).value = v || ''; };
const simbolo = () => $('nSimbolo').value.trim().toUpperCase() || 'BTCUSD';
function calc() {
  const en = leeNum('nEntrada'), st = leeNum('nStop'), v = leeNum('nValor'), a = aj(), s = est(), o = $('nSalida');
  let lo = leeNum('nLotes'); const ob = leeNum('nObjetivo');
  o.classList.remove('mal');
  if (!a.configurado) { o.innerHTML = 'Pon primero tus límites en Ajustes para saber cuántos lotes caben.'; if (!en || !st || en === st) return null; }
  if (s.bloqueo) { o.classList.add('mal'); o.innerHTML = `<strong>0 lotes</strong>${s.bloqueo === 'limite' ? 'Has llegado a tu límite de pérdida de hoy.' : `Ya has hecho tus ${a.maxOps} operaciones de hoy.`} Mañana más.`; if (!en || !st || en === st) return null; }
  if (!en || !st || en === st) { if (a.configurado) o.innerHTML = `Pon entrada y stop. Puedes arriesgar hasta <b>${din(s.maxRiesgo)}</b>.`; return null; }
  if (!(v > 0)) { o.innerHTML = 'Falta el valor del lote de este símbolo. Está justo debajo.'; document.querySelector('[data-solo=entro]').open = true; return null; }
  const t = C.talla(en, st, v, s.maxRiesgo), lado = st < en ? 'compra' : 'venta', prop = lo != null; lo ??= t.lotes;
  const ri = lo * t.porLote, pasa = ri > s.maxRiesgo + 1e-6, malOb = ob && (lado === 'compra' ? ob <= en : ob >= en);
  if (a.configurado && !s.bloqueo) {
    o.classList.toggle('mal', pasa);
    o.innerHTML = t.lotes ? `<strong>${num(t.lotes, 2, 2)} lotes como mucho</strong>${may(lado)}. ${pasa ? `Con ${num(lo)} lotes pierdes ${din(ri)} si salta el stop: te pasas por ${din(ri - s.maxRiesgo)}.` : `Si salta el stop pierdes ${din(ri)}${prop ? ` con ${num(lo)} lotes` : ''}.`}${ob && !malOb && lo ? ` En tu objetivo ganas ${din(Math.abs(ob - en) * v * lo)}, ${num(Math.abs(ob - en) / Math.abs(en - st), 1)} veces lo que arriesgas.` : ''}${malOb ? ' El objetivo está en el lado equivocado.' : ''}`
      : `<strong>No cabe</strong>Con ese stop, el mínimo de 0,01 lotes ya arriesga ${din(t.porLote * .01)} y te quedan ${din(s.maxRiesgo)}.`;
  }
  return { en, st, v, lado, lo, ri, pasa: pasa || !!s.bloqueo, ob: malOb ? null : ob };
}
function modos() {
  const m = modo();
  document.querySelectorAll('[data-modo]').forEach(d => d.hidden = d.dataset.modo !== m);
  document.querySelector('[data-comun]').hidden = m === 'captura'; document.querySelector('[data-solo]').hidden = m !== 'entro';
  botonNueva(); err('nErr');
}
function botonNueva() { const m = modo(), c = m === 'entro' ? calc() : null, b = $('nGuardar'), n = document.querySelectorAll('#leidas [type=checkbox]:checked').length; b.disabled = leyendo || (m === 'captura' && !leidas.length && !$('fotos').files.length); b.textContent = m === 'entro' ? (c?.pasa && aj().configurado ? 'Registrar aunque me paso' : 'Registrar entrada') : m === 'cerrada' ? 'Guardar operación' : leyendo ? 'Leyendo la captura…' : leidas.length ? `Guardar ${n} ${n === 1 ? 'operación' : 'operaciones'}` : 'Leer captura'; }
function abreNueva() {
  const a = aj(), v = $('nSetup').value; opciones('nSetup', a.setups, v);
  if (!$('nValor').value) $('nValor').value = a.contratos[simbolo()] ?? '';
  const d = a.desfase ?? C.desfaseHabitual(ahora());
  $('desfase').innerHTML = Array.from({ length: 27 }, (_, i) => i - 12).map(i => `<option value="${i}">${i === 0 ? 'Misma hora' : (i > 0 ? '+' : '−') + Math.abs(i) + ' h'}</option>`).join(''); $('desfase').value = Math.round(d);
  modos(); $('dNueva').showModal();
}
$('usaPrecio').onclick = () => { if (px) { $('nEntrada').value = Math.round(px.p); botonNueva(); } };
$('nSimbolo').onchange = () => { $('nValor').value = aj().contratos[simbolo()] ?? ''; botonNueva(); };
$('fNueva').addEventListener('input', ev => { if (ev.target.dataset.neto) { const v = parseFloat(ev.target.value.replace(/\s/g, '').replace('−', '-').replace(',', '.')), x = leidas[ev.target.dataset.neto]; x.neto = Number.isFinite(v) ? v : null; ev.target.className = cl(x.neto || 0); if (x.neto != null) $('lee' + ev.target.dataset.neto).checked = true; botonNueva(); return; } if (ev.target.name === 'modo') modos(); else botonNueva(); });
$('fotos').onchange = () => { leidas = []; $('leidas').innerHTML = ''; botonNueva(); };
$('desfase').onchange = () => { if (leidas.length) pintaLeidas(); };
const reinicia = () => { for (const i of ['nEntrada', 'nStop', 'nLotes', 'nObjetivo', 'cNeto', 'cCuando', 'cRiesgo', 'fotos']) $(i).value = ''; $('nSetup').value = ''; $('cGano').checked = $('cPierdo').checked = false; leidas = []; $('leidas').innerHTML = ''; };

let leyendo = false;
async function leeCaptura() {
  leyendo = true; err('nErr'); botonNueva();
  try {
    leidas = await Captura.lee([...$('fotos').files], aj().contratos, (i, n) => { $('nGuardar').textContent = n > 1 ? `Leyendo ${i} de ${n}…` : 'Leyendo la captura…'; });
    if (!leidas.length) err('nErr', 'No veo operaciones cerradas en esa captura. Usa la pestaña Posiciones del historial de MT5.');
    pintaLeidas();
  } catch (x) { console.error(x); err('nErr', 'No he podido leer la captura. La primera vez hace falta conexión para cargar el lector.'); }
  leyendo = false; botonNueva();
}
function pintaLeidas() {
  const d = +$('desfase').value, fut = [];
  leidas.forEach(x => {
    x.t1 = C.horaBroker(x.cierra, d); x.t0 = C.horaBroker(x.abre, d) || x.t1; x.neto = x.bruto == null ? null : Math.round((x.bruto + x.extra) * 100) / 100;
    if (x.t1 > ahora() + 12e4) fut.push(x);
    x.par = C.emparejar(x, ops());
    const mov = x.entrada && x.salida ? Math.abs(x.salida - x.entrada) : 0;
    x.riesgo = x.stop && mov && x.bruto && (x.lado === 'compra' ? x.stop < x.entrada : x.stop > x.entrada) ? Math.abs(x.entrada - x.stop) * Math.abs(x.bruto / mov) : null;
  });
  $('leidas').innerHTML = leidas.map((x, i) => `<div class="lf"><input type="checkbox" id="lee${i}" aria-label="Guardar" ${x.par.tipo === 'repetida' || !x.t1 || x.avisos.some(q => !q.startsWith('he')) ? '' : 'checked'} ${x.t1 ? '' : 'disabled'}><label for="lee${i}"><b>${may(x.lado)} ${x.lotes ? num(x.lotes) : ''} ${e(x.simbolo)}</b><br><small class="dim">${corto(x.t1)}, ${hora(x.t1)}${x.par.tipo === 'repetida' ? ' · ya la tenías' : x.par.tipo === 'cierra' ? ' · cierra la que tienes abierta' : ''}</small>${x.avisos.length ? `<br><small class="p">${may(x.avisos.join('; '))}</small>` : ''}</label><input id="ln${i}" data-neto="${i}" aria-label="Resultado" type="text" inputmode="text" value="${x.neto == null ? '' : num(x.neto).replace(/\./g, '')}" class="${cl(x.neto || 0)}"></div>`).join('');
  err('nErr', fut.length ? 'Hay cierres en el futuro: el desfase con el reloj de MT5 no es correcto.' : '');
  botonNueva();
}
$('fNueva').onsubmit = async ev => {
  ev.preventDefault(); err('nErr'); const m = modo(), a = aj(), b = $('nGuardar');
  try {
    if (m === 'captura') {
      if (!leidas.length) return await leeCaptura();
      const xs = leidas.filter((x, i) => $('lee' + i).checked);
      if (!xs.length) return err('nErr', 'Marca al menos una operación.');
      if (xs.some(x => x.neto == null)) return err('nErr', 'Falta el resultado en alguna de las marcadas.');
      b.disabled = true;
      for (const x of xs) { const v = x.par.op && x.par.tipo === 'cierra' ? x.par.op : {}; await guardaOp({ alta: ahora(), ...v, estado: 'cerrada', simbolo: x.simbolo, lado: x.lado, lotes: x.lotes, entrada: x.entrada, salida: x.salida, stop: v.stop || x.stop, objetivo: v.objetivo || x.objetivo, riesgo: v.riesgo || x.riesgo, t0: x.abre ? x.t0 : v.t0 || x.t0, t1: x.t1, neto: x.neto, ticket: x.ticket, origen: 'captura' }); x.par = { tipo: 'repetida' }; }
      const d = +$('desfase').value; if (!S.demo && d !== a.desfase) Datos.guardaAjustes({ ...aj(), desfase: d });
    } else if (m === 'entro') {
      const c = calc();
      if (!c) return err('nErr', 'Pon el precio de entrada y el stop.');
      if (!(c.lo > 0)) return err('nErr', 'Pon cuántos lotes has abierto.');
      b.disabled = true;
      await guardaOp({ alta: ahora(), estado: 'abierta', simbolo: simbolo(), lado: c.lado, lotes: c.lo, entrada: c.en, stop: c.st, objetivo: c.ob, riesgo: Math.round(c.ri * 100) / 100, t0: ahora(), setup: $('nSetup').value, errores: c.pasa && a.configurado ? ['Tamaño excesivo'] : [], origen: 'mano' });
      if (!S.demo && a.contratos[simbolo()] !== c.v) Datos.guardaAjustes({ ...a, contratos: { ...a.contratos, [simbolo()]: c.v } });
    } else {
      const n = leeNum('cNeto'), sg = +dato('cSigno'), t = $('cCuando').value ? new Date($('cCuando').value).getTime() : ahora();
      if (!sg) return err('nErr', 'Di si ganaste o perdiste.');
      if (n == null || n < 0) return err('nErr', 'Pon cuánto, sin signo.');
      if (t > ahora() + 6e4) return err('nErr', 'La hora de cierre está en el futuro.');
      b.disabled = true;
      await guardaOp({ alta: ahora(), estado: 'cerrada', simbolo: simbolo(), lado: dato('cLado'), t0: t, t1: t, neto: sg * n, riesgo: leeNum('cRiesgo'), setup: $('nSetup').value, origen: 'mano' });
    }
    reinicia(); $('dNueva').close(); pinta();
  } catch (x) { err('nErr', falla(x)); } finally { botonNueva(); }
};

// ---------- detalle ----------
const paraCampo = t => t ? new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';
function abreOp(id) {
  const o = C.preparar(ops(), aj()).find(x => x.id === id); if (!o) return; abierta = ops().find(x => x.id === id);
  const ab = o.estado === 'abierta', a = aj(), signo = v => { $('oGano').checked = v > 0; $('oPierdo').checked = v < 0; $('oNeto').value = v ? Math.round(Math.abs(v) * 100) / 100 : v === 0 ? 0 : ''; };
  $('tOp').textContent = ab ? 'Operación abierta' : `${may(o.lado)} de ${o.simbolo}`;
  $('opInfo').textContent = [ab && `${may(o.lado)} de ${o.simbolo}`, o.lotes && num(o.lotes) + ' lotes', o.entrada && `entrada ${num(o.entrada)}`, o.salida && `salida ${num(o.salida)}`, o.stop && `stop ${num(o.stop)}`, o.objetivo && `objetivo ${num(o.objetivo)}`, o.riesgo && `riesgo ${din(o.riesgo)}`, o.r != null && `${num(o.r, 2)} R`, o.t1 > o.t0 && `duró ${dura(o.t1 - o.t0)}`].filter(Boolean).join(' · ');
  $('opLeg').textContent = ab ? '¿Ya la has cerrado?' : 'Resultado'; $('oAhora').hidden = !ab;
  const gan = ab && o.objetivo && o.riesgo ? Math.abs(o.objetivo - o.entrada) / Math.abs(o.entrada - o.stop) * o.riesgo : 0;
  $('opRapido').innerHTML = ab ? (o.riesgo ? `<button type="button" data-r="${-o.riesgo}">Saltó el stop</button>` : '') + (gan ? `<button type="button" data-r="${gan}">Llegó al objetivo</button>` : '') + '<button type="button" data-r="0">Quedó en cero</button>' : '';
  $('opRapido').onclick = ev => { const r = ev.target.dataset.r; if (r != null) signo(+r); };
  signo(ab ? null : o.neto); $('oCuando').value = ab ? '' : paraCampo(o.t1); $('oCuando').dataset.era = $('oCuando').value;
  opciones('oSetup', a.setups, o.setup); $('oSi').checked = o.plan === 'si'; $('oNo').checked = o.plan === 'no'; $('oTexto').value = o.texto || '';
  $('oErrores').innerHTML = [...new Set([...a.errores, ...(o.errores || [])])].map((x, i) => `<label><input type="checkbox" id="er${i}" value="${e(x)}" ${o.errores?.includes(x) ? 'checked' : ''}>${e(x)}</label>`).join('');
  $('oBorrar').textContent = 'Borrar'; err('oErr'); $('dDia').close(); $('dOp').showModal(); $('dOp').scrollTop = 0;
}
$('fOp').onsubmit = async ev => {
  ev.preventDefault(); err('oErr'); const o = { ...abierta }, n = leeNum('oNeto'), sg = +dato('oSigno') || 0, cu = $('oCuando').value;
  if (n != null) {
    if (n && !sg) return err('oErr', 'Di si ganaste o perdiste.');
    o.neto = n ? sg * Math.abs(n) : 0;
    if (cu !== $('oCuando').dataset.era || !o.t1) o.t1 = cu ? new Date(cu).getTime() : ahora();
    if (o.t1 > ahora() + 6e4) return err('oErr', 'La hora de cierre está en el futuro.');
    if (o.t1 < o.t0) o.t1 = Math.max(o.t1, abierta.estado === 'abierta' ? o.t0 : o.t1);
    if (o.t0 > o.t1) o.t0 = o.t1;
    o.estado = 'cerrada';
  } else if (o.estado === 'cerrada') return err('oErr', 'Falta el resultado.');
  Object.assign(o, { setup: $('oSetup').value, plan: dato('oPlan') || '', errores: [...document.querySelectorAll('#oErrores :checked')].map(x => x.value), texto: $('oTexto').value.trim() });
  $('oGuardar').disabled = true;
  try { await guardaOp(o); $('dOp').close(); pinta(); } catch (x) { err('oErr', falla(x)); } $('oGuardar').disabled = false;
};
$('oBorrar').onclick = async () => {
  if ($('oBorrar').textContent === 'Borrar') return $('oBorrar').textContent = 'Toca otra vez para borrar';
  try { if (S.demo) S.demo.ops = S.demo.ops.filter(x => x.id !== abierta.id); else Datos.borraOp(abierta.id); $('dOp').close(); pinta(); } catch (x) { err('oErr', falla(x)); }
};
let diaSel = null;
function abreDia(k) {
  diaSel = k; const s = est(), xs = s.cerradas.filter(o => o.dia === k), t = C.suma(xs.map(o => o.neto));
  $('tDia').textContent = may(largo(k)); $('diaTot').textContent = xs.length ? res(t) : 'Sin operaciones'; $('diaTot').className = 'tot ' + cl(t);
  $('diaOps').innerHTML = xs.map(filaOp).join(''); $('diaTexto').value = S.dias[k] || ''; $('dDia').showModal();
}
$('fDia').onsubmit = async ev => { ev.preventDefault(); const t = $('diaTexto').value.trim(); if (!S.demo) try { Datos.guardaDia(diaSel, t); } catch (x) { return $('diaTot').textContent = falla(x); } S.dias[diaSel] = t; $('dDia').close(); };

// ---------- ajustes ----------
$('aHora').innerHTML = Array.from({ length: 24 }, (_, i) => `<option value="${i}">${String(i).padStart(2, '0')}:00</option>`).join('');
function llenaAjustes() {
  const a = aj(), s = est(); ajLleno = true; const p = a.pendiente ? { ...a, ...a.pendiente.valores } : a;
  $('aSaldo').value = a.configurado ? Math.round(s.saldo * 100) / 100 : ''; $('aSaldo').dataset.era = $('aSaldo').value; $('aMoneda').value = a.moneda;
  $('aLimite').value = p.limite; $('aLimiteTipo').value = p.limiteTipo; $('aRiesgo').value = p.riesgo; $('aRiesgoTipo').value = p.riesgoTipo; $('aMax').value = p.maxOps; $('aHora').value = p.hora;
  $('aSetups').value = a.setups.join('\n'); $('aErrores').value = a.errores.join('\n'); cuentas(); estadoSync();
}
function cuentas() {
  const sa = leeNum('aSaldo'), l = leeNum('aLimite'), r = leeNum('aRiesgo'), m = leeNum('aMax'), o = $('aSalida'), a = aj(); o.classList.remove('mal');
  if (!sa || !l || !r || !m) return o.textContent = 'Los valores que ves son un punto de partida habitual, no una recomendación para ti. Pon tu saldo y verás qué significan en dinero.';
  const L = $('aLimiteTipo').value === 'pct' ? sa * l / 100 : l, R = $('aRiesgoTipo').value === 'pct' ? sa * r / 100 : r, n = Math.ceil(L / R - 1e-9), $m = x => num(x) + '\u00a0' + ({ USD: '$', EUR: '€', GBP: '£' }[$('aMoneda').value] || $('aMoneda').value);
  o.classList.toggle('mal', R > L);
  o.innerHTML = `Cada stop te cuesta <b>${$m(R)}</b> y paras al perder <b>${$m(L)}</b>. ` + (R > L ? 'Un solo stop ya pasa de tu límite: baja el riesgo por operación.' : n < m ? `Llegas al límite con ${n} ${n === 1 ? 'stop' : 'stops seguidos'}, antes de tus ${m} operaciones.` : n > m ? `Con ${m} operaciones no llegas al límite aunque falles todas: el máximo de operaciones te para antes.` : `Tus ${m} operaciones caben justas en el límite.`) + ` Diez stops seguidos serían ${$m(10 * R)}, un ${num(1000 * R / sa, 0)} % de la cuenta.` + (a.pendiente ? ` <b>Los límites más altos que guardaste se aplican el ${largo(a.pendiente.desde)}.</b>` : '');
}
$('fAj').addEventListener('input', cuentas);
$('fAj').onsubmit = async ev => {
  ev.preventDefault(); err('aErr'); const v = { limite: leeNum('aLimite'), riesgo: leeNum('aRiesgo'), maxOps: Math.floor(leeNum('aMax') || 0) }, sa = leeNum('aSaldo'), lin = i => [...new Set($(i).value.split('\n').map(x => x.trim().slice(0, 40)).filter(Boolean))].slice(0, 20);
  if (!(sa > 0)) return err('aErr', 'Pon el saldo de tu cuenta.');
  if (!(v.limite > 0) || !(v.riesgo > 0) || v.maxOps < 1) return err('aErr', 'Los límites tienen que ser mayores que cero.');
  if (($('aLimiteTipo').value === 'pct' && v.limite > 100) || ($('aRiesgoTipo').value === 'pct' && v.riesgo > 100)) return err('aErr', 'Un porcentaje no puede pasar de 100.');
  const a = aj(), n = { ...v, limiteTipo: $('aLimiteTipo').value, riesgoTipo: $('aRiesgoTipo').value, hora: +$('aHora').value, moneda: $('aMoneda').value, setups: lin('aSetups'), errores: lin('aErrores') };
  if ($('aSaldo').value !== $('aSaldo').dataset.era || !a.configurado) Object.assign(n, { saldo: sa, saldoT: ahora() });
  const r = C.cambiar(a, n, est());
  try { if (S.demo) S.demo.ajustes = r.ajustes; else Datos.guardaAjustes(r.ajustes); } catch (x) { return err('aErr', falla(x)); }
  if (r.aplaza) { ajLleno = false; pinta(); $('aSalida').scrollIntoView({ block: 'center' }); } else ir('hoy');
};
async function entrega(nombre, tipo, txt) {
  const f = new File([txt], nombre, { type: tipo });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return true; } catch (x) { if (x.name === 'AbortError') return false; } }
  const u = URL.createObjectURL(f), l = document.createElement('a'); l.href = u; l.download = nombre; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 3e4); return true;
}
$('csv').onclick = () => {
  const c = ['simbolo', 'lado', 'lotes', 'entrada', 'salida', 'stop', 'objetivo', 'riesgo', 'neto', 'setup', 'plan', 'errores', 'texto'], q = v => typeof v === 'number' ? String(v).replace('.', ',') : `"${String(Array.isArray(v) ? v.join(', ') : v ?? '').replace(/^[=+@-]/, "'$&").replace(/"/g, '""')}"`;
  entrega(`operaciones-${est().hoy}.csv`, 'text/csv', '\ufeff' + ['abre;cierra;' + c.join(';'), ...[...ops()].sort((x, y) => x.t0 - y.t0).map(o => [paraCampo(o.t0), paraCampo(o.t1), ...c.map(k => q(o[k]))].join(';'))].join('\r\n'));
};
$('copia').onclick = async () => { if (await entrega(`control-trading-${est().hoy}.json`, 'application/json', JSON.stringify(Datos.ver()))) { try { localStorage.setItem('ct-copia', ahora()); } catch {} $('copiaTxt').textContent = 'Copia hecha. Guárdala fuera de este dispositivo.'; } };
$('restaura').onchange = async ev => { const f = ev.target.files[0]; if (!f) return; try { const n = S.ops.length; Datos.restaura(JSON.parse(await f.text())); $('copiaTxt').textContent = `Restaurada. Tenías ${n} operaciones y ahora tienes ${Datos.ops().length}.`; ajLleno = false; pinta(); } catch { $('copiaTxt').textContent = 'Ese archivo no es una copia de esta app.'; } ev.target.value = ''; };

const ERR = { clave: 'GitHub no acepta la clave: está mal copiada o ha caducado.', permiso: 'La clave no tiene permiso para escribir en ese repositorio.', no: 'No encuentro ese repositorio, o la clave no tiene acceso a él.', publico: 'Ese repositorio es público: cualquiera vería tus operaciones. Hazlo privado y vuelve a probar.', nombre: 'Escríbelo como usuario/repositorio.', roto: 'El archivo de datos de GitHub no se puede leer. No he cambiado nada.', red: 'No hay conexión con GitHub. Tus datos están guardados aquí y lo intento de nuevo solo.' };
function estadoSync() {
  const s = Datos.sync(); $('fSync').hidden = !!s; $('syncOn').hidden = !s;
  if (s) $('syncTxt').textContent = Datos.est.error ? ERR[Datos.est.error] || ERR.red : `Conectado con ${s.repo}. ${Datos.est.t ? 'Última vez ' + hace(Datos.est.t) + '.' : ''}`;
}
$('fSync').onsubmit = async ev => {
  ev.preventDefault(); err('sErr'); const b = $('sBoton'); b.disabled = true; b.textContent = 'Conectando…';
  try { await Datos.conecta($('sRepo').value, $('sClave').value); $('sClave').value = ''; ajLleno = false; pinta(); } catch (x) { err('sErr', ERR[x.code] || ERR.red); }
  b.disabled = false; b.textContent = 'Conectar'; estadoSync();
};
$('syncYa').onclick = async () => { $('syncTxt').textContent = 'Sincronizando…'; await Datos.sincroniza(); estadoSync(); };
$('syncNo').onclick = () => { if ($('syncNo').dataset.ok) { Datos.desconecta(); delete $('syncNo').dataset.ok; $('syncNo').textContent = 'Desconectar'; } else { $('syncNo').dataset.ok = 1; $('syncNo').textContent = 'Toca otra vez para desconectar'; } };

// ---------- eventos ----------
document.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.ir) ir(d.ir); else if ('nueva' in d) abreNueva(); else if ('cierra' in d) b.closest('dialog').close();
  else if ('demo' in d) { S.demo = S.demo ? null : C.ejemplo(ahora()); S.mes = null; ajLleno = false; if (S.demo) S.periodo = 'todo'; pinta(); scrollTo(0, 0); }
  else if (d.op) abreOp(d.op); else if (d.dia) abreDia(d.dia); else if (d.per) { S.periodo = d.per; pinta(); } else if (d.filtro) { S.filtro = d.filtro; S.ver = 40; pinta(); } else if ('mas' in d) { S.ver += 60; pinta(); }
  else if (d.mes) { const [y, m] = S.mes.split('-').map(Number), x = new Date(y, m - 1 + +d.mes, 1); S.mes = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; pinta(); } else if (d.tema) { tema = d.tema; pinta(); }
});
$('irAjustes').onclick = () => ir('ajuste');
document.querySelectorAll('dialog:not(#dStop)').forEach(d => d.addEventListener('click', ev => { if (ev.target === d) d.close(); }));
let ult = null; setInterval(() => { const h = est().hoy; if (ult && h !== ult) { S.mes = null; pinta(); } ult = h; }, 30000);
ruta(); arranca();
}
