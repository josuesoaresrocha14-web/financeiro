# Painel financeiro

App de visualização e lançamento (celular e computador) das planilhas anuais (até dois anos ligados ao mesmo tempo): resumo, gastos por classificação e investimentos nos cofrinhos.

- **Lançamentos.** `leitor.gs` roda na conta Google do dono, devolve os dados e grava os lançamentos do app na primeira linha vazia. Não insere nem exclui linhas e não toca em fórmulas.
- **Dois formatos.** `leitor.gs` reconhece sozinho a planilha Carteira (aba por mês, Menu, Investimentos, Ano) e o formato Vambora. Na Carteira, o app também marca contas de todo mês e renda fixa. Mudou linha ou coluna na Carteira, ajuste `LUGAR_C`, `fixosC` e `lerC`.
- **Nada pessoal neste repositório.** O link da planilha e o endereço de leitura ficam só no aparelho.
- Ligar a planilha: passo a passo em `ligar.html`. O app relê a planilha a cada 30 segundos enquanto está aberto.
- Publicação: GitHub Pages, branch `main`, pasta raiz. Sem etapa de build. Ao mudar arquivos, aumente a versão em `sw.js`.

`fonts.css` traz Hanken Grotesk e Figtree (Google Fonts, licença OFL 1.1).

## Senha

- Criada no app, em Menu > Senha. A ponte guarda só o resumo (SHA-256) de uma chave derivada dela (PBKDF2) e recusa leitura e gravação sem essa chave. Depois de 10 erros, espera 15 minutos.
- No aparelho, endereço, dados e fila ficam cifrados (AES-GCM) em `fin-cofre`. Foto e nome do perfil ficam só no aparelho, sem cifra.
- Esqueceu: executar `zerarSenha` no Apps Script.
- As funções da ponte terminam em `_` e `doGet` responde texto puro, para ninguém chamá-las pela página do Google.

## Fila de envio

Lançamentos e cadastros aparecem na hora, ficam em `fila` e `cadp` no aparelho e só saem com a confirmação da ponte. Falha de rede tenta de novo; recusa da planilha fica em `envios` até ser corrigida ou descartada. Reenvio não duplica: lançamento tem id, cadastro tem nome único.
