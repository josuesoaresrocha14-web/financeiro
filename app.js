'use strict';
const $ = s => document.querySelector(s), MES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const URL_OK = /^https:\/\/script\.google\.com\/(a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/;
const calmo = matchMedia('(prefers-reduced-motion:reduce)').matches;
const disco = {get(k) { try { return localStorage.getItem('fin-' + k); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem('fin-' + k) : localStorage.setItem('fin-' + k, v); } catch {} }};
// Com senha, os dados deste aparelho ficam cifrados no "cofre" e só abrem com ela. aberto: {chave, aes, sal, d}.
const SIGILO = ['url', 'dados', 'hora', 'fila', 'cadp', 'envios', 'notas', 'ano', 'apelidos'], temCofre = () => !!disco.get('cofre');
let aberto = null, escreve = Promise.resolve(), sujo = false;
const guarda = {
  get: k => SIGILO.includes(k) && temCofre() ? aberto && aberto.d[k] !== undefined ? aberto.d[k] : null : disco.get(k),
  set(k, v) { if (!SIGILO.includes(k) || !aberto && !temCofre()) return disco.set(k, v); if (!aberto) return; v === null ? delete aberto.d[k] : aberto.d[k] = v; if (!sujo) { sujo = true; gravaCofre(); } }
};
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), b64 = b => { let t = ''; new Uint8Array(b).forEach(x => t += String.fromCharCode(x)); return btoa(t); }, de64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
// Da senha saem duas partes: uma cifra o aparelho e a outra é a chave que a ponte confere. A senha em si não é guardada nem enviada.
async function derivar(senha, sal) {
  const m = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(sal.match(/../g), x => parseInt(x, 16)), iterations: 310000}, m, 512);
  return {num: /^\d+$/.test(senha), sal, chave: hex(b.slice(32)), aes: await crypto.subtle.importKey('raw', b.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt'])};
}
const novoSal = () => hex(crypto.getRandomValues(new Uint8Array(16)));
function gravaCofre() {
  return escreve = escreve.then(async () => {
    sujo = false; const a = aberto; if (!a) return;
    const iv = crypto.getRandomValues(new Uint8Array(12)), t = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, a.aes, new TextEncoder().encode(JSON.stringify(a.d)));
    if (aberto === a || a.fechando) disco.set('cofre', JSON.stringify({num: a.num, sal: a.sal, iv: b64(iv), t: b64(t)}));
  }).catch(() => {});
}
async function abreCofre(senha) {
  const c = JSON.parse(disco.get('cofre')), a = await derivar(senha, c.sal); a.num = c.num;
  a.d = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: de64(c.iv)}, a.aes, de64(c.t)))); return a;
}
const h = (tag, at, ...f) => {
  const e = document.createElement(tag);
  for (const k in at || {}) k.startsWith('on') ? e[k] = at[k] : k === 'css' ? e.style.cssText = at[k] : at[k] !== null && at[k] !== undefined && e.setAttribute(k, at[k]);
  e.append(...f.flat().filter(x => x !== null && x !== undefined && x !== false)); return e;
};
const svg = (tag, at) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
const soma = (l, f) => Math.round(l.reduce((s, x) => s + f(x), 0) * 100) / 100;

let oculto = guarda.get('oculto') === '1', D, url = guarda.get('url'), exemplo = !url, vista = guarda.get('vista') || 'resumo', per = 0, modo = 'tudo', catSel = null, todos = false, partes = {}, estado = 'off', hora = '', anoSel = +guarda.get('ano') || 0;
const real = new Intl.NumberFormat('pt-BR', {style: 'currency', currency: 'BRL'});
const R = v => oculto ? 'R$ ••••' : real.format(v || 0);
const curto = v => oculto ? '••' : Math.abs(v) >= 10000 ? (v / 1000).toLocaleString('pt-BR', {maximumFractionDigits: 1}) + ' mil' : v.toLocaleString('pt-BR', {maximumFractionDigits: 0});
const pct = v => v === null ? '–' : v.toLocaleString('pt-BR', {maximumFractionDigits: Math.abs(v) < 10 ? 1 : 0}) + '%';
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const ddmm = d => d ? d.slice(8) + '/' + d.slice(5, 7) : '';

// ---------- contas ----------
const hoje = () => { if (exemplo) return 6; const n = new Date(); return n.getFullYear() === D.ano ? n.getMonth() + 1 : n.getFullYear() < D.ano ? 1 : 12; };
const idx = p => p ? [p - 1] : D.meses.map((_, i) => i);
const quando = () => per ? 'em ' + MESES[per - 1] : 'em ' + D.ano;
const noMes = (l, i) => l[0] === '' ? false : +l[0].slice(0, 4) === D.ano && +l[0].slice(5, 7) === i + 1;
// Gastos de um mês. "tudo" troca o pagamento da fatura pelas compras do cartão, para nada contar duas vezes.
function gastos(i, m = modo) {
  const M = D.meses[i], conta = M.saidas.map(l => ({d: l[0], cat: l[1], nome: l[2], desc: l[3], v: l[4], parc: l[5], via: 'Conta', pend: /^a pagar$/i.test(l[3]), fatura: D.cartoes.includes(l[2]) || /^fatura minha/i.test(l[1])}));
  const cartao = M.cartao.map(l => ({d: l[0], cat: l[3], nome: l[1], desc: l[4], v: l[5], parc: l[6], via: l[2] || 'Cartão'}));
  return m === 'conta' ? conta : m === 'cartao' ? cartao : [...conta.filter(x => !x.fatura), ...cartao];
}
const pagos = (i, m) => gastos(i, m).filter(x => !x.pend);
const totalGasto = (i, m) => soma(pagos(i, m), x => x.v);
const mov = (i, tipo, cof) => soma(D.lancamentos.filter(l => l[2] === tipo && (!cof || l[1] === cof) && noMes(l, i)), l => l[3]);
const DEP = 'Depósito', RET = 'Retirada', REN = 'Rendimento';
const liquido = (i, cof) => mov(i, DEP, cof) - mov(i, RET, cof) + mov(i, REN, cof);
const saldoCof = (c, ate) => { let s = c.inicial; for (let i = 0; i < ate; i++) s += liquido(i, c.nome); return Math.round(s * 100) / 100; };
const fim = () => per || 12, corInv = k => 'var(--c' + k % 8 + ')';
const renda = is => soma(is, i => D.meses[i].entrada);
const taxa = is => { const r = renda(is); return r > 0 ? soma(is, i => mov(i, DEP)) / r * 100 : null; };

// ---------- animação ----------
function anima(el, para, desenha, ms = 900) {
  const de = el._v || para.map(() => 0); cancelAnimationFrame(el._q);
  if (calmo || document.hidden) { el._v = para; return desenha(para); }
  const t0 = performance.now();
  const passo = t => { const p = Math.min(1, Math.max(0, (t - t0) / ms)), k = 1 - Math.pow(1 - p, 4); el._v = para.map((v, i) => (de[i] || 0) + (v - (de[i] || 0)) * k); if (p === 1) el._v = para; desenha(el._v); if (p < 1) el._q = requestAnimationFrame(passo); };
  el._q = requestAnimationFrame(passo);
}
const numero = (el, v, f = R) => v === null ? (el._v = null, cancelAnimationFrame(el._q), el.textContent = '–') : anima(el, [v], x => { el.textContent = f(x[0]); });
const depois = f => requestAnimationFrame(() => requestAnimationFrame(f));

// ---------- cores ----------
// As 8 maiores do ano têm cor fixa; se outra crescer num mês, ela pega uma cor livre. O resto fica cinza.
const CORES = [1, 2, 3, 4, 5, 6, 7, 8].map(i => `var(--s${i})`), CINZA = 'var(--s0)';
function cores(ano, agora) {
  const ord = o => Object.entries(o).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).map(x => x[0]), fixa = {}, r = {}; ord(ano).slice(0, 8).forEach((n, i) => fixa[n] = CORES[i]);
  const topo = ord(agora).slice(0, 8), usa = new Set(topo.map(n => fixa[n]).filter(Boolean)), livre = CORES.filter(c => !usa.has(c));
  topo.forEach(n => r[n] = fixa[n] || livre.shift()); return n => r[n] || CINZA;
}
const junta = (l, k, v) => l.reduce((o, x) => (o[k(x)] = (o[k(x)] || 0) + v(x), o), {});
// Pizza: fatias em ordem de tamanho, com o total no meio. Tocar numa fatia escolhe o item.
function pizza(host, obj, {cor, meio, rot, sel, clique, ordem}) {
  if (!host._s) { host.className = 'pizza'; const g = svg('svg', {viewBox: '0 0 42 42', 'aria-hidden': 'true'}); g.append(svg('circle', {cx: 21, cy: 21, r: 15.915, style: 'stroke:var(--soft);stroke-width:7.5'})); host.append(host._s = g, h('div', {class: 'meio'}, h('b'), h('span'))); host._f = {}; host._a = {}; }
  let l = Object.entries(obj).filter(x => x[1] > 0); if (!ordem) l.sort((a, b) => b[1] - a[1]);
  const t = soma(l, x => x[1]), resto = l.filter(x => cor(x[0]) === CINZA); if (!ordem && resto.length > 1) l = [...l.filter(x => cor(x[0]) !== CINZA), ['Outros', soma(resto, x => x[1])]];
  const nomes = [...l.map(x => x[0]), ...Object.keys(host._a).filter(n => !l.some(x => x[0] === n))], alvo = nomes.map(n => { const x = l.find(y => y[0] === n); return x && t ? x[1] / t * 100 : 0; });
  nomes.forEach(n => { let c = host._f[n]; if (!c) host._s.append(c = host._f[n] = svg('circle', {cx: 21, cy: 21, r: 15.915})); c.style.cssText = `stroke:${n === 'Outros' ? CINZA : cor(n)};stroke-width:${sel === n ? 8.5 : 7.5};opacity:${sel && sel !== n ? .3 : 1}`; c.onclick = clique && n !== 'Outros' ? () => clique(n) : null; });
  host._v = nomes.map(n => host._a[n] || 0);
  anima(host, alvo, v => { let a = 0; host._a = {}; nomes.forEach((n, i) => { const f = host._f[n], x = v[i]; if (!f) return; const g = x > 1.2 && l.length > 1 ? .55 : 0; if (x < .02 && !alvo[i]) { f.remove(); delete host._f[n]; return; } if (!f.isConnected) host._s.append(f); f.setAttribute('stroke-dasharray', `${Math.max(0, x - g)} ${100 - Math.max(0, x - g)}`); f.setAttribute('transform', `rotate(${-90 + a * 3.6} 21 21)`); host._a[n] = x; a += x; }); });
  const m = host.querySelector('.meio'); if (t) { numero(m.firstChild, meio === undefined ? t : meio.v, meio === undefined ? v => oculto ? 'R$ ••' : 'R$ ' + Math.round(v).toLocaleString('pt-BR') : meio.f); m.lastChild.textContent = rot; } else { cancelAnimationFrame(m.firstChild._q); m.firstChild.textContent = ''; m.lastChild.textContent = 'Nada ainda'; }
}

// ---------- gráficos ----------
function passo(max) { if (max <= 0) return 0; const b = Math.pow(10, Math.floor(Math.log10(max / 3))); return [1, 2, 2.5, 5, 10].map(k => k * b).find(k => max / k <= 4) || b * 10; }
function dica(e, titulo, linhas) {
  const d = $('#dica'); d.replaceChildren(h('strong', null, titulo), ...linhas.map(l => h('p', null, l.cor && h('i', {css: 'background:' + l.cor}), h('b', null, l.v), l.nome))); d.hidden = false;
  const r = e.currentTarget.getBoundingClientRect(), w = d.offsetWidth; d.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  const y = r.top - d.offsetHeight - 6; d.style.top = Math.max(8, y) + 'px';
}
const semDica = () => { $('#dica').hidden = true; };
addEventListener('scroll', semDica, {passive: true});
function tabela(host, cab, linhas) {
  let d = host.querySelector(':scope>details'); if (!d) host.append(d = h('details', null, h('summary', null, 'Ver em tabela'), h('div', {class: 'tb'})));
  d.lastChild.replaceChildren(h('table', null, h('thead', null, h('tr', null, cab.map(c => h('th', {scope: 'col'}, c)))), h('tbody', null, linhas.map(l => h('tr', null, l.map((c, i) => h(i ? 'td' : 'th', i ? null : {scope: 'row'}, c)))))));
}
// Colunas por mês. Séries lado a lado, ou empilhadas (valores negativos descem da linha do zero).
function colunas(host, {series, pilha, linha, fmt = R, eixo = curto, alt = 190, ate = 12}) {
  let p = host.querySelector('.plot');
  if (!p) {
    p = h('div', {class: 'plot', css: `height:${alt}px`}, h('div', {class: 'gs'}), h('div', {class: 'bands'}, MES.map(() => h('button', {class: 'band', type: 'button', onpointerleave: semDica, onblur: semDica}))));
    host.append(p, h('div', {class: 'eixo', 'aria-hidden': 'true'}, MES.map(m => h('span', null, m))));
    if (linha) p.append(svg('svg', {'aria-hidden': 'true'}));
  }
  const pos = i => pilha ? series.reduce((s, x) => s + Math.max(0, x.vals[i]), 0) : Math.max(0, ...series.map(x => x.vals[i])), neg = i => pilha ? series.reduce((s, x) => s + Math.min(0, x.vals[i]), 0) : Math.min(0, ...series.map(x => x.vals[i]));
  const mx = Math.max(0, ...MES.map((_, i) => pos(i))), mn = Math.min(0, ...MES.map((_, i) => neg(i))), st = passo(Math.max(mx, -mn)) || 1, topo = mx ? Math.ceil(mx / st - 1e-9) * st : st * (mn ? 0 : 1), base = Math.floor(mn / st + 1e-9) * st, H = v => v / (topo - base) * alt, z = H(-base);
  const gs = p.firstChild, n = mx || mn ? Math.round((topo - base) / st) : 0;
  while (gs.children.length > n + 1) gs.lastChild.remove(); while (gs.children.length < n + 1) gs.append(h('div', {class: 'g'}, h('span')));
  gs.hidden = !(mx || mn); [...gs.children].forEach((g, k) => { const v = base + k * st; g.style.bottom = z + H(v) + 'px'; g.classList.toggle('z', Math.abs(v) < 1e-9); g.firstChild.textContent = eixo(v); });
  const bandas = [...p.querySelectorAll('.band')], larg = Math.min(24, bandas[0].clientWidth * (pilha || series.length === 1 ? .62 : .36));
  bandas.forEach((b, i) => {
    const mostra = e => dica(e, MES[i] + ' ' + D.ano, series.filter(s => !pilha || s.vals[i] || series.length < 3).map(s => ({cor: s.cor, v: fmt(s.vals[i]), nome: s.nome})).concat(pilha && !series.some(s => s.vals[i]) ? [{v: '', nome: 'Sem movimento'}] : []));
    b.onpointerenter = b.onpointerdown = b.onfocus = mostra; b.setAttribute('aria-label', MESES[i] + ': ' + series.filter(s => !pilha || s.vals[i]).map(s => `${s.nome} ${fmt(s.vals[i])}`).join(', '));
    b.classList.toggle('fraca', !!per && per !== i + 1); if (linha) return;
    let a = 0, c = 0; const ultPos = series.reduce((u, s, k) => s.vals[i] > 0 ? k : u, -1), ultNeg = series.reduce((u, s, k) => s.vals[i] < 0 ? k : u, -1);
    series.forEach((s, k) => {
      let el = b.children[k]; const novo = !el; if (novo) b.append(el = h('div', {class: 'b'}));
      const v = s.vals[i], t = Math.abs(H(v)); let y;
      if (pilha) { if (v >= 0) { y = z + a; a += t; } else { c += t; y = z - c; } } else y = v >= 0 ? z : z - t;
      const vao = pilha && t > 3 && (v > 0 ? k !== ultPos : v < 0 && k !== ultNeg) ? 2 : 0, x = pilha || series.length === 1 ? '50% - ' + larg / 2 + 'px' : k ? '50% + 1px' : `50% - ${larg + 1}px`;
      const fim = () => { el.style.height = (v ? Math.max(1.5, t - vao) : 0) + 'px'; el.style.bottom = y + (v < 0 ? vao : 0) + 'px'; el.style.borderRadius = pilha && (v >= 0 ? k !== ultPos : k !== ultNeg) ? 0 : v >= 0 ? '4px 4px 0 0' : '0 0 4px 4px'; };
      el.style.left = `calc(${x})`; el.style.width = larg + 'px'; el.style.background = s.cor; if (novo) { el.style.bottom = z + 'px'; el.style.transitionDelay = i * 35 + 'ms'; depois(() => { fim(); setTimeout(() => el.style.transitionDelay = '', 900); }); } else fim();
    });
  });
  let v0 = p.querySelector('.nada'); if (!v0) p.append(v0 = h('p', {class: 'nada'}, 'O gráfico aparece quando você lançar')); v0.hidden = !!(mx || mn);
  host.querySelectorAll('.eixo span').forEach((s, i) => s.classList.toggle('s', per === i + 1));
  if (linha) {
    const s = p.querySelector('svg'), w = p.clientWidth || 300, vals = series[0].vals; s.setAttribute('viewBox', `0 0 ${w} ${alt}`);
    if (!s.firstChild) s.append(svg('path', {style: `fill:${series[0].cor};stroke:none;opacity:.1`}), svg('path', {style: `stroke:${series[0].cor};stroke-width:2`}), svg('g', {}));
    anima(s, vals.map(v => H(v) + z), ys => {
      const pt = ys.slice(0, ate).map((y, i) => [(i + .5) * w / 12, alt - y]), L = pt.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('');
      s.children[1].setAttribute('d', L); s.children[0].setAttribute('d', L + `L${pt.at(-1)[0]} ${alt - z}L${pt[0][0]} ${alt - z}Z`);
      const g = s.children[2], alvo = per && per <= ate ? per - 1 : ate - 1; if (!g.firstChild) g.append(svg('circle', {r: 5, style: `fill:${series[0].cor};stroke:var(--card);stroke-width:2`}));
      g.firstChild.setAttribute('cx', pt[alvo][0]); g.firstChild.setAttribute('cy', pt[alvo][1]);
    });
  }
  tabela(host, ['Mês', ...series.map(s => s.nome)], MES.map((m, i) => [m, ...series.map(s => s.vals[i] === null || (linha && i >= ate) ? '–' : fmt(s.vals[i]))]));
}
const legenda = l => h('div', {class: 'leg'}, l.map(([n, c]) => h('span', null, h('i', {css: 'background:' + c}), n)));
const cartaoG = (t, sub, cls, ...f) => h('section', {class: cls || null}, h('h2', null, t), sub && h('p', {class: 'sub'}, sub), ...f);
const quad = (rot, id, cls, vai) => h(vai ? 'button' : 'div', {class: cls || null, type: vai ? 'button' : null, 'aria-label': vai ? rot + ', abrir ' + vai : null, onclick: vai ? () => abreAba(vai) : null},  h('span', {class: 'sm mut'}, rot), h('div', {class: 'val', id}), h('span', {class: 'sm mut', id: id + 's'}));
const abre = (rot, id) => h('div', {class: 'abre'}, h('p', {class: 'mut', id: id + 'r'}, rot), h('div', {class: 'hero', id}), h('p', {class: 'mut', id: id + 's'}));
const poe = (s, t) => { $(s).textContent = t; };
const heroi = v => { const e = $('#he'); e.classList.toggle('longo', real.format(v).length > 11); numero(e, v); };

