# Modelo relacional • VALE DAS ARARAS

[Arquitetura e decisões](arquitetura.md) · [Diagrama por domínio](diagrama.md)

**Especificação lógica para PostgreSQL.** Este catálogo descreve o modelo de destino, sem DDL executável, carga inicial ou vínculo com um projeto Supabase. As tabelas de negócio pertencem a `core`. Infraestrutura sensível fica em `private`. Tabelas gerenciadas por Auth e Storage são externas ao domínio.

## Convenções obrigatórias

- **P** representa `property_id uuid NOT NULL REFERENCES properties(id)`. Toda tabela é de propriedade e inclui P, salvo as marcadas **G** (global) ou com escopo especial explícito. Global significa identidade ou infraestrutura compartilhada, nunca leitura pública.
- **PK** é `id uuid` por padrão, com UUIDv4 gerado no aparelho para entidades criáveis offline. Linhas de P também têm `UNIQUE (property_id,id)` para servir de alvo das FKs locais. As exceções de PK são indicadas na coluna de regras. Não acrescentar `id` artificial às exceções. UUIDs, propriedades e chaves naturais históricas não mudam.
- A notação `animal→animals` significa coluna `animal_id` e FK para o destino. Uma referência iniciada por `id→` usa a própria coluna `id`. Colunas de FK são UUIDs, exceto quando o conjunto de colunas for descrito separadamente. Para duas tabelas de propriedade, incluir **P nos dois lados** da FK. Para alvos globais, referenciar a PK global. `?` após o destino ou campo indica nulo permitido. `U` indica unicidade, `I` índice B-tree adicional, `X` exclusão de intervalos sobrepostos. As listas `U`, `I` e `X` de tabelas de propriedade começam implicitamente por P. FK composta especial, PK diferente ou índice global são declarados explicitamente.
- Textos em `text` com tamanho máximo por campo, normalização e rejeição de vazio. Estados e tipos em catálogo fechado por `CHECK` ou FK. Instantes em `timestamptz`, dias em `date`, períodos em `tstzrange [início,fim)` com início obrigatório, sem intervalo vazio e fim aberto permitido. Casas decimais em `numeric`, valores monetários BRL em `numeric(18,2)` e quantidades em `numeric(18,6)`. Proibir NaN e infinitos, arredondar uma vez conforme a unidade e nunca usar ponto flutuante para dinheiro. Contadores e versões em `bigint`.
- **Mutáveis** recebem `version` positiva, `created_at`, `updated_at` de servidor, autor e último editor com FK para `profiles`, `archived_at` opcional onde houver arquivamento. Incrementar versão a cada comando com comparação da base. **Fatos** recebem `recorded_at`, origem, ator e operação pelo evento ou cabeçalho. Correções não substituem originais. Contas técnicas e bootstrap usam ator de sistema explicitamente tipado.
- Ação referencial padrão `ON DELETE RESTRICT`. Desativar perfis, suspender vínculos, encerrar períodos e estornar lançamentos. Sem cascata sobre histórico. Adicionar índice para cada FK de consulta ou restrição sem prefixo já coberto, inclusive índices inversos nos relacionamentos N:N. Não repetir índices de PK e U. Usar índices parciais para pendências e linhas vigentes. Validar custo com `EXPLAIN (ANALYZE, BUFFERS)` em dados isolados.
- Implementar X com GiST, igualdade nas chaves e operador de sobreposição no período, verificando disponibilidade de `btree_gist`. Se indisponível, bloquear a chave no banco e validar intervalos na mesma transação serializada, com teste concorrente. Não usar `CHECK` para consultar outras linhas. Regras entre tabelas exigem FK, gatilho de restrição diferível ou comando serializado sem escrita paralela por fora.
- O banco guarda o instante do fato e o instante da confirmação. Fechamentos de intervalos são projeções versionadas derivadas dos eventos. Para relatórios históricos distinguir “o que ocorreu até a data” de “o que era conhecido naquela data”. Índices temporais devem atender aos dois casos.

