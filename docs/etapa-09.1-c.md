# Agropecuária Vale das Araras · Etapa 09.1-C

> Esta é a entrega original da 09.1-C. Consulte o [refinamento da ficha, prévia atual e resultados dos testes](etapa-09.1-c-refinamento.md) para a avaliação atual.

Base `32a6588`. A etapa B está encerrada tecnicamente. Permanecem as limitações do piloto em campo e a necessidade de autorização separada para qualquer implantação.

## Roteiro de avaliação no tablet

[Baixar o HTML em ZIP](../galeria/fichas/Vale-das-Araras-09.1-C.zip). Extraia o arquivo e abra o HTML em navegador com JavaScript habilitado. A experiência começa no dashboard. Os cenários de identificação e a central da demonstração rodam em memória. Não precisam de credenciais, de rede ou de acesso ao cofre. Nenhum formulário grava em uma propriedade. As demais operações podem ser consultadas, mas a gravação é bloqueada na prévia.

1. Entre em **Rebanho → Animais**. Pesquise `ANT-101` ou `000101` para chegar à matriz D-101 por uma identificação antiga ou pelo chip. Confira o código permanente.
2. Em **Identificações**, toque em **Alterar** no brinco. Experimente o código antigo. A reutilização deve ser recusada. Use um novo valor, por exemplo `CAMPO-88`, e escolha **Simular substituição**. A ficha mantém o UUID, mostra a nova identificação e conserva as anteriores.
3. Altere o chip para torná-lo principal. Registre perda ou dano e confira **Histórico**. A pesquisa pelos valores anteriores ainda encontra a matriz. As pendências simuladas não são homologação da sincronização. Recarregue o HTML para restaurar os exemplos.
4. Em **Pesagens** confira a matriz. O último par de datas tem 487,5 e 477,5 kg, separados por 25 dias. A variação é de 10 kg e o GMD é 0,400 kg/dia. A bezerra D-103 tem uma leitura. O garrote D-105 não tem pesagem nem fase informada. Para consultar um animal sem brinco, simule a perda em D-105 e pesquise o valor anterior.
5. Use a seta de retorno para conferir filtros e paginação. Abra o menu de aparência para comparar os temas. A central no cabeçalho mantém as simulações de conflitos da etapa B.

| Ficha | Tema claro | Tema escuro |
| --- | --- | --- |
| Visão geral no tablet | [Abrir](../galeria/fichas/ficha-claro.png) | [Abrir](../galeria/fichas/ficha-escuro.png) |
| Visão geral no celular | [Abrir](../galeria/fichas/ficha-celular-claro.png) | [Abrir](../galeria/fichas/ficha-celular-escuro.png) |
| Substituição | [Abrir](../galeria/fichas/identificacoes-claro.png) | [Abrir](../galeria/fichas/identificacoes-escuro.png) |
| Desempenho | [Abrir](../galeria/fichas/desempenho-claro.png) | [Abrir](../galeria/fichas/desempenho-escuro.png) |
| Histórico | [Abrir](../galeria/fichas/historico-claro.png) | [Abrir](../galeria/fichas/historico-escuro.png) |

## Diagnóstico e contrato

O [dicionário](modelo-de-dados.md), a [arquitetura](arquitetura.md), o [planejamento](etapa-09.1-planejamento.md) e as migrações já previam o UUID permanente, identificações com vigências, versões de ficha, eventos, permissões e recibos. O cadastro individual e coletivo, consulta por códigos antigos, cálculo de pesos dos lotes, cofre e resolução pela titular foram reaproveitados. O contrato anterior permitia a reutilização após o fim da vigência. Não distinguia perda, dano, marca principal e brinco eletrônico.

