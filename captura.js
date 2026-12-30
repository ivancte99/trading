// Lee capturas del historial de MetaTrader 5 en el propio dispositivo. La imagen no sale de aqui.
const Captura = (() => {
  const CAB = /([A-Z][A-Z0-9._#+-]{2,14}),?\s*(buy|sell|compra|venta)\s*(\d+[.,]\d+|\d+)(?:\s*\/\s*\d+[.,]?\d*)?(.*)$/i, FECHA = /(20\d\d)[.,:\/ -]{1,2}(\d\d)[.,:\/ -]{1,2}(\d\d)\s+(\d\d)[:.;]?(\d\d)(?:[:.;]?(\d\d))?/g;
  const signo = '[-\\u2212\\u2013\\u2014~]', CIFRA = new RegExp(`(${signo}?)\\s?(\\d{1,3}(?:[ \\u00a0]\\d{3})+[.,]\\d{1,5}|\\d+[.,]\\d{1,5}|\\d+)\\s*$`);
  const num = s => { s = String(s).replace(/[ \u00a0]/g, ''); const c = Math.max(s.lastIndexOf('.'), s.lastIndexOf(',')); return c < 0 ? +s : +(s.slice(0, c).replace(/[.,]/g, '') + '.' + s.slice(c + 1)); };
  const cifra = s => { const m = s.trim().match(CIFRA); return m ? { v: (m[1] ? -1 : 1) * num(m[2]), i: m.index } : null; };
  const fecha = m => `${m[1]}.${m[2]}.${m[3]} ${m[4]}:${m[5]}:${m[6] || '00'}`;

  function interpreta(texto, valor = {}) {
    const sal = []; let o = null;
    for (const cruda of texto.split('\n')) {
      const l = cruda.replace(/[|\[\]{}]/g, ' ').trim(), h = l.match(CAB);
      if (h && !/\b(stop|limit)\b/i.test(h[4])) {
        o = { simbolo: h[1].toUpperCase().replace(/[._-]+$/, ''), lado: /sell|venta/i.test(h[2]) ? 'venta' : 'compra', lotes: num(h[3]), entrada: null, salida: null, stop: null, objetivo: null, abre: '', cierra: '', bruto: null, extra: 0, ticket: null };
        const t = h[4].match(/#\s*(\d{4,})/); if (t) o.ticket = t[1]; else { const c = cifra(h[4]); if (c) o.bruto = c.v; }
        sal.push(o); continue;
      }
      if (!o) continue;
      if (/^(profit|deposit|balance|beneficio|dep[oó]sito|saldo|credit|cr[eé]dito|withdrawal|retirada)\b/i.test(l)) { o = null; continue; }
      const fs = [...l.matchAll(FECHA)], resto = l.replace(FECHA, ' ').trim();
      if (fs.length > 1) { o.abre = fecha(fs[0]); o.cierra = fecha(fs[1]); } else if (fs.length && !o.cierra) o.cierra = fecha(fs[0]);
      const lab = (r) => { const m = l.match(new RegExp('(?:' + r + ')\\s*[:;.]?\\s*(' + signo + '?\\s?\\d[\\d ]*[.,]\\d+)', 'i')); return m ? num(m[1].replace(/[^\d.,]/g, '')) * (new RegExp('^' + signo).test(m[1]) ? -1 : 1) : null; };
      if (/S\s*\/\s*L|T\s*\/\s*P|swap|charges|commission|comisi|cargos|\bID\b/i.test(l)) {
        o.stop ??= lab('S\\s*/\\s*L') || null; o.objetivo ??= lab('T\\s*/\\s*P') || null; o.extra += (lab('swap') || 0) + (lab('charges|commission|comisi[oó]n|cargos') || 0); continue;
      }
      if (o.entrada == null) {
        const m = resto.match(/^\D*?(\d{1,3}(?:[ \u00a0]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)\s*[^\d.,]{1,6}\s*(\d{1,3}(?:[ \u00a0]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)(.*)$/);
        if (m) { o.entrada = num(m[1]); o.salida = num(m[2]); if (o.bruto == null) { const c = cifra(m[3]); if (c) o.bruto = c.v; } }
      }
    }
    return sal.filter(x => x.entrada != null && x.cierra).map(x => {
      const d = (x.salida - x.entrada) * (x.lado === 'compra' ? 1 : -1), avisos = [];
      if (x.bruto == null && Math.abs(d) < 1e-9) x.bruto = 0;
      if (x.bruto == null) avisos.push('no veo el resultado');
      else if (Math.abs(d) > 1e-9 && x.bruto && Math.sign(d) !== Math.sign(x.bruto)) { x.bruto = -x.bruto; avisos.push('he corregido el signo según los precios'); }
      const v = valor[x.simbolo], esp = v && x.lotes ? d * x.lotes * v : null;  // con el valor del lote se puede comprobar la cifra
      if (esp != null && x.bruto != null && Math.abs(esp - x.bruto) > Math.max(1, Math.abs(esp) * .03)) avisos.push('la cifra no cuadra con los precios');
      return { ...x, avisos };
    });
  }

  async function prepara(f) {
    const im = await createImageBitmap(f), k = Math.min(3, Math.max(1, 1500 / im.width)), c = document.createElement('canvas');
    const M = 40, w = Math.round(im.width * k), h = Math.round(im.height * k); c.width = w + 2 * M; c.height = h + 2 * M;
    const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, im.width, im.height, M, M, w, h);
    // margen del color del fondo: sin el, se pierden cifras pegadas al borde
    const q = g.getImageData(M + 2, M + 2, 1, 1).data; g.globalCompositeOperation = 'destination-over'; g.fillStyle = `rgb(${q[0]},${q[1]},${q[2]})`; g.fillRect(0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data; let s = 0;
    for (let i = 0; i < p.length; i += 400) s += p[i] + p[i + 1] + p[i + 2];
    const osc = s / (p.length / 400) / 3 < 110;
    // El azul y el rojo de MT5 pasan a oscuro: se toma el canal mas alejado del fondo
    for (let i = 0; i < p.length; i += 4) { const v = osc ? 255 - Math.max(p[i], p[i + 1], p[i + 2]) : Math.min(p[i], p[i + 1], p[i + 2]); p[i] = p[i + 1] = p[i + 2] = v; }
    g.putImageData(d, 0, 0); return c;
  }
  const carga = src => new Promise((ok, mal) => { if (self.Tesseract) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = mal; document.head.append(s); });
  let obrero = null;
  async function lee(files, valor, progreso = () => {}) {
    const base = new URL('ocr/', document.baseURI).href;
    await carga(base + 'tesseract.min.js');
    obrero ||= await Tesseract.createWorker('eng', 1, { workerPath: base + 'worker.min.js', corePath: base + 'tesseract-core-simd-lstm.wasm.js', langPath: base.slice(0, -1), workerBlobURL: false });
    await obrero.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
    const sal = []; let n = 0;
    for (const f of files) { progreso(++n, files.length); const r = await obrero.recognize(await prepara(f)); lee.ultimo = r.data.text; sal.push(...interpreta(r.data.text, valor)); }
    // La ficha de detalle y la lista muestran la misma operacion: se queda la que tiene mas datos
    return sal.filter((x, i) => !sal.some((y, j) => j !== i && y.simbolo === x.simbolo && y.lado === x.lado && y.lotes === x.lotes && y.entrada === x.entrada && y.salida === x.salida && y.cierra.slice(0, 16) === x.cierra.slice(0, 16) && ((y.abre && !x.abre) || (!!y.abre === !!x.abre && j < i))));
  }
  return { interpreta, lee };
})();
if (typeof module !== 'undefined') module.exports = Captura;
