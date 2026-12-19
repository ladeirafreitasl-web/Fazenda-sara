# Etapa 08 · Propriedade e rebanho

## Acesso

O painel em `/` continua usando exclusivamente dados demonstrativos. Os diálogos de Rebanho, Manejo e Administração oferecem o link **Abrir caderno de campo**. Também é possível acessar `/campo` diretamente. O login, o vínculo, a autorização do aparelho e a criação do cofre seguem o [guia da fundação](fundacao.md). Nenhum cadastro padrão é criado.

A configuração precisa de uma propriedade já provisionada com vínculo de titular. A titular consulta os dados da fazenda online e salva com segundo fator verificado nos últimos dez minutos. Ela pode registrar nome, responsáveis, localização, áreas, sistema produtivo, lotação em unidades animais (UA), divisões, pastos, piquetes, currais, instalações, observações e referências de documentos. A identificação da titular vem do perfil. Alterar o campo de responsáveis não concede acesso. A versão é conferida no servidor para evitar sobrescritas concorrentes. Arquivos e fotografias dependem da futura implantação do Storage privado.

## Operação no campo

- **Rebanho** permite buscar por UUID, brinco ou chip, inclusive histórico, e filtrar por sexo, raça, categoria, idade em meses completos, lote e situação. Não é necessário estimar datas desconhecidas.
- **Novo animal** registra entrada, sexo, nascimento quando conhecido, origem, raça, categoria, fase, brinco e filiação. O modo coletivo aceita até 100 brincos distintos por grupo com atributos comuns. A fila é gravada em uma transação local. No servidor os recibos são individuais. Um conflito não desfaz os demais cadastros.
- **Ficha** preserva o UUID mesmo após a troca do brinco. A genealogia permite pai e mãe cadastrados na mesma propriedade, com checagem de sexo, datas e ancestrais. Doadores externos e receptoras não fazem parte deste recorte. Pesagens, mudanças de lote e operações aparecem nas respectivas abas. Reprodução, sanidade, nutrição e documentos e fotografias têm avisos de escopo futuro.
- **Saída** exige motivo e data e encerra a ficha e as identificações vigentes, sem apagar a trilha de fatos. Retire o animal do lote antes da baixa. Em ficha legada sem entrada informada, complete a data antes da baixa. Retornos, transferência entre fazendas e correções de baixas exigem fluxos específicos futuros.
- **Indicadores** usa somente a última cópia confirmada. Total de fichas inclui encerradas. Os ativos são distribuídos pelas categorias e pelas fases explícitas Cria, Recria e Engorda. As entradas contam cadastros com evento de entrada, sem inventar entradas legadas. As saídas contam fichas encerradas. A contagem de lotes ativos depende de permissão específica.
- **Sincronização** mostra a fila e os conflitos isolados. A abertura online envia as pendências e confere a cópia recebida. Em sessão aberta use **Sincronizar**. Se iniciou sem rede, bloqueie o cofre e autentique-se novamente com a mesma identidade, propriedade e frase local. Não apague o armazenamento antes da conferência do turno.

## Segurança e modelo

As seis migrações originais permanecem intactas. Aplicar as três seguintes em ordem pelo procedimento local da fundação, depois de conferir o histórico e fazer cópia de segurança do ambiente de destino.

| Migração | Responsabilidade |
| --- | --- |
| `20261219000100_propriedade.sql` | Configuração versionada, titular protegida, validações de área e de composição, auditoria e controle de acesso |
| `20261219000200_fichas.sql` | Versões imutáveis de ficha, filiação interna, fases, entrada e baixa, troca de identificação e ações individuais de edição e saída |
| `20261219000300_copia_rebanho.sql` | Contrato de consulta ampliado e gravação de campo. Mantém os comandos e leituras legados |

A configuração usa `core.farm_settings` com detalhes validados e versionados por propriedade. A matriz de divisões é cadastral. A ocupação de pastos e o cálculo automático de capacidade exigirão a futura modelagem de pastagens. As versões de `core.animal_records` mantêm por fato os atributos da ficha, incluindo categoria, fase, origem e pais. Esta projeção possibilita registrar mudanças com a estrutura de eventos existente enquanto o modelo completo de períodos, fontes genéticas externas e catálogos de raças ainda não foi implantado.

