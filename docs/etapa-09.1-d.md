# Agropecuária Vale das Araras · Gestão do ciclo de vida dos lotes

**Etapa 09.1-D · Entrega para avaliação visual e funcional**
A área **Rebanho → Lotes** reúne edição, encerramento, reativação e consulta histórica. O piloto em campo permanece pendente. O custo adicional foi de R$ 0,00. A migração foi executada somente em bancos locais descartáveis autorizados.

[Prévia HTML](../galeria/ciclo-lotes/Vale-das-Araras-09.1-D.html) · [ZIP para tablet](../galeria/ciclo-lotes/Vale-das-Araras-09.1-D.zip) · [Roteiro de avaliação](etapa-09.1-d-roteiro.md) · [Capturas](../galeria/ciclo-lotes/README.md) · [Resultados dos testes](etapa-09.1-d-resultados.txt)

## Continuidade

Repositório `ladeirafreitasl-web/Fazenda-sara`. A branch `vale-das-araras/etapa-09.1-d` parte de [b053b0a](https://github.com/ladeirafreitasl-web/Fazenda-sara/commit/b053b0a270b71ec18f8563f05061280e485b1949). A retomada encontrou o primeiro checkpoint no GitHub e sete arquivos de interface em andamento na árvore de trabalho da etapa. As alterações foram preservadas e concluídas nessa mesma branch.

| Checkpoint | Conteúdo |
| --- | --- |
| [4c08c69](https://github.com/ladeirafreitasl-web/Fazenda-sara/commit/4c08c69bd94bfb1624c8d224a00b8d01bb8da4c3) | Migração, direitos, comandos, cópia autorizada, sincronização e testes de concorrência no PostgreSQL |
| [ee9d876](https://github.com/ladeirafreitasl-web/Fazenda-sara/commit/ee9d8765938c84adaf725d5f0625e7ec6ed28155) | Consulta, formulários, indicadores e histórico integrados ao Rebanho |
| [735b846](https://github.com/ladeirafreitasl-web/Fazenda-sara/commit/735b846525cd434234ffcd3604aed8ecaa190dea) | Conferência da fila, demonstração, concorrência entre usuários e testes de atualização |
| [9d66795](https://github.com/ladeirafreitasl-web/Fazenda-sara/commit/9d667952529a186d44d20ecd4166652c4b4f0d18) | Verificação adicional da migração de um lote existente e de uma entrada recebida depois da reativação |

Foram revisados a [arquitetura](arquitetura.md), o [modelo de dados](modelo-de-dados.md), as [migrações anteriores](../supabase/migrations) e o [planejamento 09.1](etapa-09.1-planejamento.md). A seção 8 de planejamento futuro da integração de equipamentos e automação de curral foi preservada. O dashboard, os arquivos da marca, as fontes, a iconografia e os temas aprovados foram mantidos. A entrega não inclui automação de curral, movimentação coletiva ou implantação. A branch `main` e o Manejar Genética permaneceram intactos.

## Uso e decisões de implementação

| Ação | O que a pessoa vê | Regra aplicada |
| --- | --- | --- |
| Consultar | Busca por nome, código ou UUID. Todos, ativos ou encerrados. Filtros por finalidade, categoria e fase do lote. | A fase dos animais permanece em filtro separado, baseada nos integrantes ativos confirmados. Campos ausentes continuam sem informação. |
| Editar | Nome, descrição, finalidade produtiva, categoria, fase e observações. Dados do lote exibe chaves, versão e datas. | Nome obrigatório até 100 caracteres. Descrição até 180, finalidade e categoria até 80 cada, observações até 240. Fase opcional entre Cria, Recria e Engorda. Sem mudança automática de fichas. |
| Encerrar | Quantidade de integrantes ou aviso de movimentos pendentes. Lote vazio exige motivo e confirmação. | Sem integrante vigente, sem permanência terminada depois do instante proposto, sem retirada automática. O lote sai dos destinos e dos indicadores atuais após confirmação. |
| Reativar | Verificação do nome e da situação. Confirmação e nova justificativa obrigatórias. | A operação preserva as chaves e o histórico, volta a aceitar entradas e mantém o lote vazio. |
| Consultar o histórico | Autor autorizado, data do fato, registro no servidor, versão, valores anteriores e posteriores, justificativas e permanências. | Abertura e encerramentos legados aproveitam as datas disponíveis. Datas, justificativas ou autores desconhecidos não são reconstruídos. |

**Identidade e duplicidades.** O UUID e o código ficam reservados após o encerramento. O nome é único entre ativos da mesma propriedade para novas gravações. A comparação desconsidera diferenças de caixa e espaços repetidos. Acentuação continua significativa. Um nome encerrado pode voltar a ser usado. Para reativação com nome ocupado, o titular de permissão de edição pode renomear o lote ainda encerrado e sincronizar antes da reativação. A migração preserva os homônimos legados. Uma edição de um ativo homônimo exige um nome livre. Não houve fusão ou alteração automática.

**Dados de campo.** Os campos opcionais ficam nulos quando não informados. Não há novos critérios zootécnicos. A criação simples por código e nome foi preservada. Os demais campos são preenchidos em **Editar lote** após a primeira confirmação. O cadastro antigo que ainda não possui versão na cópia do aparelho precisa de uma sincronização antes das novas ações.

## Indicadores e permanências

- **Visão geral** usa a última revisão confirmada dos lotes ativos. Preserva o cálculo anterior sobre os animais atuais, inclusive quando o último peso válido antecede a entrada. O peso médio informa a cobertura. A estimativa de peso vivo exige cobertura completa. O GMD médio considera apenas os animais com duas datas válidas.
- **Histórico** separa as passagens de cada animal por lote. Conta a pesagem no instante de entrada e exclui a do instante de saída. Um retorno abre outra passagem. Só entram leituras confirmadas do respectivo intervalo. O brinco indicado é o atual. O vínculo usa o UUID e abre a ficha.
- O cálculo usa gramas inteiras e a última pesagem válida de cada dia UTC. Leituras futuras ou não positivas são descartadas do cálculo. Em caso de valores divergentes no último instante do mesmo dia, aquele dia fica sem leitura válida. A diferença dos dois últimos pesos válidos, em kg, dividida pelos dias decorridos dá o GMD individual. Sem base suficiente, o indicador fica indisponível. A amostra D-106 passa de 481 kg para 501 kg em 25 dias, ou 0,800 kg/dia.
- Os horários da interface usam o fuso da propriedade, com UTC identificado se o fuso faltar ou for inválido. O instante enviado pelo aparelho e o momento de gravação pelo servidor ficam separados. O histórico registra o fato de encerramento mesmo após a reativação.

## Banco, segurança e transações

A [migração versionada](../supabase/migrations/20261230000100_ciclo_lotes.sql) complementa `core.lots` com cinco campos opcionais, um índice parcial para finalidade e três permissões no catálogo. A restrição de ações é ampliada. As funções de envio e de encaminhamento de conflitos passam a reconhecer o comando de lote. A versão do registro e a coluna `closed_at` existentes continuam determinando a revisão e a situação. Nenhum registro anterior é apagado.

| Direito por propriedade | Condições adicionais |
| --- | --- |
| `lots.edit` | Leitura e uso offline de animais e lotes. Permite editar também um lote encerrado. |
| `lots.close` | Mesmas leituras e uso offline, incluindo movimentações para conferir os vínculos. |
| `lots.reopen` | Leitura e uso offline de animais e lotes. Só vale para lote encerrado. |
| Histórico | O escopo de lotes libera os eventos cadastrais. Movimentações, identificações e pesos exigem suas próprias autorizações. |
| Decisão sobre conflito | Somente a proprietária online, após conferir a revisão do servidor e justificar. |

As permissões da equipe são explícitas. Criar lote não concede os três direitos novos. As verificações abrangem usuário, propriedade, dispositivo, sessão, revisão de acesso, permissão e versão. A tabela `core.lot_changes` tem RLS habilitada e forçada, referências compostas por propriedade, unicidade de evento e chave por lote e versão. A aplicação consulta por função autorizada. Somente a proprietária recebe os identificadores dos demais responsáveis na cópia. O funcionário vê o próprio identificador e os demais ficam indisponíveis. Os originais permanecem registrados no servidor.

`private.change_lot` toma o mesmo bloqueio de propriedade em `private.sync_heads` usado nas movimentações e bloqueia o lote. Confere a versão esperada, o nome, a cronologia e as permanências em `core.lot_memberships`. Se a entrada vencer a disputa, o lote ocupado impede o encerramento. Se o encerramento vencer, a entrada perde o destino ativo. Um gatilho também rejeita uma entrada anterior à reativação recebida depois dela.

Em uma transação, o servidor incrementa a versão e a sequência, grava recibo, evento, histórico com estados anterior e posterior e auditoria em `private.audit_log`. Os eventos vinculam autoria, operação e horários. A mesma operação reenviada com o mesmo conteúdo recupera o recibo. Reutilizar um identificador de operação com conteúdo diferente gera conflito. Falhas de autorização impedem a escrita.

## Operação offline e resolução de conflitos

A PWA mantém o cofre cifrado em IndexedDB e o protocolo de fila anterior. O novo comando `lot_change` transporta UUID, versão de base e ação. A edição contém os seis campos. Encerramento e reativação contêm confirmação explícita e justificativa de 1 a 240 caracteres. Cada lote admite uma alteração cadastral ou de estado pendente por vez no aparelho. A lista sinaliza a pendência e o detalhe mostra o que foi proposto. O estado oficial permanece até a confirmação. O aparelho reserva novos nomes de ativos, bloqueia o fechamento com movimentação pendente e evita novas entradas em destinos com encerramento solicitado.

O cliente lê `/api/sync/animals-v3` por `api.herd_with_lots`, sobre a cópia com idade, e `/api/sync/reviews-v2`. As leituras anteriores permanecem disponíveis. A rota anterior de revisões filtra o tipo novo. A fila mantém o envelope de versão 1. A sincronização verifica recibo, sequência, identificador, responsável, instante, versão e evento correspondente. Se o evento for da versão corrente, confere também os valores do lote. Perder a resposta, receber uma cópia incompleta ou encontrar um estado divergente conserva a operação para nova tentativa.

Para um conflito de negócio, o servidor preserva comando, motivo e versões. A proposta de lote é registrada em `private.review_items` na própria transação da recusa, inclusive se a resposta se perder. A central compara a proposta à cópia confirmada. A proprietária pode **Manter versão do servidor**, com justificativa e revisão atualizadas. A decisão não reescreve o evento recusado. Uma correção posterior exige nova proposta. Um acesso revogado bloqueia o cofre conforme a política existente.

## Resultados e alcance da validação

Ambiente local descartável em Linux x86_64 com Node.js 24.22.3, npm 11.19.1 e Chromium 156. O [registro das execuções](etapa-09.1-d-resultados.txt) reúne as saídas dos comandos. Os cenários com autenticação e comunicação reais são separados das simulações auxiliares.

| Verificação | Resultado observado |
| --- | --- |
| ESLint, TypeScript da aplicação e da galeria, build Vite e PWA | Aprovados. O Rollup avisou sobre anotações em comentários do Zod e concluiu o build. O service worker gerou pré-cache de 22 recursos públicos. |
| Vitest | **81 de 81 testes em 15 arquivos**, incluindo oito testes novos de lotes. Validações de campos, permissões, fila, conferência de recibos, duplicidades, estado, intervalos e acesso. PGlite executou o SQL em memória. O teste do cofre usou IndexedDB emulado. |
| PostgreSQL 17.12 nativo | Aplicação das migrações com lote e ficha preexistentes. UUID, código, nome, versão e recibo preservados. Sem preenchimento fictício. Duas conexões disputaram uma edição e depois uma entrada contra um encerramento. Só uma operação incompatível de cada par foi aplicada. Reenvio idempotente e entrada de ciclo anterior bloqueada. |
| Supabase Auth 2.199.0 e PostgREST 16.8 reais, com PostgreSQL e servidor da aplicação | Cadastro público bloqueado, senha, TOTP da proprietária, sessão, isolamento entre propriedades, acesso direto por JWT negado e saída. A resposta HTTP 403 ao revogar acesso com operação pendente era esperada. O cofre foi bloqueado. |
| Dois usuários e dois contextos independentes do Chromium | A equipe pôde editar e não pôde encerrar. Edições offline simultâneas e entrada remota antes do fechamento produziram duas propostas preservadas. A proprietária decidiu online. Após saída explícita, encerramento e reativação, o banco continha lote ativo na versão 4, zero vínculos abertos, duas movimentações, três mudanças auditadas e duas decisões. |
| PWA real sem rede | Fechamento e reabertura com oito operações. Nova reabertura com nove, incluindo a edição de lote. O dado pendente permaneceu distinto da versão confirmada. A perda de resposta após gravação foi provocada e o reenvio recuperou recibo idêntico. Contagens finais sem duplicação. |
| Atualização com fila anterior | Os clientes de `f51c668` e `b053b0a` foram compilados do Git. Cada atualização preservou oito operações pendentes. A primeira manteve a data sem precisão e a segunda manteve a idade aproximada. Abertura offline, reconexão, sincronização e contagem no banco verificadas. |
| Regressão das etapas A, B e C | Consulta de lotes, movimentações, composição, indicadores, identificação anterior, ficha, dados de nascimento, filtros, cadastro individual e coletivo, pesagens, revisão de conflitos e retorno à lista. Nenhum teste anterior removido. |
| PWA e identidade visual | Teste complementar com API simulada verificou recarga offline, envio e ausência de respostas da API no cache. Teste visual instalou e abriu a PWA em janela independente do Chromium, verificou os arquivos de marca, os três temas e a persistência da escolha. |
| HTML isolado em Chromium | Painel inicial, filtros, impedimentos, edição, nome duplicado, confirmação obrigatória, reativação, histórico e toque. Claro, escuro e automático. Sem chamadas externas ou criação de banco IndexedDB. Verificação horizontal em 320, 360, 390, 540, 700, 768, 834, 1.024, 1.280 e 1.440 px. Das amostras de texto em fundos sólidos, mínimos de 5,59∶1 no claro e 6,05∶1 no escuro. |

### Reproduzir localmente

O [script de testes](../scripts/testes-locais.sh) usa os binários gratuitos com verificação SHA-256, um usuário comum em Debian 13 x86_64 e clusters temporários. A bateria nativa usa socket Unix e uma estrutura mínima de sessão para testar o SQL. As cinco execuções seguintes iniciam Auth e PostgREST reais em loopback, com credenciais temporárias. O script encerra os processos e descarta os bancos. O repositório deve ter os dois commits antigos disponíveis e o Chromium instalado. Os comandos abaixo partem da raiz, com dependências instaladas conforme o README. A autorização se limita a bancos locais descartáveis de teste.

```sh
npm run lint
npm run typecheck
node_modules/.bin/tsc -p galeria
npm test -- --maxWorkers=2
npm run build
bash scripts/testes-locais.sh todos
VDA_SCREENSHOTS=0 npm run test:pwa
VDA_SCREENSHOTS=0 npm run test:visual
node galeria/gerar.mjs --integrada
node galeria/gerar.mjs --lotes
node_modules/.bin/tsx tests/lot-cycle-preview.ts
node_modules/.bin/tsx tests/lots-preview.ts
node_modules/.bin/tsx tests/integrated-preview.ts
```

Os modos `postgres`, `dupla`, `lotes`, `campo`, `atualizar` e `atualizar-d` podem ser executados isoladamente. A verificação adicional de lote legado e entrada atrasada foi repetida no modo `postgres`. O gerador conserva o caminho de trabalho `.npm-cache/c091/previa/index.html` para a regressão da prévia integrada. As capturas da 09.1-D saem em `.npm-cache/d091`.

## Avaliação no tablet e limites

O HTML e o ZIP servem para avaliar uma demonstração isolada com dados sintéticos. A sincronização dessa prévia é simulada em memória e recarregar a página reinicia os dados. A aplicação operacional usa armazenamento cifrado, autenticação e servidor. A demonstração não solicita credenciais. As 36 capturas correspondem a 18 imagens por tema, com vistas de tablet e celular. As telas de [edição clara](../galeria/ciclo-lotes/capturas/edicao-claro.png), [encerramento escuro](../galeria/ciclo-lotes/capturas/encerramento-escuro.png) e [histórico no celular](../galeria/ciclo-lotes/capturas/historico-celular-escuro.png) ilustram o percurso.

- O navegador gerenciado deste ambiente bloqueou a abertura direta por `file://` com `ERR_BLOCKED_BY_ADMINISTRATOR`. O HTML foi testado em memória sem rede. Também foi extraído do ZIP e servido por HTTP local temporário para tablet emulado de 820 × 1.180 px. Após a única resposta inicial, a rede foi desligada. O toque no dashboard, o encerramento pendente de D03, a confirmação simulada e o histórico funcionaram sem novas requisições.
- O piloto com aparelhos físicos, o uso sob sol, o desempenho em hardware de campo e a alternância real entre redes permanecem pendentes. Dois contextos independentes no Chromium exercitam as disputas de gravação no servidor local. A medição de contraste é amostral.
- A cópia tem limites de 2.000 lotes, 2.000 animais, 5.000 pesagens, 10.000 movimentações e 10.000 alterações de lote. O excesso de histórico de lote interrompe a leitura. Não houve teste de carga na escala máxima. Em caso de falha de leitura, a fila permanece para conferência e reenvio.
- O aparelho depende de autorização de uso offline válida no cofre e de um relógio coerente. Uma alteração de permissões é revalidada na conexão. A operação pode ser recusada por outra movimentação, por versão superada ou por horário incompatível. O cliente anterior não exibe os novos eventos. A atualização testada segue das versões antigas para a 09.1-D.
- Não houve migração em produção ou contratação de serviços. O avanço para a 09.1-E depende de nova aprovação.

### Integridade dos arquivos

O ZIP contém um único HTML com os mesmos bytes da prévia. Foram conferidos o CRC do arquivo compactado e os resumos SHA-256 abaixo.

| Arquivo | Bytes | SHA-256 |
| --- | ---: | --- |
| Vale-das-Araras-09.1-D.html | 1.882.659 | `a55cf1402d7cf06c54aaa63298ed7107e969085e4e6b6714384cdbe3bd0b8fff` |
| Vale-das-Araras-09.1-D.zip | 911.103 | `f2216ac11609a649a6594e04eb0c2129898701b63f13fe7aed7bab501e4f1019` |