## 1. Propriedades, identidade e permissões

| Tabela | Campos e relações | Regras | Índices adicionais |
| --- | --- | --- | --- |
| `auth_users` | G · nome do diagrama para `auth.users` | PK id do Supabase. Sem tabela duplicada de senhas ou alteração de estrutura gerenciada | Do provedor |
| `profiles` | G · id→auth_users, display_name, status | PK id é também FK 1:1. Suspensão global exige invalidar sessões | I(status) para administração |
| `properties` | G · name, timezone, owner→profiles, status | PK id define P. FK diferível (id,owner) para memberships(P,user). Vínculo titular ativo no commit, inclusive bootstrap | I(owner,status) |
| `memberships` | user→profiles, status, joined_at, ended_at?, access_revision | U(user). Revisão crescente. Reativar a mesma relação com histórico. Fim posterior à entrada | I global(user,status,P) |
| `permissions` | G · resource, action, enabled | U(resource,action). Catálogo fechado. Excluir poderes não delegáveis | U é suficiente |
| `member_grants` | member→memberships, permission→permissions, granted_by→profiles, granted_at, revoked_at? | U(member,permission) quando vigente. Somente titular concede e revoga. Incrementar revisão do vínculo | I(permission,member) vigente |
| `login_directory` | G · private · user→profiles, code_digest, key_version, alias, status | U(code_digest,key_version), U(alias), U(user) para ativo. Bloquear colisão entre chaves na rotação por consulta de todas as versões aceitas. Manter códigos desativados reservados | I(user,status) |
| `invitations` | private · issuer→profiles, invitee→profiles?, code_digest, key_version, token_digest, purpose, expires_at, consumed_at?, status | U global(token_digest). Reservar código sob bloqueio global na criação de nova identidade. Vínculo existente exige aceite da conta correta | I(status,expires_at), U global parcial(code_digest) para nova conta pendente |
| `devices` | G · private · user→profiles, registered_at, label, revoked_at?, last_seen_at? | U(id,user). Identificador de instalação não prova identidade. Revogação irreversível para aquele registro | I(user,revoked_at) |
| `device_access` | device→devices, member→memberships, scope_revision, valid_until, revoked_at? | U(device,member). Mesmo usuário do vínculo e do aparelho por FK composta ou validação transacional. Prazo local nunca autoriza a API | I(member,revoked_at) |
| `app_sessions` | G · private · user→profiles, device→devices, issued_at, expires_at, revoked_at?, assurance, handle_digest, encrypted_tokens?, key_version | PK id é o session_id de Auth. U(handle_digest). Limpar tokens no encerramento. FK (device,user) para devices(id,user). Abertura exclusiva após autenticação válida | I(user,revoked_at), I(device,expires_at) |
| `rate_windows` | G · private · dimension, subject_digest, bucket_start, hits, blocked_until? | PK(dimension,subject_digest,bucket_start). Contagem atômica, retenção curta, sem IP bruto ou senha | I(bucket_start) |

**Acesso.** Seguir a matriz da arquitetura. Para evitar referências circulares no cadastro inicial, inserir a propriedade e seu vínculo de titular numa transação com FK de titular diferida. Verificar também alterações em perfil e vínculo que possam deixar uma propriedade ativa sem titular. Catálogos globais exigem RPC restrita. O operador técnico de provisionamento não recebe poderes de negócio por padrão.

## 2. Identidade animal, genealogia e ciclo

