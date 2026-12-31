// Ponte do painel financeiro. Roda na sua conta do Google: lê a planilha e grava os lançamentos feitos no app.
// Só preenche linhas vazias e marca faturas como pagas. Nunca insere nem exclui linhas ou colunas.
// O endereço deste app da Web funciona como senha: quem tiver ele vê seus números e pode lançar. Não divulgue.
const PLANILHA = 'COLE_AQUI_O_LINK';
const OUTRO_ANO = 'COLE_AQUI_O_OUTRO_LINK'; // planilha do outro ano, se houver
const ABAS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

function doGet() {
  return HtmlService.createHtmlOutput('<p style="font:20px sans-serif;margin:32px">Funcionou. Copie o endereço desta página e cole no painel.</p>');
}

function doPost(e) {
  let r;
  try {
    const p = JSON.parse(e && e.postData && e.postData.contents || '{}');
    r = p.acao === 'lancar' ? travado(() => lancar(p)) : p.acao === 'desfazer' ? travado(() => desfazer(p)) : p.acao === 'cadastrar' ? travado(() => cadastrar(p)) : ler(p);
  } catch (x) { r = {erro: String(x && x.message || x)}; }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

function travado(f) {
  const t = LockService.getScriptLock(); t.waitLock(25000);
  try { const r = f(); SpreadsheetApp.flush(); return r; } finally { t.releaseLock(); }
}

// Ano de cada planilha ligada, lido da aba JAN. {2027: id, 2028: id}
function anos() {
  const cache = CacheService.getScriptCache(), r = {};
  [PLANILHA, OUTRO_ANO].filter(id => /^[\w-]{20,}$/.test(id)).forEach(id => {
    let a = Number(cache.get('ano_' + id));
    if (!a) { const ss = SpreadsheetApp.openById(id); a = Number(carteira(ss) ? ss.getSheetByName('Menu').getRange('G6').getValue() : ss.getSheetByName('JAN').getRange('O1').getValue()); cache.put('ano_' + id, String(a), 3600); }
    r[a] = id;
  });
  return r;
}
// Sem ano pedido: o ano corrente ou, se ele não tiver planilha, o mais perto.
function escolhe(a, pedido) {
  if (pedido && a[pedido]) return a[pedido];
  const hoje = new Date().getFullYear(); return a[Object.keys(a).sort((x, y) => Math.abs(x - hoje) - Math.abs(y - hoje))[0]];
}
// No formato Vambora as entradas ficam no alto do mês (T6:X20) e os investimentos em T23:AB30.
const vambora = ss => String(ss.getSheetByName('JAN').getRange('T3').getValue()).trim() === 'Entradas';
// A Carteira é a planilha própria: uma aba por mês (Jan a Dez), Menu, Investimentos e Ano.
const carteira = ss => !!(ss.getSheetByName('Listas') && ss.getSheetByName('Base') && ss.getSheetByName('Menu'));
// Uma aba é guardada como "id!ABA", porque uma compra parcelada pode passar para a planilha do ano seguinte.
const folha = n => { const i = n.indexOf('!'); return SpreadsheetApp.openById(n.slice(0, i)).getSheetByName(n.slice(i + 1)); };
const soAba = n => n.slice(n.indexOf('!') + 1);

// Onde cada tipo entra: primeira linha livre, última linha, primeira coluna e quantas colunas.
const LUGAR = {conta: [62, 466, 2, 5], entrada: [35, 466, 11, 5], cartao: [35, 466, 21, 7], cofrinho: [6, 1000, 2, 5]};

function lancar(p) {
  const memo = PropertiesService.getScriptProperties(), feitos = JSON.parse(memo.getProperty('feitos') || '[]'), id = String(p.id || '');
  if (!/^[a-z0-9]{8,20}$/.test(id)) throw new Error('Lançamento sem código');
  if (feitos.indexOf(id) >= 0) return {ok: true, gravado: id};
  const d = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(p.data)), livros = anos(), ano = d ? +d[1] : 0;
  if (!d) throw new Error('Data inválida');
  if (!livros[ano]) throw new Error('A planilha é de ' + Object.keys(livros).join(' e ') + '. Escolha uma data desse ano.');
  const ss = SpreadsheetApp.openById(livros[ano]), feito = () => { feitos.push(id); memo.setProperty('feitos', JSON.stringify(feitos.slice(-300))); };
  if (carteira(ss)) return lancarC(ss, p, ano, id, feito);
  const menu = ss.getSheetByName('MENU');
  if (p.tipo === 'fatura') return pagar(ss, p, ano, id, feito);
  const lugar = Object.prototype.hasOwnProperty.call(LUGAR, p.tipo) && (p.tipo === 'entrada' && vambora(ss) ? [6, 20, 20, 5] : LUGAR[p.tipo]); if (!lugar) throw new Error('Tipo de lançamento desconhecido');
  const cent = Math.round(Number(p.valor) * 100); if (!(cent > 0 && cent <= 100000000)) throw new Error('Valor inválido');
  const ult = m => new Date(Date.UTC(ano, m, 0)).getUTCDate(); // m pode passar de 12: cai no ano seguinte
  if (+d[2] < 1 || +d[2] > 12 || +d[3] < 1) throw new Error('Data inválida');
  const mes = +d[2], dia = +d[3]; if (dia > ult(mes)) throw new Error('Data inválida');
  const serial = m => Date.UTC(ano, m - 1, Math.min(dia, ult(m))) / 864e5 + 25569;
  // Usa o nome exatamente como está cadastrado, senão a planilha não soma.
  const nome = (faixa, v, oque) => { const x = faixa.getValues().map(l => String(l[0])).filter(l => l.trim() && l.trim() === String(v || '').trim())[0]; if (!x) throw new Error(oque + ' não cadastrada na planilha: ' + String(v || '')); return x; };
  const livre = v => { const t = String(v || '').replace(/\s+/g, ' ').trim().slice(0, 60); return /^[=+\-@'\d]/.test(t) ? "'" + t : t; };
  const quem = livre(p.quem), linhas = [], onde = n => livros[ano] + '!' + n;
  if (p.tipo === 'conta') linhas.push([onde(ABAS[mes - 1]), [serial(mes), nome(menu.getRange('C45:C89'), p.categoria, 'Classificação'), quem, 'Pago', cent / 100]]);
  if (p.tipo === 'entrada') linhas.push([onde(ABAS[mes - 1]), [serial(mes), nome(menu.getRange('D45:D89'), p.categoria, 'Classificação'), quem, 'Recebido', cent / 100]]);
  if (p.tipo === 'cofrinho') {
    if (['Depósito', 'Retirada', 'Rendimento'].indexOf(p.movimento) < 0) throw new Error('Escolha depósito, retirada ou rendimento');
    linhas.push([onde('COFRINHOS'), [serial(mes), nome(ss.getSheetByName('COFRINHOS').getRange('H6:H9'), p.categoria, 'Cofrinho'), p.movimento, cent / 100, quem]]);
  }
  if (p.tipo === 'cartao') {
    const n = Math.floor(Number(p.parcelas) || 1); if (n < 1 || n > 48) throw new Error('Número de parcelas inválido');
    const cat = nome(menu.getRange('C45:C89'), p.categoria, 'Classificação'), cartao = nome(menu.getRange('F60:F67'), p.cartao, 'Cartão'), parte = Math.floor(cent / n); if (!parte) throw new Error('Valor baixo demais para tantas parcelas');
    // Uma linha em cada mês. Depois de dezembro, segue na planilha do ano seguinte, se ela estiver ligada e tiver o mesmo cartão e a mesma classificação.
    const prox = livros[ano + 1], m2 = prox && mes + n - 1 > 12 && SpreadsheetApp.openById(prox).getSheetByName('MENU'), tem = (f, x) => m2.getRange(f).getValues().some(l => String(l[0]) === x);
    if (m2 && !(tem('F60:F67', cartao) && tem('C45:C89', cat))) throw new Error('Cadastre o cartão e a classificação também na planilha de ' + (ano + 1));
    const ate = m2 ? 24 : 12;
    // Os centavos que sobram da divisão ficam na primeira.
    for (let k = 1; k <= n && mes + k - 1 <= ate; k++) linhas.push([mes + k - 1 > 12 ? prox + '!' + ABAS[mes + k - 14] : onde(ABAS[mes + k - 2]), [serial(mes + k - 1), quem, cartao, cat, quem, (k === 1 ? cent - parte * (n - 1) : parte) / 100, n > 1 ? k + '/' + n + (k === n ? ' 🥳' : '') : '']]);
  }
  // Acha todas as linhas livres antes de gravar a primeira.
  const vagas = linhas.map(l => {
    const s = folha(l[0]), fim = Math.min(lugar[1], s.getMaxRows()), v = s.getRange(lugar[0], lugar[2], fim - lugar[0] + 1, lugar[3]).getValues(), i = v.findIndex(x => x.every(c => String(c).trim() === ''));
    if (i < 0) throw new Error('Não há linha livre na aba ' + soAba(l[0])); return [l[0], lugar[0] + i, l[1]];
  });
  const gravadas = [];
  try {
    vagas.forEach(([aba, lin, v]) => {
      const s = folha(aba), g = [aba, lin, lugar[2], v.length, ''];
      if (p.tipo === 'cartao') { const c = s.getRange(lin, 27); g[4] = c.getNumberFormat(); if (v[6]) c.setNumberFormat('@'); }
      gravadas.push(g); s.getRange(lin, lugar[2], 1, v.length).setValues([v]);
    });
    SpreadsheetApp.flush();
  } catch (x) { gravadas.forEach(apaga); throw x; }
  feito();
  CacheService.getScriptCache().put('u_' + id, JSON.stringify(gravadas.map(g => g.concat([assina(g)]))), 21600);
  return {ok: true, gravado: id, onde: vagas.map(v => soAba(v[0]) + ', linha ' + v[1])};
}
// Marca como paga a fatura de um cartão, na linha que a planilha já reserva para ela (54 a 61). O valor só é escrito se estiver em branco.
function pagar(ss, p, ano, id, feito) {
  const d = /^(\d{4})-(\d\d)-\d\d$/.exec(String(p.data)), aba = d && +d[1] === ano && ABAS[+d[2] - 1]; if (!aba) throw new Error('Mês inválido');
  const s = ss.getSheetByName(aba), v = s.getRange('B54:F61').getValues(), i = v.findIndex(l => String(l[2]).trim() && String(l[2]).trim() === String(p.cartao || '').trim()); if (i < 0) throw new Error('Não achei a fatura deste cartão');
  if (String(v[i][3]).trim() === 'Pago') throw new Error('Essa fatura já está marcada como paga');
  const lin = 54 + i, st = s.getRange(lin, 5), va = s.getRange(lin, 6), branco = v[i][4] === '' && !va.getFormula(), cent = Math.round(Number(p.valor) * 100);
  if (branco && !(cent > 0 && cent <= 100000000)) throw new Error('Digite o valor da fatura');
  if (!branco && !(Number(v[i][4]) > 0)) throw new Error('A fatura deste mês está zerada');
  const antes = st.getFormula() || String(v[i][3]);
  if (branco) va.setValue(cent / 100);
  st.setValue('Pago'); SpreadsheetApp.flush(); feito();
  const g = [ss.getId() + '!' + aba, lin, 5, 2, ''];
  CacheService.getScriptCache().put('u_' + id, JSON.stringify([g.concat([assina(g), {antes: antes, branco: branco}])]), 21600);
  return {ok: true, gravado: id, onde: [aba + ', linha ' + lin]};
}
function despagar(g) {
  const s = folha(g[0]), st = s.getRange(g[1], 5); if (g[6].branco) s.getRange(g[1], 6).clearContent();
  if (!g[6].antes) return st.clearContent();
  st.setValue(g[6].antes); SpreadsheetApp.flush();
  if (['A pagar', ''].indexOf(String(st.getValue()).trim()) < 0) st.setValue('A pagar');
}
const assina = g => JSON.stringify(folha(g[0]).getRange(g[1], g[2], 1, g[3]).getValues());
function apaga(g) { const s = folha(g[0]); s.getRange(g[1], g[2], 1, g[3]).clearContent(); if (g[4]) s.getRange(g[1], 27).setNumberFormat(g[4]); }

// Desfaz só o que o app acabou de gravar, e só se ninguém mudou a linha depois.
function desfazer(p) {
  const c = CacheService.getScriptCache(), k = 'u_' + String(p.id || ''), t = c.get(k); if (!t) throw new Error('Este lançamento não dá mais para desfazer por aqui');
  const l = JSON.parse(t);
  if (l.some(g => assina(g) !== g[5])) throw new Error('A linha já foi mudada na planilha');
  l.forEach(g => g[6] ? g[6].era ? poeC(folha(g[0]).getRange(g[1], g[2], 1, g[3]), g[6].era) : despagar(g) : apaga(g)); c.remove(k); return {ok: true, desfeito: p.id};
}

function ler(p) {
  const livros = anos(), ss = SpreadsheetApp.openById(escolhe(livros, p && p.ano)); if (carteira(ss)) return lerC(ss, livros);
  const nova = vambora(ss), ano = Number(ss.getSheetByName('JAN').getRange('O1').getValue()), fuso = ss.getSpreadsheetTimeZone();
  const aba = n => { const s = ss.getSheetByName(n); if (!s) throw new Error('Não achei a aba ' + n); return s; };
  const txt = v => String(v === null || v === undefined ? '' : v).trim();
  const parc = v => v instanceof Date ? Utilities.formatDate(v, fuso, 'd/M') : txt(v); // 1/12 fica guardado como data
  const num = v => typeof v === 'number' && isFinite(v) ? Math.round(v * 100) / 100 : 0;
  const dia = v => v instanceof Date ? Utilities.formatDate(v, fuso, 'yyyy-MM-dd') : '';
  const menu = aba('MENU'), cat = menu.getRange('C45:D89').getValues();
  const lista = k => cat.map(l => txt(l[k])).filter((x, i, t) => x && t.indexOf(x) === i);
  const extras = {}, digitados = []; // investimentos fora dos cofrinhos e o que foi digitado direto no mês
  const meses = ABAS.map((n, mi) => {
    const s = aba(n), t = s.getRange('C3:R5').getValues(), v = s.getRange('B35:AA466').getValues();
    const saidas = [], entradas = [], cartao = [];
    v.forEach(l => {
      if (num(l[4]) && txt(l[1])) saidas.push([dia(l[0]), txt(l[1]), txt(l[2]), txt(l[3]), num(l[4]), parc(l[5])]);
      if (!nova && num(l[13]) && txt(l[10])) entradas.push([dia(l[9]), txt(l[10]), txt(l[11]), txt(l[12]), num(l[13]), parc(l[14])]);
      if (num(l[24]) && txt(l[22]) && l[19] !== '') cartao.push([dia(l[19]), txt(l[20]), txt(l[21]), txt(l[22]), txt(l[23]), num(l[24]), parc(l[25])]);
    });
    if (nova) {
      s.getRange('T6:X20').getValues().forEach(l => { if (num(l[4]) && txt(l[1])) entradas.push([dia(l[0]), txt(l[1]), txt(l[2]), txt(l[3]), num(l[4]), '']); });
      s.getRange('T23:AB30').getValues().forEach((l, i) => {
        const nome = txt(l[0]); if (!nome) return;
        if (i > 3 && !extras[nome]) extras[nome] = {nome: nome, inicial: mi ? 0 : num(l[8]), livre: true};
        ['Depósito', 'Retirada', 'Rendimento'].forEach((t, k) => { if (num(l[4 + k])) digitados.push([ano + '-' + ('0' + (mi + 1)).slice(-2) + '-01', nome, t, num(l[4 + k]), 'digitado no mês']); });
      });
    }
    return {saida: num(t[0][0]), entrada: num(t[0][3]), saldo: num(t[0][9]), inicial: num(t[0][11]), fatura: num(t[0][14]), proxima: num(t[0][15]),
      aPagar: num(t[2][0]), aReceber: num(t[2][3]), saidas: saidas, entradas: entradas, cartao: cartao,
      // [cartão, nome da fatura, situação, valor, vencimento, valor em branco para digitar?]
      faturas: v.slice(19, 27).filter(l => txt(l[1]) && txt(l[2])).map(l => [txt(l[2]), txt(l[1]), txt(l[3]), num(l[4]), dia(l[0]), l[4] === ''])};
  });
  const c = aba('COFRINHOS'), n = Math.max(c.getLastRow() - 5, 1);
  return {
    ok: true, versao: 4, ano: ano, anos: Object.keys(livros).map(Number).sort(), gastos: lista(0), rendas: lista(1),
    cartoes: menu.getRange('F60:F67').getValues().map(l => txt(l[0])).filter(x => x && !/^Cartão \d$/.test(x)), meses: meses,
    cofrinhos: c.getRange('H6:I9').getValues().filter(l => txt(l[0])).map(l => ({nome: txt(l[0]), inicial: num(l[1])})).concat(Object.keys(extras).map(k => extras[k])),
    lancamentos: c.getRange(6, 2, n, 5).getValues().filter(l => num(l[3]) && l[0] instanceof Date && txt(l[1]) && txt(l[2])).map(l => [dia(l[0]), txt(l[1]), txt(l[2]), num(l[3]), txt(l[4])]).concat(digitados)
  };
}

// ---------- Carteira ----------
const MESES_C = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const FIZ = {'Depósito': 'Guardei', 'Retirada': 'Tirei', 'Rendimento': 'Rendeu'};
// Linhas em branco de cada lista do mês: primeira, última, primeira coluna e quantas colunas.
const LUGAR_C = {conta: [51, 100, 12, 6], entrada: [39, 58, 3, 6], cartao: [32, 91, 21, 6], cofrinho: [63, 77, 3, 6]};
// Tira a setinha só durante a gravação e devolve a mesma logo depois. Os nomes já foram conferidos.
function poeC(r, v) { const d = r.getDataValidations(); r.clearDataValidations(); try { r.setValues([v]); } finally { r.setDataValidations(d); } }

function lancarC(ss, p, ano, id, feito) {
  const d = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(p.data)), mes = +d[2], dia = +d[3];
  if (mes < 1 || mes > 12 || dia < 1 || dia > new Date(Date.UTC(ano, mes, 0)).getUTCDate()) throw new Error('Data inválida');
  const aba = MESES_C[mes - 1], s = ss.getSheetByName(aba), menu = ss.getSheetByName('Menu'), cent = Math.round(Number(p.valor) * 100);
  if (!(cent > 0 && cent <= 100000000)) throw new Error('Valor inválido');
  const guarda = (lin, col, v, era) => {
    const r = s.getRange(lin, col, 1, v.length); poeC(r, v); SpreadsheetApp.flush(); feito();
    const g = [ss.getId() + '!' + aba, lin, col, v.length, ''], fim = era || ['conta', 'entrada'].indexOf(p.tipo) < 0 ? null : v.map((x, i) => i === v.length - 1 ? false : '');
    CacheService.getScriptCache().put('u_' + id, JSON.stringify([g.concat([assina(g), {era: era || fim || v.map(() => '')}])]), 21600);
    return {ok: true, gravado: id, onde: [aba + ', linha ' + lin]};
  };
  // Fatura, conta de todo mês ou renda fixa: marca a caixinha. O valor só é escrito se for diferente do previsto.
  if (p.tipo === 'fatura' || p.tipo === 'renda') {
    const l = fixosC(s).filter(f => (p.tipo === 'renda') === (f.tipo === 'renda') && f.nome === String(p.cartao || '').trim() && (f.tipo === 'fatura' || f.cat === String(p.categoria || '').trim())), f = l.filter(x => !x.ok)[0];
    if (!l.length) throw new Error('Não achei ' + (p.cartao || 'essa conta') + ' em ' + aba); if (!f) throw new Error('Já está marcado na planilha');
    return guarda(f.lin, f.col, [cent === Math.round(f.valor * 100) ? f.certo : cent / 100, true], [f.certo, false]);
  }
  const nome = (faixas, v, oque) => { const t = String(v || '').trim(), x = [].concat.apply([], faixas.map(f => menu.getRange(f).getValues())).map(l => String(l[0])).filter(x => x.trim() && x.trim() === t)[0]; if (!x) throw new Error(oque + ' fora do Menu: ' + t); return x; };
  const gasto = () => nome(['L15:L39', 'O15:O39'], p.categoria, 'Classificação'), livre = v => { const t = String(v || '').replace(/\s+/g, ' ').trim().slice(0, 60); return /^[=+\-@'\d]/.test(t) ? "'" + t : t; };
  const data = Date.UTC(ano, mes - 1, dia) / 864e5 + 25569, quem = livre(p.quem) || livre(p.categoria), L = Object.prototype.hasOwnProperty.call(LUGAR_C, p.tipo) && LUGAR_C[p.tipo]; let v;
  if (!L) throw new Error('Tipo de lançamento desconhecido');
  if (p.tipo === 'conta') v = [data, quem, gasto(), 'Pix', cent / 100, true];
  if (p.tipo === 'entrada') v = [data, quem, nome(['M43:M58'], p.categoria, 'Tipo de entrada'), '', cent / 100, true];
  if (p.tipo === 'cofrinho') { if (!FIZ[p.movimento]) throw new Error('Escolha guardei, tirei ou rendeu'); v = [data, nome(['C43:C58'], p.categoria, 'Investimento'), FIZ[p.movimento], '', cent / 100, '']; }
  if (p.tipo === 'cartao') {
    const n = Math.floor(Number(p.parcelas) || 1); if (n < 1 || n > 24) throw new Error('A planilha aceita até 24 parcelas');
    // Uma linha só, com o valor da parcela. A planilha leva as próximas para os outros meses.
    v = [data, quem, gasto(), nome(['C15:C18'], p.cartao, 'Cartão'), Math.round(cent / n) / 100, n > 1 ? n + 'x' : 'À vista'];
  }
  const t = s.getRange(L[0], L[2], L[1] - L[0] + 1, L[3]).getValues(), i = t.findIndex(x => x.every(c => c === false || String(c).trim() === ''));
  if (i < 0) throw new Error('A lista de ' + aba + ' está cheia');
  return guarda(L[0] + i, L[2], v);
}
// O que o Menu repete todo mês, com a coluna do valor certo e, ao lado, a caixinha.
function fixosC(s, lido) {
  const v0 = lido || s.getRange('C32:Z133').getValues(), r = [], n = v => typeof v === 'number' ? Math.round(v * 100) / 100 : 0;
  const le = (tipo, a, z, col, f) => v0.slice(a - 32, z - 31).map(l => l.slice(col - 3, col + 3)).forEach((l, i) => { const x = f(l), certo = l[4]; if (x[0]) r.push({tipo: tipo, lin: a + i, col: col + 4, dia: l[0], nome: x[0], cat: x[1], valor: typeof certo === 'number' ? n(certo) : n(x[2]), certo: certo, ok: l[5] === true}); });
  const t = v => String(v === null || v === undefined ? '' : v).trim();
  le('fatura', 32, 35, 12, l => [t(l[1]), 'Fatura ' + t(l[1]), l[2]]); le('conta', 39, 48, 12, l => [t(l[1]), t(l[2]), l[3]]); le('renda', 32, 36, 3, l => [t(l[1]), t(l[2]), l[3]]);
  return r;
}
function lerC(ss, livros) {
  const fuso = ss.getSpreadsheetTimeZone(), txt = v => String(v === null || v === undefined ? '' : v).trim(), num = v => typeof v === 'number' && isFinite(v) ? Math.round(v * 100) / 100 : 0;
  const dia = v => v instanceof Date ? Utilities.formatDate(v, fuso, 'yyyy-MM-dd') : '', menu = ss.getSheetByName('Menu'), ano = Number(menu.getRange('G6').getValue()), lanc = [], SEM = 'Sem classificação';
  const parc = v => { const t = txt(v), m = /^(\d+)x$/.exec(t); return m ? '1/' + m[1] : /^\d+ de \d+$/.test(t) ? t.replace(' de ', '/') : ''; };
  const lista = f => [].concat.apply([], f.map(x => menu.getRange(x).getValues())).map(l => txt(l[0])).filter((x, i, t) => x && t.indexOf(x) === i);
  const volta = {}; Object.keys(FIZ).forEach(k => volta[FIZ[k]] = k);
  const meses = MESES_C.map(n => {
    const s = ss.getSheetByName(n), e = s.getRange('AE1:AE15').getValues().map(l => num(l[0])), v = s.getRange('C32:Z133').getValues(), fx = fixosC(s, v), saidas = [], entradas = [], cartao = [], q = (a, z) => v.slice(a - 32, z - 31);
    fx.forEach(f => { if (f.valor) (f.tipo === 'renda' ? entradas : saidas).push([dia(f.dia), f.cat || SEM, f.nome, f.tipo === 'renda' ? f.ok ? 'Recebido' : 'A receber' : f.ok ? 'Pago' : 'A pagar', f.valor, '']); });
    q(39, 58).forEach(l => { if (num(l[4])) entradas.push([dia(l[0]), txt(l[2]) || 'Sem tipo', txt(l[1]), l[5] === true ? 'Recebido' : 'A receber', num(l[4]), '']); });
    q(51, 100).forEach(l => { if (num(l[13])) saidas.push([dia(l[9]), txt(l[11]) || SEM, txt(l[10]), l[14] === true ? 'Pago' : 'A pagar', num(l[13]), '']); });
    q(63, 77).forEach(l => { const t = volta[txt(l[2])]; if (t && num(l[4]) && txt(l[1])) lanc.push([dia(l[0]) || ano + '-' + ('0' + (MESES_C.indexOf(n) + 1)).slice(-2) + '-01', txt(l[1]), t, num(l[4]), '']); });
    q(32, 91).concat(q(94, 133)).forEach(l => { if (num(l[22])) cartao.push([dia(l[18]), txt(l[19]), txt(l[21]), txt(l[20]) || SEM, '', num(l[22]), parc(l[23])]); });
    const fat = fx.filter(f => f.tipo === 'fatura'), fixo = f => [f.nome, f.tipo === 'fatura' ? f.cat : f.cat || SEM, f.ok ? 'Pago' : '', f.valor, dia(f.dia), false, f.tipo];
    return {saida: e[5], entrada: e[0], saldo: e[8], inicial: e[7], fatura: Math.round(fat.reduce((a, f) => a + f.valor * 100, 0)) / 100, proxima: e[9], aPagar: e[6], aReceber: e[1],
      saidas: saidas, entradas: entradas, cartao: cartao, faturas: fx.filter(f => f.tipo !== 'renda').map(fixo), rendas: fx.filter(f => f.tipo === 'renda').map(f => fixo(f).map((x, i) => i === 2 && x ? 'Recebido' : x))};
  });
  return {ok: true, versao: 6, carteira: true, cad: {grupos: lista(['P51:P58']), bancos: lista(['O43:O58']), tipos: lista(['L43:L58']), pessoas: lista(['P43:P49']), inicial: num(menu.getRange('G7').getValue()), guardar: num(menu.getRange('G8').getValue())}, ano: ano, anos: Object.keys(livros).map(Number).sort(), gastos: lista(['L15:L39', 'O15:O39']), rendas: lista(['M43:M58']), cartoes: lista(['C15:C18']), meses: meses,
    cofrinhos: menu.getRange('C43:G58').getValues().filter(l => txt(l[0])).map(l => ({nome: txt(l[0]), inicial: num(l[4])})), lancamentos: lanc};
}

// Cadastros no Menu. Cada um ocupa a primeira linha livre da lista dele.
function cadastrar(p) {
  const ss = SpreadsheetApp.openById(escolhe(anos(), p.ano)); if (!carteira(ss)) throw new Error('O cadastro pelo app só funciona na Carteira');
  const m = ss.getSheetByName('Menu'), ano = Number(m.getRange('G6').getValue()), c = p.campos || {}, t = v => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 40), igual = (a, b) => t(a).toLowerCase() === t(b).toLowerCase();
  const texto = (v, o) => { const x = t(v); if (!x) throw new Error('Preencha ' + o); if (/^[=+\-@'\d]/.test(x)) throw new Error('Comece ' + o + ' com uma letra'); return x; };
  const valor = (v, o, zero) => { const n = Math.round(Number(v) * 100) / 100; if (!isFinite(n) || n < 0 || n > 100000000 || !zero && !n) throw new Error('Preencha ' + o); return n; };
  const dia = (v, o) => { const n = Number(v); if (!(n >= 1 && n <= 31 && n % 1 === 0)) throw new Error('Escolha ' + o); return n; };
  const da = (f, v, o) => { const x = [].concat.apply([], f.map(r => m.getRange(r).getValues())).map(l => String(l[0])).filter(x => x.trim() && igual(x, v))[0]; if (!x) throw new Error('Escolha ' + o); return x; };
  const vaga = (a, z, col, larg) => { const i = m.getRange(a, col, z - a + 1, larg).getValues().findIndex(l => l.every(x => String(x).trim() === '')); return i < 0 ? 0 : a + i; };
  const unico = (f, v) => { if ([].concat.apply([], f.map(r => m.getRange(r).getValues())).some(l => igual(l[0], v))) throw new Error(v + ' já está cadastrado'); };
  const cheio = () => { throw new Error('Essa lista está cheia no Menu'); }, dentro = (lin, col, v) => poeC(m.getRange(lin, col, 1, v.length), v), ok = x => { SpreadsheetApp.flush(); return {ok: true, cadastrado: x}; };
  if (p.tipo === 'saldo') { dentro(7, 7, [valor(c.valor, 'o saldo', true)]); return ok('Saldo de janeiro'); }
  if (p.tipo === 'guardar') { dentro(8, 7, [valor(c.valor, 'o valor', true)]); return ok('Quanto guardar por mês'); }
  const nome = texto(c.nome, 'o nome');
  if (p.tipo === 'cartao') {
    unico(['C15:C18'], nome); const l = vaga(15, 18, 3, 4) || cheio(), quem = t(c.quem) ? texto(c.quem, 'o dono') : '', fecha = dia(c.fecha, 'o dia que fecha'), vence = dia(c.vence, 'o dia que vence');
    if (quem && !m.getRange('P43:P49').getValues().some(x => igual(x[0], quem))) dentro(vaga(43, 49, 16, 1) || cheio(), 16, [quem]);
    dentro(l, 3, [nome, quem ? da(['P43:P49'], quem, 'o dono') : '', fecha, vence]); return ok(nome);
  }
  if (p.tipo === 'classe') {
    unico(['L15:L39', 'O15:O39'], nome); const g = da(['P51:P58'], c.grupo, 'o grupo'), a = vaga(15, 39, 12, 1), b = a ? 0 : vaga(15, 39, 15, 1); if (!a && !b) cheio();
    dentro(a || b, a ? 12 : 15, [nome, g]); return ok(nome);
  }
  if (p.tipo === 'grupo') { unico(['P51:P58'], nome); dentro(vaga(51, 58, 16, 1) || cheio(), 16, [nome]); return ok(nome); }
  if (p.tipo === 'invest') {
    unico(['C43:C58'], nome); const l = vaga(43, 58, 3, 6) || cheio();
    dentro(l, 3, [nome, da(['L43:L58'], c.tipo, 'o tipo'), da(['O43:O58'], c.banco, 'o banco'), '', valor(c.tinha, 'quanto já tinha', true), Number(c.meta) ? valor(c.meta, 'a meta') : '']); return ok(nome);
  }
  if (p.tipo === 'renda' || p.tipo === 'fixa') {
    const re = p.tipo === 'renda', a = re ? 22 : 30, z = re ? 26 : 39, cat = re ? da(['M43:M58'], c.cat, 'o tipo') : da(['L15:L39', 'O15:O39'], c.cat, 'a classificação'), mes = Number(c.mes);
    if (!(mes >= 1 && mes <= 12 && mes % 1 === 0)) throw new Error('Escolha o mês em que começa');
    const serial = k => Date.UTC(ano, k - 1, 1) / 864e5 + 25569, linha = [nome, cat, dia(c.dia, 'o dia'), valor(c.valor, 'o valor'), serial(mes), ''], l = vaga(a, z, 3, 6) || cheio();
    // Mesmo nome e tipo, ainda sem fim: é mudança de valor. A linha antiga termina no mês anterior e os meses passados não mudam.
    const k = m.getRange(a, 3, z - a + 1, 6).getValues().findIndex(x => igual(x[0], nome) && igual(x[1], cat) && x[5] === '');
    if (k >= 0) {
      const de = m.getRange(a + k, 7).getValue(), n = de instanceof Date ? (Number(Utilities.formatDate(de, ss.getSpreadsheetTimeZone(), 'yyyy')) - ano) * 12 + Number(Utilities.formatDate(de, ss.getSpreadsheetTimeZone(), 'M')) : 0;
      if (mes <= n || mes === 1) throw new Error(nome + ' já está cadastrado. Para mudar o valor, escolha um mês depois do começo');
      dentro(a + k, 8, [serial(mes - 1)]);
    }
    dentro(l, 3, linha); return ok(nome);
  }
  throw new Error('Cadastro desconhecido');
}