A [migração autorizada](../supabase/migrations/20261228000100_identificacoes.sql) é para testes em bancos locais descartáveis. Não houve alteração de produção. Preserva dados e amplia os tipos admitidos. A tabela `core.identification_changes` guarda uma linha por evento de identificação com chave composta por propriedade e evento, versão única por animal e vínculo obrigatório com o evento daquele animal. RLS forçada, sem escrita direta pelo cliente. O comando estendido verifica sessão, dispositivo, propriedade, revisão, permissões, versão e valor vigente. Na mesma transação fecha ou inicia a vigência aplicável, registra o evento, a revisão, a autoria e o recibo. A decisão de conflito permanece na central da etapa B.

O bloqueio por propriedade serializa as escritas. A verificação antes da inserção reserva o valor na propriedade em todos os tipos, inclusive em cadastros antigos e encerrados. Duplicações históricas preexistentes não são apagadas. Vigora uma identificação por tipo por vez. Mantém-se o limite técnico preexistente de 48 caracteres de A a Z, dígitos, hífen ou sublinhado. Não há máscara numérica nova. O adaptador de entrada conserva zeros e normaliza letras. Não há conexão com leitores RFID.

A marca principal é a última seleção explícita de tipo ainda vigente. Uma substituição conserva a preferência. Perda ou dano encerram a marca. Na ausência de preferência, exibe-se primeiro o brinco visual ou a primeira identificação vigente. Sem identificação, a ficha continua disponível por UUID. O código abreviado é apenas uma pista visual.

O endpoint `/api/sync/animals` usa a nova cópia `api.animal_snapshot`. A titular pode conferir o identificador do responsável, os funcionários veem o próprio e os demais ficam ocultos. Dados adicionais são opcionais em cópias anteriores. Atualizar banco, API e PWA em conjunto antes de habilitar os novos tipos em ambiente operacional. Clientes antigos podem recusar os novos tipos. Nunca limpar filas para atualizar. O limite adicional é de 10.000 eventos de identificação por cópia, com recusa de cópia parcial.

## Metodologia e limites de interpretação

- A ficha consulta o mesmo animal do Rebanho. A navegação mantém a listagem e o lote de origem montados, com filtros, página e posição de retorno. Não há exclusão definitiva. O cadastro coletivo conserva de 1 a 100 brincos distintos por entrada, com uma operação por animal. O individual permite animal sem brinco. A identificação visual pode ser incluída no cadastro. Os demais identificadores são lançados na ficha.
- A idade usa meses completos desde o nascimento registrado, sem inferir a idade pela categoria. O modelo de origem não distingue nascimento exato de estimado. Não é atribuído um grau de precisão sem evidência. Entrada e registro são mostrados com as respectivas datas do histórico disponível.
- Peso e desempenho usam a última cópia confirmada. O histórico mostra também registros pendentes, sem incluí-los no gráfico ou na média. O cálculo reutiliza o índice de pesos dos lotes. Lê valores positivos em gramas, exclui instantes inválidos ou futuros e usa a última leitura por data UTC. Leituras contraditórias no mesmo último instante excluem aquela data. Não se aplica prazo de validade.
- Último peso e anterior usam as duas últimas datas válidas distintas. A diferença em kg é a subtração em gramas dividida por mil. O GMD divide a diferença pelo número de dias UTC entre as datas. Não arredondar antes da apresentação. Exibição em português brasileiro com até uma casa para os indicadores de peso e três para o GMD. O histórico conserva a leitura com até três casas. Os horários dos eventos usam o fuso da propriedade, com UTC na ausência dele.
- O gráfico percorre as datas válidas em ordem crescente, com distância horizontal proporcional ao tempo. Sem duas datas não há curva, variação ou GMD. Não há metas ou mudanças automáticas de categoria.
- A linha do tempo usa apenas versões, vigências, operações e eventos efetivamente disponíveis, em ordem do mais recente para o mais antigo. Não inventa entrada para fichas antigas sem registro. Propostas conflitantes ficam discriminadas e não alteram o histórico confirmado. Decisões permanecem na central. O histórico mostra 40 eventos por vez. A filiação existente foi preservada. Os módulos futuros são apenas identificados como previstos.