| Tabela | Campos e relações | Regras | Índices adicionais |
| --- | --- | --- | --- |
| `animal_registry` | G · private · permanent_code, registered_at | U(permanent_code). Código imutável e nunca reutilizado. Identidade canônica entre propriedades sem conceder acesso ao histórico de terceiros | U é suficiente |
| `breeds` | name, normalized_name, status | U(normalized_name). Não exigir raça conhecida para cadastrar | I(status) |
| `animals` | id→animal_registry, sex, born_on?, date_precision, breed→breeds?, current_status | PK(P,id), sem segunda PK. Uma ficha por propriedade para a mesma identidade. Situação projetada dos fatos. Impedir uso de animal encerrado fora do período válido | I(current_status,sex), I(born_on), I global(id,P) |
| `animal_ids` | animal→animals, kind, value_normalized, valid_period, event→events | X(kind,value_normalized,valid_period). X(animal,kind,valid_period) para tipos exclusivos. Troca fecha o período anterior. Um identificador oficial não reutilizável exige U no seu espaço regulatório | I(animal,kind) vigente, I(kind,value_normalized) |
| `genetic_sources` | animal→animals?, external_registry?, label, sex?, kind | Uma origem local ou um registro externo qualificado, nunca ambos. U(animal) e U(external_registry) quando preenchidos. Origem desconhecida fica ausente | I(kind,label) |
| `pedigree` | child→animals, source→genetic_sources, parent_role, evidence, event→events, valid_period | X(child,parent_role,valid_period). Distinguir pai genético, mãe genética e receptora. Proibir autorreferência e ciclos transitivos | I(source,parent_role), I(child) vigente |
| `life_events` | event→events, animal→animals, kind, reason?, transfer→transfers? | PK(P,event,animal). Nascimento, entrada, saída, morte ou retorno coerentes na linha do tempo. Morte encerra vínculos e impede retorno sem correção formal | I(animal,kind) |
| `phase_periods` | animal→animals, phase, valid_period, event→events | X(animal,valid_period). Fases de produção, inclusive cria, recria e engorda, separadas de sexo e categoria zootécnica. Mudanças são explícitas | I(phase,animal) vigente |
| `transfers` | G · private · animal→animal_registry, origin→properties, destination→properties, requested_by→profiles, accepted_by→profiles?, status, effective_at? | Origem diferente do destino. U(animal) para transferência pendente. FKs (origin,animal) para animals(P,id) e conferência da ficha de destino no aceite. Sem exposição global | I(origin,status), I(destination,status) |

**Implementação da 09.1-C.** O UUID completo é o código permanente. Em `core.animal_ids`, os tipos são `ear_tag`, `electronic`, `chip` e `alternative`. Um valor já registrado na propriedade fica reservado em todos os tipos, mesmo depois do fim da vigência. A tabela `core.identification_changes` complementa as vigências com o evento, versão, ação, tipo, valor anterior e novo. Inclusão, substituição, escolha da principal, perda e dano usam o mesmo protocolo de versões e recibos. Consulte [metodologia e limites](etapa-09.1-c.md).

**Refinamento da 09.1-C.** A migração aditiva de teste local amplia `core.animals` e `core.animal_records` com `date_precision`, `approx_age_months` e `age_reference_on`. Datas legadas mantêm precisão nula. A idade aproximada exige meses e referência, com `born_on` nulo. A leitura pela rota `/api/sync/animals-v2` respeita o escopo anterior. Consulte as [regras, a compatibilidade da fila e os testes](etapa-09.1-c-refinamento.md).

**Código offline.** Gerar UUIDv4 uma só vez no aparelho. Derivar o código interno da representação Base32 canônica completa do UUID com dígito de conferência ou usar o próprio UUID como código. Fixar a convenção antes de iniciar. Abreviações servem só para pesquisa. Números sequenciais curtos exigiriam faixas reservadas por aparelho. O brinco nunca é PK, nunca identifica sozinho um lançamento histórico e pode ser trocado. Um cadastro suspeito de duplicidade física vai à revisão antes de unir históricos.

**Identidade compartilhada.** O registro global contém apenas a identidade permanente. Servir o código via RPC que comprova uma ficha autorizada em P. Bloquear o registro canônico em transferências e garantir uma única custódia ativa. Uma transferência aceita encerra a permanência anterior, abre a ficha de destino com o mesmo UUID e gera eventos nos dois escopos. Encaminhar somente dados cuja cessão foi autorizada. Propriedade de origem conserva seu histórico. Não criar FK de um fato local para um animal de outra propriedade.

