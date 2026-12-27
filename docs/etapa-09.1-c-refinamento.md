# Agropecuária Vale das Araras · Refinamento da Etapa 09.1-C

**Entrega para avaliação visual e funcional.** A ficha continua em **Rebanho → Animais**. A versão parte de [f51c668](https://github.com/ladeirafreitasl-web/Fazenda-sara/commit/f51c66825fa8008721105463771cde843c1aaf69) na branch `vale-das-araras/etapa-09.1-c`. A [entrega original](etapa-09.1-c.md) permanece disponível. Custo adicional de R$ 0,00. Nenhuma intervenção em produção.

## Como avaliar no tablet

[Prévia HTML](../galeria/fichas/refinamento/Vale-das-Araras-09.1-C.html) · [ZIP para o tablet](../galeria/fichas/refinamento/Vale-das-Araras-09.1-C.zip) · [Capturas](../galeria/fichas/refinamento/capturas)

Extraia o ZIP e abra o HTML em um navegador que execute JavaScript local. A prévia começa no dashboard. Os seis animais e os quatro conflitos iniciais são exemplos. As alterações de cadastro, identificação e pesagem ficam em memória. As decisões na central são simulações. Recarregue a página ou use **Central de sincronização → Restaurar cenários** para reiniciar a amostra. A preferência de aparência pode persistir no navegador.

| Animal | Conferência sugerida |
| --- | --- |
| D-101 | Confira a data exata. Em **Pesagens**, use as setas para percorrer cinco datas e confira os dois últimos pesos. |
| D-102 | Confira a data antiga com **Precisão não informada**. A edição permite mantê-la ou indicar a precisão com base em nova informação. |
| D-103 | Confira a data estimada e o sinal ≈ na idade. Com uma pesagem, não há GMD nem curva. |
| D-104 | Confira os 14 meses informados na referência e a estimativa de hoje. Em **Editar ficha**, simule 15 meses e confira a mudança em **Histórico**. Uma pesagem simulada aparece pendente e não altera o último peso confirmado. |
| D-105 | Confira o nascimento e a idade desconhecidos, a ausência de pesagens e a fase sem informação. |
| D-106 | Confira a segunda data estimada e a pesquisa por lote. |

Em **Filtros**, combine **Nascimento → Idade aproximada** com **Idade → 13 a 24 meses**. A amostra gera as datas em relação ao dia de abertura. A consulta também funciona em **Lotes → Cedro → Animais**. Em **Novo animal**, alterne entre cadastro individual e coletivo. Compare os temas claro, escuro e automático no menu de aparência.

## Dados, regras e histórico

| Informação disponível | O que fica registrado | Como a ficha apresenta a idade |
| --- | --- | --- |
| Data exata | `born_on` e `exact` | Meses completos desde a data |
| Data estimada | `born_on` e `estimated` | Meses completos com ≈ e a origem estimada |
| Nascimento desconhecido | `unknown`, sem data nem meses | Idade indisponível, fora das faixas numéricas |
| Idade aproximada | `approximate`, meses inteiros e data de referência, sem nascimento calculado | ≈ e meses atuais, acompanhados da informação original |
| Data anterior sem precisão | Data original e precisão nula | Meses completos e indicação de precisão não informada |

O cálculo segue a convenção de data civil UTC do caderno. Subtrai um mês quando o dia atual antecede o dia de origem. Para uma idade informada, soma à quantidade original os meses completos desde a referência. Por exemplo, 12 meses em 15/11/2025 correspondem a aproximadamente 13 meses em 14/01/2026 e 14 meses no dia seguinte. Uma referência no dia 29, 30 ou 31 completa o próximo mês no início do mês seguinte se o dia correspondente faltar. A ficha atualiza as faixas também ao retomar uma aba sem rede. Zero meses é válido. Uma informação ausente nunca vira zero.

A data informada não pode ser posterior à entrada. Uma estimativa em meses requer data de referência até hoje. O limite de representação é o de um inteiro do PostgreSQL. Não foi estabelecida faixa zootécnica. Não há dedução de nascimento a partir da categoria, do peso ou dos meses. Fase e categoria continuam explícitas. A baixa preserva a informação vigente.

### Banco e compatibilidade

A [migração aditiva](../supabase/migrations/20261229000100_precisao_nascimento.sql) foi executada **exclusivamente em bancos locais descartáveis**. Acrescenta `date_precision`, `approx_age_months` e `age_reference_on` à projeção atual e às versões históricas de ficha. As colunas são opcionais para os registros anteriores. Restrições impedem misturar nascimento e idade aproximada, omitir a referência ou fornecer meses negativos.

O comando de ficha continua verificando identidade, dispositivo, propriedade, revisão de acesso, versão, permissões, vínculos e dependências na transação original. As políticas de isolamento permanecem ativas. A operação usa o conteúdo original para conferir o recibo. A ausência dos novos campos em uma edição antiga com nascimento inalterado conserva a precisão vigente. Uma data alterada pelo formato antigo fica sem precisão atribuída.

A nova rota `/api/sync/animals-v2` usa `api.animal_snapshot_with_age`. Ela amplia apenas as linhas autorizadas da cópia anterior. A rota anterior continua disponível. O novo cliente aceita cópias sem os campos adicionais. Antes de retirar um comando novo da fila, confere a precisão, a data e a referência na versão histórica devolvida. Se a confirmação vier incompleta, o lote permanece no cofre para reenvio. O histórico mostra mudanças de informação e a central compara o que cada aparelho propôs com os dados confirmados.

## Pesagens e desempenho

- O último peso da lista, dos lotes e do resumo individual usa a cópia confirmada. A fila e o histórico distinguem as pendências. A aplicação respeita as permissões de leitura e de uso offline.
- O cálculo utiliza gramas inteiras. Considera a última leitura positiva válida de cada data UTC, exclui instantes futuros e descarta a data se houver valores contraditórios no último instante. As horas do histórico seguem o fuso da propriedade, com indicação de UTC se o fuso faltar.
- A variação é o último peso menos o anterior. O ganho médio diário divide a diferença em gramas pelos dias decorridos e por 1.000. Não há arredondamento intermediário. Ganhos negativos e zero são válidos. Sem duas datas não se calcula variação ou GMD.
- A exibição em kg conserva até três casas decimais em português brasileiro. O GMD usa três casas em kg/dia. Para valores não nulos com módulo abaixo de 0,0005 kg/dia, a indicação de limite evita exibir um falso zero. No lote, a média usa apenas os integrantes com leitura válida e o total continua exigindo cobertura completa.
- Na D-101, 487,5 kg menos 477,5 kg resultam em +10 kg em 25 dias, ou **0,400 kg/dia**. O gráfico mantém a distância horizontal proporcional aos dias e permite conferir data e valor com os controles anterior e próximo. Os extremos correspondem às leituras válidas da série.

## Validação e limites


### Testes executados

[Implementação testada no GitHub](https://github.com/ladeirafreitasl-web/Fazenda-sara/commit/6a3f117919322d4fe604922ca02817fe94443020) · [Saída das verificações](etapa-09.1-c-resultados.txt)

| Verificação | Resultado observado |
| --- | --- |
| Qualidade e compilação | ESLint, TypeScript da aplicação e da galeria, build de produção e geração do service worker passaram. Foram incluídos 22 arquivos públicos no pré-cache. |
| Testes automatizados | **73 aprovados em 14 arquivos**. Incluem datas bissextas, virada de mês, zero meses, campos incompatíveis, comandos antigos, permissões, fila, cálculos em gramas, perdas, empates e dias sem leitura válida. |
| PostgreSQL real | Apliquei o histórico até a versão anterior, gravei uma ficha com 29/02/2024 e conferi a data e o recibo após a migração. A precisão permaneceu nula. Duas decisões simultâneas resultaram em uma confirmação e uma recusa por revisão. A disputa pelo mesmo identificador teve um único vencedor. |
| Supabase Auth e PostgREST reais | Cadastro público bloqueado, acesso por senha e TOTP, sessão, rejeição de JWT direto, isolamento entre propriedades, restrições da equipe e saída verificados. Revogar acesso com uma pesagem pendente gerou HTTP 403 e bloqueou o cofre. |
| Dois usuários | Dois contextos independentes do Chromium disputaram pesagem, identificação e cadastro, incluindo idade aproximada e data exata. O banco confirmou uma pesagem, uma substituição, uma edição, três propostas, três decisões de manter o confirmado e três auditorias. As consultas voltaram a concordar. |
| Aplicação offline e sincronização real | Cadastros individual e coletivo, edição, chip, movimentação e pesagem sobreviveram ao fechamento e à reabertura sem rede. Oito pendências mantidas. Após perda proposital da resposta de gravação, o reenvio devolveu o mesmo recibo. A consulta final ao PostgreSQL confirmou quatro animais, um encerramento, seis versões de ficha, uma movimentação e uma pesagem, sem duplicação. |
| Atualização da PWA | Versão compilada de `f51c668` com oito operações pendentes, seguida da atualização no mesmo perfil do Chromium. As oito continuaram disponíveis offline. A data antiga ficou sem precisão e a fila convergiu após reconexão com os serviços reais. |
| PWA com API simulada | Verificação adicional de login, recarga sem rede, animal, pesagem e envio. Nenhuma resposta da API no cache. A bateria visual confirmou instalação, reabertura, tema automático e persistência do tema escuro entre abas e reinicializações. |
| HTML de avaliação | Chromium offline com eventos de toque. Dashboard, formulários, busca, filtros, histórico, gráfico, conflitos, retorno ao lote e restauração da amostra. Dez larguras entre 320 e 1.440 px. Contraste mínimo medido em texto sobre fundos sólidos de 5,59∶1 no claro e 6,72∶1 no escuro. Sem requisições externas ou criação de banco IndexedDB. |

O teste de navegação da galeria de lotes revelou um índice de aba obsoleto na lista de movimentações. O atalho usa agora a aba **Movimentações** da ficha. Há verificações para o acesso pela lista geral e pelo lote, inclusive a volta com o filtro preservado. O teste do caderno segue o atalho **Consultar animais** do menu aprovado.

### Como reproduzir

Ambiente testado em Linux Debian 13 x86-64, usuário comum, Node.js 24, npm 11 e Chromium. Para preparar os serviços, use `curl`, `dpkg-deb`, `tar`, `xz` e `sha256sum`. O [script local](../scripts/testes-locais.sh) obtém PostgreSQL 17.12, Supabase Auth 2.199.0 e PostgREST 16.8, confere os hashes e extrai os executáveis em `.npm-cache/local`. Não instala serviços no sistema. A primeira preparação depende da disponibilidade dos pacotes nas fontes públicas. As rotinas criam clusters temporários e comunicam-se pelo endereço local da máquina. A atualização requer o objeto Git `f51c668` disponível.

```bash
npm ci
npm run lint
npm run typecheck
node_modules/.bin/tsc -p galeria
npm test -- --maxWorkers=2
npm run build
VDA_SCREENSHOTS=0 npm run test:pwa
VDA_SCREENSHOTS=0 npm run test:visual
bash scripts/testes-locais.sh todos
node galeria/gerar.mjs --lotes
node_modules/.bin/tsx tests/lots-preview.ts
node galeria/gerar.mjs --integrada
node_modules/.bin/tsx tests/integrated-preview.ts
```

O script também aceita `preparar`, `postgres`, `dupla`, `campo` e `atualizar` para executar partes da validação. As integrações usam usuários e propriedades de teste. O script encerra os serviços ao final de cada bateria. O HTML gerado fica em `.npm-cache/c091/previa/index.html` e as capturas em `.npm-cache/c091/shots`.

### Limites da entrega

- O Chromium gerenciado deste ambiente bloqueou a abertura direta por `file://` com `ERR_BLOCKED_BY_ADMINISTRATOR`. A validação carregou o próprio HTML em memória e por uma resposta interceptada no navegador offline. O ZIP foi descompactado e seu único HTML foi comparado byte a byte com o arquivo testado. Servi o conteúdo extraído via HTTP local temporário em 820 × 1.180 px. Após o retorno 200, desconectei a rede e abri a edição da D-104 por toque, sem novas requisições. A abertura no tablet físico ainda precisa de avaliação. O navegador do aparelho deve permitir JavaScript local. Visualizadores de anexos podem exibir uma tela vazia.
- A prévia é uma demonstração em memória. O salvamento de baixas e movimentações permanece desativado nela. Cadastro, alterações de identificação, edição da ficha, pesagens e decisões podem ser simulados. A aplicação com cofre e fila foi verificada separadamente contra serviços locais reais.
- A concorrência foi exercitada com duas sessões de navegador na mesma máquina. Permanecem a validação em aparelhos físicos, o teste de conectividade em campo e as condições de armazenamento, expiração e revogação do cofre. Limpar os dados do navegador pode remover operações ainda locais.
- O build emitiu dois avisos do Rollup sobre a posição de comentários de otimização na dependência Zod. A compilação e a geração da PWA foram concluídas.
- O cliente antigo não apresenta os campos da nova versão. O teste de atualização cobre a passagem da fila anterior para o novo cliente. Não houve implantação nem teste em produção. Nenhuma fase ou categoria foi automatizada. A Etapa 09.1-D não foi iniciada.

### Integridade dos arquivos

| Arquivo | Bytes | SHA-256 |
| --- | ---: | --- |
| HTML | 1.859.857 | `bed8875846fe2950ee3427f70ea0e36b15ba2fb6984987765bebb9113c6982d5` |
| ZIP para tablet | 904.733 | `2275e3b361ae5b9c762142cf5595a10415cf8bc2e164bb54a7d4f1b24d65a59b` |

## Capturas da prévia

| Tela | Tema claro | Tema escuro |
| --- | --- | --- |
| Dashboard | [Abrir](../galeria/fichas/refinamento/capturas/painel-claro.png) | [Abrir](../galeria/fichas/refinamento/capturas/painel-escuro.png) |
| Animais | [Abrir](../galeria/fichas/refinamento/capturas/animais-claro.png) | [Abrir](../galeria/fichas/refinamento/capturas/animais-escuro.png) |
| Animais no celular | [Abrir](../galeria/fichas/refinamento/capturas/animais-celular-claro.png) | [Abrir](../galeria/fichas/refinamento/capturas/animais-celular-escuro.png) |
| Filtros combinados | [Abrir](../galeria/fichas/refinamento/capturas/filtros-claro.png) | [Abrir](../galeria/fichas/refinamento/capturas/filtros-escuro.png) |
| Ficha e data exata | [Abrir](../galeria/fichas/refinamento/capturas/ficha-claro.png) | [Abrir](../galeria/fichas/refinamento/capturas/ficha-escuro.png) |
| Ficha no celular | [Abrir](../galeria/fichas/refinamento/capturas/ficha-celular-claro.png) | [Abrir](../galeria/fichas/refinamento/capturas/ficha-celular-escuro.png) |
| Data antiga | [Abrir](../galeria/fichas/refinamento/capturas/legado-claro.png) | [Abrir](../galeria/fichas/refinamento/capturas/legado-escuro.png) |
| Data estimada | [Abrir](../galeria/fichas/refinamento/capturas/estimada-claro.png) | [Abrir](../galeria/fichas/refinamento/capturas/estimada-escuro.png) |
| Idade aproximada | [Abrir](../galeria/fichas/refinamento/capturas/idade-claro.png) | [Abrir](../galeria/fichas/refinamento/capturas/idade-escuro.png) |
| Idade aproximada no celular | [Abrir](../galeria/fichas/refinamento/capturas/idade-celular-claro.png) | [Abrir](../galeria/fichas/refinamento/capturas/idade-celular-escuro.png) |
| Edição com referência | [Abrir](../galeria/fichas/refinamento/capturas/edicao-claro.png) | [Abrir](../galeria/fichas/refinamento/capturas/edicao-escuro.png) |
| Nascimento desconhecido | [Abrir](../galeria/fichas/refinamento/capturas/desconhecido-claro.png) | [Abrir](../galeria/fichas/refinamento/capturas/desconhecido-escuro.png) |
| Pesagens e desempenho | [Abrir](../galeria/fichas/refinamento/capturas/desempenho-claro.png) | [Abrir](../galeria/fichas/refinamento/capturas/desempenho-escuro.png) |
| Desempenho no celular | [Abrir](../galeria/fichas/refinamento/capturas/desempenho-celular-claro.png) | [Abrir](../galeria/fichas/refinamento/capturas/desempenho-celular-escuro.png) |