## Validação da entrega

| Ambiente | Resultado |
| --- | --- |
| Verificações estáticas e produção | ESLint e TypeScript da aplicação e da galeria passaram. Build de produção e PWA com 22 recursos no pré-cache. O Vite descartou comentários de otimização do Zod, sem erro de build. |
| Vitest | 65 testes em 13 arquivos. Incluem histórico com 5.000 pesagens, dados ausentes, conflitos na mesma data, GMD negativo, cadastro coletivo, privacidade e paginação. |
| PGlite e cofre de teste | Nove operações encadeadas incluindo cadastro sem brinco, quatro tipos, seleção da principal, troca, perda e dano. O cofre reabriu, o recibo repetido permaneceu idêntico e a tentativa de reutilizar o chip encerrado no cadastro foi recusada. Leitor sem acesso não recebeu as identificações nem a autoria de terceiros. |
| Chromium com API simulada | Recarga offline, animal e peso pendentes, retorno da conexão, troca de tema e envio. Nenhuma resposta de API no cache. |
| PostgreSQL nativo com identidade de teste | Atribuições concorrentes do mesmo valor a dois animais em tipos diferentes resultaram em uma confirmação e um conflito. Uma única mudança de versão, linha de histórico e auditoria. |
| PostgreSQL, Supabase Auth, PostgREST e aplicação locais | Após o login com segundo fator, a PWA preservou oito operações ao fechar e reabrir sem rede, inclusive o chip. Pesquisa pelo chip e pelo brinco anterior, retorno ao lote, reenvio após perda de resposta e baixa passaram. As contagens finais foram conferidas no banco. |
| Dois contextos Chromium e dois usuários com backend local | Três disputas, de pesagem, troca de brinco e edição da raça. Cada disputa confirmou uma gravação, preservou uma proposta e recebeu uma decisão da titular e um registro de auditoria. Ambos os aparelhos convergiram. A revogação com pendência retornou HTTP 403 e bloqueou o cofre. |
| Prévia autocontida | Navegação com toque em dez larguras de 320 a 1.440 px. Temas claro, escuro e automático. Nenhum estouro horizontal detectado. O gráfico foi conferido em tamanho real. Validação de troca, bloqueio de reutilização, escolha de chip principal, perda, dano e restauração. ZIP conferido byte a byte. |

O navegador gerenciado do Cloud recusou a abertura direta por `file://` com `ERR_BLOCKED_BY_ADMINISTRATOR`. O mesmo arquivo foi testado em memória, por resposta interceptada sem rede e por HTTP temporário local em 820 × 1.180 px, com retorno 200 e navegação após desligar a rede. Esses testes não certificam a abertura do arquivo no Chrome de um tablet físico. O piloto em campo e a leitura por equipamento RFID seguem pendentes. Nenhuma migração em produção, publicação externa ou contratação.

## Reprodução

Usar os binários locais de PostgreSQL 17, Auth e PostgREST nas variáveis `VDA_PG_BIN`, `VDA_AUTH_BIN` e `VDA_REST_BIN`. Executar os dois ensaios de backend em sequência para não disputar portas.

```sh
npm run lint
npm run typecheck
node_modules/.bin/tsc -p galeria
npm test
npm run test:postgres
VDA_PAIR=1 npm run test:live
VDA_BROWSER=1 npm run test:live
npm run test:pwa
npm run build
node galeria/gerar.mjs --integrada
node_modules/.bin/tsx tests/integrated-preview.ts
```

O HTML é gerado em `.npm-cache/c091/previa/index.html`. A branch `vale-das-araras/etapa-09.1-c` preserva os checkpoints `2863847` (identificações, cofre e banco), `71e5930` (ficha, desempenho e testes) e o commit de entrega com a prévia e as capturas. A Etapa 09.1-D depende de nova autorização.