**Filiação.** Validar compatibilidade de papéis, nascimento dos pais anterior ao da cria quando conhecido e documentação genética. Travar a alteração genealógica e buscar ancestrais com consulta recursiva antes de aceitar, inclusive quando uma origem externa for conciliada com um animal local. Datas estimadas ou doadores desconhecidos não justificam inventar indivíduos.

## 3. Lotes, pastagens e movimentações

| Tabela | Campos e relações | Regras | Índices adicionais |
| --- | --- | --- | --- |
| `lots` | code, name, description?, purpose?, category?, phase?, notes?, opened_at, closed_at?, version | U(code). Código e UUID permanentes. Encerrar somente depois da abertura e sem membros ativos | I(purpose) aberto |
| `lot_changes` | lot→lots, event→events, version, action, reason?, prior, subsequent | PK(P,lot,version), U(event). Edição, encerramento ou reativação. Justificativa obrigatória nas duas transições. Antes e depois em JSONB | PK e U |
| `paddocks` | code, name, area_ha, forage?, boundary?, status | U(code). Área positiva. Limitar coordenadas e validar polígono se informado. GeoJSON versionado no piloto | I(status) |
| `movements` | event→events, animal→animals, from_lot→lots?, to_lot→lots?, reason | PK(P,event,animal). Origem e destino distintos inclusive com nulos. Entrada ou saída exige ao menos uma ponta. Conferir origem efetiva | I(animal,event), I(to_lot,event) |
| `lot_memberships` | animal→animals, lot→lots, valid_period, start_event→events, end_event→events? | X(animal,valid_period). Projeção da movimentação. Entrada e saída na mesma fronteira não se sobrepõem | I(lot,animal) vigente, GiST(lot,valid_period) |
| `grazing_periods` | lot→lots, paddock→paddocks, valid_period, start_event→events, end_event→events? | X(lot,valid_period) para lote não fracionado. Piquete admite vários lotes se a política local permitir. Validar lotação e interdições | I(paddock,lot) vigente, GiST(paddock,valid_period) |
| `pasture_checks` | event→events, paddock→paddocks, height_cm?, available_kg_dm?, condition, notes? | PK(P,event,paddock). Altura e matéria seca não negativas. Valores desconhecidos são nulos | I(paddock,event) |

**Implementação da 09.1-D.** O estado ativo corresponde a `closed_at` nulo. A reativação conserva o encerramento anterior no histórico. A versão avança por comando confirmado. A origem da autoria e dos dois instantes é `core.events`. A criação mantém o formato anterior. Nenhum campo da ficha animal deriva da categoria ou fase do lote. Consulte os [contratos, permissões e testes da migração local](etapa-09.1-d.md).

**Linha de tempo.** Resolver localização por animal → lote vigente → piquete vigente no instante do evento. Animal sem lote tem localização desconhecida, salvo anotação explícita. Se parte do lote mudar de piquete, registrar divisão ou mudança de lote antes da ocupação. Uma movimentação retroativa exige reconstruir intervalos vizinhos e destacar impactos em manejos já confirmados. Manter intacta a lista original de participantes.

## 4. Fatos de campo, manejo, pesagem e sanidade

