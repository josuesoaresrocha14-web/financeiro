// Leitor do painel financeiro. Roda na sua conta do Google e só LÊ a planilha: não existe aqui nenhum comando que escreva.
// O endereço deste app da Web funciona como senha: não divulgue.
const PLANILHA = 'COLE_AQUI_O_LINK';
const ABAS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

function doGet() {
  return HtmlService.createHtmlOutput('<p style="font:20px sans-serif;margin:32px">Funcionou. Copie o endereço desta página e cole no painel.</p>');
}

function doPost() {
  let r;
  try { r = ler(); } catch (x) { r = {erro: String(x && x.message || x)}; }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

function ler() {
  const ss = SpreadsheetApp.openById(PLANILHA), fuso = ss.getSpreadsheetTimeZone();
  const aba = n => { const s = ss.getSheetByName(n); if (!s) throw new Error('Não achei a aba ' + n); return s; };
  const txt = v => String(v === null || v === undefined ? '' : v).trim();
  const num = v => typeof v === 'number' && isFinite(v) ? Math.round(v * 100) / 100 : 0;
  const dia = v => v instanceof Date ? Utilities.formatDate(v, fuso, 'yyyy-MM-dd') : '';
  const menu = aba('MENU'), cat = menu.getRange('C45:D89').getValues();
  const lista = k => cat.map(l => txt(l[k])).filter((x, i, t) => x && t.indexOf(x) === i);
  const meses = ABAS.map(n => {
    const s = aba(n), t = s.getRange('C3:R5').getValues(), v = s.getRange('B35:AA466').getValues();
    const saidas = [], entradas = [], cartao = [];
    v.forEach(l => {
      if (num(l[4]) && txt(l[1])) saidas.push([dia(l[0]), txt(l[1]), txt(l[2]), txt(l[3]), num(l[4]), txt(l[5])]);
      if (num(l[13]) && txt(l[10])) entradas.push([dia(l[9]), txt(l[10]), txt(l[11]), txt(l[12]), num(l[13]), txt(l[14])]);
      if (num(l[24]) && txt(l[22]) && l[19] !== '') cartao.push([dia(l[19]), txt(l[20]), txt(l[21]), txt(l[22]), txt(l[23]), num(l[24]), txt(l[25])]);
    });
    return {saida: num(t[0][0]), entrada: num(t[0][3]), saldo: num(t[0][9]), inicial: num(t[0][11]), fatura: num(t[0][14]), proxima: num(t[0][15]),
      aPagar: num(t[2][0]), aReceber: num(t[2][3]), saidas: saidas, entradas: entradas, cartao: cartao};
  });
  const c = aba('COFRINHOS'), n = Math.max(c.getLastRow() - 5, 1);
  return {
    ok: true, ano: Number(aba('JAN').getRange('O1').getValue()), gastos: lista(0), rendas: lista(1),
    cartoes: menu.getRange('F60:F67').getValues().map(l => txt(l[0])).filter(x => x && !/^Cartão \d$/.test(x)), meses: meses,
    cofrinhos: c.getRange('H6:I9').getValues().filter(l => txt(l[0])).map(l => ({nome: txt(l[0]), inicial: num(l[1])})),
    lancamentos: c.getRange(6, 2, n, 5).getValues().filter(l => num(l[3]) && l[0] instanceof Date && txt(l[1]) && txt(l[2])).map(l => [dia(l[0]), txt(l[1]), txt(l[2]), num(l[3]), txt(l[4])])
  };
}
