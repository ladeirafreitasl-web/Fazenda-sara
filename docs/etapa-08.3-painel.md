# Agropecuária Vale das Araras · Distribuição do rebanho

A branch `vale-das-araras/etapa-08.3-painel` parte da versão com temas em `a7c9d37`. O painel reúne total, lotes ativos e pendências em um fundo de verde-musgo a verde-floresta. A gravura da matriz com o bezerro e as linhas de relevo acompanham o formato do painel. O símbolo ao lado do nome e no menu usa os arquivos originais sem alteração.

## Como testar

1. Abra o painel em `/` e selecione **Simular distribuição** em **Rebanho por fase**.
2. Digite **240** no campo de recria. Também é possível ajustar uma cabeça por toque em **+** ou **−**. A demonstração aceita inteiros de zero a 999.999 por fase. Apagar o conteúdo equivale a zero durante a edição.
3. Confira o total no painel e no centro da rosca. O seletor **Cabeças / Percentual** altera a ênfase da legenda.
4. Troque de tema em **Aparência**. A simulação continua ativa. Selecione **Restaurar** para recuperar as quantidades originais. **Encerrar** também restaura os números e fecha os controles.

| Fase | Inicial | Com recria ajustada |
| --- | ---: | ---: |
| Cria | 216 · 45% | 216 · 39,1% |
| Recria | 168 · 35% | 240 · 43,5% |
| Engorda | 96 · 20% | 96 · 17,4% |
| **Total** | **480** | **552** |

## Origem e integridade

- O painel de demonstração guarda as alterações em memória enquanto estiver aberto. Uma recarga as descarta. Simular quantidades não altera o número de lotes ou a agenda.
- Em `/campo`, **Indicadores** usa a revisão confirmada já disponível no caderno. A contagem por fase inclui apenas animais ativos. Os que não têm fase cadastrada aparecem em **Sem informação** e contam uma única vez no total. Fichas encerradas e operações aguardando confirmação ficam fora da distribuição.
- As duas telas compartilham `herdDistribution` e `HerdDistribution`. Os controles e o estado da simulação ficam exclusivamente em `features/dashboard`. A distribuição operacional é de leitura.
- A soma das contagens determina o total. A rosca e as barras usam diretamente a fração de cada grupo. Na legenda, o método dos maiores restos distribui os décimos de ponto percentual para fechar 100% quando o total é positivo. Com todas as quantidades zeradas, a simulação mostra um anel vazio e 0% em todas as fases.

## Capturas do Chromium

A agenda das capturas usa o relógio fixado ao meio-dia e uma tarefa marcada na sessão de demonstração.

| Tela | Tema claro | Tema escuro |
| --- | --- | --- |
| Painel em tablet | [Claro](capturas-08.3-painel/dashboard-tablet-claro.png) | [Escuro](capturas-08.3-painel/dashboard-tablet-escuro.png) |
| Simulação em tablet | [Claro](capturas-08.3-painel/simulacao-tablet-claro.png) | [Escuro](capturas-08.3-painel/simulacao-tablet-escuro.png) |
| Painel em celular | [Claro](capturas-08.3-painel/dashboard-celular-claro.png) | [Escuro](capturas-08.3-painel/dashboard-celular-escuro.png) |
| Simulação em celular | [Claro](capturas-08.3-painel/simulacao-celular-claro.png) | [Escuro](capturas-08.3-painel/simulacao-celular-escuro.png) |
| Painel no computador | [Claro](capturas-08.3-painel/dashboard-desktop-claro.png) | [Escuro](capturas-08.3-painel/dashboard-desktop-escuro.png) |
| Simulação no computador | [Claro](capturas-08.3-painel/simulacao-desktop-claro.png) | [Escuro](capturas-08.3-painel/simulacao-desktop-escuro.png) |
| Menu lateral em tablet | [Claro](capturas-08.3-painel/menu-tablet-claro.png) | [Escuro](capturas-08.3-painel/menu-tablet-escuro.png) |

A [galeria completa](capturas-08.3-painel/) inclui o celular compacto, o tablet na horizontal e o [exemplo de fase sem informação](capturas-08.3-painel/distribuicao-confirmada.png) do teste isolado do caderno.

## Validação local

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:pwa
npm run test:visual
```

Use `VDA_SCREENSHOTS=1` nos dois últimos comandos para gravar a galeria. Os testes requerem Chromium. O executável padrão é `/usr/bin/chromium` e pode ser definido por `CHROMIUM_BIN`.

- A suíte cobre recálculo, arredondamento, edição, valores inválidos, rebanho vazio, restauração e isolamento. A validação visual inclui 320 × 640, 390 × 844, 834 × 1112, 1024 × 768 e 1440 × 980 nos dois temas.
- No teste da PWA, a simulação foi executada offline em outra aba do mesmo perfil, com um cadastro e uma pesagem pendentes no caderno. Após recarregar e reconectar, a API simulada recebeu uma operação de cada tipo. A distribuição do caderno refletiu apenas o animal confirmado, sem exibir controles de simulação.
- Os resultados se referem a um navegador em ambiente controlado. O roteiro não exige uma propriedade real nem acesso ao Supabase de produção.