| Tabela | Campos e relações | Regras | Índices adicionais |
| --- | --- | --- | --- |
| `events` | kind, module, occurred_at, recorded_at, actor→profiles, operation→receipts, revises→events?, reason?, effect | Fato imutável. Correção ou anulação exige motivo, mesma cadeia e referência à ponta válida. U(revises) quando informado. Vários fatos podem integrar um comando | I(module,occurred_at DESC,id), I(operation), I(recorded_at) |
| `event_animals` | event→events, animal→animals, role, lot_at_time→lots? | PK(P,event,animal,role). Congelar alvos do manejo coletivo. Usar papel para matriz, cria, reprodutor ou participante | I(animal,event), I(lot_at_time,event) |
| `tasks` | title, module, due_at, assigned_to→memberships?, lot→lots?, animal→animals?, state, completed_by→events? | Estado concluído exige evento compatível. Preservar reaberturas. Só delegar a vínculo ativo. Tarefa geral pode não ter alvo | I(state,due_at), I(assigned_to,due_at) |
| `procedures` | event→events, kind, lot→lots?, task→tasks?, notes? | PK(P,event). Manejo coletivo exige relação efetiva em event_animals. Não recalcular participantes pelo lote atual | I(lot,event), I(task) |
| `weights` | event→events, animal→animals, weight_kg, method, source_ref? | PK(P,event,animal). Peso positivo com precisão de 0,001 kg. U(source_ref) quando uma balança fornecer chave única da leitura | I(animal,event) |
| `health_protocols` | name, revision, target, interval_days?, status | U(name,revision). Intervalo positivo quando informado. Preservar protocolo já utilizado | I(status,name) |
| `health_actions` | event→events, protocol→health_protocols?, kind, practitioner?, notes? | PK(P,event). Vacinação, tratamento, exame ou observação. Coerência com participantes | I(protocol,event) |
| `health_doses` | action→health_actions, animal→animals, batch→stock_batches?, quantity, unit, route, withdrawal_until?, product_ref? | Dose positiva. Informar lote de estoque ou referência externa rastreável. Carência conforme prescrição registrada. Conferir animal participante | I(animal,withdrawal_until), I(batch) |

**Detalhes do fato.** Em tabela cuja PK é (P,event), a referência de outra tabela para ela usa exatamente (P,coluna de referência) para (P,event). Impor tipo de evento, alvos e detalhe obrigatório no commit. Índice adicional de consulta de histórico em projeção reconstruível por (P,animal,occurred_at DESC,event) quando a junção por evento deixar de atender. O ganho médio diário é derivado de duas medições válidas em instantes diferentes. Não persistir um ganho editável.

**Sanidade.** Separar diagnóstico de dose. Carência desconhecida não significa carência zero. Bloquear liberação contraditória até validação técnica e conferir validade do lote de produto, unidade e saldo. Quando há baixa interna, a aplicação e o consumo são partes da mesma operação aprovada. O sistema não prescreve medicamento.

## 5. Reprodução, genética e desmame

| Tabela | Campos e relações | Regras | Índices adicionais |
| --- | --- | --- | --- |
| `breeding_seasons` | name, valid_period, goal? | U(name). Período não vazio. Permitir estações simultâneas de grupos diferentes | GiST(valid_period) |
| `services` | event→events, dam→animals, sire→genetic_sources?, donor→genetic_sources?, season→breeding_seasons?, method, material_batch→stock_batches? | PK(P,event). Cobertura natural, inseminação ou transferência de embrião. Doadora e receptora distintas quando aplicável. Reprodutor pode ser indeterminado | I(dam,event), I(season,dam) |
| `pregnancy_checks` | event→events, dam→animals, service→services?, result, method, estimated_days? | PK(P,event). Vincular à mesma matriz. Resultado positivo, negativo ou inconclusivo. Idade estimada não negativa | I(dam,event), I(service) |
| `pregnancies` | dam→animals, service→services?, confirmation→pregnancy_checks?, valid_period, outcome?, closing_event→events? | X(dam,valid_period). Uma gestação ativa. Permitir matriz adquirida prenha com origem desconhecida. Fechamento exige desfecho e evento | I(dam) vigente, I(service) |
| `calvings` | event→events, pregnancy→pregnancies, assistance?, outcome | PK(P,event). Um parto efetivo por gestação na projeção de revisões válidas. Permitir parto múltiplo | I(pregnancy,event) |
| `offspring` | calving→calvings, ordinal, calf→animals?, condition, birth_weight_event→events? | PK(P,calving,ordinal). Ordem positiva. Nascido vivo exige cria. Uma origem de nascimento válida por cria. Natimorto pode ser apenas ocorrência | I(calf), I(birth_weight_event) |
| `weanings` | event→events, calf→animals, dam→animals?, weight_event→events? | PK(P,event,calf). Uma desmama válida por cria. Validar nascimento anterior e peso da própria cria | I(calf,event) |