function itens(host, l, vazio) {
  const antes = new Set(host._k || []), tem = !!host._k, cont = {}; host._k = [];
  host.replaceChildren(...(l.length ? l.map(x => { const b = [x.d, x.nome, x.v, x.sub].join('|'), k = b + '#' + (cont[b] = (cont[b] || 0) + 1); host._k.push(k); return h('div', {class: 'li' + (tem && !antes.has(k) && !host._troca ? ' novo' : '')}, h('time', {css: x.cor ? '--k:' + x.cor : null}, ddmm(x.d)), h('div', null, h('strong', null, x.nome, x.tag && h('span', {class: 'tag'}, x.tag)), h('span', {class: 'sm mut'}, x.sub)), h('b', null, x.sinal || '', R(x.v))); }) : [h('p', {class: 'vazio'}, vazio)]));
}

// ---------- telas ----------
const telas = {
  resumo: {
    monta: () => [abre('Saldo', 'he'),
      h('div', {class: 'trio larga'}, quad('Entrou', 'q1', 'qe'), quad('Saiu', 'q2', 'qs', 'gastos'), quad('Sobrou', 'q3', 'qb'), quad('Guardou', 'q4', 'qi', 'investimentos')),
      partes.pfs = h('section', null, h('h2', null, 'Para onde foi o que entrou'), h('div', {class: 'lado'}, partes.pf = h('div'), partes.pl = h('div', {class: 'itens'})), partes.pn = h('p', {class: 'sub'})),
      h('section', null, h('h2', null, 'De onde veio o dinheiro'), partes.rp = h('div'), partes.rd = h('div', {class: 'rank'})),
      partes.es = cartaoG('Entrou e saiu, mês a mês', 'Toque em um mês para ver os valores.', '', legenda([['Entrou', 'var(--in)'], ['Saiu', 'var(--out)']])),
      partes.sd = cartaoG('Seu saldo ao longo do ano', 'Quanto você tinha no fim de cada mês.', ''),
      h('section', {class: 'larga'}, h('h2', null, 'Faturas dos cartões'), partes.ft = h('div'))],
    muda() {
      const is = idx(per), ult = Math.max(hoje(), 1 + D.meses.reduce((u, m, i) => m.entradas.some(l => !D.carteira || l[3] !== 'A receber') || m.saidas.some(l => !D.carteira || l[3] !== 'A pagar') ? i : u, 0)), m = D.meses[(per || ult) - 1], e = renda(is), s = soma(is, i => D.meses[i].saida), tx = taxa(is);
      poe('#her', per ? 'Saldo no fim de ' + MESES[per - 1] : 'Saldo atual'); heroi(m.saldo);
      const ap = soma(is, i => D.meses[i].aPagar), ar = soma(is, i => D.meses[i].aReceber);
      poe('#hes', ap || ar ? [ap && `${R(ap)} a pagar`, ar && `${R(ar)} a receber`].filter(Boolean).join(' · ') : 'Tudo em dia ' + quando());
      numero($('#q1'), e); numero($('#q2'), s); const sb = D.carteira ? e - s - soma(is, i => mov(i, DEP) - mov(i, RET)) : e - s; numero($('#q3'), sb); numero($('#q4'), soma(is, i => mov(i, DEP)));
      poe('#q3s', e ? pct(sb / e * 100) + ' da renda' : ''); poe('#q4s', tx === null ? D.carteira ? 'investido' : 'nos cofrinhos' : pct(tx) + ' da renda');
      poe('#q1s', plural(soma(is, i => D.meses[i].entradas.length), 'entrada', 'entradas')); poe('#q2s', e ? pct(s / e * 100) + ' da renda' : 'da conta');
      const dp = soma(is, i => mov(i, DEP)), lv = Math.round((e - s - dp) * 100) / 100, fc = {'Gastou': ['var(--out)', s], [D.carteira ? 'Guardou' : 'Guardou nos cofrinhos']: ['var(--s7)', dp], 'Ficou livre': ['var(--in)', Math.max(0, lv)]};
      pizza(partes.pf, e ? Object.fromEntries(Object.entries(fc).map(([n, x]) => [n, x[1]])) : {}, {cor: n => fc[n] ? fc[n][0] : CINZA, ordem: true, meio: {v: e, f: v => oculto ? 'R$ ••' : 'R$ ' + Math.round(v).toLocaleString('pt-BR')}, rot: 'entrou'});
      partes.pl.replaceChildren(...Object.entries(fc).map(([n, [c, v]]) => h('div', null, h('i', {css: 'background:' + c}), h('span', null, n), h('b', null, R(v)), h('small', null, e ? pct(v / e * 100) : ''))));
      partes.pn.textContent = e && lv < 0 ? `Gastos e ${D.carteira ? 'investimentos' : 'cofrinhos'} passaram do que entrou em ${R(-lv)}.` : '';
      colunas(partes.es, {series: [{nome: 'Entrou', cor: 'var(--in)', vals: D.meses.map(x => x.entrada)}, {nome: 'Saiu', cor: 'var(--out)', vals: D.meses.map(x => x.saida)}]});
      colunas(partes.sd, {linha: true, ate: ult, series: [{nome: 'Saldo', cor: 'var(--s1)', vals: D.meses.map(x => x.saldo)}]});
      const k = (per || ult) - 1, f = [[MESES[k], m.fatura]]; f.push([k < 11 ? MESES[k + 1] : 'janeiro de ' + (D.ano + 1), m.proxima]);
      partes.ft.replaceChildren(...f.map(([n, v]) => h('div', {class: 'li', css: 'grid-template-columns:minmax(0,1fr) auto'}, h('div', null, h('strong', null, 'Fatura de ' + n), h('span', {class: 'sm mut'}, m.entrada ? `${pct(v / m.entrada * 100)} do que entrou em ${MESES[k]}` : 'Sem entradas em ' + MESES[k])), h('b', null, R(v)))));
      const fontes = q => junta(q.flatMap(i => D.meses[i].entradas).filter(l => !/^a receber$/i.test(l[3])), l => l[1], l => l[4]), rd = fontes(is), rc = cores(fontes(idx(0)), rd);
      pizza(partes.rp, rd, {cor: rc, rot: 'entrou ' + quando()}); ranking(partes.rd, rd, rc);
    }
  },
  gastos: {
    monta: () => [abre('Gastos', 'he'),
      h('div', {class: 'larga'}, h('div', {class: 'seg', role: 'group', 'aria-label': 'Origem do gasto', css: 'margin:0'}, [['tudo', 'Tudo'], ['conta', 'Conta'], ['cartao', 'Cartão']].map(([k, n]) => h('button', {type: 'button', 'data-m': k, onclick() { modo = k; catSel = null; todos = false; troca(); }}, n)))),
      h('section', null, h('h2', null, 'Com o que você gastou'), h('p', {class: 'sub'}, 'Toque em uma cor ou em um nome para ver os lançamentos.'), partes.pz = h('div'), partes.ir = h('button', {type: 'button', class: 'mais', onclick: () => partes.lt.parentNode.scrollIntoView({behavior: calmo ? 'auto' : 'smooth'})}), partes.rk = h('div', {class: 'rank'}), partes.rz = h('div', {class: 'zero'})),
      h('div', {css: 'display:grid;gap:inherit;align-content:start'}, partes.gm = cartaoG('Gastos mês a mês', ' ', ''), h('section', null, h('h2', null, 'Conta ou cartão'), partes.vp = h('div'), partes.via = h('div', {class: 'rank'}))),
      h('section', {class: 'larga'}, partes.lt = h('h2'), partes.li = h('div'), partes.lm = h('button', {type: 'button', class: 'mais', onclick() { todos = true; troca(); }}))],
    muda() {
      const is = idx(per), l = is.flatMap(i => gastos(i)), pg = l.filter(x => !x.pend), t = soma(pg, x => x.v), cats = {}, vias = {};
      document.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === modo));
      poe('#her', 'Gastos ' + quando()); heroi(t);
      const ft = soma(is, i => soma(gastos(i, 'conta').filter(x => x.fatura && !x.pend), x => x.v)), e = renda(is);
      poe('#hes', modo === 'tudo' ? (ft ? `Conta + compras no cartão. O pagamento da fatura (${R(ft)}) não entra, para não contar duas vezes.` : 'Conta + compras no cartão.') : modo === 'conta' ? 'Pix, débito, boletos e pagamento das faturas.' : 'Compras no crédito, pelo mês em que foram lançadas.');
      D.gastos.forEach(c => cats[c] = 0); pg.forEach(x => { cats[x.cat] = (cats[x.cat] || 0) + x.v; vias[x.via] = (vias[x.via] || 0) + x.v; });
      const cc = cores(junta(idx(0).flatMap(i => pagos(i)), x => x.cat, x => x.v), cats), toca = c => { catSel = catSel === c ? null : c; todos = false; troca(); }, vs = catSel && cats[catSel];
      pizza(partes.pz, cats, {cor: cc, sel: catSel, clique: toca, meio: {v: vs || t, f: v => oculto ? 'R$ ••' : 'R$ ' + Math.round(v).toLocaleString('pt-BR')}, rot: catSel ? `${catSel} (${pct((vs || 0) / (t || 1) * 100)})` : 'gastou ' + quando()});
      ranking(partes.rk, cats, cc, toca);
      const z = Object.keys(cats).filter(c => !cats[c]); partes.rz.replaceChildren(...(z.length ? [h('p', {class: 'sm mut', css: 'width:100%'}, 'Sem gasto ' + quando()), ...z.map(c => h('span', null, c))] : []));
      const vc = cores(junta(idx(0).flatMap(i => pagos(i)), x => x.via, x => x.v), vias); pizza(partes.vp, vias, {cor: vc, rot: 'no total'}); ranking(partes.via, vias, vc); partes.via.parentNode.hidden = !t;
      partes.gm.querySelector('.sub').textContent = catSel || 'Todas as classificações';
      colunas(partes.gm, {series: [{nome: 'Gastos', cor: catSel ? (cc(catSel) === CINZA ? 'var(--out)' : cc(catSel)) : 'var(--out)', vals: D.meses.map((_, i) => soma(pagos(i).filter(x => !catSel || x.cat === catSel), x => x.v))}]});
      const v = l.filter(x => !catSel || x.cat === catSel).sort((a, b) => b.d.localeCompare(a.d)), n = todos ? v.length : 15;
      partes.ir.hidden = !catSel; partes.ir.textContent = v.length === 1 ? 'Ver o lançamento' : `Ver os ${v.length} lançamentos`;
      partes.lt.textContent = catSel ? 'Lançamentos de ' + catSel : 'Lançamentos';
      itens(partes.li, v.slice(0, n).map(x => ({d: x.d, nome: x.nome || x.desc || x.cat, sub: [x.cat, x.via, x.parc && 'parcela ' + x.parc].filter(Boolean).join(' · '), v: x.v, cor: cc(x.cat), tag: x.pend && 'a pagar'})), 'Nenhum gasto lançado ' + quando() + '.');
      partes.lm.hidden = v.length <= n; partes.lm.textContent = `Mostrar todos os ${v.length}`;
    }
  },
  investimentos: {
    monta: () => [abre('Total', 'he'),
      h('section', {class: 'larga'}, h('h2', null, 'Seus cofrinhos'), h('p', {class: 'sub'}, D.cofrinhos.length ? 'Eles enchem quando você deposita e esvaziam quando você retira.' : 'Cadastre onde você guarda dinheiro e cada lugar vira um cofrinho aqui.'), partes.pt = h('div', {class: 'potes'}, D.cofrinhos.map((c, k) => pote(c, k))), !D.cofrinhos.length && D.carteira && h('button', {type: 'button', class: 'forte largo', onclick: () => abreCad('invest')}, 'Criar cofrinho'), D.cofrinhos.length > 0 && PEDE && !gira.on && !calmo && h('button', {type: 'button', id: 'mov', class: 'mais', onclick: ligaMov}, 'Mexer com o celular')),
      h('section', null, h('h2', null, 'Quanto da renda você guardou'), h('div', {class: 'aro'}, h('div', null, partes.aro = aro(), h('div', {class: 'pc', id: 'pc'})), h('p', {id: 'pct'}))),
      partes.tx = cartaoG('% da renda guardada por mês', D.carteira ? 'O que você guardou ÷ o que entrou.' : 'Depósitos nos cofrinhos ÷ o que entrou.', ''),
      h('div', {class: 'trio larga'}, quad('Depositou', 'i1', 'qe'), quad('Retirou', 'i2', 'qs'), quad('Rendeu', 'i3', 'qi'), quad('Resultado', 'i4', 'qb')),
      partes.dr = cartaoG('Depósitos e retiradas', 'Para cima entra, para baixo sai.', '', legenda(D.cofrinhos.map((c, k) => [c.nome, corInv(k)]))),
      partes.ev = cartaoG('Guardado no fim de cada mês', D.carteira ? 'Saldo somado dos investimentos.' : 'Saldo somado dos cofrinhos.', '', legenda(D.cofrinhos.map((c, k) => [c.nome, corInv(k)]))),
      h('section', {class: 'larga'}, h('h2', null, D.carteira ? 'Resumo por investimento' : 'Resumo por cofrinho'), partes.tb = h('div', {class: 'tb', css: 'margin-top:10px'})),
      h('section', {class: 'larga'}, h('h2', null, 'Movimentações'), partes.mv = h('div'))],
    muda() {
      const is = idx(per), sal = D.cofrinhos.map(c => saldoCof(c, fim())), t = soma(sal, x => x), dep = soma(is, i => mov(i, DEP)), ret = soma(is, i => mov(i, RET)), ren = soma(is, i => mov(i, REN)), e = renda(is), tx = taxa(is);
      poe('#her', per ? 'Guardado no fim de ' + MESES[per - 1] : D.carteira ? 'Total guardado' : 'Guardado no Inter'); heroi(t);
      const ini = soma(D.cofrinhos, c => c.inicial); poe('#hes', t - ini ? `${R(Math.abs(t - ini))} ${t > ini ? 'a mais' : 'a menos'} que no começo do ano` : 'Igual ao começo do ano');
      partes.pt._n = D.cofrinhos.map(c => c.nome).join('|');
      sal.forEach((v, k) => {
        const p = partes.pt.children[k], meta = D.cofrinhos[k].meta || 0, q = meta ? Math.min(1, Math.max(0, v) / meta) : t > 0 ? Math.max(0, v) / t : 0, ant = p._s; p._s = v; numero(p.querySelector('.val'), v); p.querySelector('.fr').textContent = meta ? pct(Math.max(0, v) / meta * 100) + ' da meta' : pct(q * 100) + ' do total';
        p._y = q ? .96 - q * .88 : 1.05; const sobe = () => { if (!gira.on) p.querySelector('.agua').style.transform = `translateY(${p._y * 100}%)`; else acorda(); }; ant === undefined ? depois(sobe) : sobe();
        if (ant !== undefined && ant !== v && !partes._troca) { p.classList.remove('sobe', 'desce', 'mexe'); void p.offsetWidth; p.classList.add('mexe', v > ant ? 'sobe' : 'desce'); setTimeout(() => p.classList.remove('sobe', 'desce', 'mexe'), 3000); }
      });
      numero($('#pc'), tx, pct); const ar = partes.aro; anima(ar, [Math.min(100, tx || 0)], x => ar.lastChild.setAttribute('stroke-dasharray', `${x[0]} 100`));
      poe('#pct', e ? `De ${R(e)} que entraram ${quando()}, ${R(dep)} foram para os ${D.carteira ? 'investimentos' : 'cofrinhos'}.${ret ? ` Descontando as retiradas, ficaram ${R(dep - ret)} (${pct((dep - ret) / e * 100)}).` : ''}` : `Sem entradas lançadas ${quando()}, então ainda não dá para calcular.`);
      colunas(partes.tx, {fmt: pct, eixo: v => v + '%', alt: 150, series: [{nome: 'Investido', cor: 'var(--s7)', vals: D.meses.map((_, i) => taxa([i]) || 0)}]});
      numero($('#i1'), dep); numero($('#i2'), ret); numero($('#i3'), ren); numero($('#i4'), dep - ret + ren);
      if (per > 1) { const df = dep - ret + ren - liquido(per - 2); poe('#i4s', df ? `${R(Math.abs(df))} ${df > 0 ? 'a mais' : 'a menos'} que em ${MESES[per - 2]}` : 'Igual a ' + MESES[per - 2]); } else poe('#i4s', 'depositou − retirou + rendeu');
      const cs = D.cofrinhos;
      colunas(partes.dr, {pilha: true, series: [...cs.map((c, k) => ({nome: c.nome + ', depósito', cor: corInv(k), vals: D.meses.map((_, i) => mov(i, DEP, c.nome))})), ...cs.map((c, k) => ({nome: c.nome + ', retirada', cor: corInv(k), vals: D.meses.map((_, i) => -mov(i, RET, c.nome))}))]});
      const lim = Math.max(hoje(), 1 + D.lancamentos.reduce((u, l) => +l[0].slice(0, 4) === D.ano ? Math.max(u, +l[0].slice(5, 7) - 1) : u, 0));
      colunas(partes.ev, {pilha: true, series: cs.map((c, k) => ({nome: c.nome, cor: corInv(k), vals: D.meses.map((_, i) => i < lim ? saldoCof(c, i + 1) : 0)}))});
      const lin = cs.map((c, k) => [c.nome, per ? saldoCof(c, per - 1) : c.inicial, soma(is, i => mov(i, DEP, c.nome)), soma(is, i => mov(i, RET, c.nome)), soma(is, i => mov(i, REN, c.nome)), sal[k]]); lin.push(['Total', ...[1, 2, 3, 4, 5].map(j => soma(lin, x => x[j]))]);
      partes.tb.replaceChildren(h('table', null, h('thead', null, h('tr', null, [D.carteira ? 'Nome' : 'Cofrinho', 'Começo', 'Depósitos', 'Retiradas', 'Rendimento', 'Saldo'].map(c => h('th', {scope: 'col'}, c)))), h('tbody', null, lin.map(l => h('tr', null, l.map((c, j) => h(j ? 'td' : 'th', j ? null : {scope: 'row'}, j ? R(c) : c)))))));
      itens(partes.mv, D.lancamentos.filter(l => is.some(i => noMes(l, i))).map((l, k) => ({l, k})).sort((a, b) => b.l[0].localeCompare(a.l[0]) || b.k - a.k).map(({l}) => ({d: l[0], nome: l[1], cor: corInv(D.cofrinhos.findIndex(c => c.nome === l[1])), sub: [l[2], l[4]].filter(Boolean).join(' · '), v: l[3], sinal: l[2] === RET ? '− ' : '+ '})), 'Nenhuma movimentação ' + quando() + '.');
    }
  }
};
function aro() { const s = svg('svg', {viewBox: '0 0 42 42', 'aria-hidden': 'true'}); s.append(svg('circle', {cx: 21, cy: 21, r: 15.915, style: 'stroke:var(--soft);stroke-width:5'}), svg('circle', {cx: 21, cy: 21, r: 15.915, 'stroke-dasharray': '0 100', transform: 'rotate(-90 21 21)', style: 'stroke:var(--s7);stroke-width:5'})); return s; }
function pote(c, k) {
  const o = svg('svg', {viewBox: '0 0 800 10', preserveAspectRatio: 'none', 'aria-hidden': 'true'}); o.append(svg('path', {d: 'M0 5Q12.5 0 25 5' + Array.from({length: 31}, (_, i) => `T${50 + i * 25} 5`).join('') + 'V10H0Z'}));
  return h('div', {class: 'pote', css: '--k:' + corInv(k)}, h('div', {class: 'vidro', 'aria-hidden': 'true'}, h('div', {class: 'den'}, h('div', {class: 'agua'}, o)), h('div', {class: 'gota'})), h('div', {class: 'nome'}, c.nome), h('div', {class: 'val'}), h('div', {class: 'sm mut fr'}));
}
// ---------- o líquido acompanha o celular ----------
const gira = {on: false, ouve: false, alvo: 0, a: 0, v: 0, raf: 0, t: 0}, SENSOR = window.DeviceOrientationEvent, PEDE = !!SENSOR && typeof SENSOR.requestPermission === 'function';
const GRADE = Array.from({length: 384}, (_, i) => [(i % 16 + .5) / 16 - .5, (Math.floor(i / 16) + .5) / 24 - .5]);
function inclina(e) {
  if (vista !== 'investimentos' || e.beta === null || e.gamma === null) return;
  const g = Math.PI / 180, b = e.beta * g, c = e.gamma * g, o = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * g, x = Math.cos(b) * Math.sin(c), y = -Math.sin(b), sx = x * Math.cos(o) - y * Math.sin(o), sy = x * Math.sin(o) + y * Math.cos(o);
  if (!gira.on) { gira.on = true; const bt = $('#mov'); if (bt) bt.hidden = true; }
  if (Math.hypot(sx, sy) > .2) gira.alvo = Math.atan2(-sx, -sy); // deitado na mesa não há para onde escorrer
  acorda();
}
function acorda() { if (!gira.raf && gira.on) { gira.t = 0; gira.raf = requestAnimationFrame(balanca); } }
function balanca(t) {
  const ps = partes.pt && partes.pt.isConnected ? [...partes.pt.children] : []; gira.raf = 0; if (!ps.length) return;
  const dt = Math.min(.034, gira.t ? (t - gira.t) / 1000 : .016), d = Math.atan2(Math.sin(gira.alvo - gira.a), Math.cos(gira.alvo - gira.a)); gira.t = t;
  gira.v += (d * 70 - gira.v * 7) * dt; gira.a += gira.v * dt; let mexe = Math.abs(d) > .004 || Math.abs(gira.v) > .01;
  const s = Math.sin(gira.a), c = Math.cos(gira.a);
  for (const p of ps) {
    const n = p._y === undefined ? 1.05 : p._y; if (p._n === undefined) p._n = n; p._n += (n - p._n) * Math.min(1, dt * 4); if (Math.abs(n - p._n) > .002) mexe = true; else p._n = n;
    // Mesma quantidade de líquido em qualquer ângulo: acha a altura da superfície que deixa a mesma área embaixo.
    const den = p.querySelector('.den'), w = den.clientWidth, h2 = den.clientHeight, f = 1 - p._n, pr = GRADE.map(([x, y]) => -x * w * s + y * h2 * c).sort((a, b) => a - b), k = (1 - f) * pr.length - .5, i = Math.max(0, Math.min(pr.length - 2, Math.floor(k))), q = f <= 0 ? pr[pr.length - 1] + 14 : pr[i] + (pr[i + 1] - pr[i]) * (k - i);
    const ag = p.querySelector('.agua'); ag.style.transition = 'none'; ag.style.transform = `translate(${(-s * q).toFixed(2)}px,${(c * q + h2 / 2).toFixed(2)}px) rotate(${gira.a.toFixed(4)}rad)`;
  }
  if (mexe) gira.raf = requestAnimationFrame(balanca);
}
function escutaMov() { if (!gira.ouve) { gira.ouve = true; addEventListener('deviceorientation', inclina); } }
async function ligaMov() { try { if (await SENSOR.requestPermission() === 'granted') { escutaMov(); $('#mov').hidden = true; } else toast('Sem permissão, a animação continua normal.'); } catch { toast('Este aparelho não liberou o movimento.'); } }
if (SENSOR && !calmo) escutaMov(); // onde precisa de permissão, só chega algo depois do botão
function ranking(host, obj, cor, clique) {
  const l = Object.entries(obj).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), t = soma(l, x => x[1]), mx = l.length ? l[0][1] : 1, el = host._r || (host._r = {});
  host.classList.toggle('tem', !!clique && !!catSel); host.style.height = l.length * 56 + 'px';
  for (const k in el) if (!l.some(x => x[0] === k)) { el[k].remove(); delete el[k]; }
  l.forEach(([n, v], i) => {
    let e = el[n]; const novo = !e;
    if (novo) { e = el[n] = h(clique ? 'button' : 'div', {class: 'rk', type: clique ? 'button' : null, onclick: clique ? () => clique(n) : null}, h('span', null, h('i'), h('em', null, n), h('b'), h('small')), h('u')); e.style.transform = `translateY(${i * 56}px)`; host.append(e); }
    e.style.setProperty('--k', typeof cor === 'function' ? cor(n) : cor); if (clique) e.setAttribute('aria-pressed', catSel === n);
    numero(e.querySelector('b'), v); e.querySelector('small').textContent = pct(v / t * 100);
    const f = () => { e.style.transform = `translateY(${i * 56}px)`; e.querySelector('u').style.width = Math.max(1, v / mx * 100) + '%'; }; novo ? depois(f) : f();
  });
  // ordem do teclado e do leitor de tela igual à ordem visual
  l.forEach(([n], i) => { if (host.children[i] !== el[n] && !host.contains(document.activeElement)) host.insertBefore(el[n], host.children[i] || null); });
}

