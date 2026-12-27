# Rebanho, lotes e movimentações

**Agropecuária Vale das Araras · Etapa 09.1**

Diagnóstico e proposta para aprovação · Base [09d7ae5](https://github.com/ladeirafreitasl-web/Fazenda-sara/commit/09d7ae5a6e61918370f7c6d0a5eafe34332e93be)

## 1. O que já funciona no rebanho

**Recomendação.** Começar pela consulta da composição dos lotes no Caderno de campo. É possível entregar contagens e distribuições com os dados já autorizados, sem mudar o banco. A ampliação das gravações coletivas deve vir depois da conferência de conflitos.

A avaliação considera a área operacional em `/campo`. O painel demonstrativo e o HTML de avaliação ficam separados. Esta entrega contém apenas planejamento. A identidade aprovada e as funcionalidades permanecem intactas.

| Recurso | Disponível no código atual | Lacuna ou decisão |
| --- | --- | --- |
| Cadastro | Individual com brinco opcional. Coletivo com 1 a 100 brincos distintos, dados comuns e permissão de identificação. Cada animal recebe UUID e recibo próprios. | Conferir exceções por animal e possíveis duplicidades físicas. O limite atual é técnico. |
| Identificação | Código permanente independente do brinco. Troca de brinco com vigência e histórico. A busca inclui chips e identificações antigas disponíveis. | O banco conhece chip, mas a ficha e a fila atual não oferecem sua gravação. Falta definir perda, retirada, reutilização e outros tipos. |
| Dados da ficha | Sexo, raça, nascimento opcional, entrada, origem, categoria, fase explícita e situação ativa ou encerrada. Filiação interna já consultável. | Raça, categoria e origem são textos. Falta distinguir data estimada, padronizar valores aprovados e explicitar o motivo de cada mudança. |
| Pesquisa | Combina identificação com sexo, raça, categoria, faixa de idade, lote e situação. Aceita nascimento desconhecido. | Falta filtro por fase e seleção de vários animais. As faixas de consulta existentes não mudam a categoria. |
| Histórico | Há versões de ficha, identificação, pesagens, movimentos e linha do tempo. Eventos e auditoria guardam a autoria no servidor. | A tela resume fatos. Faltam comparação de versões, autor autorizado, instante de confirmação e correção vinculada. |
| Entrada e saída | Cadastro registra entrada. Baixa exige data e motivo, sem vínculo de lote aberto, e encerra identificações vigentes. | Compra, venda e morte ainda não são eventos específicos. Faltam retorno, correção de baixa e transferência formal entre propriedades. |

As abas planejadas da ficha permanecem identificadas como futuras. Reprodução, Sanidade e Financeiro ficam fora desta etapa, inclusive lançamentos monetários de compras e vendas.

## 2. Lotes e movimentações

**Três fatos distintos.** Mover um animal entre lotes altera a composição. Mudar o lote de piquete altera a localização de seus integrantes. Uma transferência entre propriedades altera a custódia. Cada fato precisa preservar o histórico correspondente.

| Frente | Base reutilizável | Trabalho faltante |
| --- | --- | --- |
| Lotes | Criação por código e nome, lista, situação, membros e atalho para a ficha. O código é único na propriedade. | Detalhe, busca, edição e encerramento. O banco guarda versão e datas, mas a cópia local só traz identificador, código, nome e estado ativo. |
| Composição | A última movimentação determina o lote na ficha. O banco conserva os períodos de permanência sem sobreposição. | Total por lote, categorias, fases, cobertura de pesagens, peso médio e consulta histórica por data. |
| Movimentação | A ficha inclui, retira ou transfere um animal com motivo. O banco verifica origem, versão, sequência temporal e destino aberto. | Seleção coletiva, revisão de exceções, resultado por participante e correção histórica. O cadastro coletivo existente não movimenta grupos. |
| Localização | O cadastro da propriedade lista divisões, pastos, piquetes, currais e instalações. | As áreas são itens sem identificador estável na configuração. Faltam vínculo temporal com o lote e consulta da ocupação. O modelo previsto ainda não está implantado. |
| Encerramento | O banco prevê data de encerramento. A tela pode mostrar o estado encerrado. | Faltam comando, permissão e histórico para fechar um lote vazio. Verificar em transação se uma inclusão simultânea ocorreu. |
| Sincronização | Cópia cifrada, fila por operação, recibos, conflitos isolados e dependência anterior do animal. | Falta decidir conflitos na tela. Um movimento pode depender também da criação de um lote pendente. A fila atual registra um único predecessor. |

### Como calcular sem distorcer a leitura

- Contar uma vez cada UUID ativo do lote na data de referência. Exibir animais sem lote separadamente. As somas por categoria e por fase, incluindo **Sem informação**, devem fechar individualmente com a contagem.
- Para aprovação, calcular a média pela soma do último peso válido de cada integrante até a data consultada, dividida pelo número de integrantes com peso válido. Exibir a cobertura em relação ao total. Ausência de peso não vale zero. Sem autorização para pesagens, ocultar média, valores e cobertura.
- Manter os indicadores sobre a última cópia confirmada. Sinalizar alterações locais à parte. Diferenciar **Sem acesso**, **Sem lote** e **Localização desconhecida**.

## 3. Telas e operações de campo

Manter o menu, a navegação do Caderno e os componentes aprovados. Usar os temas claro, escuro e automático, botões com área de toque de pelo menos 44 px e estados com texto legível ao sol. Nenhuma ação deve depender só da cor.

### Rebanho → seleção → movimentação

1. Procurar por identificação ou combinar os filtros, incluindo fase. Marcar animais individualmente ou selecionar explicitamente os resultados filtrados. Mostrar o total, inclusive além dos primeiros 50 itens. Não incluir registros ocultos sem confirmação.
2. Escolher **Incluir**, **Retirar** ou **Transferir**. Separar por lote de origem. Conferir identificadores, destino, instante, motivo, contagens antes e depois e impedimentos por animal.
3. Confirmar a lista fixa de UUIDs e versões. Exibir **Salvo no aparelho** e, após sincronização, o resultado de cada participante. Se a fazenda exigir confirmação integral do grupo, aguardar suporte transacional no servidor antes de oferecer essa modalidade.

### Lotes → detalhe → localização

- Lista com código, nome, situação, cabeças e localização, condicionada ao acesso. No detalhe, alternar entre composição, animais e histórico. Tocar em um animal abre a ficha existente. Voltar mantém seleção, filtros e posição.
- Em **Mudar localização**, conferir a área anterior, escolher a próxima área e registrar o instante e o motivo. Consultar onde o lote estava numa data. Preservar a referência histórica se uma área mudar de nome. A mudança do lote inteiro mantém os vínculos dos animais.
- Em **Encerrar lote**, apresentar pendências e membros ainda vinculados. Bloquear o fechamento enquanto houver integrantes vigentes. O lote encerrado continua consultável, fora da lista de destinos ativos.

### Ficha → identificação, entrada ou saída

- Abrir o histórico por tipo, conferir o identificador vigente e registrar troca, perda ou correção autorizada. Mostrar o código interno antes de confirmar um animal encontrado por brinco antigo.
- Distinguir compra ou outra entrada, morte, venda e saída por transferência. Coletar data, motivo e referências operacionais aprovadas. Verificar pendências, retirada do lote e fatos posteriores. Não gerar pagamentos, recebimentos ou documentos fiscais.
- Entre propriedades, prever solicitação e aceite autorizados, mesma identidade e uma única custódia ativa. A origem mantém seu histórico. A outra fazenda recebe apenas o conteúdo permitido. Um pedido offline aguarda confirmação do servidor.

**No celular**, usar passos curtos com ação principal acessível e resumo antes de gravar. **No tablet**, manter lista e conferência lado a lado quando couberem. O fluxo individual atual continua disponível pela ficha.

## 4. Decisões da proprietária

**Nenhum limite de idade ou peso foi adotado.** O sistema atual registra a fase explicitamente. A confirmação do planejamento não autoriza automatizar mudanças ou preencher informações desconhecidas.

### Antes de apresentar novos indicadores

| Decisão | Pergunta para aprovação |
| --- | --- |
| D1 · Peso médio | A última pesagem válida de cada integrante pode ser anterior à entrada no lote? Existe prazo de validade? Como tratar pesagens simultâneas ou corrigidas? |
| D2 · Classificação | Quais categorias, raças e origens devem compor a lista da fazenda? Quais termos existentes são equivalentes? É permitido manter categoria ou fase desconhecida? |
| D3 · Datas | Qual o fuso da propriedade e como registrar nascimento estimado ou desconhecido? Quem pode corrigir datas passadas? Hoje parte das validações usa UTC. |

### Antes de ampliar cadastros e movimentações

| Decisão | Pergunta para aprovação |
| --- | --- |
| D4 · Ciclo completo | Qual fato marca a passagem entre cria, recria e engorda? Como a fazenda reconhece desmama e mudança de categoria? São decisões manuais ou há critérios de idade, peso ou outro evento? Quem confirma exceções? |
| D5 · Identificação | Quais identificadores são permitidos e obrigatórios em cada entrada? Há padrão ou numeração oficial que nunca pode ser reutilizada? Como registrar perda, substituição e animal ainda sem brinco? |
| D6 · Lotes e grupos | Como os lotes são formados, nomeados e encerrados? Um animal pode ficar sem lote? Em caso de conflito, aceitar os demais integrantes ou exigir confirmação conjunta? |
| D7 · Localização | Um piquete pode receber mais de um lote? Como tratar divisão temporária, áreas interditadas e lotação? Quem autoriza exceções e qual medida deve orientar alertas? |
| D8 · Entradas e baixas | Quais motivos e comprovantes se aplicam a compra, venda, morte, transferência e retorno? Quem solicita, confirma ou corrige uma baixa? Como distinguir destino externo de outra fazenda cadastrada? |
| D9 · Responsáveis | Quem pode movimentar grupos, alterar lotes, consultar pesos, encerrar fichas e resolver conflitos? Quais aparelhos serão usados e qual a duração típica de um turno sem sinal? |

**Aprovação por partes.** É possível começar com contagem e distribuição pelos valores já registrados. Até a decisão sobre pesos, deixar a média de fora. Não fundir categorias, reclassificar fichas nem inferir desmama a partir de uma faixa de busca.

## 5. Integridade, conflitos e piloto

### Controles a preservar

- Manter as consultas e escritas limitadas à propriedade, pessoa, aparelho, ação e revisão de acesso. Exigir leitura e autorização offline por recurso. Revalidar na API e no PostgreSQL com RLS. Criar lote não concede direito de editá-lo ou encerrá-lo.
- Preservar código permanente, histórico, autor, horário do fato, horário da gravação e recibo. Conferir a versão do animal, a origem efetiva e o destino aberto na mesma transação. Os períodos de permanência de um animal não podem se sobrepor.
- Antes de habilitar movimentos coletivos, resolver a dependência simultânea de animal e lote recém-criados. Se um deles não for confirmado, isolar somente os comandos dependentes conforme a política do grupo. Nunca associar automaticamente a outro lote de mesmo nome.
- Corrigir por novo evento vinculado. Para fatos retroativos, reconstruir a sequência e apontar movimentos ou baixas afetados antes de confirmar. Impedir nova custódia simultânea ou retorno após morte sem correção formal.

### Fila → conferir conflito

1. **Sem resposta.** Manter a operação cifrada. Ao reconectar, autenticar de novo quando necessário e reenviar a mesma chave. Conferir recibo e cópia confirmada antes de retirar a pendência.
2. **Divergência.** Exibir, para a pessoa autorizada, a base conhecida, a proposta local e a versão confirmada. Se a base anterior estiver indisponível, sinalizar essa lacuna. Preservar a proposta e as dependências isoladas, sem sobrescrever o servidor.
3. **Decisão assistida.** Manter a versão confirmada, corrigir e reapresentar ou encaminhar à responsável. Registrar quem decidiu, motivo e operação original. Uma alteração aprovada recebe nova chave e versão atual. Conferir os dependentes individualmente. Suspeita de duplicidade física exige revisão humana.
4. **Acesso revogado.** Interromper leitura e envio ao detectar a revogação. Preservar o material cifrado em quarentena. Sem rede, o aparelho só conhece a última autorização válida, limitada atualmente a 24 horas.

### Piloto físico ainda pendente

Usar um celular e um tablet, duas contas com direitos diferentes, base isolada e controle de conferência independente. Preparar as cópias com rede. Em modo avião, cadastrar, editar, pesar e movimentar. Produzir alterações concorrentes no mesmo animal, fechar o aplicativo e reiniciar os aparelhos. Reconectar em ordens alternadas, interromper um envio e revogar um acesso.

**Critério de saída.** Conciliar cada operação com seu recibo ou conflito identificado, os totais por lote e o histórico. Nenhum desaparecimento, duplicação, acesso indevido ou pendência sem explicação. Qualquer divergência suspende a expansão e exige investigação sem limpar o cofre.

## 6. Entregas e critérios de aprovação

A sequência abaixo é uma proposta. Cada entrega requer aprovação de escopo e das decisões que a afetam. Mudanças de estrutura, contratos ou permissões serão apresentadas antes da execução.

| Ordem | Entrega pequena | Evidência para aceitar |
| --- | --- | --- |
| 1 | Consulta de lotes e filtro de fase | Contagem por lote e sem lote fecha com o rebanho ativo. Categoria e fase fecham separadamente. Respeitar restrições de leitura. Média só após D1. |
| 2 | Conferência assistida de conflitos | Perder uma resposta e reenviar sem duplicar. Resolver duas propostas concorrentes com decisão auditada. Preservar dependências e filas antigas. D9. |
| 3 | Identificação e ficha | Conferir chip, brinco anterior, valores desconhecidos, mudanças de fase e autorizações. Trocas mantêm UUID e vigência. D2 a D5. |
| 4 | Edição e encerramento de lotes | Bloquear códigos repetidos na propriedade, edição desatualizada e encerramento com integrante ativo, inclusive durante inclusão concorrente. Preservar o histórico. D6 e D9. |
| 5 | Movimentação coletiva | Testar entrada, retirada e transferência, destino igual ou encerrado, origem divergente e grupo com conflito. Conciliar participantes e recibos sem alterar o total da fazenda. D3, D6 e D9. |
| 6 | Localização por período | Associar áreas estáveis após revisão do cadastro. Reproduzir o piquete antes e depois da troca, mesmo após renomear a área. Bloquear sobreposições incompatíveis. D3 e D7. |
| 7 | Entradas e baixas tipificadas | Distinguir compra, venda e morte. Bloquear baixa repetida, fatos incompatíveis e alterações silenciosas de histórico. Sem efeito financeiro. D3, D8 e D9. |
| 8 | Transferência de custódia, se aplicável | Testar aceite, recusa, perda de rede e reenvio. Um UUID, uma custódia ativa, nenhuma exposição indevida entre propriedades. D8 e D9. |
| 9 | Piloto físico e aceite | Executar o roteiro da seção 5 e reconciliar os dois aparelhos com o banco. Conferir o uso em campo com a equipe antes de liberar dados reais. |

**Exemplo de validação com dados sintéticos.** Duas transferências de A para B, uma aceita e outra em conflito. Se a aprovação for individual, A perde uma cabeça e B recebe uma. Se o grupo for indivisível, ambos os saldos permanecem iguais até a resolução. Em ambos os casos o rebanho total é o mesmo.

**Em cada entrega**, validar isolamento entre propriedades e permissões, tela estreita e tablet nos três temas, uso offline e retomada. Distinguir teste simulado, integração local real e piloto físico. Evitar alterações de esquema quando bastar uma consulta já autorizada.

## 7. Base técnica da avaliação

Foram confrontados o modelo de destino, as nove migrações existentes, os contratos da aplicação e os fluxos reais do Caderno. Uma tabela descrita no dicionário não equivale a funcionalidade entregue. A descrição inicial da fundação antecede a disponibilização de Lotes e Movimentações na Etapa 08.

### Evidências no repositório

- [Arquitetura](arquitetura.md), [dicionário de dados](modelo-de-dados.md) e [diagramas](diagrama.md). As seções 2 e 3 do modelo distinguem identidade, custódia, vínculo com lote e ocupação de piquete. A seção 8 do modelo trata de sincronização e auditoria.
- [Operação de campo](etapa-08.md) e [encerramento 08.5](etapa-08.5-encerramento.md). O ensaio anterior com serviços reais locais preservou sete pendências após reinício do navegador. A revisão atual não repetiu o ensaio de integração nem homologou aparelhos físicos.
- [Lista](../src/features/field/HerdList.tsx), [cadastro](../src/features/field/AnimalForm.tsx), [ficha](../src/features/field/AnimalProfile.tsx), [lotes e fila](../src/features/field/Workspace.tsx) e [indicadores](../src/features/field/herd.ts). A lista reflete a projeção local. Os indicadores usam a cópia confirmada.
- [Contrato de campo](../src/domain/field.ts), [áreas da propriedade](../src/domain/farm.ts), [cofre cifrado](../src/data/local/vault.ts), [fila e sincronização](../src/sync/field.ts) e [servidor](../server/app.ts). A área administrativa com os nomes dos piquetes não deve ser copiada integralmente para os aparelhos.
- [Esquema do rebanho](../supabase/migrations/20261218000200_rebanho.sql), [políticas](../supabase/migrations/20261218000300_politicas.sql), [comandos transacionais](../supabase/migrations/20261218000400_operacoes.sql), [fichas versionadas](../supabase/migrations/20261219000200_fichas.sql) e [cópia autorizada](../supabase/migrations/20261219000300_copia_rebanho.sql). Preservar as restrições de vigência, as chaves compostas e a compatibilidade das filas.

### Limites e verificações da base

A réplica integral admite até 2.000 fichas, 2.000 lotes, 5.000 pesagens e 10.000 itens em cada coleção de versões, identificações e movimentos. Exceder o limite interrompe a cópia. Conferir os volumes antes do piloto e rejeitar resumos incompletos.

Na base de código `09d7ae5`, passaram ESLint, TypeScript, os 39 testes em oito arquivos e o build de produção. Os testes incluem PGlite e IndexedDB simulado. O build gerou a PWA com 22 recursos no pré-cache. Essas verificações cobrem a base existente. Os critérios das entregas propostas ainda precisam ser executados após a implementação.

**Situação da etapa.** Planejamento submetido à aprovação. Nenhuma mudança operacional, visual ou estrutural. Custo adicional de R$ 0,00.

## 8. Planejamento futuro

### Integração de Equipamentos e Automação de Curral

**Módulo proposto, sem data de implementação.** Este registro mantém a sequência de entregas da seção 6. A Etapa 09.1-C aguarda a aprovação da proprietária antes do início da 09.1-D.

O objetivo é automatizar pesagens coletivas no curral, preservando o vínculo de cada peso com a ficha individual do animal no Rebanho.

| Frente | Escopo previsto |
| --- | --- |
| Identificação automática | Integrar bastões leitores de brincos RFID. Associar a leitura ao código permanente do animal pelo identificador vigente na propriedade. Encaminhar leituras desconhecidas ou ambíguas para conferência. |
| Pesagem em sequência | Integrar balanças eletrônicas e capturar o peso estabilizado de cada animal antes de passar ao próximo. Prever conferência quando faltar a identificação ou a confirmação de estabilidade. |
| Origem dos dados | Registrar separadamente a origem manual ou eletrônica da identificação e do peso. Assim, uma pesagem pode combinar um brinco digitado com um peso capturado pela balança. |
| Importação de arquivos | Permitir a importação de identificações e pesagens de arquivos exportados pelos equipamentos. Distinguir os dados importados das leituras diretas e preservar a referência ao arquivo ou equipamento de origem. |
| Prevenção de duplicidades | Reconhecer leituras repetidas, reimportações e reenvios da mesma pesagem. Preservar pesagens distintas do mesmo animal, inclusive quando os pesos coincidirem. |
| Operação offline | Permitir a coleta sem rede, guardar as pendências na fila local e sincronizá-las posteriormente. Conferir recibos e encaminhar conflitos para revisão sem perder as leituras originais. |
| Gerenciamento de equipamentos | Prever cadastro e configuração por propriedade, com fabricante, modelo, tipo de conexão e estado do equipamento. |
| Apartação | Avaliar futuramente a integração com apartadores automáticos e os requisitos de segurança e intervenção manual. |

**Compatibilidade e custo.** Priorizar soluções com custo adicional de **R$ 0,00**. Na avaliação futura, comparar modelos de diferentes fabricantes, protocolos de comunicação, formatos de arquivo e eventuais exigências ou custos de licenciamento. Verificar o suporte a Bluetooth clássico, Bluetooth Low Energy (BLE), USB, porta serial e Wi-Fi. Avaliar também a possibilidade de integração nativa com Android. A escolha de fabricantes, equipamentos e tecnologias fica em aberto.