**Ciclo completo.** Diagnóstico negativo não apaga cobertura. Perda gestacional encerra a gestação com evento próprio. Parto vincula matriz, receptora quando aplicável, cria individual por nascido vivo, ascendência confirmada, peso se aferido e entrada na cria. O desmame pode iniciar a recria. Registrar a passagem para engorda como evento de fase, sem inferir datas por idade fixa. Encerrar custódia na venda, transferência ou morte. Aplicar unicidade de fatos vigentes por projeção com índice único ou registro de guarda transacional por agregado, sem impedir uma revisão legítima.

## 6. Nutrição, insumos e estoque

| Tabela | Campos e relações | Regras | Índices adicionais |
| --- | --- | --- | --- |
| `products` | sku, name, kind, base_unit, controlled_batch | U(sku). Unidade de base imutável após o primeiro lançamento. Identificar ração, sal, medicamento, material genético e outros insumos | I(kind,name) |
| `warehouses` | code, name, status | U(code). Encerrar somente após destinação do saldo | I(status) |
| `stock_batches` | product→products, batch_code, expiry_on?, manufactured_on? | U(product,batch_code). Produção anterior ou igual à validade. Sem inventar validade. Identificador técnico interno quando controle de fabricante não se aplica | I(expiry_on,product) |
| `stock_entries` | event→events, warehouse→warehouses, batch→stock_batches, delta, unit_cost?, reversal_of→stock_entries?, pair_id?, trade_line→trade_lines? | Fato imutável. Delta diferente de zero em unidade base. U(reversal_of) quando presente. Estorno integral inverso. Transferência interna produz par de soma zero | I(warehouse,batch,event), I(pair_id) |
| `stock_balances` | warehouse→warehouses, batch→stock_batches, quantity, version | PK(P,warehouse,batch). Projeção reconstruível da soma. Bloquear antes de reservar ou baixar. Não permitir saldo negativo no piloto | I(batch,warehouse) |
| `diets` | name, revision, valid_period, status | U(name,revision). Congelar versão utilizada. Nova formulação exige nova revisão | I(status,name) |
| `diet_items` | diet→diets, product→products, amount_per_head, unit | PK(P,diet,product). Quantidade positiva e unidade compatível. Definir base diária em matéria natural ou seca na formulação | I(product,diet) |
| `feeding_plans` | diet→diets, lot→lots, valid_period, purpose | X(lot,purpose,valid_period) para planos exclusivos. Período contido na vigência da dieta | I(lot) vigente |
| `feedings` | event→events, plan→feeding_plans?, lot→lots?, animal→animals?, head_count | PK(P,event). Um alvo, animal ou lote. População atendida positiva e congelada. Plano compatível com o alvo | I(lot,event), I(animal,event) |
| `feeding_items` | feeding→feedings, batch→stock_batches, offered, leftovers?, unit, stock_entry→stock_entries? | PK(P,feeding,batch). Oferta positiva. Sobra entre zero e oferta. Distinguir sobra desconhecida de zero. Rastrear baixa da oferta | I(batch,feeding), U(stock_entry) quando presente |

**Reconciliação.** Separar oferta, consumo estimado, sobra e devolução física. Conversões de unidade explícitas, versionadas no fato, com fator positivo e mesma dimensão. Uma correção de estoque usa entrada inversa, nunca atualização direta do saldo. Trancar pares de depósito e lote em ordem canônica e testar novamente a disponibilidade. Se a política exigir ausência de saldo histórico negativo, recalcular também os prefixos dos lançamentos retroativos.

## 7. Compras, vendas e financeiro