As duas tabelas novas têm RLS habilitada e forçada. A função `api.push_field` encaminha os comandos para a gravação transacional existente ou para `api.record_animal`. Ambas validam identidade, aparelho, revisão e autorização. O usuário autenticado não dispõe de escrita direta nas tabelas. As permissões adicionais não são concedidas automaticamente a funcionários. A configuração da propriedade é online e os dados administrativos ficam fora da réplica.

| Operação | Permissões do funcionário na propriedade |
| --- | --- |
| Consultar no cofre | `animals.read` e `animals.offline` |
| Cadastrar, alterar, encerrar | Respectivamente `animals.create`, `animals.edit` e `animals.exit`, além da consulta |
| Identificações, pesos e lotes | `read` e `offline` no recurso correspondente e `create` para gravar |
| Mudanças de lote | Consulta a lotes, `movements.read`, `movements.offline` e `movements.create` |

Mantêm-se as limitações do piloto. Até 2.000 fichas incluindo encerradas, 5.000 pesagens, 2.000 lotes e 10.000 itens em cada coleção de versões, identificações e movimentações. Excesso suspende a cópia para evitar truncamento. O cofre cifrado exige renovação em até 24 horas. A fila não realiza mesclagem automática de conflitos. A conferência assistida, a recuperação em caso de perda do aparelho, testes físicos prolongados e a sincronização incremental permanecem pendentes.

## Validação reproduzível

Os comandos básicos são `npm run lint`, `npm run typecheck`, `npm test` e `npm run build`. A suíte Vitest inclui PGlite e testes com fronteiras simuladas. `npm run test:pwa` executa a PWA no Chromium com API simulada, incluindo inspeção do Cache Storage. Esses testes não equivalem à integração com os serviços reais.

O teste nativo `npm run test:postgres` exige `VDA_PG_BIN` apontando para o diretório dos binários do PostgreSQL 17 com `btree_gist`. O teste completo usa ainda `VDA_AUTH_BIN` e `VDA_REST_BIN` com caminhos absolutos para os executáveis oficiais de Supabase Auth e PostgREST. `CHROMIUM_BIN` pode indicar o executável do Chromium. A validação local usou PostgreSQL 17.12, Auth v2.199.0 e PostgREST v16.8.

`VDA_BROWSER=1 npm run test:live` inicializa um cluster descartável e serviços reais em loopback. São necessárias as portas locais 4396, 5271 e 55432 a 55436. Uma ponte HTTP local de teste encaminha as chamadas para Auth e PostgREST. O teste cria identidade técnica e chaves efêmeras isoladas, ativa TOTP, verifica senha, cadastro público bloqueado, JWT direto sem sessão de aplicação, isolamento, autorização, saída e fluxo do navegador. O cofre é fechado e reaberto sem rede e as gravações são conferidas no PostgreSQL depois da reconexão. A variável opcional `VDA_SCREENSHOTS=1` regenera as capturas. O cluster descartável é encerrado ao final. Não utilizar instância persistente nem dados reais neste ensaio.

Esta validação não cobre a pilha Docker completa com Kong, a instalação em aparelhos físicos ou o uso em produção. Não houve publicação da aplicação nem contratação de serviços.

## Capturas do ensaio

Os registros, contagens e identificadores abaixo pertencem exclusivamente ao teste descartável.

- Rebanho em [computador](capturas/rebanho-desktop.png), [tablet](capturas/rebanho-tablet.png) e [celular](capturas/rebanho-celular.png).
- [Configuração da propriedade](capturas/propriedade-tablet.png) e [indicadores confirmados](capturas/indicadores-tablet.png).
- Ficha no [tablet](capturas/ficha-tablet.png) e no [celular](capturas/ficha-celular.png).
- [Histórico](capturas/historico-celular.png) e [pesagem sem rede com a fila pendente](capturas/pesagem-offline.png).
