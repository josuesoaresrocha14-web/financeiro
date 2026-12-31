'use strict';
// Transforma uma frase falada em lançamento, só com regras, sem internet.
// entende('hoje, 17,90, mercado', dados, '2027-03-10') devolve só o que foi dito; o resto o app pergunta.
const entende = (() => {
  const limpo = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const conj = s => new Set(s.split(' '));
  const UN = {zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9}, DEZ = {dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19};
  const DZ = {vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90}, CT = {cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500, seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900};
  const MS = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'], SEM = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
  const VEZ = conj('x vez vezes parcela parcelas prestacao prestacoes'), REAL = conj('real reais r$');
  const RECEBI = conj('recebi recebemos recebido entrou ganhei ganhamos vendi caiu entrada'), GASTEI = conj('gastei gastamos paguei pagamos comprei compramos compra gasto saida pago gastar pagar comprar pagamento abasteci almocei jantei lanchei');
  const GUARDEI = conj('guardei guardamos guardar depositei deposito depositar poupei investi apliquei aplicacao'), TIREI = conj('retirei retirada retirar tirei tirar saquei saque resgatei resgate'), RENDEU = conj('rendeu rendimento rendimentos renderam'), PUS = conj('coloquei botei pus joguei coloca');
  const VAZIAS = conj('dia dias semana a o as os e de da do das dos em no na nos nas com por pra pro para pelo pela pelos ao um uma uns umas que foi foram eu me la aqui meu minha meus minhas valor custou deu total hoje reais real r$ centavos cartao credito debito pix dinheiro boleto transferencia conta vista parcelado parcelada parcelei dividido dividi cofrinho cofrinhos caixinha fatura mes lanca lancar lancamento registra anota coloca bota p');
  // Palavras do dia a dia que levam a uma classificação da planilha. A da esquerda procura no nome cadastrado.
  const SIN = [
    [/mercado/, 'supermercado|mercadinho|feira|atacadao|atacado|assai|acougue|hortifruti|sacolao|compras do mes'],
    [/luz|agua|energia/, 'energia|conta de luz|conta de agua|saneamento'], [/internet/, 'wifi|wi fi|fibra|banda larga'],
    [/gasolina|combust/, 'combustivel|etanol|alcool|diesel|posto|abasteci|abastecimento'],
    [/saude/, 'farmacia|remedio|remedios|medico|medica|consulta|dentista|exame|exames|hospital|drogaria|plano de saude|psicologo|psicologa'],
    [/educacao/, 'escola|curso|cursos|faculdade|livro|livros|mensalidade|material escolar'],
    [/dizimo|doac/, 'oferta|igreja|doei|doacao'], [/assinatura/, 'netflix|spotify|youtube|icloud|google one|disney|prime video|amazon prime|hbo|max|globoplay|chatgpt|claude|canva|adobe'],
    [/casa/, 'moveis|movel|utensilios|panela|panelas|decoracao|eletrodomestico'], [/equipamento/, 'camera|lente|microfone|tripe|notebook|computador|monitor|cartao de memoria'],
    [/manutencao vei/, 'oficina|mecanico|pneu|pneus|oleo|troca de oleo|revisao|conserto do carro|conserto da moto|lava jato|manutencao do carro|manutencao da moto|manutencao'],
    [/chip/, 'recarga|credito do celular|plano do celular'], [/conveniencia/, 'loja de conveniencia'],
    [/higiene/, 'barbeiro|barbearia|corte de cabelo|cabelo|cabeleireiro|salao|perfume|cosmeticos'],
    [/roupa|calcado/, 'camisa|camiseta|calca|sapato|sapatos|tenis|vestido|bermuda|sandalia|chinelo|blusa'], [/emprestimo/, 'emprestei|financiamento'], [/prejuizo/, 'multa|juros|perdi'],
    [/estacionamento/, 'estacionei|zona azul|vaga'], [/lanche|food|restaurante|aliment/, 'ifood|pizza|pizzaria|hamburguer|restaurante|almoco|almocei|jantar|jantei|lanchei|lanchonete|marmita|comida|delivery|churrasco|sushi'],
    [/uber|transporte/, 'taxi|onibus|metro|corrida|noventa e nove|passagem'], [/presente/, 'lembrancinha|aniversario'], [/reserva de emerg/, 'emergencia'], [/documento/, 'ipva|licenciamento|seguro do carro'],
    [/terceiro/, 'decimo|decimo terceiro|13o'], [/trabalho|salario/, 'salario|pagamento|empresa'], [/extra/, 'freela|freelance|bico|servico|diaria'], [/venda/, 'vendi'], [/bonus/, 'comissao|premio|gratificacao'], [/aluguel/, 'aluguei|locacao']
  ];
  // Equivalências com mais de um destino possível, do mais provável ao menos. O app mostra só os que existem na planilha.
  const MER = /mercado/, CON = /conveni/, LAN = /lanche|food|restaurante|aliment/, PAD = /padaria/, HIG = /higiene/, SAU = /saude|farmacia/, CAS = /casa/, EQU = /equipamento/, VEI = /vei|carro|moto/, ROU = /roupa|calcado/, EDU = /educacao/, ASS = /assinatura/, LAZ = /lazer|divers|passeio/, UBE = /uber|transporte/, GAS = /gasolina|combust/, PRE = /presente/, PET = /pet|animal/, OBR = /obrigat/, EST = /estacionamento/, PJZ = /prejuizo/, LUZ = /luz|agua|energia/, INT = /internet/, CHI = /chip/, EMP = /emprestimo/, DIZ = /dizimo|doac/;
  const PERTO = [
    ['pao|paes|paozinho|padaria|bolo|biscoito|bolacha|rosca|broa', [PAD, CON, LAN, MER]],
    ['cafe|cafezinho|salgado|salgadinho|coxinha|pastel|sanduiche|misto|sorvete|picole|acai|doce|doces|chocolate|bala|chiclete|sobremesa|torta|brigadeiro', [LAN, CON, PAD, MER]],
    ['refrigerante|refri|coca|suco|agua mineral|garrafa de agua|gelo|cerveja|vinho|bebida|bebidas|energetico|cigarro|isqueiro|carvao', [CON, MER, LAN]],
    ['leite|ovo|ovos|arroz|feijao|carne|frango|peixe|queijo|presunto|manteiga|fruta|frutas|verdura|verduras|legumes|banana|macarrao|oleo de cozinha|acucar|farinha|iogurte|tempero|linguica', [MER, CON, PAD, LAN]],
    ['detergente|sabao|amaciante|desinfetante|esponja|vassoura|papel toalha|produto de limpeza|produtos de limpeza|limpeza|lixeira|saco de lixo', [MER, CAS, HIG]],
    ['shampoo|sabonete|condicionador|desodorante|papel higienico|pasta de dente|creme dental|escova de dente|fralda|fraldas|absorvente|gilete|barbeador|creme|protetor solar|maquiagem|esmalte', [HIG, SAU, MER]],
    ['vitamina|vitaminas|suplemento|whey|creatina|academia|oculos|curativo|terapia|vacina', [SAU, HIG]],
    ['copo|copos|prato|pratos|toalha|toalhas|lencol|travesseiro|cortina|tapete|sofa|mesa|cadeira|cama|colchao|geladeira|fogao|microondas|ventilador|lampada|tinta|parafuso|ferramenta|ferramentas|torneira|chuveiro|material de construcao|gas|botijao', [CAS, EQU, MER]],
    ['celular|carregador|cabo|fone|fones|teclado|mouse|bateria|pilha|pilhas|impressora|tablet|hd|ssd|pen drive|capinha|televisao|tv|drone|refletor|iluminacao', [EQU, CAS, CHI]],
    ['carro|moto|veiculo|bateria do carro|lavagem|filtro|freio|farol|retrovisor|seguro|multa de transito', [VEI, OBR, GAS]],
    ['ipva|imposto|taxa|cartorio|documento|licenciamento|iptu|mei|inss|aluguel|condominio', [OBR, VEI, CAS]],
    ['relogio|bolsa|mochila|cinto|bone|meia|meias|cueca|calcinha|jaqueta|casaco|short|saia|brinco|joia', [ROU, PRE]],
    ['caderno|caneta|papelaria|apostila|treinamento|workshop|ingles|prova', [EDU, EQU, OBR]],
    ['cinema|show|ingresso|festa|passeio|parque|viagem|hotel|jogo|game', [LAZ, PRE, LAN, ASS]], ['flor|flores|brinquedo|buque|cesta', [PRE, CAS]],
    ['aplicativo|app|streaming|plano|site|dominio|hospedagem|software|licenca', [ASS, INT, CHI]], ['pedagio|passagem aerea|carona|frete|gasolina do uber|motoboy|entrega', [UBE, EST, GAS, VEI]],
    ['racao|veterinario|cachorro|gato', [PET, MER, SAU]], ['divida|parcela atrasada|atraso|taxa do banco|tarifa', [PJZ, EMP, OBR]], ['ajuda|esmola|missoes|campanha', [DIZ, PRE]], ['vela|velas|extensao|tomada|fio', [CAS, LUZ, EQU]]
  ];
  // Assuntos vizinhos: depois do que foi falado, a lista segue do mais próximo ao mais distante.
  const RESV = /reserva/, NSE = /nao sei|outros/, FIX = /trabalho|salario/, DEC = /terceiro/, BON = /bonus/, EXT = /extra/, VEN = /venda/, ALU = /aluguel/, MID = /midia/, ALE = /aleatorio/;
  const VIZ = [
    [EDU, [ASS, EQU, OBR, INT]], [ASS, [INT, EDU, CHI, OBR, LAZ]], [INT, [CHI, ASS, LUZ, OBR]], [CHI, [INT, ASS, EQU, OBR]], [LUZ, [INT, OBR, CAS, CHI]],
    [CON, [LAN, PAD, MER, HIG]], [LAN, [CON, PAD, MER, UBE, LAZ]], [PAD, [CON, LAN, MER]], [MER, [CON, PAD, LAN, HIG, CAS]], [HIG, [SAU, MER, ROU, CON]], [SAU, [HIG, OBR, CON, MER]],
    [CAS, [EQU, MER, LUZ, PRE]], [EQU, [CAS, CHI, ASS, EDU]], [ROU, [PRE, HIG, CAS, EQU]], [PRE, [ROU, LAN, CAS, DIZ]], [DIZ, [PRE, OBR, RESV]], [LAZ, [LAN, PRE, UBE, ASS]], [PET, [MER, SAU, CAS]],
    [GAS, [VEI, EST, UBE, CON]], [VEI, [GAS, EST, OBR, UBE]], [EST, [GAS, VEI, UBE, CON]], [UBE, [GAS, EST, VEI, LAN]], [OBR, [LUZ, INT, EMP, VEI]], [EMP, [PJZ, OBR, RESV]], [PJZ, [EMP, OBR, VEI]], [RESV, [EMP, OBR, PJZ]],
    [FIX, [DEC, BON, EXT]], [DEC, [FIX, BON, EXT]], [BON, [FIX, DEC, EXT]], [EXT, [VEN, MID, BON, ALU, ALE]], [VEN, [EXT, MID, ALU, ALE]], [ALU, [EXT, VEN, MID]], [MID, [EXT, VEN, ALU]], [ALE, [EXT, VEN, BON]]
  ], COMUM = [MER, LAN, GAS, CON, UBE, SAU, HIG, CAS, ROU, LUZ, INT, ASS, EDU, EST, VEI, EQU, PRE, OBR, CHI, FIX, EXT, VEN, BON, MID, ALU, DEC, ALE, DIZ, RESV, EMP, PJZ];
  // Lista inteira em ordem de proximidade: parecidas com a frase, vizinhas da primeira, vizinhas das vizinhas, mais usadas e mais comuns.
  function ordena(lista, sug, uso) {
    const f = sug.filter(c => lista.includes(c)), viz = c => VIZ.filter(v => v[0].test(limpo(c))).flatMap(v => v[1]), poe = rs => rs.forEach(r => lista.forEach(c => { if (!f.includes(c) && r.test(limpo(c))) f.push(c); }));
    const n = f.length; f.slice(0, n).forEach(c => poe(viz(c))); if (n) f.slice(n).forEach(c => poe(viz(c)));
    const comum = c => { const i = COMUM.findIndex(r => r.test(limpo(c))); return NSE.test(limpo(c)) ? 99 : i < 0 ? 50 : i; };
    return [...f, ...lista.filter(c => !f.includes(c)).sort((a, b) => (uso[b] || 0) - (uso[a] || 0) || comum(a) - comum(b))];
  }
  // Semelhança entre duas palavras (1 = iguais), para quando o microfone ou a memória erra o nome.
  function parecida(a, b) {
    if (a.length < 5 || b.length < 5) return 0; let l = Array.from({length: b.length + 1}, (_, j) => j);
    for (let i = 1; i <= a.length; i++) { const m = [i]; for (let j = 1; j <= b.length; j++) m[j] = Math.min(l[j] + 1, m[j - 1] + 1, l[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); l = m; }
    return 1 - l[b.length] / Math.max(a.length, b.length);
  }

  // apelidos: o que a pessoa já ensinou neste aparelho, {'saida:pao': 'Conveniência'}.
  const le = (frase, D, agora, apelidos = {}) => {
    const T = [], X = {frase: String(frase || '').trim(), tipo: '', valor: 0, categoria: '', cartao: '', movimento: '', data: '', quem: '', parcelas: 1, disseData: false, sug: [], termos: [], grupo: ''};
    for (const m of X.frase.normalize('NFC').matchAll(/r\$|\d[\d.,:/]*\d|\d|[\p{L}]+/giu)) T.push({o: m[0], n: limpo(m[0]), uso: false});
    const n = i => T[i] && !T[i].uso ? T[i].n : '', usa = (a, b) => { for (let i = a; i < b; i++) T[i].uso = true; }, tem = (c, livre) => T.some(t => c.has(t.n) && !(livre && t.uso));
    const junta = () => ' ' + T.map(t => t.n).join(' ') + ' ', diz = r => new RegExp(` (${r}) `).test(junta());

    // ----- números -----
    const digito = s => { if (!/^\d/.test(s) || s.includes('/')) return null; let t = s.replace(/[.,:](?=\d{3}(\D|$))/g, m => m === ',' ? ',' : ''); t = t.replace(/[,:]/g, '.'); const v = Number(t); return isFinite(v) ? {v, dec: /\.\d{1,2}$/.test(t)} : null; };
    // Até 999, por extenso ou em algarismos.
    function grupo(i) {
      const d = digito(n(i)); if (d) return {...d, f: i + 1};
      let v = 0, f = i, nivel = 4, w;
      for (let j = i; ; j = f + (n(f) === 'e' ? 1 : 0)) {
        w = n(j); if (!w) break;
        if (w in CT && nivel > 3) { v += CT[w]; nivel = 3; } else if (w in DZ && nivel > 2 && (j > f || f === i)) { v += DZ[w]; nivel = 2; } else if (w in DEZ && nivel > 2 && (j > f || f === i)) { v += DEZ[w]; nivel = 0; } else if (w in UN && nivel > 0 && (j > f || f === i)) { v += UN[w]; nivel = 0; } else break;
        f = j + 1;
      }
      return f > i ? {v, f, dec: false} : null;
    }
    function numero(i) {
      const a = n(i) === 'mil' ? {v: 1, f: i} : grupo(i); if (!a) return null;
      if (n(a.f) !== 'mil') return a;
      let r = {v: Math.round(a.v * 1000), f: a.f + 1, dec: false}; const k = n(r.f) === 'e' ? r.f + 1 : r.f, b = grupo(k); if (b && b.v < 1000 && !b.dec) r = {v: r.v + b.v, f: b.f, dec: false}; return r;
    }

    // ----- data -----
    const [H, M0, D0] = agora.split('-').map(Number), pad = x => String(x).padStart(2, '0'), isoD = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, menos = k => isoD(new Date(H, M0 - 1, D0 - k));
    // Vale a data real, mesmo fora do ano da planilha: quem decide o que fazer nesse caso é a pessoa.
    const ajusta = s => { const a = String(D.ano), y = s.slice(0, 4); return y === a ? s : y < a ? a + '-01-01' : a + '-12-31'; };
    const data = d => { X.data = isoD(d); return X.disseData = true; }, ult = (y, m) => new Date(y, m, 0).getDate(), HJ = new Date(H, M0 - 1, D0);
    // Sem ano falado, fica o mais perto de hoje.
    const poe = (dia, mes, ano) => { if (dia < 1 || dia > 31 || mes < 1 || mes > 12) return false; const ds = (ano ? [ano] : [H, H - 1, D.ano]).map(y => new Date(y, mes - 1, Math.min(dia, ult(y, mes)))); return data(ds.sort((a, b) => Math.abs(a - HJ) - Math.abs(b - HJ))[0]); };
    // "dia 30" é o último dia 30 que já passou.
    const soDia = (dia, volta) => { let m = M0 - (volta ? 1 : 0); if (!volta && dia > D0) m--; while (ult(H, m) < dia) m--; return data(new Date(H, m - 1, dia)); };
    const base = agora, frases = [
      [/^(?:semana retrasada)/, 14], [/^(?:semana passada)/, 7], [/^(?:amanha)/, -1]
    ];
    for (let i = 0; i < T.length && !X.disseData; i++) {
      if (SEM.includes(n(i)) || n(i) === 'dia') break; // "segunda da semana passada" e "dia 10 do mês passado" são vistos abaixo
      const j = n(i) + ' ' + n(i + 1), f = frases.find(x => x[0].test(j)); if (f) { data(new Date(H, M0 - 1, D0 - f[1])); usa(i, i + (f[1] < 0 ? 1 : 2)); break; }
      if (/^mes passad[oa]$/.test(j)) { data(new Date(H, M0 - 2, Math.min(D0, ult(H, M0 - 1)))); usa(i, i + 2); break; }
      const g = grupo(i), u = g && n(g.f); if (g && Number.isInteger(g.v) && g.v > 0 && /^(dias?|semanas?)$/.test(u) && (n(g.f + 1) === 'atras' || ['ha', 'faz', 'tem', 'a'].includes(n(i - 1)))) { data(new Date(H, M0 - 1, D0 - g.v * (u[0] === 's' ? 7 : 1))); usa(['ha', 'faz', 'tem', 'a'].includes(n(i - 1)) ? i - 1 : i, g.f + (n(g.f + 1) === 'atras' ? 2 : 1)); break; }
    }
    for (let i = 0; i < T.length && !X.disseData; i++) {
      const w = n(i), b = w.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
      if (b) { if (poe(+b[1], +b[2], b[3] && (+b[3] < 100 ? 2000 + +b[3] : +b[3]))) usa(i > 0 && n(i - 1) === 'dia' ? i - 1 : i, i + 1); continue; }
      if (w === 'hoje' || w === 'ontem' || w === 'anteontem') { X.data = menos({hoje: 0, ontem: 1, anteontem: 2}[w]); X.disseData = true; usa(i, i + 1); continue; }
      const cd = w === 'dia', k = cd ? i + 1 : i, g = n(k) === 'primeiro' ? {v: 1, f: k + 1} : grupo(k);
      if (g && Number.isInteger(g.v) && !g.dec && g.v >= 1 && g.v <= 31) {
        let f = g.f; if (cd && n(f) === 'o' && /^\d/.test(n(k))) f++; // 1º
        const de = ['de', 'do'].includes(n(f)), m = MS.indexOf(n(de ? f + 1 : f)) + 1;
        if (m) { f += de ? 2 : 1; const a = n(f) === 'de' ? n(f + 1) : ''; const y = /^20\d\d$/.test(a) ? +a : 0; if (poe(g.v, m, y)) usa(i, y ? f + 2 : f); continue; }
        const nm = cd && n(f) === 'do' ? grupo(f + 1) : null;
        if (nm && Number.isInteger(nm.v) && nm.v <= 12 && nm.v >= 1) { if (poe(g.v, nm.v)) usa(i, nm.f); continue; }
        if (cd) { const mp = ['de', 'do'].includes(n(f)) && n(f + 1) === 'mes' ? /^passad/.test(n(f + 2)) ? 3 : 2 : 0; soDia(g.v, mp === 3); usa(i, f + mp + (n(f + mp) === 'agora' ? 1 : 0)); continue; }
      }
      const s = SEM.indexOf(w); if (s >= 0 && !VEZ.has(n(i + 1))) { const dw = new Date(H, M0 - 1, D0).getDay(); const sp = ['da', 'na', 'de'].includes(n(/^feira$/.test(n(i + 1)) ? i + 2 : i + 1)), k = (n(i + 1) === 'feira' ? i + 2 : i + 1) + (sp ? 1 : 0), semP = n(k) === 'semana' && n(k + 1) === 'passada', pas = /^passad/.test(n(n(i + 1) === 'feira' ? i + 2 : i + 1));
        X.data = menos(semP ? (dw + 6) % 7 - (s + 6) % 7 + 7 : (dw - s + 7) % 7 || (pas ? 7 : 0)); X.disseData = true; if (semP) usa(k, k + 2); usa(i, i + 1); for (let j = i + 1; ['feira', 'passada', 'passado'].includes(n(j)); j++) usa(j, j + 1); }
    }

    // ----- parcelas e valor -----
    let cada = 0;
    for (let i = 0; i < T.length; i++) {
      const g = grupo(i); if (!g || !Number.isInteger(g.v) || g.v < 1) continue;
      const ant = i > 1 && n(i - 1) === 'em' && /^(parcel|divid)/.test(n(i - 2)), v = VEZ.has(n(g.f));
      if ((v || ant && !REAL.has(n(g.f))) && g.v <= 36) {
        const f = v ? g.f + 1 : g.f, q = n(f) === 'de' ? numero(f + (n(f + 1) === 'r$' ? 2 : 1)) : null;
        X.parcelas = g.v; if (q) cada = f + 1; usa(i, f); break;
      }
      i = g.f - 1;
    }
    const vs = [];
    for (let i = 0; i < T.length; i++) {
      const a = numero(i); if (!a) continue;
      let {v, f, dec} = a, cur = n(i - 1) === 'r$'; const ini = cur ? i - 1 : i;
      if (n(f) === 'centavos' || n(f) === 'centavo') { v /= 100; f++; cur = true; }
      else {
        if (REAL.has(n(f))) { cur = true; f++; }
        if (!dec) {
          const lig = ['e', 'com', 'virgula'].includes(n(f)), b = grupo(lig ? f + 1 : f), cent = b && Number.isInteger(b.v) && !b.dec && b.v < 100 && b.v > 0;
          const c = cent && /^centavos?$/.test(n(b.f)), so = cent && b.v >= 10 && !VEZ.has(n(b.f)) && (lig || cur || /^\d{1,3}$/.test(n(i)) && /^\d\d$/.test(n(f)));
          if (c || so) { v += b.v / 100; dec = true; f = b.f + (c ? 1 : 0); if (REAL.has(n(f))) { cur = true; f++; } }
        } else if (/^centavos?$/.test(n(f))) f++;
      }
      // "um presente" e "uma pizza" não são valor.
      const artigo = f === i + 1 && ['um', 'uma'].includes(T[i].n) && !cur;
      if (!artigo && v > 0) vs.push({v: Math.round(v * 100) / 100, ini, f, i, peso: (cur ? 2 : 0) + (dec ? 1 : 0)});
      i = f - 1;
    }
    const V = cada && vs.find(x => x.i >= cada && x.i <= cada + 1) || vs.sort((a, b) => b.peso - a.peso || b.v - a.v)[0];
    if (V && V.v <= 1e6) { X.valor = V.v; if (cada && V.i >= cada && V.i <= cada + 1) X.valor = Math.round(V.v * X.parcelas * 100) / 100; usa(V.ini, V.f); }

    // ----- nomes da planilha -----
    const igual = (a, b) => a === b || a.length > 3 && b.length > 3 && (a.replace(/s$/, '') === b.replace(/s$/, '') || a.length > 5 && b.length > 5 && a.slice(0, 6) === b.slice(0, 6));
    const pal = s => (limpo(s).match(/[a-z]+|\d+/g) || []).filter(w => !['e', 'de', 'da', 'do', 'p', 'para', 'a', 'o'].includes(w));
    const FRACA = conj('pix dinheiro cartao conta');
    // Todas as classificações que combinam com a frase, da mais parecida à menos. certo = dá para preencher sem perguntar.
    function combina(lista, grupo) {
      const fr = junta(), livres = T.map((t, i) => ({n: t.n, i, uso: t.uso})).filter(t => !t.uso && !VAZIAS.has(t.n) && /^[a-z]/.test(t.n)), hist = {};
      const onde = w => { const a = fr.match(new RegExp(` (${w}) `)); return a && {w: a[1], pos: fr.slice(0, a.index).split(' ').length - 1}; };
      if (grupo !== 'cofrinho') D.meses.forEach(m => (grupo === 'entrada' ? m.entradas || [] : [...(m.saidas || []), ...(m.cartao || []).map(l => [l[0], l[3], l[1]])]).forEach(l => { const ps = pal(l[2]); livres.forEach(t => { if (t.n.length > 2 && !pessoas.has(t.n) && ps.some(p => igual(p, t.n))) (hist[l[1]] = hist[l[1]] || {k: 0, t}).k++; }); }));
      return lista.map(nome => {
        const ps = pal(nome), l = limpo(nome), us = []; let m = {nome, s: 0, pos: 1e9, us, certo: false, termo: ''}, s = 0, pos = 1e9;
        const melhor = (v, p, certo, termo) => { if (v > m.s) m = {nome, s: v, pos: p, us: [], certo, termo}; };
        ps.forEach(p => { const i = T.findIndex(t => !t.uso && igual(t.n, p)); if (i >= 0) { s += FRACA.has(p) ? .1 : 1; us.push(i); if (i < pos) pos = i; } });
        s = s / (ps.length || 1); if (us.length && s >= .3) m = {nome, s: .5 + s / 2 + us.length / 100, pos, us, certo: true, termo: ''};
        livres.forEach(t => { if (apelidos[grupo + ':' + t.n] === nome) melhor(.98, t.i, true, t.n); });
        for (const [r, w] of SIN) if (r.test(l)) { const a = onde(w); if (a) melhor(.9, a.pos, true, a.w); }
        if (grupo === 'saida') for (const [w, rs] of PERTO) { const k = rs.filter(r => D.gastos.some(g => r.test(limpo(g)))).findIndex(r => r.test(l)); if (k >= 0) { const a = onde(w); if (a) melhor(.72 - k * .05, a.pos, false, a.w); } }
        if (hist[nome]) melhor(.6 + Math.min(.08, hist[nome].k / 100), hist[nome].t.i, false, hist[nome].t.n);
        if (grupo !== 'cofrinho') livres.forEach(t => ps.forEach(p => { const q = parecida(t.n, p); if (q >= .7) melhor(q * .7, t.i, false, t.n); }));
        return m;
      }).filter(m => m.s).sort((a, b) => Math.abs(a.s - b.s) < 1e-9 ? a.pos - b.pos : b.s - a.s);
    }
    const gastos = D.gastos.filter(c => !/^fatura/i.test(c) && /[\p{L}\d]/u.test(c)), cofs = D.cofrinhos.filter(c => !c.livre).map(c => c.nome), pessoas = new Set(D.cartoes.flatMap(c => pal(c))), cofPal = diz('cofrinho|cofrinhos|caixinha');
    const nomesCartao = c => new Set(pal(c + ' ' + D.meses.flatMap(m => (m.faturas || []).filter(f => f[0] === c).map(f => f[1])).filter((x, i, t) => t.indexOf(x) === i).join(' ')).map(w => w === 'minha' ? 'meu' : w).filter(w => !['fatura', 'cartao', 'credito'].includes(w)));
    function qualCartao(lista) {
      const p = lista.map(c => { const s = nomesCartao(c); return {c, k: [...s].filter(w => T.some(t => !t.uso && igual(t.n === 'minha' ? 'meu' : t.n, w))).length}; }).sort((a, b) => b.k - a.k);
      const r = lista.length === 1 ? lista[0] : p[0] && p[0].k && (!p[1] || p[1].k < p[0].k) ? p[0].c : '';
      if (r) { const s = nomesCartao(r); T.forEach(t => { if ([...s].some(w => igual(t.n, w))) t.uso = true; }); } return r;
    }
    const marca = (ms, grupo) => { const m = ms[0]; X.grupo = grupo; X.categoria = m && m.certo ? m.nome : ''; X.sug = ms.slice(0, 5).map(x => x.nome); if (m && m.certo) m.us.forEach(i => T[i].uso = true); if (m && m.termo) X.termos = m.termo.split(' '); };

    // ----- o que foi -----
    const debito = diz('pix|debito|dinheiro|boleto|transferencia|transferi|da conta|na conta'), marcas = new Set(D.cartoes.map(c => pal(c)[0]).filter(w => w && w.length > 3 && w !== 'cartao')); // o banco vem primeiro no nome do cartão
    const credito = !diz('debito') && (diz('cartao|credito') || X.parcelas > 1 || T.some(t => marcas.has(t.n)));
    if (diz('fatura|faturas') && !diz('comprei|compra|gastei')) {
      X.tipo = 'fatura';
      if (!X.disseData) { const i = T.findIndex(t => MS.includes(t.n)); X.data = i >= 0 ? `${D.ano}-${pad(MS.indexOf(T[i].n) + 1)}-01` : base; }
      X.data = ajusta(X.data);
      const fs = D.meses[+X.data.slice(5, 7) - 1].faturas || [], c = qualCartao(fs.map(f => f[0])), f = fs.find(f => f[0] === c);
      // Já paga ou sem valor: o app mostra a lista para a pessoa escolher.
      if (f && f[2] !== 'Pago' && (f[3] || f[5])) { X.cartao = c; X.categoria = f[1]; if (f[4]) X.data = f[4]; X.fixo = f[3] > 0; if (X.fixo) X.valor = f[3]; }
      X.parcelas = 1; return X;
    }
    const cs = combina(cofs, 'cofrinho'), gs = combina(gastos, 'saida'), rs = combina(D.rendas, 'entrada'), mc = cs[0], mg = gs[0], mr = rs.find(x => x.certo), rec = tem(RECEBI) || diz('me pagou|me pagaram|me mandou|me mandaram'), gas = tem(GASTEI), noCof = cofPal || mc && !mc.termo && mc.s >= (mg ? mg.s : 0);
    const mv = tem(RENDEU) ? 'Rendimento' : tem(TIREI) ? 'Retirada' : tem(GUARDEI) || tem(PUS) && noCof ? 'Depósito' : '';
    if (mv && !(rec && !cofPal) && !(gas && !noCof) || cofPal) { X.tipo = 'cofrinho'; X.movimento = mv; }
    else if (rec) X.tipo = 'entrada';
    else if (!gas && mr && mr.s > (mg ? mg.s : 0) && !credito) X.tipo = 'entrada';
    else if (!gas && !debito && !credito && mc && (!mc.termo || mc.s > .95) && mc.s >= (mg ? mg.s : 0)) X.tipo = 'cofrinho';
    else if (gas || debito || credito || mg) X.tipo = credito ? 'cartao' : debito ? 'conta' : 'saida';
    if (X.tipo === 'cartao') X.cartao = qualCartao(D.cartoes); else X.parcelas = 1;
    if (X.tipo) X.tipo === 'cofrinho' ? marca(cs, 'cofrinho') : X.tipo === 'entrada' ? marca(rs, 'entrada') : marca(gs, 'saida');
    // O que sobrou da frase vira o detalhe, se for curto.
    const resto = T.map((t, i) => ({...t, i})).filter(t => !t.uso && !VAZIAS.has(t.n) && !(credito && marcas.has(t.n)) && !/^\d/.test(t.n) && ![RECEBI, GASTEI, GUARDEI, TIREI, RENDEU, PUS, VEZ].some(c => c.has(t.n)));
    if (resto.length && resto.length <= 5) { const q = T.slice(resto[0].i, resto[resto.length - 1].i + 1).filter((t, k) => !t.uso && (resto.some(r => r.i === k + resto[0].i) || /^(de|da|do|das|dos|e)$/.test(t.n))).map(t => t.o).join(' ').slice(0, 60); X.quem = q.charAt(0).toUpperCase() + q.slice(1); }
    // Sem nada parecido, são estas palavras que o app aprende quando a pessoa escolher.
    if (!X.termos.length && !X.categoria && resto.length <= 2) X.termos = resto.map(t => t.n);
    if (!X.data) X.data = base;
    X.dito = X.termos.map(w => (T.find(t => t.n === w) || {o: w}).o.toLowerCase()).join(' ');
    return X;
  };
  le.ordena = ordena; return le;
})();
if (typeof module !== 'undefined') module.exports = entende;