| Tabela | Campos e relações | Regras | Índices adicionais |
| --- | --- | --- | --- |
| `parties` | name, kind, tax_ref_digest?, protected_details? | U(tax_ref_digest) quando informado. Dados pessoais minimizados e restritos. Cliente ou fornecedor não exige login | I(kind,name) |
| `trades` | kind, counterparty→parties, issued_on, document_key?, state, approved_event→events? | U(kind,counterparty,document_key) quando presente. Total deriva dos itens. Separar proposta, aprovação, cancelamento e estorno | I(state,issued_on), I(counterparty,issued_on) |
| `trade_lines` | trade→trades, line_no, animal→animals?, product→products?, description?, quantity, unit, unit_price, amount | U(trade,line_no). Um tipo por linha. Animal individual exige quantidade um e U(trade,animal). Exigir descrição para serviço sem produto nem animal | I(product,trade), I(animal,trade) |
| `accounts` | code, name, kind, status | U(code). Contas patrimoniais, resultado, caixa, bancos e contrapartidas. Sem apagar conta usada | I(kind,status) |
| `cost_centers` | code, name, status | U(code). Centros independentes de lote para preservar exercícios anteriores | I(status) |
| `titles` | trade→trades?, party→parties, direction, installment, due_on, amount, status | U(trade,installment) quando associado. Valor positivo. Parcelas conciliadas com compra ou venda. Saldo projetado pelas baixas | I(status,due_on), I(party,due_on) |
| `journal_entries` | event→events, posted_on, memo, external_ref?, reversal_of→journal_entries? | U(event), U(external_ref) e U(reversal_of) quando presentes. Imutável. Lançamento fechado exige soma débito igual à soma crédito e no mínimo duas linhas | I(posted_on,id) |
| `journal_lines` | entry→journal_entries, line_no, account→accounts, center→cost_centers?, side, amount | PK(P,entry,line_no). Débito ou crédito, valor positivo. Conferir equilíbrio no commit | I(account,entry), I(center,entry) |
| `settlements` | title→titles, entry→journal_entries, amount, reversal_of→settlements? | U(title,entry). Baixa positiva, sem exceder saldo. U(reversal_of) se presente. Estorno exige lançamento inverso correspondente | I(entry,title) |

**Transação comercial.** Autorizar em conjunto os efeitos de transferência, saída de animal, entrada de insumo, títulos e lançamentos. Venda definitiva exige custódia e carência verificadas. Materializar o número fiscal na aprovação, quando aplicável. Valores, unidade, descontos e arredondamento precisam fechar no servidor. Exigir `unit_price ≥ 0` e `quantity > 0` nas linhas e `amount > 0` nos títulos. Pagamento parcial permitido. Estorno é operação inversa identificável e sem cadeia circular. Não confundir gestão interna com emissão fiscal regulamentada.

## 8. Documentos, sincronização e auditoria

