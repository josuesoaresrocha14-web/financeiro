# Painel financeiro

App de visualização e lançamento (celular e computador) das planilhas anuais (até dois anos ligados ao mesmo tempo): resumo, gastos por classificação e investimentos nos cofrinhos.

- **Lançamentos.** `leitor.gs` roda na conta Google do dono, devolve os dados e grava os lançamentos do app na primeira linha vazia. Não insere nem exclui linhas e não toca em fórmulas.
- **Nada pessoal neste repositório.** O link da planilha e o endereço de leitura ficam só no aparelho.
- Ligar a planilha: passo a passo em `ligar.html`. O app relê a planilha a cada 30 segundos enquanto está aberto.
- Publicação: GitHub Pages, branch `main`, pasta raiz. Sem etapa de build. Ao mudar arquivos, aumente a versão em `sw.js`.

`fonts.css` traz Hanken Grotesk e Figtree (Google Fonts, licença OFL 1.1).