// ---------- desenho ----------
function monta() { partes = {}; $('#app').replaceChildren(...telas[vista].monta()); marcaAba(); semDica(); troca(); }
// troca: mudou o filtro. muda: chegaram dados novos (aí os cofrinhos pingam).
function troca() { partes._troca = true; for (const k of ['li', 'mv']) if (partes[k]) partes[k]._troca = true; telas[vista].muda(); partes._troca = false; for (const k of ['li', 'mv']) if (partes[k]) partes[k]._troca = false; }
const outroAno = () => exemplo ? 0 : (D.anos || []).find(a => a !== D.ano) || 0;
// Troca de ano: lê a planilha do outro ano e guarda a escolha neste aparelho.
async function mudaAno() {
  const a = outroAno(), u = url; if (!a) return; const antes = anoSel; anoSel = a; toast('Abrindo ' + a);
  try { const n = await busca(u, null, a); if (u !== url || exemplo || anoSel !== a) return; if (n.ano !== a) throw Object.assign(new Error(), {msg: 'Não achei a planilha de ' + a}); guarda.set('ano', String(a)); guarda.set('dados', JSON.stringify(n)); estado = 'on'; hora = agora(); guarda.set('hora', hora); inicio(comFila(n)); }
  catch (x) { if (anoSel === a) anoSel = antes; toast(x.msg || 'Sem internet para abrir ' + a); }
}
$('#ano').onclick = mudaAno;
function cabeca() {
  $('#abas [data-v=investimentos]').lastChild.textContent = D.carteira ? 'Investimentos' : 'Cofrinhos';
  poe('#ano', D.ano); const oa = outroAno(), ba = $('#ano'); ba.disabled = !oa; ba.setAttribute('aria-label', oa ? `Ano ${D.ano}. Mudar para ${oa}` : `Ano ${D.ano}`); $('#meses').replaceChildren(...['Ano', ...MES].map((m, i) => h('button', {type: 'button', 'aria-pressed': per === i, onclick() { per = i; todos = false; catSel = null; cabeca(); troca(); }}, m)));
  const at = $('#meses [aria-pressed=true]'); $('#meses').scrollTo({left: at.offsetLeft - $('#meses').clientWidth / 2 + at.offsetWidth / 2, behavior: calmo ? 'auto' : 'smooth'});
  $('#olho').setAttribute('aria-pressed', oculto);
  const c = $('#conexao'); pintaSino(); if (exemplo) { c.className = 'con '; c.lastChild.textContent = 'Exemplo'; } else cabecaCon(); c.setAttribute('aria-label', 'Conexão com a planilha: ' + c.lastChild.textContent);
}
const vazia = d => !d.lancamentos.length && !d.cofrinhos.some(c => c.inicial) && !d.meses.some(m => m.entradas.length || m.saidas.length || m.cartao.length || m.inicial);
function aviso() {
  const a = $('#aviso'); a.hidden = !exemplo && !vazia(D); if (a.hidden) return;
  if (!exemplo) return a.replaceChildren(h('p', null, h('strong', null, 'Planilha ligada, ainda sem lançamentos. '), h('span', {class: 'mut'}, 'O painel se preenche sozinho quando você lançar.')), h('div', null, D.carteira && h('button', {type: 'button', class: 'forte', onclick: () => telaCarteira()}, 'Abrir a Carteira'), h('button', {type: 'button', class: 'forte', onclick() { exemplo = true; inicio(DEMO()); }}, 'Ver como fica com dados')));

  a.replaceChildren(h('p', null, h('strong', null, 'Dados de exemplo. '), h('span', {class: 'mut'}, url ? 'Estes números são inventados.' : 'Estes números são inventados. Ligue a planilha para ver os seus.')), h('div', null, h('button', {type: 'button', class: 'forte', onclick: url ? voltar : abreDlg}, url ? 'Voltar para a minha' : 'Ligar planilha'), h('button', {type: 'button', onclick: () => simula(DEP)}, 'Simular depósito'), h('button', {type: 'button', onclick: () => simula(RET)}, 'Simular retirada')));
}
function voltar() { exemplo = false; let d = null; try { d = JSON.parse(guarda.get('dados')); } catch {} if (!d) return location.reload(); inicio(comFila(d)); atualiza(); }
const toast = (t, rot, f, ms) => { const e = h('div', {class: f ? 'acao' : null}, t, f && h('button', {type: 'button', onclick() { e.remove(); f(); }}, rot)); $('#toasts').append(e); setTimeout(() => e.remove(), ms || (f ? 9000 : 4500)); };
function recebe(n, avisa) {
  const velho = D; D = n;
  if (avisa && velho) {
    const c = {}; velho.lancamentos.forEach(l => { const k = l.join('|'); c[k] = (c[k] || 0) + 1; });
    const nv = n.lancamentos.filter(l => { const k = l.join('|'); return c[k] ? (c[k]--, false) : true; });
    nv.length > 3 ? toast(nv.length + ' movimentações novas') : nv.forEach(l => toast(`${l[2]} de ${R(l[3])} em ${l[1]}`));
  }
  aviso(); cabeca(); partes.pt && partes.pt._n !== D.cofrinhos.map(c => c.nome).join('|') ? monta() : telas[vista].muda();
}
function simula(tipo) {
  if (vista !== 'investimentos') { vista = 'investimentos'; monta(); }
  const m = per || 6, c = D.cofrinhos[Math.floor(Math.random() * D.cofrinhos.length)], s = saldoCof(c, m), v = tipo === RET ? Math.min(s, 50 * (1 + Math.floor(Math.random() * 6))) : 100 * (1 + Math.floor(Math.random() * 6));
  if (v <= 0) return toast('Este cofrinho está vazio');
  const n = structuredClone(D); n.lancamentos.push([`${D.ano}-${String(m).padStart(2, '0')}-28`, c.nome, tipo, v, 'simulação']); recebe(n, true);
}