| Tabela | Campos e relações | Regras | Índices adicionais |
| --- | --- | --- | --- |
| `documents` | title, classification, animal→animals?, event→events?, trade→trades?, title_ref→titles?, status | No máximo um alvo de negócio por documento. Sem alvo apenas para documento geral da propriedade com permissão própria. Alvo e classificação determinam autorização cumulativa | I(classification,status) e um índice parcial por alvo presente |
| `document_versions` | document→documents, revision, bucket, object_path, digest, size_bytes, mime, state, uploaded_by→profiles | U(document,revision), U global(bucket,object_path). Caminho imutável e reservado. Tamanho positivo e limite por classe. Confirmar hash antes da liberação | I(state,created_at), I(digest) |
| `sync_heads` | private · committed_seq, retained_from, scope_revision | PK(P). Uma linha por propriedade. Contadores monotônicos e piso compatível com a próxima leitura | PK é suficiente |
| `receipts` | private · actor→profiles, device→devices, digest, kind, outcome, result_ref?, committed_seq?, resolves→receipts?, recorded_at | PK(P,id), id é op_id. Registro mínimo idempotente. Resolução por nova operação. Referência de resposta opaca nunca dá acesso por si só | I(device,recorded_at), I(actor,recorded_at) |
| `sync_changes` | private · seq, position, operation→receipts, resource, entity_kind, entity_key, version, effect, payload?, recorded_at | PK(P,seq,position). Mudança imutável ou tombstone com imagem mínima por recurso. Chave composta serializada canonicamente. Evitar replicar colunas restritas | I(operation), I(resource,seq,position) |
| `sync_checkpoints` | private · access→device_access, scope_revision, last_seq, acknowledged_at | PK(P,access,scope_revision). Usar a revisão do escopo efetivo combinado. Aceitar somente ACK monotônico dentro da faixa entregue. Nova revisão exige nova cópia | I(acknowledged_at,last_seq) |
| `sync_conflicts` | private · operation→receipts, resource, entity_key, expected_version, actual_version, reason, state, resolved_by→profiles?, resolution→receipts? | U(operation,resource,entity_key). Pendência guarda referência e motivo. Resolução exige autorização atual e justificativa. Payload sensível pendente fica no cofre | I(state,created_at) |
| `audit_log` | private · operation→receipts?, actor→profiles?, device→devices?, resource, entity_kind, entity_key, action, recorded_at, reason?, changed_fields, revision? | Somente acréscimo. Autor humano ou serviço tipado. Toda modificação de domínio exige operação. Guardar diferenças autorizadas para reconstrução, sem credenciais | I(entity_kind,entity_key,recorded_at DESC), I(actor,recorded_at), I(operation) |
| `security_log` | G · private · actor→profiles?, property→properties?, recorded_at, kind, outcome, correlation_id | Somente acréscimo. Inclui eventos pré-login sem propriedade ou identidade resolvida. Retenção própria e acesso operacional restrito | I(recorded_at), I(actor,recorded_at) |

**Infraestrutura.** Não criar FK de aplicação para um caminho mutável de `storage.objects`. Usar reserva única, validação contra o bucket privado e reconciliação explícita. `result_ref`, `entity_kind` e `entity_key` são apontamentos de infraestrutura, nunca FKs de domínio ou atalhos de autorização. Validar tipo e formato por catálogo fechado, conferir existência e propriedade no comando, registrar versão e preservar histórico mesmo após retirada da projeção. Filtrar toda leitura por recurso, inclusive em erros.

**Retenção.** Para dados mutáveis, registrar criação e diferenças tipadas com valores anterior e posterior permitidos, autor, versão e motivo na mesma transação. Para fatos financeiros, de estoque ou de campo, o evento original e suas reversões constituem o histórico, e a auditoria aponta para eles. Segregar dados pessoais, controlar exportações e definir retenções específicas. Nenhum histórico depende da permanência do log de sincronização. Os recibos usados como FK não podem ser eliminados durante a vida desses registros.

## Verificações obrigatórias do modelo

- Cobrir toda FK entre linhas operacionais com P. Testar pais válidos de outra fazenda e verificar recusa no próprio banco. Para vínculos globais sensíveis, verificar também usuário, dispositivo e propriedade no momento do fato.
- Bloquear ALTER, TRUNCATE e DML direto pelos papéis da aplicação. FKs não autorizam leitura. Converter falhas de unicidade em respostas genéricas quando possam revelar dados de outra propriedade.
- Toda presença de `version` exige comparação e incremento em uma única escrita. Alterações de tabelas filhas atualizam a versão do agregado afetado. Uma retirada e uma inclusão na mesma operação devem ser vistas juntas pelo cliente.
- Validar invariantes de somatório, períodos e cadeia de correção no commit, inclusive com duas conexões concorrentes. Projetar os relatórios pelo corte temporal de eventos efetivos e pela visibilidade do usuário. O painel real deverá calcular totais das fases pelo conjunto de animais sob custódia na data, sem contar pais externos ou arquivados.
