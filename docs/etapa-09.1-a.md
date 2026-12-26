# Agropecuária Vale das Araras · Etapa 09.1-A

**Consulta detalhada de lotes, composição e filtros.** A entrega parte da aplicação [09d7ae5](https://github.com/ladeirafreitasl-web/Fazenda-sara/commit/09d7ae5a6e61918370f7c6d0a5eafe34332e93be) e mantém o [planejamento aprovado](etapa-09.1-planejamento.md) de `d36c241`. A versão anterior continua em [5617c04](https://github.com/ladeirafreitasl-web/Fazenda-sara/commit/5617c04ab37fc07cdaf31ab4419ddcfa08a393e8) na branch `vale-das-araras/etapa-09.1-a-lotes`. Os refinamentos estão em `vale-das-araras/etapa-09.1-a-refinamentos` para avaliação visual e funcional.

## Roteiro de avaliação

[Baixar HTML em ZIP para o tablet](../galeria/lotes/Vale-das-Araras-09.1-A.zip). Extraia o arquivo e abra o HTML no navegador. O arquivo já contém os recursos e inicia na lista de lotes. A faixa superior leva ao painel. Pelo menu do painel, entre em **Caderno de campo → Lotes** para retornar. O botão de aparência alterna entre claro, escuro e automático.

A prévia usa a interface operacional com dados sintéticos isolados, sem API, credenciais, gravação de comandos ou acesso ao cofre. A preferência visual pode ser salva pelo navegador. Os formulários operacionais permanecem em modo de avaliação. O painel continua com sua própria demonstração.

| Lote de demonstração | O que conferir |
| --- | --- |
| D01 · Cedro | Composição mista, quatro animais com peso, três com GMD. Em **Animais**, combinar Cria e Fêmea, abrir a ficha D-101 e voltar sem perder os filtros. |
| D02 · Ipê | Duas cabeças e uma pesagem válida. A média de 156 kg usa um único animal. O peso total e o GMD ficam indisponíveis. Uma das fases está sem informação. |
| D03 · Porteira | Lote atualmente vazio. A aba **Movimentações** conserva a saída para D01 e permite abrir a ficha correspondente. |
| D04 · Baixada | Lote encerrado e sem movimentações na amostra. Pode ser consultado pelo filtro de situação. |

| Capturas no Chromium | Claro | Escuro |
| --- | --- | --- |
| Lista no tablet | [Abrir](../galeria/lotes/lotes-tablet-claro.png) | [Abrir](../galeria/lotes/lotes-tablet-escuro.png) |
| Visão geral no tablet | [Abrir](../galeria/lotes/resumo-tablet-claro.png) | [Abrir](../galeria/lotes/resumo-tablet-escuro.png) |
| Visão geral no celular sem rede | [Abrir](../galeria/lotes/resumo-celular-claro.png) | [Abrir](../galeria/lotes/resumo-celular-escuro.png) |
| Animais no celular | [Abrir](../galeria/lotes/animais-celular-claro.png) | [Abrir](../galeria/lotes/animais-celular-escuro.png) |
| Animais no tablet | [Abrir](../galeria/lotes/animais-tablet-claro.png) | [Abrir](../galeria/lotes/animais-tablet-escuro.png) |
| Movimentações no tablet com filtros | [Abrir](../galeria/lotes/movimentos-tablet-claro.png) | [Abrir](../galeria/lotes/movimentos-tablet-escuro.png) |
| Movimentações no celular | [Abrir](../galeria/lotes/movimentos-celular-claro.png) | [Abrir](../galeria/lotes/movimentos-celular-escuro.png) |

## Consulta em campo

- **Lotes** reúne busca por nome ou código e filtros recolhíveis por situação e fase. O botão indica quantos filtros continuam aplicados. A quantidade de integrantes aparece em destaque. A revisão da base fica no rodapé e o estado de sincronização continua no cabeçalho.
- **Visão geral** mantém as cores das fases do painel principal e a hachura para a fase desconhecida. O tema escuro usa trilho em carvão e contorno discreto nas barras. Quantidades aparecem em inteiros, pesos em kg com até uma casa, GMD em kg/dia com três casas e percentuais com até uma casa. O formato brasileiro é aplicado apenas na saída.
- **Animais** oferece busca em todos os integrantes, filtros combinados e páginas de até 50 linhas. A ordenação numérica por identificação é reutilizada nas buscas. Cada linha abre a ficha e mostra o último peso válido com a data UTC usada nos cálculos, quando permitido. O retorno da ficha preserva a consulta.
- **Movimentações** agrupa por dia local, da movimentação mais recente para a mais antiga. Entradas e saídas são relativas ao lote aberto. Cada registro mantém o instante original, o identificador, a origem e o destino disponíveis, o motivo e o vínculo à ficha. Os filtros de data incluem os dois extremos e aceitam um limite em aberto. A busca inclui identificações anteriores autorizadas. No lote Cedro, pesquise D-106 para conferir a transferência de D03 para D01. Abra Porteira para ver a mesma transferência como saída.

### Fuso da propriedade e uso offline

A API atual de leitura não inclui `core.properties.timezone`. Sem uma mudança autorizada no banco, o serviço local usa a variável opcional `VDA_PROPERTY_TIMEZONES` em `.env.gateway`. O valor é um objeto JSON com o UUID de cada propriedade como chave e o respectivo fuso IANA como valor. O padrão é `{}`. A configuração deve ser conferida com o cadastro e mantida em conjunto com ele. Não há leitura automática desse campo do PostgreSQL.

Após validar usuário, dispositivo e propriedade, o servidor inclui apenas o fuso daquela propriedade como metadado opcional assinado, fora do escopo de permissões. O campo chega ao aparelho na próxima abertura online com renovação. A cópia protegida permite a mesma leitura sem rede. Cópias antigas, configuração ausente ou fuso não reconhecido pelo navegador exibem UTC com aviso. Os registros e as operações continuam em UTC. O relógio do aparelho não determina os grupos. A demonstração usa `America/Sao_Paulo` exclusivamente em sua amostra. Os campos nativos de data seguem o idioma do dispositivo.

## Dados e metodologia

A [consulta](../src/features/field/Lots.tsx) usa a cópia já autorizada no Caderno de campo. Os [indicadores](../src/features/field/lotIndicators.ts) seguem as convenções abaixo. Não há mudança de classificação zootécnica, validade automática ou lançamento por parte da consulta.

| Informação | Método e tratamento de lacunas |
| --- | --- |
| Composição | Considerar uma vez cada integrante ativo, pelo código permanente e último movimento na revisão confirmada. A retirada deixa o animal sem lote. Fichas encerradas não compõem o saldo atual. A lista informa separadamente os ativos sem lote na propriedade. |
| Sexo, categoria e fase | Distribuição por contagem e percentual sobre o total de integrantes. Cada dimensão inclui seus dados ausentes, sem inferir fase pela idade, pela categoria ou pelo nome do lote. Porcentagens são arredondadas individualmente a uma casa. |
| Fase do lote | Exibir a fase quando única, **Misto** quando há mais de uma fase conhecida, **parcial** quando falta a classificação de parte dos animais e **Sem informação** quando nenhuma fase é conhecida. Filtrar por fase inclui lotes mistos com ao menos um integrante nessa fase. |
| Peso válido | Peso positivo em kg, com instante válido até o momento da consulta. Usar a leitura mais recente de cada dia UTC, sem limite de antiguidade. Leituras iguais no mesmo instante contam uma vez. Se houver valores divergentes no último instante do dia, desconsiderar esse dia. A consulta não altera os registros. |
| Peso médio | Soma do último peso válido de cada integrante dividida pelo número de integrantes com peso. Considerar o histórico disponível do animal, inclusive anterior ao ingresso no lote. Quem não tem peso fica fora da média. |
| Peso vivo total estimado | Somar os últimos pesos individuais somente quando o lote tem integrantes e cobertura de 100%. As datas podem ser diferentes. Não é pesagem simultânea nem extrapolação a partir de amostra parcial. |
| Ganho médio diário (GMD) | Para cada animal com pelo menos duas datas válidas, subtrair o peso da penúltima data do peso da última e dividir pelos dias de calendário UTC decorridos. Calcular a média aritmética dos resultados individuais, com o mesmo peso para cada animal. Manter ganhos negativos e zero. Mostrar kg/dia com três casas. |
| Cobertura e atualização | Exibir os denominadores de peso e GMD, percentual com peso, quantidade sem peso, data mais recente e, quando diferente, a mais antiga entre as últimas leituras. Valores em gramas para a soma, arredondamento só na apresentação. A revisão da cópia identifica a base. A hora do último acesso ao cofre não representa o horário da sincronização. |
| Localização | A cópia dos lotes tem código, nome, identificador e situação. As áreas da propriedade não fornecem vínculo temporal com o lote. Exibir **Localização indisponível**. |

**Conferência da amostra Cedro.** Os pesos 487,5 + 745 + 310,25 + 524 somam 2.066,75 kg, exibidos como 2.066,8 kg estimados. A média exata de 516,6875 kg aparece como 516,7 kg. Três pares espaçados por 25 dias têm variações de 10, 20 e 23 kg. O GMD médio é (0,400 + 0,800 + 0,920) ÷ 3, exibido como 0,707 kg/dia. O quarto animal possui apenas uma pesagem.

## Integridade e limites

- A lista de integrantes e o histórico incluem a projeção das alterações ainda pendentes no aparelho, sinalizadas como tal. A visão geral e os indicadores do diretório usam somente a base confirmada. Um lote recém-criado localmente aguarda confirmação para exibir indicadores.
- O acesso exige as permissões existentes de leitura e uso offline do rebanho e de lotes. Composição e histórico exigem as de movimentações. Pesos e identificações são autorizados separadamente. Negação de acesso não deve produzir totais zerados. A criação de lote continua disponível para perfis autorizados.
- Busca de animais por UUID e identificações vigentes ou passadas disponíveis. Filtros combinam fase, sexo, categoria, idade e raça. As abas de histórico preservam o atalho para movimentações da ficha. A pesquisa de integrantes não altera a base de cálculo.
- Foram preservados o esquema, as migrações, os critérios de autenticação e autorização, as políticas RLS, o formato de armazenamento do cofre, a fila de sincronização e a identidade visual. As convenções de cálculo servem à consulta desta entrega. A resolução assistida de conflitos e as outras entregas permanecem fora do escopo.

## Validações da entrega

| Ensaio | Resultado |
| --- | --- |
| ESLint e TypeScript | Aplicação, testes e arquivos da galeria verificados. |
| `npm test` | 52 testes em 9 arquivos passaram. Os novos casos cobrem inclusive lotes vazios, ausência de peso, perdas, ganho zero, medições no mesmo dia, datas com fuso, movimentação e restrições de acesso. |
| Lote grande | Teste em memória com 2.000 animais. Conferiu o limite de 50 linhas renderizadas, a segunda página, a busca pelo último integrante e a volta à primeira página após limpar. O ensaio verifica o comportamento da lista e não mede latência em aparelho físico. |
| Horários e permissões | Conferidas a virada de dia às 03h UTC na amostra, a busca de ex-integrante, o período inclusivo, o intervalo inválido, o aviso em UTC e a negação de acesso a outra propriedade. |
| `npm run build` | Build concluído com service worker e 22 recursos no pré-cache. O Rollup removeu comentários de otimização do Zod com aviso não impeditivo. |
| `npm run test:pwa` | API simulada e Chromium com service worker. Perfil sem acesso a lotes, recarga offline, fila preservada, envio na reconexão e ausência de respostas de API no cache. |
| `VDA_BROWSER=1 npm run test:live` | Backend, Supabase Auth, PostgREST e PostgreSQL locais em ambiente descartável. Conferidas a reabertura offline com sete pendências, a movimentação local, a reconexão e a perda induzida de uma resposta após gravação. Confirmado o reenvio sem duplicação. Nova abertura sem rede conferiu o lote sincronizado, cobertura, peso, fuso da propriedade, movimentação e busca pelo brinco anterior, com retorno à lista filtrada. |
| HTML autocontido | Testado em Chromium em dez larguras de 320 a 1.440 px. Foram verificadas a largura da página e as dimensões internas da lista e das três abas com filtros. Temas claro e escuro, automático reagindo à preferência de sistema, navegação, campos de pesquisa, filtros combinados, fichas e histórico. Examinados os estados de lote misto, parcial, vazio e encerrado. Sem chamadas externas nem abertura de banco local. |

Para reproduzir a prévia após o build, executar `node galeria/gerar.mjs --lotes` e `node_modules/.bin/tsx tests/lots-preview.ts`. A variável opcional `VDA_LOT_SHOTS=1` gera as capturas em `.npm-cache/lotes091/capturas`. Os requisitos do teste integrado estão no [guia de campo](etapa-08.md).

**Limitação de acesso.** A porta 5173 respondeu com HTTP 200 dentro do Cloud. A entrega para tablet é o arquivo HTML autocontido, também dentro do ZIP, independente do portal privado que retornou 403 anteriormente. Não houve publicação pública. A validação em Chromium com dimensões de tablet não substitui a avaliação no aparelho físico.

## Registro para Desempenho e Manejo

Itens futuros, sem implementação nesta entrega e sem novas regras zootécnicas.

- GMD por período selecionável.
- Ganho de peso acumulado.
- Uniformidade dos lotes.
- Peso mínimo e máximo.
- Desvio-padrão e coeficiente de variação.
- Evolução histórica do desempenho.

A Etapa 09.1-B aguarda autorização.