// ---------- planilha ----------
let lendo = false;
async function busca(u, corpo, ano) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 60000);
  try { const r = await (await fetch(u, {method: 'POST', body: JSON.stringify({...(corpo || (ano ? {ano} : {})), ...(aberto && !(corpo && corpo.chave) ? {chave: aberto.chave} : {})}), signal: c.signal, credentials: 'omit'})).json(); if (r.trava) { if (u === url && !exemplo && !(corpo && corpo.chave)) pedeSenha(r); throw Object.assign(new Error(r.erro), {trava: r}); } if (corpo && r.ok && !(corpo.chave && !corpo.acao)) return r; if (!r.ok || !Array.isArray(r.meses) || r.meses.length !== 12) throw Object.assign(new Error(r.erro || 'Resposta inesperada da planilha'), {msg: r.erro || 'Resposta inesperada da planilha'}); return r; } finally { clearTimeout(t); }
}
const agora = () => new Date().toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'});
async function atualiza() {
  if (exemplo || lendo || document.hidden) return; lendo = true; const u = url, an = anoSel, t0 = Date.now(), anterior = guarda.get('dados'); estado = 'busy'; cabecaCon();
  try { const n = await busca(u, null, an); if (u !== url || exemplo || an !== anoSel) return; estado = 'on'; erroLer = ''; hora = agora(); const s = JSON.stringify(n), tinha = fila.length + cadp.length; guarda.set('hora', hora); naPlanilha(n, [...cadp, ...fila].filter(x => x.ok && x.ok <= t0)); poeFila(fila.filter(x => !x.ok || x.ok > t0)); poeCadp(cadp.filter(x => !x.ok || x.ok > t0)); if (s !== anterior || tinha) { guarda.set('dados', s); recebe(comFila(n), s !== anterior); reabre(); } }
  catch (x) { estado = 'off'; erroLer = x.msg || ''; } finally { lendo = false; cabecaCon(); }
}
function cabecaCon() { const c = $('#conexao'); if (exemplo) return; const n = naFila(); pintaSino(); c.className = 'con ' + (n ? estado + ' sobe' : estado); c.lastChild.textContent = estado === 'off' ? 'Sem conexão' : hora || 'Lendo…'; }
// Cada leitura ocupa a planilha por alguns segundos, por isso o intervalo é folgado.
setInterval(envia, 30000); setInterval(atualiza, 120000); addEventListener('online', () => envia()); addEventListener('visibilitychange', atualiza); addEventListener('online', atualiza);
function abreDlg() { $('#err').textContent = ''; $('#url').value = ''; $('#sair').hidden = !url; $('#dt').textContent = !url ? 'Ligar minha planilha' : 'Planilha ligada'; $('#dlg').showModal(); }
$('#conexao').onclick = abreDlg; $('#fechar').onclick = () => $('#dlg').close();
$('#sair').onclick = () => { esquece(); url = null; anoSel = 0; fila = []; cadp = []; envios = []; notas = {itens: [], lidas: [], fora: []}; achados = []; erroLer = ''; exemplo = true; hora = ''; $('#dlg').close(); inicio(DEMO()); };
$('#fcon').onsubmit = async e => {
  e.preventDefault(); const u = $('#url').value.trim().replace(/[?#].*$/, ''), b = $('#fcon .forte'), er = $('#err'); if (b.disabled) return; er.textContent = '';
  if (!URL_OK.test(u)) { er.textContent = 'Este não é o endereço certo. Ele começa com https://script.google.com e termina em /exec.'; return; }
  b.disabled = true; b.textContent = 'Ligando…';
  try { const n = await busca(u); url = u; exemplo = false; estado = 'on'; hora = agora(); guarda.set('url', u); guarda.set('dados', JSON.stringify(n)); guarda.set('hora', hora); $('#dlg').close(); inicio(comFila(n)); toast('Planilha ligada'); }
  catch (x) { if (x.trava) { $('#dlg').close(); pedeSenha(x.trava, u); return; } er.textContent = x.msg || 'Não consegui falar com o Google. Confira a internet e se "Quem pode acessar" ficou como Qualquer pessoa.'; }
  finally { b.disabled = false; b.textContent = 'Ligar'; }
};
$('#olho').onclick = () => { oculto = !oculto; guarda.set('oculto', oculto ? '1' : '0'); cabeca(); troca(); };
// O Lançar abre por baixo do menu, que continua valendo. Sair pelo menu guarda o que já foi preenchido; o ✕ descarta.
let guardaLan = false;
function marcaAba() { const l = $('#lan').open; document.querySelectorAll('#abas button').forEach(b => (l ? b.id === 'mais' : b.dataset.v === vista) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); }
function mostraLan() { guardaLan = false; if ($('#lan').open) return; $('#lan').show(); document.body.classList.add('lancando'); $('#app').inert = $('header').inert = $('#aviso').inert = true; semDica(); marcaAba(); }
function abreAba(v) { vista = v; catSel = null; todos = false; guarda.set('vista', v); monta(); scrollTo(0, 0); }
document.querySelectorAll('#abas [data-v]').forEach(b => b.onclick = () => { if ($('#lan').open) { guardaLan = !!L && !['tipo', 'voz', 'teste'].includes(L.passo); $('#lan').close(); } abreAba(b.dataset.v); });
let larg = innerWidth; addEventListener('resize', () => { if (innerWidth !== larg) { larg = innerWidth; troca(); } });

// ---------- lançar ----------
// O lançamento aparece na hora e entra numa fila. Sem internet, espera e vai sozinho depois.
let fila = []; try { fila = JSON.parse(guarda.get('fila')) || []; } catch {}
const poeFila = f => { fila = f; guarda.set('fila', f.length ? JSON.stringify(f) : null); };
// Cadastros esperam na mesma fila e vão antes dos lançamentos, que podem depender deles.
let cadp = []; try { cadp = JSON.parse(guarda.get('cadp')) || []; } catch {}
const poeCadp = f => { cadp = f; guarda.set('cadp', f.length ? JSON.stringify(f) : null); };
// Recibo de cada envio: os que a planilha confirmou e os que ela recusou. Um recusado fica guardado até ser corrigido ou descartado.
let envios = [], corrige = null; try { envios = JSON.parse(guarda.get('envios')) || []; } catch {}
// Notificações do sino. itens: o que não foi achado na planilha; lidas e fora: o que ele já viu ou dispensou.
let notas = {itens: [], lidas: [], fora: []}, achados = [], erroLer = ''; const leNotas = () => { notas = {itens: [], lidas: [], fora: []}; try { Object.assign(notas, JSON.parse(guarda.get('notas'))); } catch {} }; leNotas();
const gravaNotas = () => { guarda.set('notas', JSON.stringify(notas)); pintaSino(); };
const poeEnvios = l => { let n = 0; envios = l.filter(y => y.erro || ++n <= 30); guarda.set('envios', envios.length ? JSON.stringify(envios) : null); cabecaCon(); };
const quem = x => x.campos ? `${x.op === 'apagar' ? 'Apagar ' : x.op === 'encerrar' ? 'Encerrar ' : ''}${x.op && x.op !== 'corrigir' ? x.antes : x.campos.nome || CAD[x.tipo].n}` : frase(x);
const recibo = (x, erro) => poeEnvios([{id: x.id, txt: quem(x), hora: `${ddmm(iso(new Date()))} ${agora()}`, ...(erro ? {erro, x: {...x, avisou: undefined, tentou: undefined}} : {})}, ...envios.filter(y => y.id !== x.id)]);
const recusou = (x, msg) => { recibo(x, msg); redesenha(); reabre(); toast(`Não foi para a planilha: ${quem(x)}`, 'Ver', () => telaNotas(), 15000); };
// Falha passageira do Google: tenta de novo sozinho.
const passa = e => !e.msg || /lock|timeout|tempo limite|too many|muitas vezes|try again|tente novamente|temporar|serviço|service/i.test(e.msg);
const semRede = e => { if (!e.msg) estado = 'off'; };
const naFila = () => cadp.filter(x => !x.ok).length + fila.filter(x => !x.ok).length;
const comFila = d => { achados = confere(d); return soma2(d); };
const soma2 = d => fila.filter(x => !x.cancela).reduce(aplica, cadp.filter(x => x.ano === d.ano).reduce(aplicaCad, arruma(structuredClone(d))));
// Carteira: cada compra aparece uma vez no mês em que foi feita e as parcelas seguem nos próximos, igual ao que o app mostra ao lançar.
function arruma(d) {
  if (!d.carteira) return d; const l = d.meses.map(() => []);
  d.meses.forEach((M, i) => M.cartao.forEach(c => {
    const m = +c[0].slice(5, 7), aqui = +c[0].slice(0, 4) === d.ano, p = /^(\d+)\/(\d+)$/.exec(c[6]) || [0, 1, 1];
    if (!(d.versao >= 8)) { if (aqui && m !== i + 1) return; if (!aqui) return l[i].push(c); }
    for (let k = +p[1], j = i; k <= +p[2] && j < 12; k++, j++) l[j].push([j > i ? dataMais(c[0], j - i) : c[0], c[1], c[2], c[3], c[4], c[5], +p[2] > 1 ? `${k}/${p[2]}` : '']);
  }));
  d.meses.forEach((M, i) => M.cartao = l[i]); return d;
}
// A compra soma nas faturas certas pela regra da planilha: do dia do fechamento em diante, vai para a seguinte.
function somaFatura(d, x, v) {
  const c = d.cad && d.cad.itens && d.cad.itens.cartao.find(y => y.nome === x.cartao); if (!c) return;
  const j = +x.data.slice(5, 7) + (+x.data.slice(8) >= +c.fecha ? 1 : 0) + (+c.vence <= +c.fecha ? 1 : 0);
  for (let b = j; b < j + x.parcelas && b <= 13; b++) {
    if (b >= 2) d.meses[b - 2].proxima += v; if (b > 12) continue;
    const M = d.meses[b - 1], cat = 'Fatura ' + x.cartao, dt = `${d.ano}-${String(b).padStart(2, '0')}-${String(Math.min(+c.vence, 28)).padStart(2, '0')}`; M.fatura += v; let f = M.faturas.find(l => l[0] === x.cartao && l[1] === cat); if (!f) M.faturas.push(f = [x.cartao, cat, '', 0, dt, false, 'fatura']); f[3] = Math.round((f[3] + v) * 100) / 100;
    if (f[2] === 'Pago') { const s = M.saidas.find(l => l[2] === x.cartao && l[1] === cat); if (s) s[4] = f[3]; M.saida += v; for (let k = b - 1; k < 12; k++) { d.meses[k].saldo -= v; if (k > b - 1) d.meses[k].inicial -= v; } continue; }
    M.aPagar += v; const s = M.saidas.find(l => l[2] === x.cartao && l[1] === cat); if (s) s[4] = f[3]; else M.saidas.push([dt, cat, x.cartao, 'A pagar', f[3], '']);
  }
}
// Renda fixa e conta de todo mês, nos meses em que valem e ainda não foram marcadas.
function tiraFixo(d, k, y, de) {
  const re = k === 'renda', w = re ? 'A receber' : 'A pagar';
  d.meses.forEach((M, i) => { if (i + 1 < de) return; const lf = (re ? M.rendas : M.faturas) || [], a = lf.findIndex(l => l[0] === y.nome && l[1] === y.cat && !l[2]); if (a < 0) return; M[re ? 'aReceber' : 'aPagar'] -= lf[a][3]; lf.splice(a, 1); const lm = re ? M.entradas : M.saidas, b = lm.findIndex(l => l[2] === y.nome && l[1] === y.cat && l[3] === w); if (b >= 0) lm.splice(b, 1); });
}
const mesDe = (d, m, vazio) => !m ? vazio : +m.slice(0, 4) < d.ano ? 0 : +m.slice(0, 4) > d.ano ? 13 : +m.slice(5);
function poeFixo(d, k, y) {
  const re = k === 'renda', a = Math.max(1, mesDe(d, y.de, 1)), z = Math.min(12, mesDe(d, y.ate, 12));
  for (let m = a; m <= z; m++) {
    const M = d.meses[m - 1], lf = re ? M.rendas = M.rendas || [] : M.faturas, dt = `${d.ano}-${String(m).padStart(2, '0')}-${String(Math.min(+y.dia, new Date(d.ano, m, 0).getDate())).padStart(2, '0')}`; if (lf.some(l => l[0] === y.nome && l[1] === y.cat)) continue;
    lf.push([y.nome, y.cat, '', +y.valor, dt, false, re ? 'renda' : 'conta']); (re ? M.entradas : M.saidas).push([dt, y.cat, y.nome, re ? 'A receber' : 'A pagar', +y.valor, '']); M[re ? 'aReceber' : 'aPagar'] += +y.valor;
  }
}
// Mostra o cadastro na hora. A leitura seguinte da planilha traz a versão definitiva.
function aplicaCad(d, x) {
  const c = x.campos || {}, C = d.cad, I = C && C.itens, k = x.tipo, L = {cartao: d.cartoes, classe: d.gastos, entrada: d.rendas, grupo: C && C.grupos, banco: C && C.bancos, tipo: C && C.tipos, pessoa: C && C.pessoas}[k], v = Number(c.valor) || 0, mm = m => `${d.ano}-${String(m).padStart(2, '0')}`; if (!C) return d;
  if (k === 'saldo') { const s = v - C.inicial; C.inicial = v; d.meses.forEach(m => { m.inicial += s; m.saldo += s; }); return d; }
  if (k === 'guardar') { C.guardar = v; return d; }
  if (x.op) {
    const i = I ? I[k].findIndex(y => y.lin === x.lin && y.col === x.col && y.nome === x.antes) : -1, y = i >= 0 && I[k][i]; if (!y) return d;
    const fx = k === 'renda' || k === 'fixa', era = {...y}, ini = Math.max(1, mesDe(d, y.de, 1));
    if (x.op === 'encerrar') { y.ate = +c.mes ? mm(+c.mes) : ''; tiraFixo(d, k, era, +c.mes ? +c.mes + 1 : 13); poeFixo(d, k, y); }
    if (fx && x.op === 'apagar') tiraFixo(d, k, era, 1);
    const j = L ? L.indexOf(x.antes) : -1, f = k === 'invest' ? d.cofrinhos.findIndex(o => o.nome === x.antes) : -1;
    if (x.op === 'apagar') { I[k].splice(i, 1); if (j >= 0) L.splice(j, 1); if (f >= 0) d.cofrinhos.splice(f, 1); }
    if (x.op === 'corrigir') { Object.assign(y, c, {lin: y.lin, col: y.col}); if (fx) { tiraFixo(d, k, era, ini); poeFixo(d, k, y); } else d.meses.forEach(M => { const troca = (l, n) => l.forEach(z => { if (z[n] === x.antes) z[n] = c.nome; }); if (k === 'classe') { troca(M.saidas, 1); troca(M.cartao, 3); } if (k === 'entrada') troca(M.entradas, 1); if (k === 'cartao') { troca(M.cartao, 2); [M.faturas, M.saidas].forEach((l, n) => l.forEach(z => { if (z[1] === 'Fatura ' + x.antes) { z[1] = 'Fatura ' + c.nome; z[n ? 2 : 0] = c.nome; } })); } }); if (j >= 0) L[j] = c.nome; if (f >= 0) { Object.assign(d.cofrinhos[f], {nome: c.nome, inicial: Number(c.tinha) || 0, meta: Number(c.meta) || 0}); d.lancamentos.forEach(l => { if (l[1] === x.antes) l[1] = c.nome; }); } }
    return d;
  }
  if (L && !L.includes(c.nome)) L.push(c.nome);
  if (k === 'invest' && !d.cofrinhos.some(o => o.nome === c.nome)) d.cofrinhos.push({nome: c.nome, inicial: Number(c.tinha) || 0, meta: Number(c.meta) || 0});
  if (k === 'renda' || k === 'fixa') { const velho = I && I[k].find(y => y.nome === c.nome && y.cat === c.cat && !y.ate); if (velho) { velho.ate = mm(+c.mes - 1); tiraFixo(d, k, velho, +c.mes); } poeFixo(d, k, {...c, de: mm(+c.mes), ate: ''}); }
  if (I) I[k].push({...c, novo: true, de: c.mes ? mm(+c.mes) : '', ate: ''});
  return d;
}
function aplica(d, x) {
  if (+x.data.slice(0, 4) !== d.ano) return aplicaResto(d, x);
  const i = +x.data.slice(5, 7) - 1, v = x.valor;
  if (x.tipo === 'cofrinho') {
    d.lancamentos.push([x.data, x.categoria, x.movimento, v, d.carteira ? '' : x.quem]);
    // Na Carteira, guardar tira da conta e retirar devolve.
    if (d.carteira && x.movimento !== REN) { const s = x.movimento === RET ? v : -v; for (let k = i; k < 12; k++) { d.meses[k].saldo += s; if (k > i) d.meses[k].inicial += s; } }
  }
  else if (x.tipo === 'cartao' && d.carteira) { const n = x.parcelas, p = Math.round(v * 100 / n) / 100; for (let k = 0; k < n && i + k < 12; k++) d.meses[i + k].cartao.push([dataMais(x.data, k), x.quem || x.categoria, x.cartao, x.categoria, '', p, n > 1 ? `${k + 1}/${n}` : '']); somaFatura(d, x, p); }
  else if (x.tipo === 'cartao') { const n = x.parcelas, c = Math.round(v * 100), p = Math.floor(c / n); for (let k = 0; k < n && i + k < 12; k++) d.meses[i + k].cartao.push([dataMais(x.data, k), x.quem, x.cartao, x.categoria, x.quem, (k ? p : c - p * (n - 1)) / 100, n > 1 ? `${k + 1}/${n}` : '']); }
  else {
    const e = x.tipo === 'entrada' || x.tipo === 'renda', s = e ? v : -v, M = d.meses[i];
    if (x.tipo === 'renda') {
      const f = (M.rendas || []).find(l => l[0] === x.cartao && l[1] === x.categoria && !l[2]), l = M.entradas.find(l => l[2] === x.cartao && l[1] === x.categoria && l[3] === 'A receber'); if (!f) return d;
      M.aReceber = Math.max(0, M.aReceber - f[3]); f[2] = 'Recebido'; f[3] = v; if (l) { l[3] = 'Recebido'; l[4] = v; }
    } else if (x.tipo === 'fatura') {
      const fs = (M.faturas || []).filter(l => l[0] === x.cartao && (!d.carteira || l[1] === x.categoria)), f = fs.find(l => l[2] !== 'Pago') || fs[0], ls = M.saidas.filter(l => l[2] === x.cartao && l[1] === x.categoria), l = d.carteira ? ls.find(l => l[3] === 'A pagar') : ls[0], prev = l && d.carteira ? l[4] : v; if (d.carteira && f && !f[2] && f[6] === 'fatura') { M.fatura += v - prev; if (i) d.meses[i - 1].proxima += v - prev; } if (f) { if (f[2] === 'Pago') return d; f[2] = 'Pago'; f[3] = v; f[5] = false; }
      if (l) { if (l[3] === 'A pagar') M.aPagar = Math.max(0, M.aPagar - prev); l[3] = 'Pago'; if (d.carteira) l[4] = v; } else M.saidas.push([x.data, x.categoria, x.cartao, 'Pago', v, '']);
    } else (e ? M.entradas : M.saidas).push([x.data, x.categoria, x.quem || (d.carteira ? x.categoria : ''), e ? 'Recebido' : 'Pago', v, '']);
    M[e ? 'entrada' : 'saida'] += v;
    for (let k = i; k < 12; k++) { d.meses[k].saldo += s; if (k > i) d.meses[k].inicial += s; }
  }
  return d;
}
// Parcelas de uma compra do ano anterior que caem neste ano.
function aplicaResto(d, x) {
  if (x.tipo !== 'cartao' || +x.data.slice(0, 4) !== d.ano - 1) return d;
  const n = x.parcelas, p = Math.floor(Math.round(x.valor * 100) / n);
  for (let k = 13 - +x.data.slice(5, 7); k < n && +x.data.slice(5, 7) + k <= 24; k++) d.meses[+x.data.slice(5, 7) + k - 13].cartao.push([dataMais(x.data, k), x.quem, x.cartao, x.categoria, x.quem, p / 100, `${k + 1}/${n}`]);
  return d;
}
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dataMais = (s, k) => { const [a, m, d] = s.split('-').map(Number), u = new Date(a, m + k, 0).getDate(); return iso(new Date(a, m - 1 + k, Math.min(d, u))); };
let mandando = false;
async function envia() {
  if (mandando || exemplo || !url) return; mandando = true; cabecaCon();
  try {
    for (let x; (x = cadp.find(y => !y.ok));) {
      const {id, ok, tentou, ...corpo} = x, tira = () => poeCadp(cadp.filter(y => y.id !== id)); x.tentou = true; poeCadp(cadp);
      try { const r = await busca(url, {acao: 'cadastrar', ...corpo}); if (!r.cadastrado) throw Object.assign(new Error(), {msg: 'A ponte precisa ser atualizada.'}); }
      catch (e) {
        if (e.trava) return; if (passa(e)) return semRede(e);
        // Reenvio de algo que já tinha chegado à planilha.
        if (!(tentou && /já está cadastrado|A planilha mudou/.test(e.msg))) { tira(); recusou(x, e.msg); continue; }
      }
      x.ok = Date.now(); poeCadp(cadp); recibo(x); reabre();
    }
    for (let x; (x = fila.find(y => !y.ok));) {
      x.indo = true; poeFila(fila); let r; try { r = await busca(url, {acao: 'lancar', ...x}); } catch (e) {
        if (e.trava) break; if (passa(e)) { semRede(e); break; }
        poeFila(fila.filter(y => y.id !== x.id)); recusou(x, e.msg); continue;
      }
      if (r.gravado !== x.id) { poeFila(fila.filter(y => y.id !== x.id)); recusou(x, 'A ponte precisa ser atualizada.'); break; }
      x.ok = Date.now(); poeFila(fila); recibo(x); reabre(); if (x.cancela) await desfaz(x);
    }
  } finally { mandando = false; cabecaCon(); }
  if (!naFila() && (fila.length || cadp.length)) atualiza();
}
const frase = x => x.tipo === 'renda' || x.tipo === 'fatura' && !/^fatura/i.test(x.categoria) ? `${x.cartao}, ${real.format(x.valor)}` : x.tipo === 'fatura' ? `${x.categoria}, ${real.format(x.valor)}` : `${real.format(x.valor)} ${x.tipo === 'cofrinho' ? `(${x.movimento.toLowerCase()})` : ''} em ${x.categoria}`.replace('  ', ' ');
function redesenha() { let d = null; try { d = JSON.parse(guarda.get('dados')); } catch {} if (d && !exemplo) recebe(comFila(d)); }
async function desfaz(x) {
  const y = fila.find(z => z.id === x.id); if (y && !y.ok) { if (y.indo) { y.cancela = true; poeFila(fila); } else poeFila(fila.filter(z => z.id !== x.id)); redesenha(); return toast('Lançamento desfeito'); }
  try { await busca(url, {acao: 'desfazer', id: x.id}); poeFila(fila.filter(y => y.id !== x.id)); redesenha(); toast('Lançamento desfeito'); atualiza(); }
  catch (e) { toast(e.msg || 'Sem internet para desfazer. Tente de novo.', 'Tentar', () => desfaz(x)); }
}

// Uma pergunta por tela. Cada resposta decide qual é a próxima, e só aparece o que falta.
let L = null;
const CAMINHO = {conta: ['tipo', 'como', 'valor', 'cat', 'fim'], cartao: ['tipo', 'como', 'cartao', 'valor', 'cat', 'fim'], saida: ['tipo', 'como', 'valor', 'cat', 'fim'], entrada: ['tipo', 'valor', 'cat', 'fim'], cofrinho: ['tipo', 'mov', 'cat', 'valor', 'fim'], fatura: ['tipo', 'qual', 'valor', 'fim'], renda: ['tipo', 'qual', 'valor', 'fim'], fixa: ['tipo', 'qual', 'fim']};
const caminho = () => { const c = CAMINHO[L.tipo === 'fatura' && L.fixo ? 'fixa' : L.tipo] || CAMINHO.saida; return L.fora && L.tipo !== 'fatura' ? [...c.slice(0, -1), 'data', 'fim'] : c; };
const falta = {qual: () => !L.cartao, tipo: () => !L.tipo, como: () => !['conta', 'cartao'].includes(L.tipo), cartao: () => !D.cartoes.includes(L.cartao), mov: () => !L.movimento, valor: () => !L.valor, cat: () => !L.categoria, data: () => L.data.slice(0, 4) !== String(D.ano), fim: () => true};
function faltaPonte() {
  L = null; $('#lan').replaceChildren(h('div', {class: 'tela'}, h('h2', null, 'Falta um passo'), h('p', null, 'Para usar isso, a ponte com a planilha precisa ser atualizada uma vez, no computador.'), h('p', null, h('a', {href: 'ligar.html#atualizar', target: '_blank', rel: 'noopener'}, 'Ver o passo a passo')), h('button', {type: 'button', class: 'largo', onclick: abreVoz}, 'Testar por voz'), h('button', {type: 'button', class: 'forte largo', onclick() { $('#lan').close(); atualiza(); }}, 'Entendi')));
  mostraLan();
}
function novoLan() {
  const n = iso(new Date()), a = String(D.ano), dt = n.slice(0, 4) === a ? n : n < a ? a + '-01-01' : a + '-12-31';
  return {tipo: '', valor: 0, categoria: '', cartao: '', movimento: '', data: dt, quem: '', parcelas: 1};
}
function abreLan(x) {
  if (!exemplo && !(D.versao >= 2)) return faltaPonte();
  L = x ? {...x} : novoLan();
  L.passo = x ? 'fim' : 'tipo'; mostraLan(); tela();
}
function segue() {
  if (!L.voz && L.passo === 'tipo' && L.tipo === 'fatura' && !exemplo && !(D.versao >= 3)) return faltaPonte();
  const c = caminho(), i = c.indexOf(L.passo);
  L.passo = L.muda ? c.find(p => falta[p]()) : c[i + 1]; if (L.passo === 'fim') L.muda = false;
  tela();
}
function volta() {
  if (L.escolhe) { L.escolhe = false; return tela(-1); }
  if (L.voz && L.passo === 'cat' && L.todas) { L.todas = false; return tela(-1); }
  if (L.passo === 'voz') { paraVoz(); if (!exemplo && !(D.versao >= 2)) return $('#lan').close(); L = novoLan(); L.passo = 'tipo'; return tela(-1); }
  if (L.voz && L.passo === 'teste' || L.voz && L.passo === 'fim') return abreVoz();
  if (L.muda && !caminho().some(p => p !== 'fim' && falta[p]())) { L.muda = false; L.passo = 'fim'; return tela(-1); }
  const c = caminho(), i = c.indexOf(L.passo); if (i <= 0) return $('#lan').close(); L.passo = c[i - 1]; tela(-1);
}
addEventListener('keydown', e => { if (e.key === 'Escape' && $('#lan').open) { e.preventDefault(); L ? volta() : K ? voltaCad() : $('#lan').close(); } });
// As que ele mais usa vêm primeiro. Fatura fica de fora porque a planilha já calcula pelas compras.
function opcoes() {
  if (L.tipo === 'cofrinho') return D.cofrinhos.filter(c => !c.livre).map(c => c.nome);
  // Linha só com um ponto na planilha não é classificação. Nunca sai na ordem da planilha.
  return entende.ordena((L.tipo === 'entrada' ? D.rendas : D.gastos.filter(c => !/^fatura/i.test(c))).filter(c => /[\p{L}\d]/u.test(c)), [], usos());
}
function usos() {
  const e = L.tipo === 'entrada', uso = {};
  D.meses.forEach(m => (e ? m.entradas.map(l => l[1]) : [...m.saidas.map(l => l[1]), ...m.cartao.map(l => l[3])]).forEach(c => uso[c] = (uso[c] || 0) + 1));
  return uso;
}
const cartoesOp = (l, sel, f) => h('div', {class: 'ops'}, l.map(([k, n, sub, cor]) => h('button', {type: 'button', 'aria-pressed': String(sel === k), onclick: () => { f(k); segue(); }}, cor && h('i', {style: `background:var(${cor})`}), h('span', null, h('b', null, n), sub && h('small', null, sub)), h('em', {'aria-hidden': 'true'}, '›'))));
const TELAS = {
  tipo: () => ['O que você quer lançar?', h('div', null, cartoesOp([['saida', 'Saída', 'Gastei ou paguei algo', '--s2'], ['entrada', 'Entrada', 'Recebi dinheiro', '--s3'], ['cofrinho', D.carteira ? 'Investimento' : 'Cofrinho', 'Guardei ou retirei', '--s7'],
    D.carteira ? ['fatura', 'Paguei uma conta', 'Fatura do cartão ou conta de todo mês', '--s1'] : ['fatura', 'Paguei a fatura', 'Marcar a fatura do cartão como paga', '--s1'], ...(D.meses.some(m => (m.rendas || []).length) ? [['renda', 'Recebi a renda fixa', 'Salário e outras cadastradas no Menu', '--s4']] : [])], ['conta', 'cartao'].includes(L.tipo) ? 'saida' : L.tipo, k => { if (k === 'saida' && ['conta', 'cartao'].includes(L.tipo)) return; if (k !== L.tipo) { L.categoria = L.cartao = ''; L.sug = []; if (!L.voz) L.valor = 0; L.fixo = false; } if (k !== 'saida') L.parcelas = 1; L.tipo = k; }), !L.voz && h('button', {type: 'button', class: 'falar', onclick() { abreVoz(); ouve(); }}, mic(), h('span', null, h('b', null, 'Está com pressa?'), h('small', null, 'Fale aqui que nós lançamos para você.'))))],
  como: () => ['Como você pagou?', cartoesOp([['conta', 'Pix ou débito', 'Sai do saldo na hora', '--s3'], ['cartao', 'Cartão de crédito', 'Entra na fatura', '--s1']], L.tipo, k => { L.tipo = k; if (k === 'cartao') L.cartao = D.cartoes.length === 1 ? D.cartoes[0] : ''; if (k === 'conta') L.parcelas = 1; })],
  cartao: () => ['Qual cartão?', cartoesOp(D.cartoes.map((c, i) => [c, c, '', '--s' + (i % 8 + 1)]), L.cartao, k => { L.cartao = k; })],
  qual: () => {
    const re = L.tipo === 'renda', C = D.carteira;
    const m = +L.data.slice(5, 7), sel = h('select', {id: 'lm', 'aria-label': 'Mês'}, MESES.map((n, i) => h('option', {value: i + 1}, (re ? 'Renda de ' : C ? 'Contas de ' : 'Fatura de ') + n))); sel.value = m;
    sel.onchange = () => { L.data = `${D.ano}-${sel.value.padStart(2, '0')}-01`; L.cartao = ''; L.valor = 0; L.fixo = false; tela(0); };
    const fs = (D.meses[m - 1][re ? 'rendas' : 'faturas'] || []).map((f, i) => { const paga = f[2] === 'Pago' || f[2] === 'Recebido', nada = !paga && !f[5] && !f[3]; return h('button', {type: 'button', disabled: paga || nada ? '' : null, 'aria-pressed': String(L.cartao === f[0] && L.categoria === f[1]), onclick() { const n = f[0] !== L.cartao || f[1] !== L.categoria; L.cartao = f[0]; L.categoria = f[1]; if (f[4]) L.data = f[4]; L.fixo = !C && f[3] > 0; if (L.fixo || C && n && !L.voz) L.valor = f[3]; else if (n && !L.voz) L.valor = 0; segue(); }}, h('i', {style: `background:var(--s${i % 8 + 1})`}), h('span', null, h('b', null, C && f[6] !== 'fatura' ? f[0] : f[1]), h('small', null, paga ? `${re ? 'Já recebida' : 'Já está paga'}, ${real.format(f[3])}` : nada ? 'Nada para pagar neste mês' : `${f[3] ? real.format(f[3]) : 'Você digita o valor'}${f[4] ? `, vence dia ${+f[4].slice(8)}` : ''}`)), h('em', {'aria-hidden': 'true'}, paga ? '✓' : nada ? '' : '›')); });
    return [re ? 'O que você recebeu?' : C ? 'O que você pagou?' : 'Qual fatura você pagou?', h('div', null, sel, h('div', {class: 'ops', style: 'margin-top:14px'}, fs.length ? fs : h('p', {class: 'mut'}, 'Nada cadastrado para este mês no Menu da planilha.')))];
  },
  mov: () => ['O que você fez?', cartoesOp([[DEP, 'Depositei', 'Guardei dinheiro', '--s3'], [RET, 'Retirei', 'Tirei dinheiro', '--s2'], [REN, 'Rendeu', 'O banco pagou rendimento', '--s7']], L.movimento, k => { L.movimento = k; })],
  valor: () => {
    const cart = L.tipo === 'cartao', v = h('input', {id: 'lv', inputmode: 'numeric', enterkeyhint: 'next', autocomplete: 'off', 'aria-label': 'Valor', value: L.valor ? real.format(L.valor) : '', placeholder: 'R$ 0,00'}), b = h('button', {type: 'submit', class: 'forte largo'}, 'Continuar'), x = h('p', {class: 'mut sm', id: 'lx'});
    const pinta = () => { const p = L.parcelas, fora = +L.data.slice(5, 7) + p - 13; b.disabled = !L.valor; x.textContent = !cart || p < 2 ? '' : 'Digite o valor total da compra.' + (L.valor ? ` Fica ${p}x de ${real.format(Math.floor(Math.round(L.valor * 100) / p) / 100)}.` : '') + (fora > 0 ? ` ${fora === 1 ? 'A última parcela cai' : `As ${fora} últimas caem`} em ${D.ano + 1}${(D.anos || []).includes(D.ano + 1) ? ' e já vão para a planilha desse ano' : ', fora desta planilha'}.` : ''); };
    v.oninput = () => { L.valor = Number(v.value.replace(/\D/g, '').slice(-9)) / 100; v.value = L.valor ? real.format(L.valor) : ''; v.setSelectionRange(v.value.length, v.value.length); pinta(); };
    const sel = h('select', {id: 'lp', 'aria-label': 'Parcelas'}, Array.from({length: D.carteira ? 24 : 36}, (_, i) => h('option', {value: i + 1}, i ? `${i + 1} parcelas` : 'À vista'))); sel.value = L.parcelas; sel.onchange = () => { L.parcelas = +sel.value; pinta(); };
    pinta();
    return [L.tipo === 'fatura' ? D.carteira ? 'Confirme o valor pago' : 'Qual foi o valor da fatura?' : L.tipo === 'renda' ? 'Confirme o valor recebido' : L.tipo === 'entrada' ? 'Quanto você recebeu?' : L.tipo === 'cofrinho' ? {[DEP]: 'Quanto você guardou?', [RET]: 'Quanto você retirou?', [REN]: 'Quanto rendeu?'}[L.movimento] : 'Quanto foi?', h('form', {onsubmit(e) { e.preventDefault(); if (L.valor) segue(); }}, v, cart && [h('p', {class: 'rot'}, 'Parcelou?'), sel, x], b), v];
  },
  cat: () => {
    const tit = L.tipo === 'cofrinho' ? D.carteira ? 'Qual investimento?' : 'Qual cofrinho?' : L.tipo === 'entrada' ? 'De onde veio?' : 'Com o que foi?';
    if (L.voz) {
      const sg = L.sug || [], o = entende.ordena(opcoes(), sg, usos()), perto = L.dito && sg.length ? `Mais próximas de “${L.dito}”` : sg.length ? 'Mais próximas de ' + sg[0] : 'Mais comuns';
      const toca = c => { L.categoria = c; L.todas = false; };
      return [tit, h('div', null, h('p', {class: 'disse'}, perto + (L.todas ? ' primeiro' : '')), L.todas ? escolhe(o, L.categoria, c => { toca(c); segue(); })
        : cartoesOp(o.slice(0, 4).map((c, i) => [c, c, '', '--s' + (i % 8 + 1)]), L.categoria, toca), !L.todas && o.length > 4 && h('button', {type: 'button', class: 'largo', onclick() { L.todas = true; tela(); }}, 'Ver mais'))];
    }
    const o = opcoes(), curta = o.length <= 8 ? o : [...new Set([...(L.categoria ? [L.categoria] : []), ...o])].slice(0, 6);
    return [tit, escolhe(o, L.categoria, c => { L.categoria = c; L.todas = false; segue(); }, {uma: L.tipo === 'cofrinho', curta})];
  },
  fim: () => {
    const a = String(D.ano), n = iso(new Date()), o = new Date(); o.setDate(o.getDate() - 1); const dias = [[n, 'Hoje'], [iso(o), 'Ontem']].filter(x => x[0].slice(0, 4) === a);
    const d = h('input', {id: 'ld', type: 'date', min: a + '-01-01', max: a + '-12-31', value: L.data, 'aria-label': 'Data'}), bs = dias.map(([k, r]) => h('button', {type: 'button', onclick() { L.data = d.value = k; pinta(); }}, r)), pinta = () => bs.forEach((b, i) => b.setAttribute('aria-pressed', String(dias[i][0] === L.data)));
    d.onchange = () => { if (d.value >= d.min && d.value <= d.max) L.data = d.value; else d.value = L.data; pinta(); }; pinta();
    const q = h('input', {id: 'lq', maxlength: 60, autocomplete: 'off', enterkeyhint: 'done', value: L.quem, placeholder: 'Opcional', 'aria-label': 'Detalhe'}); q.oninput = () => { L.quem = q.value; };
    const linha = (r, v, p) => h('button', {type: 'button', onclick() { L.passo = p; L.muda = true; L.todas = false; tela(-1); }}, h('span', null, r), h('b', null, v), h('em', null, 'Mudar'));
    const disse = L.voz && h('p', {class: 'disse'}, `“${L.voz}”`), teste = L.voz && h('p', {class: 'mut sm'}, 'É um teste: nada vai para a planilha.');
    if (L.tipo === 'renda' || L.tipo === 'fatura') { const re = L.tipo === 'renda', fc = !D.carteira || /^fatura/i.test(L.categoria); return [L.voz ? 'Foi isso?' : re ? 'Marcar como recebida?' : 'Marcar como paga?', h('form', {onsubmit: manda}, disse, h('div', {class: 'res'}, linha(re ? 'Renda' : fc ? 'Fatura' : 'Conta', fc ? L.categoria : L.cartao, 'qual'), linha('Mês', MESES[+L.data.slice(5, 7) - 1], 'qual'), linha('Valor', real.format(L.valor), L.fixo ? 'qual' : 'valor')), teste || h('p', {class: 'mut sm'}, re ? 'O valor entra no saldo do mês.' : 'O valor sai do saldo do mês.'), h('button', {type: 'submit', class: 'forte largo', id: 'lb'}, L.voz ? 'Está certo' : re ? 'Marcar como recebida' : 'Marcar como paga'))]; }
    return [L.voz ? 'Foi isso?' : 'Confira e lance', h('form', {onsubmit: manda}, disse, h('div', {class: 'res'},
      L.voz && L.tipo !== 'entrada' && linha('Tipo', L.tipo === 'cofrinho' ? D.carteira ? 'Investimento' : 'Cofrinho' : 'Saída', 'tipo'),
      linha('Valor', real.format(L.valor) + (L.parcelas > 1 ? ` em ${L.parcelas}x` : ''), 'valor'),
      L.tipo === 'cofrinho' ? linha('O que fez', L.movimento, 'mov') : L.tipo === 'entrada' ? linha('Tipo', 'Entrada', 'tipo') : linha('Pagamento', L.tipo === 'conta' ? 'Pix ou débito' : L.cartao, 'como'),
      linha(L.tipo === 'cofrinho' ? D.carteira ? 'Investimento' : 'Cofrinho' : 'Classificação', L.categoria, 'cat')),
      h('p', {class: 'rot'}, 'Quando?'), h('div', {class: 'quando'}, bs, d), n.slice(0, 4) !== a && h('p', {class: 'mut sm'}, `A data precisa ser de ${a}, o ano da planilha.`),
      h('p', {class: 'rot'}, L.tipo === 'entrada' ? 'Quem pagou?' : L.tipo === 'cofrinho' ? 'Observação' : 'Onde foi?'), q,
      teste, !D.carteira && !L.voz && L.movimento === REN && L.tipo === 'cofrinho' && h('p', {class: 'mut sm'}, 'Lance o rendimento também como Entrada, para o saldo do mês bater.'),
      h('button', {type: 'submit', class: 'forte largo', id: 'lb'}, L.voz ? 'Está certo' : `Lançar ${real.format(L.valor)}`))];
  },
  // Só na voz: a data falada é de outro ano, então a pessoa decide.
  data: () => {
    const a = String(D.ano), br = s => s.split('-').reverse().join('/'), perto = L.fora < a ? a + '-01-01' : a + '-12-31', d = h('input', {type: 'date', id: 'ld', min: a + '-01-01', max: a + '-12-31', value: perto, 'aria-label': 'Data'});
    return ['Essa data não é de ' + a, h('div', null, h('p', {class: 'disse'}, `${L.disseData ? 'Você falou' : 'Hoje é'} ${br(L.fora)}, mas a planilha é de ${a}.`),
      L.escolhe ? h('form', {onsubmit(e) { e.preventDefault(); if (d.value >= d.min && d.value <= d.max) { L.data = d.value; L.escolhe = false; segue(); } }}, d, h('button', {type: 'submit', class: 'forte largo'}, 'Continuar'))
        : [cartoesOp([['perto', 'Usar ' + br(perto), 'O dia mais próximo na planilha', '--s1']], '', () => { L.data = perto; }),
          h('div', {class: 'ops', css: 'margin-top:12px'}, h('button', {type: 'button', onclick() { L.escolhe = true; tela(); }}, h('i', {style: 'background:var(--s3)'}), h('span', null, h('b', null, 'Escolher outra data')), h('em', {'aria-hidden': 'true'}, '›')),
            h('button', {type: 'button', onclick: () => $('#lan').close()}, h('i', {style: 'background:var(--s2)'}), h('span', null, h('b', null, 'Não lançar')), h('em', {'aria-hidden': 'true'}, '›')))])];
  },
  voz: () => {
    const t = h('input', {id: 'vt', autocomplete: 'off', enterkeyhint: 'go', placeholder: 'hoje, 17,90, mercado', 'aria-label': 'Frase do lançamento'}), b = h('button', {type: 'submit', class: 'forte largo', disabled: ''}, 'Continuar');
    t.oninput = () => { paraVoz(); b.disabled = !t.value.trim(); };
    return ['Diga o lançamento', h('form', {class: 'voz', onsubmit(e) { e.preventDefault(); if (t.value.trim()) entendeu(t.value); }},
      h('button', {type: 'button', id: 'vm', 'aria-label': 'Falar', onclick: ouve}, mic()), h('p', {id: 'vs', role: 'status'}, Fala ? 'Toque no microfone e fale' : DITE), t, b,
      h('p', {class: 'mut sm'}, 'Fale um por vez: quando, quanto e com o que. É um teste: nada vai para a planilha.'))];
  },
  teste: () => ['Entendido!', h('div', null, h('p', null, 'Foi só um teste. Nada foi gravado na planilha.'), L.lembra && h('p', {id: 'vl'}, L.lembra), h('button', {type: 'button', class: 'forte largo', onclick() { abreVoz(); ouve(); }}, 'Falar outro'), h('button', {type: 'button', class: 'largo', onclick: () => $('#lan').close()}, 'Terminar'))]
};
// ---------- lançar por voz (teste: não grava) ----------
const Fala = window.SpeechRecognition || window.webkitSpeechRecognition, DITE = 'Toque no campo abaixo e use o microfone do teclado';
const mic = () => { const s = svg('svg', {viewBox: '0 0 24 24', 'aria-hidden': 'true'}); s.append(svg('path', {d: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3ZM5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3'})); return s; };
// Apelidos: "pão" vira a classificação que a pessoa escolheu. Fica só neste aparelho.
let apelidos = {}; try { apelidos = JSON.parse(guarda.get('apelidos')) || {}; } catch {}
function aprende(x) {
  const g = x.tipo === 'fatura' ? '' : ['cofrinho', 'entrada'].includes(x.tipo) ? x.tipo : 'saida'; if (!g || !x.termos || !x.termos.length || x.termos.length > 2 || x.categoria === x.auto) return '';
  x.termos.forEach(t => { if (t.length > 2) apelidos[g + ':' + t] = x.categoria; }); guarda.set('apelidos', JSON.stringify(apelidos)); return `Vou lembrar: “${x.dito}” é ${x.categoria}.`;
}
let ouvindo = null;
function paraVoz(msg) {
  const o = ouvindo; ouvindo = null; if (o) { clearTimeout(o.t); try { o.r.abort(); } catch {} }
  const m = $('#vm'); if (m) m.classList.remove('on'); if (msg && $('#vs')) $('#vs').textContent = msg;
}
function abreVoz() { paraVoz(); L = novoLan(); L.passo = 'voz'; mostraLan(); tela(); }
function ouve() {
  if (ouvindo) return paraVoz('Toque no microfone e fale');
  if (!Fala) { paraVoz(DITE); return $('#vt').focus(); }
  const r = new Fala(), o = ouvindo = {r, txt: ''}, fim = () => { if (ouvindo !== o) return; if (o.txt.trim()) { paraVoz(); entendeu(o.txt); } else paraVoz('Não ouvi. ' + DITE); };
  // No iPhone o reconhecimento às vezes trava sem avisar; o relógio não deixa a tela presa.
  const relogio = ms => { clearTimeout(o.t); o.t = setTimeout(fim, ms); };
  r.lang = 'pt-BR'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
  r.onresult = e => { if (ouvindo !== o) return; o.txt = Array.from(e.results, x => x[0].transcript).join(' ').replace(/\s+/g, ' '); $('#vt').value = o.txt; relogio(2500); };
  r.onend = fim;
  r.onerror = e => { if (ouvindo === o && !o.txt) paraVoz((/not-allowed|service/.test(e.error) ? 'O microfone não abriu aqui. ' : e.error === 'network' ? 'Sem internet para ouvir. ' : 'Não ouvi. ') + DITE); };
  try { r.start(); $('#vm').classList.add('on'); $('#vs').textContent = 'Ouvindo…'; relogio(10000); } catch { paraVoz(DITE); }
}
function entendeu(frase) {
  paraVoz(); const x = entende(frase, D, iso(new Date()), apelidos);
  if (!x.tipo && !x.valor) { $('#vt').value = frase; $('#vs').textContent = 'Não entendi. Diga o valor e com o que foi.'; $('#lan form button[type=submit]').disabled = false; return; }
  if (x.tipo === 'fatura' && !D.meses.some(m => (m.faturas || []).length)) return faltaPonte();
  L = {...novoLan(), ...x, voz: x.frase, auto: x.categoria, fora: x.data.slice(0, 4) !== String(D.ano) ? x.data : '', muda: true}; L.passo = caminho().find(p => falta[p]()); if (L.passo === 'fim') L.muda = false; tela();
}
$('#lan').addEventListener('close', () => { setTimeout(() => { if (!$('#lan').open) corrige = null; });paraVoz(); K = null; document.body.classList.remove('lancando'); $('#app').inert = $('header').inert = $('#aviso').inert = false; marcaAba(); });
function tela(dir = 1) {
  const [tit, corpo, foco] = TELAS[L.passo](), c = caminho(), i = c.indexOf(L.passo), t = h('h2', {tabindex: -1}, tit);
  $('#lan').replaceChildren(h('div', {class: 'lt'}, i ? h('button', {type: 'button', class: 'ico', 'aria-label': 'Voltar', onclick: volta}, '‹') : h('span'), h('div', {class: 'prog', 'aria-hidden': 'true'}, h('i', {style: `width:${(i + 1) / c.length * 100}%`})), h('button', {type: 'button', class: 'ico', 'aria-label': 'Fechar', onclick: () => $('#lan').close()}, '✕')),
    h('div', {class: 'tela' + (dir > 0 ? ' ida' : dir < 0 ? ' vinda' : '')}, t, corpo));
  $('#lan').scrollTop = 0; (foco || t).focus();
}
function manda(e) {
  e.preventDefault(); if (!L || !L.valor || !L.categoria) return;
  if (L.voz) { L.lembra = aprende(L); L.passo = 'teste'; return tela(); }
  const x = {id: Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join(''), tipo: L.tipo, valor: L.valor, categoria: L.categoria, cartao: ['cartao', 'fatura', 'renda'].includes(L.tipo) ? L.cartao : '', movimento: L.tipo === 'cofrinho' ? L.movimento : '', data: L.data, quem: L.quem.trim(), parcelas: L.tipo === 'cartao' ? L.parcelas : 1, t: Date.now()};
  L = null; $('#lan').close(); per = +x.data.slice(5, 7); catSel = null; const v = {cofrinho: 'investimentos', entrada: 'resumo', fatura: 'resumo', renda: 'resumo'}[x.tipo] || 'gastos'; if (vista !== v) abreAba(v); else scrollTo(0, 0);
  const n = aplica(structuredClone(D), x);
  if (exemplo) { recebe(n); return toast(`${frase(x)}: só no exemplo`); }
  resolvido(); poeFila([...fila, x]); recebe(n); toast(frase(x), 'Desfazer', () => desfaz(x)); envia();
}
$('#mais').onclick = () => { if (guardaLan && L && !$('#lan').open) { mostraLan(); tela(0); } else abreLan(); };

// ---------- cadastros (só na Carteira) ----------
// Poucas perguntas por tela. O cadastro vai direto para o Menu da planilha, por isso precisa de internet.
let K = null;
const LST = () => D.cad || {}, nomesD = Array.from({length: 31}, (_, i) => [i + 1, 'Dia ' + (i + 1)]);
const CAD = {
  cartao: {n: 'Cartão', s: 'Nome, fechamento e vencimento', f: [[['nome', 'txt', 'Nome do cartão', 'Nubank'], ['quem', 'txt', 'De quem é?', 'Opcional']], [['fecha', 'dia', 'Fecha em que dia?'], ['vence', 'dia', 'Vence em que dia?']]]},
  renda: {n: 'Renda fixa', s: 'Salário e outras que entram todo mês', f: [[['nome', 'txt', 'Quem paga?', 'Empresa'], ['cat', 'sel', 'Tipo', () => D.rendas]], [['valor', 'val', 'Valor por mês'], ['dia', 'dia', 'Cai em que dia?'], ['mes', 'mes', 'A partir de qual mês?']]], obs: 'Mudou o valor? Cadastre de novo com o mesmo nome e o mês da mudança. Os meses anteriores não mudam.'},
  fixa: {n: 'Conta de todo mês', s: 'Aluguel, luz, internet', f: [[['nome', 'txt', 'Para quem você paga?', 'Imobiliária'], ['cat', 'sel', 'Classificação', () => D.gastos]], [['valor', 'val', 'Valor por mês'], ['dia', 'dia', 'Vence em que dia?'], ['mes', 'mes', 'A partir de qual mês?']]], obs: 'Mudou o valor? Cadastre de novo com o mesmo nome e o mês da mudança. Os meses anteriores não mudam.'},
  invest: {n: 'Investimento', s: 'Cofrinho, CDB, LCI. Vira um cofrinho na tela', f: [[['nome', 'txt', 'Nome', 'Reserva'], ['tipo', 'sel', 'Tipo', () => LST().tipos], ['banco', 'sel', 'Banco', () => LST().bancos]], [['tinha', 'val', 'Quanto já tinha em janeiro?', 0], ['meta', 'val', 'Meta', 0]]]},
  classe: {n: 'Classificação de gasto', s: 'Aparece quando você lança uma saída', f: [[['nome', 'txt', 'Nome', 'Academia'], ['grupo', 'sel', 'Grupo', () => LST().grupos]]]},
  grupo: {n: 'Grupo de gastos', s: 'Como Essencial e Supérfluo', f: [[['nome', 'txt', 'Nome do grupo', 'Lazer']]]},
  saldo: {n: 'Saldo de janeiro', s: 'Só o dinheiro da conta, sem investimentos', f: [[['valor', 'val', 'Quanto tinha na conta?', 0]]]},
  pessoa: {n: 'Pessoa', s: 'Dona de um cartão', novo: 7, f: [[['nome', 'txt', 'Nome', 'Ana']]]},
  banco: {n: 'Banco', s: 'Onde ficam os investimentos', novo: 7, f: [[['nome', 'txt', 'Nome do banco', 'Nubank']]]},
  tipo: {n: 'Tipo de investimento', s: 'Cofrinho, CDB, LCI', novo: 7, f: [[['nome', 'txt', 'Nome do tipo', 'Tesouro']]]},
  entrada: {n: 'Tipo de entrada', s: 'Salário, serviço, venda', novo: 7, f: [[['nome', 'txt', 'Nome do tipo', 'Comissão']]]},
  guardar: {n: 'Quanto guardar por mês', s: 'Sua meta mensal de investimento', f: [[['valor', 'val', 'Valor por mês', 0]]]}
};
function abreCad(tipo, c, de) {
  if (!(D.versao >= 6)) return faltaPonte();
  L = null; K = tipo ? {tipo, i: 0, de: de || telaCarteira, c: c || (tipo === 'saldo' ? {valor: LST().inicial} : tipo === 'guardar' ? {valor: LST().guardar} : {})} : null; mostraLan(); telaCad();
}
function voltaCad() { if (!K) return abreLan(); if (K.i) { K.i--; return telaCad(-1); } const de = K.de; K = null; de ? de(-1) : telaCad(-1); }
// Busca por nome, sem ligar para acento nem maiúscula. O que começa com o texto vem primeiro.
const limpa = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const acha = (l, q, nome = x => x) => { q = limpa(q); const f = l.filter(x => limpa(nome(x)).includes(q)), c = x => limpa(nome(x)).split(/\s+/).some(p => p.startsWith(q)) ? 0 : 1; return f.sort((a, b) => c(a) - c(b)); };
function lupa(muda, id) {
  const s = svg('svg', {viewBox: '0 0 24 24', 'aria-hidden': 'true'}); s.append(svg('circle', {cx: 10.5, cy: 10.5, r: 6.5}), svg('path', {d: 'M15.500 15.500 21 21'}));
  const i = h('input', {type: 'search', id, placeholder: 'Buscar', 'aria-label': id ? null : 'Buscar', autocomplete: 'off', autocapitalize: 'off', enterkeyhint: 'search'}); i.oninput = () => muda(i.value); i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const b = i.closest('.busca').nextElementSibling.querySelector('button'); if (i.value.trim() && b) b.click(); } };
  return h('div', {class: 'busca'}, s, i);
}
// Lista de escolha com lupa. curta: o que aparece antes de digitar.
function escolhe(l, atual, pega, {uma, curta = l, id} = {}) {
  const g = h('div'), pinta = q => { const r = q.trim() ? acha(l, q) : curta; g.replaceChildren(r.length ? h('div', {class: 'grade' + (uma ? ' uma' : '')}, r.map(c => h('button', {type: 'button', 'aria-pressed': String(atual === c), onclick: () => pega(c)}, c))) : h('p', {class: 'mut'}, 'Nada com esse nome.'), !q.trim() && curta.length < l.length && h('button', {type: 'button', class: 'largo', onclick() { curta = l; pinta(''); }}, `Ver todas (${l.length})`) || ''); };
  pinta(''); return h('div', null, l.length > 6 && lupa(pinta, id), g);
}
function campoCad([k, t, rot, x], pronto) {
  let e; const id = 'k-' + k;
  if (t === 'txt') { e = h('input', {id, maxlength: 40, autocomplete: 'off', placeholder: x === 'Opcional' ? x : 'Ex.: ' + x, value: K.c[k] || ''}); e.oninput = () => { K.c[k] = e.value; pronto(); }; }
  else if (t === 'val') { const p = () => { e.value = K.c[k] ? real.format(K.c[k]) : ''; }; e = h('input', {id, inputmode: 'numeric', autocomplete: 'off', placeholder: 'R$ 0,00'}); p(); e.oninput = () => { K.c[k] = Number(e.value.replace(/\D/g, '').slice(-10)) / 100; p(); e.setSelectionRange(e.value.length, e.value.length); pronto(); }; }
  else if (t === 'sel' && (x() || []).length > 6) {
    e = h('div'); const abre = () => e.replaceChildren(escolhe(x(), K.c[k], c => { K.c[k] = c; fecha(); pronto(); }, {id})), fecha = () => e.replaceChildren(h('button', {type: 'button', id, class: 'escolhido', onclick() { abre(); $('#' + id).focus(); }}, h('b', null, K.c[k]), h('span', null, 'Trocar')));
    if (!x().includes(K.c[k])) K.c[k] = ''; K.c[k] ? fecha() : abre();
  }
  else { const l = t === 'dia' ? nomesD : t === 'mes' ? MESES.map((n, i) => [i + 1, n]) : (x() || []).map(n => [n, n]); if (t === 'mes' && !K.c[k]) K.c[k] = 1; e = h('select', {id}, h('option', {value: ''}, 'Escolha'), l.map(([v, n]) => h('option', {value: v}, n))); e.value = K.c[k] || ''; e.onchange = () => { K.c[k] = e.value; pronto(); }; if (!e.value) K.c[k] = ''; }
  return [h('p', {class: 'rot'}, h('label', {for: id}, rot)), e];
}
function telaCad(dir = 1) {
  const T = K && CAD[K.tipo], F = T && (K.item ? T.f.map(p => p.filter(f => f[0] !== 'mes')) : T.f), fs = T && F[K.i], ult = T && K.i === F.length - 1; let corpo;
  if (!T) corpo = h('div', {class: 'ops'}, Object.entries(CAD).filter(([, c]) => !c.novo).map(([k, c], i) => h('button', {type: 'button', onclick: () => abreCad(k)}, h('i', {style: `background:var(--s${i % 8 + 1})`}), h('span', null, h('b', null, c.n), h('small', null, c.s)), h('em', {'aria-hidden': 'true'}, '›'))));
  else {
    const b = h('button', {type: 'submit', class: 'forte largo', id: 'kb'}, ult ? 'Salvar' : 'Continuar'), er = h('p', {role: 'alert', id: 'ke', css: 'color:#b3261e'}), pronto = () => { er.textContent = ''; b.disabled = fs.some(([k, t, r, x]) => x !== 'Opcional' && !(t === 'val' && x === 0) && !String(K.c[k] || '').trim()); };
    corpo = h('form', {onsubmit: e => { e.preventDefault(); if (b.disabled) return; if (!ult) { K.i++; return telaCad(); } salvaCad(); }}, fs.flatMap(f => campoCad(f, pronto)), ult && T.obs && !K.item && h('p', {class: 'mut sm', css: 'margin-top:14px'}, T.obs), er, b); pronto();
  }
  quadro(T ? K.item ? 'Corrigir ' + K.item.nome : T.n : 'O que você quer cadastrar?', corpo, voltaCad, dir, T ? (K.i + 2) / (T.f.length + 1) * 100 : 15);
}
let viva = null; const reabre = () => { if (viva && $('#lan').open) { const y = $('#lan').scrollTop; viva(); $('#lan').scrollTop = y; } };
function quadro(titulo, corpo, volta, dir = 1, prog) {
  viva = null;
  const t = h('h2', {tabindex: -1}, titulo);
  $('#lan').replaceChildren(h('div', {class: 'lt'}, volta ? h('button', {type: 'button', class: 'ico', 'aria-label': 'Voltar', onclick: volta}, '‹') : h('span'), prog ? h('div', {class: 'prog', 'aria-hidden': 'true'}, h('i', {style: `width:${prog}%`})) : h('span'), h('button', {type: 'button', class: 'ico', 'aria-label': 'Fechar', onclick: () => $('#lan').close()}, '✕')),
    h('div', {class: 'tela' + (dir > 0 ? ' ida' : dir ? ' vinda' : '')}, t, corpo)); $('#lan').scrollTop = 0; if (dir) t.focus();
}
// Entra na fila e a tela segue na hora. Se a planilha recusar, um aviso explica o motivo.
function poeCad(x) { x = {id: Math.random().toString(36).slice(2, 10), ano: D.ano, t: Date.now(), ...x}; resolvido(); poeCadp([...cadp, x]); recebe(aplicaCad(structuredClone(D), x)); toast(`${x.campos.nome || x.antes || CAD[x.tipo].n}: ${{apagar: 'apagado', encerrar: 'fim ajustado', corrigir: 'corrigido'}[x.op] || 'cadastrado'}`); envia(); }
function salvaCad() {
  const k = K; poeCad({tipo: k.tipo, campos: {...k.c}, ...(k.item ? {op: 'corrigir', lin: k.item.lin, col: k.item.col, antes: k.item.nome} : {})}); K = null; k.de ? k.de(-1) : telaCad(-1);
}

// ---------- menu: carteira, perfil e senha ----------
const linhaMenu = (cor, nome, sub, f) => h('button', {type: 'button', onclick: f}, h('i', {style: 'background:' + cor}), h('span', null, h('b', null, nome), h('small', null, sub)), h('em', {'aria-hidden': 'true'}, '›'));
let perfil = {}; try { perfil = JSON.parse(disco.get('perfil')) || {}; } catch {}
const rosto = () => perfil.foto ? h('img', {src: perfil.foto, alt: ''}) : perfil.nome ? h('b', null, perfil.nome.trim()[0].toUpperCase()) : (() => { const s = svg('svg', {viewBox: '0 0 24 24', 'aria-hidden': 'true'}); s.append(svg('circle', {cx: 12, cy: 8, r: 4}), svg('path', {d: 'M4 21c0-4.500 3.500-7 8-7s8 2.500 8 7'})); return s; })();
function pintaPerfil() { $('#perfil').replaceChildren(rosto()); }
function guardaPerfil() { disco.set('perfil', JSON.stringify(perfil)); pintaPerfil(); }
function abreMenu(dir = 1) {
  L = K = null; mostraLan();
  quadro(perfil.nome ? 'Olá, ' + perfil.nome : 'Menu', h('div', {class: 'ops'},
    h('button', {type: 'button', onclick: () => telaPerfil()}, h('span', {class: 'rosto'}, rosto()), h('span', null, h('b', null, 'Meu perfil'), h('small', null, 'Foto e nome')), h('em', {'aria-hidden': 'true'}, '›')),
    linhaMenu('var(--s1)', 'Carteira', 'Cartões, salário, contas, cofrinhos', () => telaCarteira()),
    linhaMenu('var(--s7)', 'Senha', aberto ? 'Alterar ou tirar' : 'Criar uma senha para abrir o Vambora', () => telaSenha()),
    url && linhaMenu('var(--s4)', 'Envios para a planilha', naFila() ? 'Subindo agora' : 'Ver o que já foi salvo', () => telaEnvios()),
    linhaMenu('var(--s3)', 'Planilha ligada', url ? 'Ligada neste aparelho' : 'Ligar minha planilha', () => { $('#lan').close(); abreDlg(); }),
    aberto && linhaMenu('var(--s2)', 'Bloquear agora', 'Pede a senha para voltar', () => bloqueia())), null, dir);
}
function telaPerfil(dir = 1) {
  const er = h('p', {role: 'alert', css: 'color:#b3261e'}), nome = h('input', {id: 'pn', maxlength: 30, autocomplete: 'off', placeholder: 'Como quer ser chamado?', value: perfil.nome || ''}), arq = h('input', {type: 'file', accept: 'image/*', id: 'pf', hidden: ''});
  arq.onchange = async () => {
    const f = arq.files[0]; if (!f) return; er.textContent = '';
    try { const b = await createImageBitmap(f), l = Math.min(b.width, b.height), c = h('canvas', {width: 320, height: 320}); c.getContext('2d').drawImage(b, (b.width - l) / 2, (b.height - l) / 2, l, l, 0, 0, 320, 320); perfil.nome = nome.value.trim(); perfil.foto = c.toDataURL('image/jpeg', .85); guardaPerfil(); telaPerfil(0); }
    catch { er.textContent = 'Não consegui abrir esta foto. Tente outra.'; }
  };
  quadro('Meu perfil', h('form', {onsubmit(e) { e.preventDefault(); perfil.nome = nome.value.trim(); guardaPerfil(); toast('Perfil salvo'); abreMenu(-1); }},
    h('button', {type: 'button', class: 'rosto grande', 'aria-label': 'Escolher foto', onclick: () => arq.click()}, rosto()), arq, h('div', {class: 'acts', css: 'justify-content:center'}, h('button', {type: 'button', onclick: () => arq.click()}, perfil.foto ? 'Trocar foto' : 'Escolher foto'), perfil.foto && h('button', {type: 'button', onclick() { perfil.nome = nome.value.trim(); delete perfil.foto; guardaPerfil(); telaPerfil(0); }}, 'Tirar foto do perfil')),
    h('p', {class: 'rot'}, h('label', {for: 'pn'}, 'Nome')), nome, h('p', {class: 'mut sm'}, 'A foto e o nome ficam só neste aparelho.'), er, h('button', {type: 'submit', class: 'forte largo'}, 'Salvar')), () => abreMenu(-1), dir);
}
// Carteira: primeiro os grupos, depois os itens de um grupo, depois o que fazer com o item.
const nomeMes = m => m ? MESES[+m.slice(5) - 1] + (+m.slice(0, 4) === D.ano ? '' : ' de ' + m.slice(0, 4)) : '';
const DIZ = {
  cartao: x => `Fecha dia ${x.fecha}, vence dia ${x.vence}` + (x.quem ? `, de ${x.quem}` : ''), renda: x => `${R(x.valor)}, dia ${x.dia}, ` + (x.ate ? `até ${nomeMes(x.ate)}` : `desde ${nomeMes(x.de)}`), fixa: x => DIZ.renda(x),
  invest: x => [x.tipo, x.banco, x.meta ? 'meta ' + R(x.meta) : ''].filter(Boolean).join(', '), classe: x => x.grupo || 'Sem grupo'
};
const CARTEIRA = [['cartao', 'Cartões'], ['renda', 'Renda fixa'], ['fixa', 'Contas de todo mês'], ['invest', 'Investimentos'], ['classe', 'Classificações de gasto'], ['grupo', 'Grupos de gastos'], ['entrada', 'Tipos de entrada'], ['tipo', 'Tipos de investimento'], ['banco', 'Bancos'], ['pessoa', 'Pessoas']];
function telaCarteira(dir = 1) {
  if (exemplo) return quadro('Carteira', [h('p', null, 'Ligue a sua planilha para ver e mudar os cadastros.'), h('button', {type: 'button', class: 'forte largo', onclick() { $('#lan').close(); abreDlg(); }}, 'Ligar planilha')], () => abreMenu(-1), dir);
  if (!D.carteira || !(D.versao >= 7)) return faltaPonte();
  const I = LST().itens, vivos = l => l.filter(x => !x.ate || +x.ate.slice(5) >= hoje() && +x.ate.slice(0, 4) >= D.ano), tot = k => R(soma(vivos(I[k]).filter(x => !x.de || x.de <= `${D.ano}-${String(hoje()).padStart(2, '0')}`), x => x.valor)) + ' por mês';
  mostraLan(); quadro('Carteira', h('div', {class: 'ops'}, linhaMenu('var(--s3)', 'Saldo de janeiro', R(LST().inicial), () => abreCad('saldo', null, telaCarteira)), linhaMenu('var(--s7)', 'Quanto guardar por mês', R(LST().guardar), () => abreCad('guardar', null, telaCarteira)),
    CARTEIRA.map(([k, n], i) => linhaMenu(`var(--s${i % 8 + 1})`, n, !I[k].length ? 'Nenhum ainda' : k === 'renda' || k === 'fixa' ? tot(k) : plural(I[k].length, 'cadastrado', 'cadastrados'), () => telaLista(k)))), () => abreMenu(-1), dir); viva = () => telaCarteira(0);
}
function telaLista(k, dir = 1) {
  const l = LST().itens[k], volta = d => telaLista(k, d), linhas = q => (q.trim() ? acha(l, q, x => x.nome) : l).map(x => linhaMenu(x.ate ? 'var(--s0)' : 'var(--s1)', x.nome, DIZ[k] ? DIZ[k](x) : 'Mudar o nome ou apagar', () => x.novo ? toast('Acabou de entrar. Espere uns segundos para mudar') : telaItem(k, x))), ops = h('div', {class: 'ops'}, linhas('')), cx = l.length > 6 && lupa(q => { const r = linhas(q); ops.replaceChildren(...(r.length ? r : [h('p', {class: 'mut'}, 'Nada com esse nome.')])); });
  quadro(CARTEIRA.find(x => x[0] === k)[1], [h('button', {type: 'button', class: 'forte largo', css: 'margin:0 0 16px', onclick: () => abreCad(k, null, volta)}, 'Adicionar'), cx, l.length ? ops : h('p', {class: 'mut'}, 'Nada cadastrado ainda.')], () => telaCarteira(-1), dir); viva = () => { if (!cx || !cx.lastChild.value) telaLista(k, 0); };
}
function telaItem(k, x, dir = 1) {
  const volta = d => telaLista(k, d), fixo = k === 'renda' || k === 'fixa', aqui = d => telaItem(k, x, d);
  quadro(x.nome, [DIZ[k] && h('p', {class: 'mut', css: 'margin:-12px 0 18px'}, DIZ[k](x)), h('div', {class: 'ops'},
    fixo && !x.ate && linhaMenu('var(--s3)', 'O valor mudou', 'Vale a partir do mês que você escolher', () => abreCad(k, {nome: x.nome, cat: x.cat, dia: x.dia, valor: x.valor, mes: Math.min(12, hoje() + 1)}, volta)),
    linhaMenu('var(--s1)', 'Corrigir', DIZ[k] ? fixo ? 'Arruma os dados em todos os meses' : 'Mudar os dados' : 'Mudar o nome', () => { abreCad(k, {...x}, volta); K.item = x; telaCad(); }),
    fixo && linhaMenu('var(--s4)', x.ate ? 'Mudar o fim' : 'Encerrar', x.ate ? `Hoje termina em ${nomeMes(x.ate)}` : 'Escolher o último mês', () => telaFim(k, x, aqui)),
    linhaMenu('var(--s2)', 'Apagar', 'Só se ainda não foi usado', () => telaApaga(k, x, aqui)))], () => volta(-1), dir);
}
function mudaItem(k, x, op, campos) { poeCad({tipo: k, op, lin: x.lin, col: x.col, antes: x.nome, campos}); telaLista(k, -1); }
function telaFim(k, x, volta) {
  const s = h('select', {id: 'fm'}, h('option', {value: 0}, 'Sem data para terminar'), MESES.map((m, i) => h('option', {value: i + 1}, 'Até ' + m))), b = h('button', {type: 'submit', class: 'forte largo'}, 'Salvar'); s.value = x.ate ? +x.ate.slice(5) : hoje();
  quadro('Até quando?', h('form', {onsubmit(e) { e.preventDefault(); mudaItem(k, x, 'encerrar', {mes: +s.value}); }}, h('p', {class: 'rot'}, h('label', {for: 'fm'}, 'Último mês de ' + x.nome)), s, b), () => volta(-1));
}
function telaApaga(k, x, volta) {
  const b = h('button', {type: 'button', class: 'forte largo', onclick: () => mudaItem(k, x, 'apagar', {})}, 'Apagar');
  quadro(`Apagar ${x.nome}?`, [h('p', null, 'Sai do Menu da planilha. Se já foi usado em algum mês, eu aviso e ele volta para a lista.'), b, h('button', {type: 'button', class: 'largo', css: 'margin-top:10px', onclick: () => volta(-1)}, 'Voltar')], () => volta(-1));
}

// Um corrigido só sai dos recusados quando o novo entra na fila.
function resolvido() { if (corrige) tiraNota(corrige); corrige = null; }
const itemNota = (cor, a, b, ...f) => h('div', {class: 'env'}, h('i', {style: 'background:' + cor}), h('span', null, h('b', null, a), h('small', null, b)), ...f);
function telaEnvios(dir = 1) {
  L = K = null; mostraLan(); const esp = [...cadp, ...fila].filter(x => !x.ok), ok = envios.filter(y => !y.erro);
  quadro('Envios para a planilha', [
    esp.length > 0 && [h('p', {class: 'rot'}, 'Subindo agora'), esp.map(x => itemNota('var(--s1)', quem(x), 'Guardado aqui, indo para a planilha'))],
    ok.length > 0 && [h('p', {class: 'rot'}, 'Salvos na planilha'), ok.map(y => itemNota('var(--s3)', y.txt, 'Confirmado em ' + y.hora))],
    !ok.length && !esp.length && h('p', {class: 'mut'}, 'Nada enviado por este aparelho ainda.')].filter(Boolean).flat(2), () => abreMenu(-1), dir); viva = () => telaEnvios(0);
}

// ---------- sino ----------
const tiraNota = id => { poeEnvios(envios.filter(y => y.id !== id || !y.erro)); notas.itens = notas.itens.filter(y => y.id !== id); gravaNotas(); };
const perto = (a, b) => Math.abs(a - b) < .011, mesmo = (a, b) => String(a).trim() === String(b).trim();
// Depois de cada confirmação, procura o lançamento na leitura seguinte da planilha.
function naPlanilha(n, l) {
  if (!n.carteira) return;
  const faltou = l.filter(x => {
    if (x.cancela) return false;
    if (x.campos) return !x.op && x.ano === n.ano && n.cad.itens && n.cad.itens[x.tipo] && !n.cad.itens[x.tipo].some(y => mesmo(y.nome, x.campos.nome));
    if (+x.data.slice(0, 4) !== n.ano) return false; const M = n.meses[+x.data.slice(5, 7) - 1];
    if (x.tipo === 'cofrinho') return !n.lancamentos.some(c => c[0] === x.data && mesmo(c[1], x.categoria) && c[2] === x.movimento && perto(c[3], x.valor));
    if (x.tipo === 'cartao') return !M.cartao.some(c => c[0] === x.data && mesmo(c[2], x.cartao) && mesmo(c[3], x.categoria) && perto(c[5], x.valor / x.parcelas));
    if (x.tipo === 'fatura' || x.tipo === 'renda') return !((x.tipo === 'renda' ? M.rendas : M.faturas) || []).some(c => mesmo(c[0], x.cartao) && mesmo(c[1], x.categoria) && c[2] && perto(c[3], x.valor));
    return !(x.tipo === 'entrada' ? M.entradas : M.saidas).some(c => c[0] === x.data && mesmo(c[1], x.categoria) && perto(c[4], x.valor));
  });
  if (faltou.length) { notas.itens = [...faltou.map(x => ({id: x.id, txt: quem(x), x, hora: `${ddmm(iso(new Date()))} ${agora()}`})), ...notas.itens.filter(y => !faltou.some(x => x.id === y.id))].slice(0, 30); gravaNotas(); }
}
// Informações da planilha que não batem entre si.
function confere(d) {
  const r = []; if (!d.carteira) return r; const cart = d.cad && d.cad.itens ? d.cad.itens.cartao : null, soltas = [], sem = [];
  d.meses.forEach((M, i) => {
    const g = d.lancamentos.filter(l => +l[0].slice(5, 7) === i + 1 && +l[0].slice(0, 4) === d.ano).reduce((s, l) => s + (l[2] === DEP ? l[3] : l[2] === RET ? -l[3] : 0), 0), dif = Math.round((M.saldo - (M.inicial + M.entrada - M.saida - g)) * 100) / 100;
    if (Math.abs(dif) > .01) r.push({id: `saldo-${d.ano}-${i}-${dif}`, tit: `O saldo de ${MESES[i]} não fecha`, txt: `Há uma diferença de ${real.format(Math.abs(dif))}. Alguma fórmula da aba ${MES[i]} pode ter sido mudada.`});
    M.cartao.forEach(c => { if (+c[0].slice(5, 7) === i + 1 && !d.cartoes.includes(c[2])) soltas.push(c); if (+c[0].slice(5, 7) === i + 1 && !d.gastos.includes(c[3])) sem.push(c[1] || c[3]); });
    M.saidas.forEach(l => { if (!/^Fatura /.test(l[1]) && !d.gastos.includes(l[1])) sem.push(l[2] || l[1]); });
  });
  if (soltas.length) r.push({id: `solta-${soltas.length}-${soltas[0][1]}`, tit: plural(soltas.length, 'compra sem cartão válido', 'compras sem cartão válido'), txt: `${[...new Set(soltas.map(c => c[1]))].slice(0, 3).join(', ')}. Enquanto o cartão não for escolhido na planilha, ${soltas.length > 1 ? 'elas não entram' : 'ela não entra'} em nenhuma fatura.`});
  if (sem.length) r.push({id: `sem-${sem.length}-${sem[0]}`, tit: plural(sem.length, 'gasto sem classificação válida', 'gastos sem classificação válida'), txt: `${[...new Set(sem)].slice(0, 3).join(', ')}. Escolha a classificação na planilha para entrar no grupo certo.`});
  // Valor do banco diferente da soma das compras.
  if (cart && d.versao >= 8) cart.forEach(k => {
    const s = Array(14).fill(0);
    d.meses.forEach(M => M.cartao.forEach(c => { if (c[2] !== k.nome) return; const p = /^(\d+)\/(\d+)$/.exec(c[6]) || [0, 1, 1], j = (+c[0].slice(0, 4) - d.ano) * 12 + +c[0].slice(5, 7) + (+c[0].slice(8) >= k.fecha ? 1 : 0) + (k.vence <= k.fecha ? 1 : 0); for (let b = j; b <= j + +p[2] - +p[1] && b <= 12; b++) if (b > 0) s[b] += c[5]; }));
    d.meses.forEach((M, i) => { const f = M.faturas.find(l => l[6] === 'fatura' && l[0] === k.nome), dif = f && s[i + 1] ? Math.round((f[3] - s[i + 1]) * 100) / 100 : 0; if (Math.abs(dif) > .05) r.push({id: `fat-${d.ano}-${i}-${k.nome}-${dif}`, tit: `Fatura ${k.nome} de ${MESES[i]} com ajuste`, txt: `As compras somam ${real.format(s[i + 1])} e o valor do banco é ${real.format(f[3])}: ${real.format(Math.abs(dif))} a ${dif > 0 ? 'mais' : 'menos'}. Vale o valor do banco.`}); });
  });
  return r;
}
function listaNotas() {
  if (exemplo) return [];
  const refaz = y => { const x = y.x; if (x.campos && x.op) { corrige = y.id; const {id, ok, t, ...o} = x; poeCad(o); return telaNotas(0); } x.campos ? abreCad(x.tipo, {...x.campos}, telaNotas) : abreLan(x); corrige = y.id; }, velho = [...cadp, ...fila].filter(x => !x.ok && x.t && Date.now() - x.t > 6e5), some = y => ['Descartar', () => { tiraNota(y.id); telaNotas(0); }];
  return [
    ...envios.filter(y => y.erro).map(y => ({id: y.id, cor: 'var(--s2)', tit: 'Não entrou na planilha: ' + y.txt, txt: `${y.erro}${/[.!?]$/.test(y.erro) ? '' : '.'} ${y.hora}`, f: [[y.x.op ? 'Tentar de novo' : 'Corrigir', () => refaz(y), 1], some(y)]})),
    ...(velho.length ? [{id: 'fila-' + velho[0].id, cor: 'var(--s4)', tit: velho.length > 1 ? `${velho.length} itens ainda não subiram` : 'Ainda não subiu: ' + quem(velho[0]), txt: `${navigator.onLine === false ? 'O celular está sem internet.' : 'O Google não respondeu.'} Está guardado aqui e continuo tentando sozinho.`, f: [['Tentar agora', () => { envia(); toast('Tentando de novo'); }, 1]]}] : []),
    ...(erroLer ? [{id: 'ler-' + erroLer, cor: 'var(--s2)', tit: 'Não consegui ler a planilha', txt: erroLer, f: [['Tentar agora', () => { atualiza(); toast('Tentando de novo'); }, 1]]}] : []),
    ...notas.itens.map(y => ({id: y.id, cor: 'var(--s4)', tit: 'Não achei na planilha: ' + y.txt, txt: `Foi salvo, mas a linha foi mudada ou apagada depois. ${y.hora}`, f: [[y.x.campos ? 'Cadastrar de novo' : 'Lançar de novo', () => refaz(y), 1], ['Está certo', some(y)[1]]]})),
    ...achados.map(y => ({...y, cor: 'var(--s1)', f: [['Entendi', () => { notas.fora = [...notas.fora, y.id].slice(-80); gravaNotas(); telaNotas(0); }]]}))
  ].filter(y => !notas.fora.includes(y.id));
}
function pintaSino() {
  const l = listaNotas(), n = l.filter(y => !notas.lidas.includes(y.id)).length, b = $('#sino'), c = b.querySelector('b'); c.hidden = !l.length; c.className = n ? '' : 'visto'; c.textContent = n ? n > 9 ? '9+' : n : ''; b.setAttribute('aria-label', n ? plural(n, 'notificação nova', 'notificações novas') : 'Notificações');
}
function telaNotas(dir = 1) {
  if (dir) $('#toasts').replaceChildren();
  L = K = null; mostraLan(); const l = listaNotas(), novas = l.filter(y => !notas.lidas.includes(y.id)).map(y => y.id);
  quadro('Notificações', l.length ? l.map(y => { const e = itemNota(y.cor, y.tit, y.txt, h('div', {class: 'acts'}, y.f.map(([n, f, forte]) => h('button', {type: 'button', class: forte ? 'forte' : null, onclick: f}, n)))); if (novas.includes(y.id)) e.classList.add('nova'); return e; }) : [h('p', null, 'Tudo certo por aqui.'), h('p', {class: 'mut'}, 'Se algo não subir para a planilha ou se alguma informação não bater, aparece aqui.')], null, dir); viva = () => telaNotas(0);
  if (novas.length) { notas.lidas = [...notas.lidas, ...novas].slice(-120); gravaNotas(); }
}
$('#sino').onclick = () => telaNotas();

// ---------- senha ----------
const TECLADO = {inputmode: 'numeric', pattern: '[0-9]*'};
const campoSenha = (id, rot, novo) => [h('p', {class: 'rot'}, h('label', {for: id}, rot)), h('input', {id, type: 'password', autocomplete: novo ? 'new-password' : 'current-password', maxlength: 60, ...(novo || aberto && aberto.num ? TECLADO : {})})];
function telaSenha(dir = 1) {
  const volta = () => abreMenu(-1);
  if (exemplo) return quadro('Senha', [h('p', null, 'Ligue a sua planilha antes de criar a senha.'), h('button', {type: 'button', class: 'forte largo', onclick() { $('#lan').close(); abreDlg(); }}, 'Ligar planilha')], volta, dir);
  if (!(D.versao >= 7)) return faltaPonte();
  if (!aberto) return formSenha('Criar senha', volta, dir);
  quadro('Senha', h('div', {class: 'ops'}, linhaMenu('var(--s7)', 'Alterar senha', 'Trocar por outra', () => formSenha('Alterar senha', () => telaSenha(-1))), linhaMenu('var(--s2)', 'Tirar a senha', 'O Vambora volta a abrir direto', () => formSenha('Tirar a senha', () => telaSenha(-1)))), volta, dir);
}
function formSenha(tit, volta, dir) {
  const tirar = tit === 'Tirar a senha', tinha = !!aberto, er = h('p', {role: 'alert', css: 'color:#b3261e'}), b = h('button', {type: 'submit', class: 'forte largo'}, tirar ? 'Tirar senha' : 'Salvar senha');
  quadro(tit, h('form', {novalidate: '', async onsubmit(e) {
    e.preventDefault(); if (b.disabled) return; er.textContent = ''; const v = i => $('#' + i) ? $('#' + i).value : '';
    if (!tirar && !/^\d{6,}$/.test(v('s1'))) return er.textContent = 'Use só números, pelo menos 6.';
    if (!tirar && v('s1') !== v('s2')) return er.textContent = 'As duas senhas não são iguais.';
    const rot = b.textContent; b.disabled = true; b.textContent = 'Salvando…';
    try {
      const velha = tinha ? (await derivar(v('s0'), aberto.sal)).chave : null; if (tinha && velha !== aberto.chave) throw Object.assign(new Error(), {msg: 'A senha atual está errada.'});
      if (tirar) { await busca(url, {acao: 'senha', nova: ''}); semCofre(); toast('Senha tirada'); }
      else { const n = await derivar(v('s1'), novoSal()); await busca(url, {acao: 'senha', nova: n.chave, sal: n.sal}); await poeCofre(n); toast(tinha ? 'Senha alterada' : 'Senha criada'); }
      if (b.isConnected) abreMenu(-1);
    } catch (x) { er.textContent = x.msg || (x.trava ? x.trava.erro : 'Sem internet. A senha não mudou.'); b.disabled = false; b.textContent = rot; }
  }}, tinha && campoSenha('s0', 'Senha atual'), !tirar && [campoSenha('s1', tinha ? 'Senha nova' : 'Senha', true), campoSenha('s2', 'Repita a senha', true), h('p', {class: 'mut sm'}, 'Só números, pelo menos 6. O Vambora pede a senha ao abrir e depois de 5 minutos fora dele.')].flat(), er, b), volta, dir);
}
async function poeCofre(n) { n.d = {}; for (const k of SIGILO) { const v = guarda.get(k); if (v !== null) n.d[k] = v; } aberto = n; await gravaCofre(); if (temCofre()) for (const k of SIGILO) disco.set(k, null); }
function semCofre() { const d = aberto ? aberto.d : {}; aberto = null; disco.set('cofre', null); for (const k of SIGILO) disco.set(k, d[k] === undefined ? null : d[k]); }
function esquece() { aberto = null; for (const k of ['cofre', ...SIGILO]) disco.set(k, null); }
// Tela que cobre tudo até a senha certa. r: a ponte pediu a senha (aparelho novo ou senha trocada em outro lugar). novo: endereço ainda não ligado.
let pedindo = false;
function pedeSenha(r, novo) {
  if (pedindo) return; pedindo = true; const alvo = novo || url, T = $('#tranca'), er = h('p', {role: 'alert'}), cof = !r && JSON.parse(disco.get('cofre')), letras = cof && !cof.num, i = h('input', {id: 'st', type: 'password', autocomplete: 'current-password', maxlength: 60, ...(letras ? {} : TECLADO), 'aria-label': 'Senha', placeholder: 'Senha'}), b = h('button', {type: 'submit', class: 'largo'}, 'Entrar'); if (r && r.espera) er.textContent = r.erro;
  const sai = () => { pedindo = false; T.hidden = true; T.replaceChildren(); document.body.classList.remove('travado'); };
  T.replaceChildren(h('form', {novalidate: '', async onsubmit(e) {
    e.preventDefault(); if (b.disabled || !i.value) return; er.textContent = ''; b.disabled = true; b.textContent = 'Abrindo…';
    try {
      if (!r) { const a = await abreCofre(i.value); aberto = a; sai(); comeca(); return; }
      const a = await derivar(i.value, r.sal), n = await busca(alvo, {chave: a.chave, ...(novo || !anoSel ? {} : {ano: anoSel})});
      if (novo) { url = novo; exemplo = false; } a.d = {}; for (const k of SIGILO) { const v = aberto ? aberto.d[k] : disco.get(k); if (v !== null && v !== undefined) a.d[k] = v; }
      a.d.url = alvo; a.d.dados = JSON.stringify(n); a.d.hora = agora(); aberto = a; await gravaCofre(); if (temCofre()) for (const k of SIGILO) disco.set(k, null); sai(); comeca();
    } catch (x) { if (x.trava) r = x.trava; er.textContent = x.trava ? x.trava.erro : r ? x.msg || 'Sem internet. Tente de novo.' : 'Senha errada'; b.disabled = false; b.textContent = 'Entrar'; i.select(); }
  }}, h('div', {class: 'rosto grande'}, rosto()), h('h2', null, perfil.nome ? 'Olá, ' + perfil.nome : 'Vambora'), r && !r.espera && h('p', null, aberto ? 'A senha foi trocada. Digite a nova.' : 'Esta planilha tem senha.'), i, er, b, r && h('button', {type: 'button', class: 'lk', onclick(e) { i.removeAttribute('inputmode'); i.removeAttribute('pattern'); e.target.remove(); i.focus(); }}, 'Minha senha tem letras'), novo ? h('button', {type: 'button', class: 'lk', onclick: sai}, 'Voltar') : h('button', {type: 'button', class: 'lk', onclick: esqueci}, 'Esqueci a senha')));
  T.hidden = false; document.body.classList.add('travado'); document.querySelectorAll('dialog[open]').forEach(d => { if (d.id !== 'lan' || !r) d.close(); }); i.focus();
  function esqueci() {
    T.replaceChildren(h('div', null, h('h2', null, 'Esqueci a senha'), h('ol', null, h('li', null, 'No computador, abra o projeto do Vambora em script.google.com.'), h('li', null, 'No alto, escolha a função zerarSenha e clique em Executar.'), h('li', null, 'Volte aqui, toque em Recomeçar e cole de novo o endereço da planilha.')), h('p', null, 'Sua planilha não muda. Só se perde o que foi lançado sem internet e ainda não chegou nela.'),
      h('button', {type: 'button', class: 'largo', onclick() { esquece(); location.reload(); }}, 'Recomeçar'), h('button', {type: 'button', class: 'lk', onclick() { pedindo = false; pedeSenha(r, novo); }}, 'Voltar')));
  }
}
async function bloqueia() {
  if (!aberto || pedindo) return; const a = aberto; a.fechando = true; if (sujo) await escreve; if (aberto !== a) return;
  if ($('#lan').open) $('#lan').close(); L = null; guardaLan = false; aberto = null; url = null; exemplo = true; fila = []; cadp = []; envios = []; notas = {itens: [], lidas: [], fora: []}; achados = []; erroLer = ''; apelidos = {}; anoSel = 0; hora = ''; $('#toasts').replaceChildren(); inicio(DEMO()); pedeSenha();
}
let saiu = 0; addEventListener('visibilitychange', () => { if (document.hidden) saiu = Date.now(); else if (saiu && Date.now() - saiu > 3e5) bloqueia(); });
$('#perfil').onclick = () => abreMenu(); pintaPerfil();

// ---------- exemplo (números inventados) ----------
function DEMO() {
  const ano = 2027, dt = (m, d) => `${ano}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`; let saldo = 3000;
  const G = ['Presentes', 'Mercado 🛒', 'Luz e Água', 'Internet 📶', 'Gasolina🚗', 'Saúde 🏥', 'Educação 📚', 'Fatura Minha 💳', 'Dízimo e doações ✝️', 'Assinaturas 🔁', 'Equipamentos', 'Roupa e calçados', 'Lanche e foods', 'Uber'];
  const lanc = [], meses = MES.map((_, m) => {
    const M = {saidas: [], entradas: [], cartao: [], aPagar: 0, aReceber: 0}, k = [1, .8, 1.15, .95, 1.25, .9][m];
    if (m < 6) {
      M.entradas = [[dt(m, 5), 'Trabalho fixo 💼', 'Cliente A', 'Recebido', 2500, ''], [dt(m, 12), 'Renda extra💸', 'Evento', 'Recebido', Math.round(900 * k), ''], [dt(m, 18), 'Aluguel equipamentos', 'Cliente B', 'Recebido', 600, '']];
      M.cartao = [[dt(m, 3), 'Curso', 'Cartão A', 'Educação 📚', 'Curso', 120, `${m + 1}/12`], [dt(m, 9), 'Loja', 'Cartão A', 'Equipamentos', 'Tripé', Math.round(310 * k), ''], [dt(m, 11), 'Streaming', 'Cartão A', 'Assinaturas 🔁', 'Mensal', 55, ''], [dt(m, 20), 'Loja', 'Cartão A', 'Roupa e calçados', 'Camisa', Math.round(140 / k), '']];
      M.saidas = [[dt(m, 4), 'Luz e Água', 'Companhia', 'Pago', Math.round(130 * k), ''], [dt(m, 7), 'Gasolina🚗', 'Posto', 'Pago', Math.round(260 / k), ''], [dt(m, 8), 'Mercado 🛒', 'Mercado', 'Pago', Math.round(420 * k), ''], [dt(m, 12), 'Fatura Minha 💳', 'Cartão A', 'Pago', 640, ''], [dt(m, 14), 'Dízimo e doações ✝️', 'Igreja', 'Pago', 300, ''], [dt(m, 22), 'Lanche e foods', 'Lanchonete', 'Pago', Math.round(95 * k), '']];
      lanc.push([dt(m, 6), 'Reserva de emergência', DEP, 300 + m * 20, ''], [dt(m, 6), 'Documento veículos', DEP, 150, ''], [dt(m, 6), 'Manutenção', DEP, 100, ''], [dt(m, 28), 'Reserva de emergência', REN, 12 + m * 3, '']);
      if (m % 2) lanc.push([dt(m, 16), 'Objetivos', DEP, 200, ''], [dt(m, 23), 'Manutenção', RET, 120, 'Pneu']);
    }
    M.entrada = soma(M.entradas, l => l[4]); M.saida = soma(M.saidas, l => l[4]); M.inicial = saldo; M.saldo = saldo += M.entrada - M.saida; M.fatura = m < 6 ? 640 : 0; M.proxima = soma(M.cartao, l => l[5]); M.faturas = [['Cartão A', 'Fatura Minha 💳', m < 6 ? 'Pago' : '', m < 6 ? 640 : 0, dt(m, 12), m >= 6]]; return M;
  });
  return {ok: true, ano, gastos: G, rendas: ['Trabalho fixo 💼', 'Renda extra💸', 'Aluguel equipamentos'], cartoes: ['Cartão A'], meses, cofrinhos: [['Reserva de emergência', 1000], ['Documento veículos', 0], ['Manutenção', 150], ['Objetivos', 0]].map(([nome, inicial]) => ({nome, inicial})), lancamentos: lanc};
}
function inicio(d) { D = d; per = hoje(); catSel = null; aviso(); cabeca(); monta(); }
if (!telas[vista]) vista = 'resumo';
function comeca() {
  url = guarda.get('url'); exemplo = !url; anoSel = +guarda.get('ano') || 0;
  try { fila = JSON.parse(guarda.get('fila')) || []; } catch { fila = []; }
  try { apelidos = JSON.parse(guarda.get('apelidos')) || {}; } catch { apelidos = {}; }
  try { cadp = JSON.parse(guarda.get('cadp')) || []; } catch { cadp = []; }
  try { envios = JSON.parse(guarda.get('envios')) || []; } catch { envios = []; notas = {itens: [], lidas: [], fora: []}; achados = []; erroLer = ''; }
  leNotas(); erroLer = '';
  let salvo = null; if (url) try { salvo = JSON.parse(guarda.get('dados')); } catch {}
  if (url && !salvo) { url = null; exemplo = true; guarda.set('url', null); }
  hora = exemplo ? '' : guarda.get('hora') || ''; inicio(salvo && url ? comFila(salvo) : DEMO()); envia(); atualiza();
}
comeca(); if (temCofre()) pedeSenha();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
