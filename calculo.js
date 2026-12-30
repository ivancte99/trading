// Calculos puros: riesgo del dia, tamano, estadisticas. Sin pantalla ni red, para poder probarlos.
const C = (() => {
  const INICIAL = { configurado: false, saldo: 10000, saldoT: 0, moneda: 'USD', limiteTipo: 'pct', limite: 3, riesgoTipo: 'pct', riesgo: 1,
    maxOps: 3, hora: 0, desfase: null, contratos: { BTCUSD: 1 }, pendiente: null,
    setups: ['Ruptura', 'Rebote en soporte', 'Rechazo en resistencia', 'Continuación'],
    errores: ['Entré tarde', 'Moví el stop', 'Sin plan', 'Por revancha', 'Tamaño excesivo', 'Cerré antes de tiempo'] };
  const H = 3600e3, p2 = n => String(n).padStart(2, '0');
  const fecha = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const dia = (t, hora = 0) => fecha(new Date(t - hora * H));
  const mueve = (d, n) => { const [y, m, x] = d.split('-').map(Number); return fecha(new Date(y, m - 1, x + n)); };
  const suma = xs => xs.reduce((a, b) => a + b, 0);
  const RIESGO = ['limiteTipo', 'limite', 'riesgoTipo', 'riesgo', 'maxOps', 'hora'];

  function vigentes(guardados, ahora) {
    let a = { ...INICIAL, ...(guardados || {}) };
    if (a.pendiente && dia(ahora, a.hora) >= a.pendiente.desde) a = { ...a, ...a.pendiente.valores, pendiente: null };
    return a;
  }
  const monto = (tipo, v, base) => tipo === 'pct' ? base * v / 100 : v;

  // Prepara cada operacion: dias, orden dentro del dia y R
  function preparar(ops, a) {
    const xs = ops.map(o => ({ ...o, t0: o.t0 || o.t1, diaA: dia(o.t0 || o.t1, a.hora), dia: o.t1 ? dia(o.t1, a.hora) : null,
      r: o.estado === 'cerrada' && o.riesgo > 0 ? o.neto / o.riesgo : null }));
    const n = {};
    [...xs].sort((x, y) => x.t0 - y.t0 || (x.t1 || 0) - (y.t1 || 0)).forEach(o => o.orden = n[o.diaA] = (n[o.diaA] || 0) + 1);
    return xs;
  }
  const saldoActual = (cerradas, a) => a.saldo + suma(cerradas.filter(o => o.t1 > a.saldoT).map(o => o.neto));

  function estado(ops, a, ahora) {
    const hoy = dia(ahora, a.hora), xs = preparar(ops, a);
    const cerradas = xs.filter(o => o.estado === 'cerrada').sort((x, y) => x.t1 - y.t1), abiertas = xs.filter(o => o.estado === 'abierta');
    const deHoy = cerradas.filter(o => o.dia === hoy), saldo = saldoActual(cerradas, a);
    const realizado = suma(deHoy.map(o => o.neto));
    const base = Math.max(saldo - realizado, 0);
    const limite = monto(a.limiteTipo, a.limite, base), porOp = monto(a.riesgoTipo, a.riesgo, base);
    let acc = 0, peor = 0;
    for (const o of deHoy) { acc += o.neto; peor = Math.min(peor, acc); }
    const opsHoy = xs.filter(o => o.diaA === hoy).length;
    const enRiesgo = suma(abiertas.map(o => o.riesgo || 0));
    // Una vez tocado el limite, el dia queda cerrado aunque despues se recupere
    const bloqueo = a.configurado ? (limite > 0 && peor <= -limite + 1e-6 ? 'limite' : opsHoy >= a.maxOps ? 'ops' : null) : null;
    // Lo ganado hoy no amplia el margen: un buen dia no da permiso para arriesgar mas
    const margen = bloqueo === 'limite' ? 0 : Math.max(0, limite + Math.min(0, realizado) - enRiesgo);
    return { hoy, saldo, base, limite, porOp, realizado, usado: Math.max(0, -realizado), opsHoy, enRiesgo, abiertas, deHoy, bloqueo, margen,
      siStops: realizado - enRiesgo, sinStop: abiertas.filter(o => !(o.riesgo > 0)).length, maxRiesgo: bloqueo ? 0 : Math.min(margen, porOp), cerradas };
  }

  // Lotes que caben: siempre hacia abajo, nunca redondeando por encima del riesgo
  function talla(entrada, stop, valor, riesgoMax, paso = 0.01) {
    const d = Math.abs(entrada - stop) * valor;
    if (!(d > 0) || !(riesgoMax > 0)) return { porLote: d || 0, lotes: 0 };
    return { porLote: d, lotes: Math.floor(riesgoMax / d / paso + 1e-9) * paso };
  }

  function afloja(viejo, nuevo, base) {
    return monto(nuevo.limiteTipo, nuevo.limite, base) > monto(viejo.limiteTipo, viejo.limite, base) + 1e-6
      || monto(nuevo.riesgoTipo, nuevo.riesgo, base) > monto(viejo.riesgoTipo, viejo.riesgo, base) + 1e-6
      || nuevo.maxOps > viejo.maxOps || nuevo.hora !== viejo.hora;
  }
  // Endurecer se aplica ya. Aflojar con el dia empezado, manana.
  function cambiar(viejo, nuevo, est) {
    const n = { ...viejo, ...nuevo, configurado: true, pendiente: null };
    const aplaza = viejo.configurado && (est.opsHoy > 0 || est.deHoy.length > 0) && afloja(viejo, n, est.base);
    if (aplaza) {
      n.pendiente = { desde: mueve(est.hoy, 1), valores: Object.fromEntries(RIESGO.map(k => [k, n[k]])) };
      RIESGO.forEach(k => n[k] = viejo[k]);
    }
    return { ajustes: n, aplaza };
  }

  function porDia(cerradas, a) {
    const g = {};
    for (const o of cerradas) { const d = g[o.dia] ||= { neto: 0, ops: 0 }; d.neto += o.neto; d.ops++; }
    let s = saldoActual(cerradas, a);
    for (const k of Object.keys(g).sort().reverse()) {
      s -= g[k].neto;
      g[k].base = s;
      g[k].pct = s > 0 ? g[k].neto / s * 100 : null;
      g[k].pasado = s > 0 && g[k].neto < -monto(a.limiteTipo, a.limite, s) * 1.02;
    }
    return g;
  }

  const desde = (periodo, hoy) => periodo === 'mes' ? hoy.slice(0, 8) + '01' : periodo === 'todo' ? '0000' : mueve(hoy, 1 - periodo);

  function grupo(ops, clave, orden) {
    const g = new Map((orden || []).map(k => [k, []]));
    for (const o of ops) for (const k of [clave(o)].flat()) (g.get(k) || g.set(k, []).get(k)).push(o.neto);
    const r = [...g].map(([k, v]) => ({ k, n: v.length, neto: suma(v), acierto: v.length ? 100 * v.filter(x => x > 0).length / v.length : 0 }));
    return orden ? r : r.sort((x, y) => x.neto - y.neto);
  }

  function stats(ops, dias, a) {
    const n = ops.length;
    if (!n) return null;
    const xs = ops.map(o => o.neto), gan = xs.filter(x => x > 0), per = xs.filter(x => x < 0), neto = suma(xs), media = neto / n;
    const sd = n > 1 ? Math.sqrt(suma(xs.map(x => (x - media) ** 2)) / (n - 1)) : 0;
    let cum = 0, pico = 0, caida = 0, racha = 0, peorRacha = 0;
    const curva = ops.map(o => {
      cum += o.neto; pico = Math.max(pico, cum); caida = Math.max(caida, pico - cum);
      racha = o.neto < 0 ? racha + 1 : 0; peorRacha = Math.max(peorRacha, racha);
      return [o.t1, cum];
    });
    const rs = ops.filter(o => o.r != null).map(o => o.r), mg = gan.length ? suma(gan) / gan.length : 0, mp = per.length ? -suma(per) / per.length : 0;
    const dur = ys => { const z = ys.filter(o => o.t1 > o.t0); return z.length ? suma(z.map(o => o.t1 - o.t0)) / z.length : null; };
    const vd = Object.values(dias).map(d => d.neto);
    return { n, neto, media, ganadas: gan.length, perdidas: per.length, acierto: 100 * gan.length / n, factor: per.length ? suma(gan) / -suma(per) : null,
      ic: n > 1 ? [media - 1.96 * sd / Math.sqrt(n), media + 1.96 * sd / Math.sqrt(n)] : null, mg, mp, ratio: mp ? mg / mp : null,
      equilibrio: mg + mp ? 100 * mp / (mg + mp) : null, caida, peorRacha, rMedia: rs.length ? suma(rs) / rs.length : null, rN: rs.length,
      durG: dur(ops.filter(o => o.neto > 0)), durP: dur(ops.filter(o => o.neto < 0)), dias: vd.length, verdes: vd.filter(x => x > 0).length,
      mejor: Math.max(...vd), peor: Math.min(...vd), pasados: Object.values(dias).filter(d => d.pasado).length, curva,
      porOrden: grupo(ops, o => Math.min(o.orden, 5), [1, 2, 3, 4, 5]), porSemana: grupo(ops, o => (new Date(o.t0).getDay() + 6) % 7, [0, 1, 2, 3, 4, 5, 6]),
      porHora: grupo(ops, o => new Date(o.t0).getHours(), [...Array(24).keys()]), porLado: grupo(ops, o => o.lado, ['compra', 'venta']),
      porSetup: grupo(ops, o => o.setup || 'Sin anotar'), porError: grupo(ops, o => o.errores || []) };
  }

  function lecturas(ops, s, a, $, pc) {
    const L = [], x1 = x => x.toLocaleString('es-ES', { maximumFractionDigits: 1 });
    if (s.n < 30) L.push(['ojo', `Solo hay ${s.n} operaciones. Con menos de 30, casi cualquier resultado puede ser suerte: no cambies de método todavía.`]);
    else if (s.ic[0] <= 0 && s.ic[1] >= 0) L.push(['ojo', `Tu media por operación es ${$(s.media)}, pero el margen de error va de ${$(s.ic[0])} a ${$(s.ic[1])}. Aún no se distingue de cero, así que no es motivo para subir el tamaño.`]);
    else if (s.ic[0] > 0) L.push(['bien', `Tu media por operación es positiva incluso en el extremo bajo del margen de error (${$(s.ic[0])}). Si cambia el mercado, puede dejar de serlo.`]);
    else L.push(['mal', `Tu media por operación es negativa incluso en el extremo alto del margen de error (${$(s.ic[1])}). Con este método, operar más es perder más.`]);
    const ex = ops.filter(o => o.orden > a.maxOps).map(o => o.neto);
    if (ex.length >= 5 && suma(ex) < 0) L.push(['mal', `Las operaciones que pasan de tu máximo de ${a.maxOps} al día suman ${$(suma(ex))} (${ex.length} operaciones).`]);
    const rev = ops.filter(o => ops.some(p => p.neto < 0 && o.t0 > p.t1 && o.t0 - p.t1 <= 9e5)).map(o => o.neto);
    if (rev.length >= 5 && suma(rev) < 0) L.push(['mal', `Las que abres menos de 15 minutos después de perder suman ${$(suma(rev))} (${rev.length} operaciones).`]);
    if (s.n >= 10 && s.ganadas && s.perdidas) L.push([s.acierto >= s.equilibrio ? 'bien' : 'mal', `Con tu ganancia y tu pérdida medias necesitas acertar un ${pc(s.equilibrio)} para no perder. Aciertas un ${pc(s.acierto)}.`]);
    if (s.ganadas >= 5 && s.perdidas >= 5 && s.durG && s.durP > 1.5 * s.durG) L.push(['mal', `Aguantas las perdedoras ${x1(s.durP / s.durG)} veces más tiempo que las ganadoras.`]);
    const gorda = -Math.min(...ops.map(o => o.neto));
    if (s.perdidas >= 5 && gorda > 3 * s.mp) L.push(['mal', `Tu mayor pérdida (${$(-gorda)}) es ${x1(gorda / s.mp)} veces tu pérdida media.`]);
    if (s.pasados) L.push(['mal', `Has pasado de tu límite diario actual en ${s.pasados} de ${s.dias} días.`]);
    const peorE = s.porError.find(e => e.neto < 0);
    if (peorE) L.push(['mal', `Tu error más caro es «${peorE.k}»: ${$(peorE.neto)} en ${peorE.n} operaciones.`]);
    return L;
  }

  // Horas que el reloj del broker suele ir por delante del telefono (la mayoria usa Nueva York + 7)
  function desfaseHabitual(t) {
    const z = {};
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
      .formatToParts(t).forEach(p => z[p.type] = +p.value);
    const ny = (Date.UTC(z.year, z.month - 1, z.day, z.hour, z.minute) - Math.floor(t / 6e4) * 6e4) / H;
    return ny + 7 + new Date(t).getTimezoneOffset() / 60;
  }
  function horaBroker(s, desf) {
    const m = String(s || '').match(/(\d{4})\D(\d{1,2})\D(\d{1,2})\D+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)).getTime() - desf * H : null;
  }
  // Compara lo leido en la captura con lo que ya hay
  function emparejar(n, ops) {
    const cerca = (a, b, tol) => a && b && Math.abs(a - b) <= tol;
    const ya = ops.find(o => o.estado === 'cerrada' && ((n.ticket && o.ticket === n.ticket) || (Math.abs(o.neto - n.neto) < 0.015 && cerca(o.t1, n.t1, 9e4) && (!o.lotes || !n.lotes || o.lotes === n.lotes))));
    if (ya) return { tipo: 'repetida', op: ya };
    const ab = ops.find(o => o.estado === 'abierta' && o.lado === n.lado && Math.abs((o.lotes || 0) - (n.lotes || 0)) < 1e-6 && cerca(o.entrada, n.entrada, (o.entrada || 0) * 0.002));
    return ab ? { tipo: 'cierra', op: ab } : { tipo: 'nueva' };
  }

  function ejemplo(ahora) {
    let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647, el = xs => xs[Math.floor(r() * xs.length)];
    const a = { ...INICIAL, configurado: true, saldo: 10000, saldoT: 0, maxOps: 4 }, ops = [];
    const op = (t0, dur, R, x = {}) => {
      const lado = r() < .6 ? 'compra' : 'venta', sg = lado === 'compra' ? 1 : -1, entrada = Math.round(46000 + r() * 5000), dist = Math.round(entrada * (.005 + r() * .006));
      const lotes = Math.floor(100 / dist * 100) / 100, riesgo = dist * lotes;
      ops.push({ id: 'e' + ops.length, estado: 'cerrada', simbolo: 'BTCUSD', lado, lotes, entrada, stop: entrada - sg * dist, riesgo, t0, t1: t0 + dur * 6e4, neto: Math.round((R * riesgo - 1.5) * 100) / 100, setup: el(INICIAL.setups), plan: R < 0 && r() < .4 ? 'no' : 'si', errores: R < 0 && r() < .4 ? [el(INICIAL.errores.slice(0, 4))] : [], ...x });
      return t0 + dur * 6e4;
    };
    const cero = new Date(ahora); cero.setHours(0, 0, 0, 0);
    for (let d = 62; d > 0; d--) {
      const b = new Date(cero); b.setDate(b.getDate() - d);
      if (r() < (b.getDay() % 6 ? .15 : .6)) continue;
      let t = b.getTime() + (9 + Math.floor(r() * 8)) * H + r() * H;
      for (let k = 0, n = el([1, 2, 2, 3, 3, 4, 5]); k < n; k++) {
        const g = r() < (k < 3 ? .48 : .28);
        t = op(t, g ? 8 + r() * 50 : 20 + r() * 110, g ? el([.7, 1.2, 1.6, 2, 2, 2.6]) : el([-1, -1, -1, -.6, -1.1])) + el([6, 12, 40, 90]) * 6e4;
      }
    }
    const f = ahora - cero;
    op(+cero + f * .5, f * .1 / 6e4, -1, { errores: ['Entré tarde'], plan: 'no' });
    op(+cero + f * .7, f * .1 / 6e4, .6, { errores: [], plan: 'si' });
    ops.push({ id: 'eA', estado: 'abierta', simbolo: 'BTCUSD', lado: 'compra', lotes: .2, entrada: 48840, stop: 48390, objetivo: 49740, riesgo: 90, t0: +cero + f * .9, setup: 'Ruptura' });
    return { ops, ajustes: a };
  }
  return { INICIAL, dia, mueve, suma, vigentes, preparar, estado, talla, cambiar, porDia, desde, stats, lecturas, desfaseHabitual, horaBroker, emparejar, ejemplo };
})();
if (typeof module !== 'undefined') module.exports = C;
