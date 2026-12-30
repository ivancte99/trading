// Guarda todo en este dispositivo y, si se activa, lo sincroniza con un repositorio PRIVADO de GitHub del propio usuario.
const Datos = (() => {
  const K = 'ct-datos', KS = 'ct-sync', RUTA = 'diario.json', vacio = () => ({ v: 1, ops: {}, ajustes: null, dias: {} });
  const lee = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  let D = lee(K, vacio()), cfg = lee(KS, null), avisa = () => {}, reloj = null, ocupado = null, pend = false;
  const est = { t: cfg?.t || 0, error: null };

  // Gana siempre el cambio mas reciente de cada elemento; los borrados viajan como marca
  function une(a, b) {
    const g = (x, y) => { const r = { ...x }; for (const k in y) if (!r[k] || (y[k].m || 0) > (r[k].m || 0)) r[k] = y[k]; return r; };
    const aj = !a.ajustes ? b.ajustes : !b.ajustes ? a.ajustes : (b.ajustes.m || 0) > (a.ajustes.m || 0) ? b.ajustes : a.ajustes;
    return { v: 1, ops: g(a.ops || {}, b.ops || {}), ajustes: aj || null, dias: g(a.dias || {}, b.dias || {}) };
  }
  const valido = x => x && typeof x === 'object' && x.v === 1 && x.ops && typeof x.ops === 'object' && x.dias && typeof x.dias === 'object';
  function escribe() { localStorage.setItem(K, JSON.stringify(D)); }
  function cambia(f) { const antes = D; D = structuredClone(D); f(D); try { escribe(); } catch (e) { D = antes; throw { code: 'lleno' }; } avisa(); if (cfg) { clearTimeout(reloj); reloj = setTimeout(sincroniza, 1500); } }

  const b64 = s => { const u = new TextEncoder().encode(s); let r = ''; for (let i = 0; i < u.length; i += 8192) r += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(r); };
  const de64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
  async function api(ruta, o = {}, crudo) {
    let r; try { r = await fetch('https://api.github.com/repos/' + cfg.repo + ruta, { cache: 'no-store', ...o, headers: { Accept: crudo ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', Authorization: 'Bearer ' + cfg.token, 'X-GitHub-Api-Version': '2022-11-28', ...(o.body ? { 'Content-Type': 'application/json' } : {}) } }); } catch { throw { code: 'red' }; }
    if (r.ok) return crudo ? r.text() : r.json();
    throw { code: r.status === 401 ? 'clave' : r.status === 403 ? 'permiso' : r.status === 404 ? 'no' : r.status === 409 || r.status === 422 ? 'choque' : 'red' };
  }
  const canon = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);
  async function ciclo() {
    for (let i = 0; i < 4; i++) {
      let sha, remoto = null;
      try { const f = await api('/contents/' + RUTA); sha = f.sha; remoto = JSON.parse(f.content ? de64(f.content) : await api('/contents/' + RUTA, {}, true)); }
      catch (e) { if (e.code !== 'no') throw e.code ? e : { code: 'roto' }; }
      if (remoto && !valido(remoto)) throw { code: 'roto' };
      const j = remoto ? une(D, remoto) : D;
      if (canon(j) !== canon(D)) { D = j; escribe(); avisa(); }
      if (remoto && canon(j) === canon(remoto)) return;
      try { await api('/contents/' + RUTA, { method: 'PUT', body: JSON.stringify({ message: 'Diario', content: b64(JSON.stringify(D)), ...(sha ? { sha } : {}) }) }); return; }
      catch (e) { if (e.code !== 'choque') throw e; }  // otro dispositivo ha guardado entre medias: se vuelve a leer y unir
    }
    throw { code: 'red' };
  }
  function sincroniza() {
    if (!cfg) return Promise.resolve();
    if (ocupado) { pend = true; return ocupado; }
    return ocupado = ciclo().then(() => { est.t = cfg.t = Date.now(); est.error = null; localStorage.setItem(KS, JSON.stringify(cfg)); }, e => { est.error = e.code || 'red'; })
      .finally(() => { ocupado = null; avisa('sync'); if (pend) { pend = false; clearTimeout(reloj); reloj = setTimeout(sincroniza, 300); } });
  }
  async function conecta(repo, token) {
    const antes = cfg; repo = repo.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$|\/$/g, '');
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw { code: 'nombre' };
    cfg = { repo, token: token.trim() };
    try { const r = await api(''); if (!r.private) throw { code: 'publico' }; await ciclo(); }
    catch (e) { cfg = antes; throw e; }
    est.t = cfg.t = Date.now(); est.error = null; localStorage.setItem(KS, JSON.stringify(cfg)); avisa('sync');
  }
  return {
    escucha: f => { avisa = f; }, ver: () => D, cambia, une, valido, sincroniza, conecta, est,
    sync: () => cfg && { repo: cfg.repo }, desconecta: () => { cfg = null; localStorage.removeItem(KS); avisa('sync'); },
    ops: () => Object.entries(D.ops).filter(([, o]) => !o.x).map(([id, o]) => ({ ...o, id })),
    guardaOp: (id, o) => cambia(d => { d.ops[id || Date.now().toString(36) + Math.random().toString(36).slice(2, 7)] = { ...o, m: Date.now() }; }),
    borraOp: id => cambia(d => { d.ops[id] = { x: 1, m: Date.now() }; }),
    guardaAjustes: a => cambia(d => { d.ajustes = { ...a, m: Date.now() }; }),
    guardaDia: (k, texto) => cambia(d => { d.dias[k] = { texto, m: Date.now() }; }),
    restaura: x => { if (!valido(x)) throw { code: 'roto' }; cambia(d => Object.assign(d, une(d, x))); }
  };
})();
if (typeof module !== 'undefined') module.exports = Datos;
