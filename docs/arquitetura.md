# VALE DAS ARARAS • Arquitetura de dados e operação em campo

**Etapa 2 · Projeto técnico para revisão · Sem implantação**

Este plano cobre pecuária de corte em ciclo completo. As decisões da proprietária são acesso por código e senha, autorização individual, consulta, cadastro e edição em campo e despesa de R$ 0,00. Os nomes físicos, a topologia de servidor, os prazos de acesso local e a ordem das entregas abaixo são propostas técnicas.

[Modelo relacional e chaves](modelo-de-dados.md) · [Diagrama por domínio](diagrama.md)

**Atualização da 09.1-D.** O [relatório do ciclo de vida dos lotes](etapa-09.1-d.md) registra a implementação local de versões, histórico, permissões por ação e leitura compatível com as filas anteriores. As seções a seguir preservam o planejamento original.

## 1. Ponto de partida e limites

| Evidência no repositório | Consequência para a etapa seguinte |
| --- | --- |
| `src/App.tsx` e `src/components/Navigation.tsx` | A navegação abre o painel e diálogos de módulos em planejamento. Preservar a interface e filtrar ações por capacidade, sempre com validação no servidor. |
| `src/features/dashboard/demo.ts`, `Dashboard.tsx`, `Agenda.tsx` e `Composition.tsx` | Totais, fases e tarefas são sintéticos. Conclusões e filtros vivem no React. A atividade recente é da sessão. Jamais converter esse arquivo em carga inicial do banco. |
| `vite.config.ts`, `package.json` e `.env.example` | O Workbox pré-carrega arquivos públicos. Ainda não há cliente Supabase, persistência de negócio, login ou migrações. Os dois campos `VITE_` são públicos e estão vazios. |
| `README.md`, `AGENTS.md` e `src/App.test.tsx` | Preservar o modo de demonstração, inclusive o reinício ao recarregar. Respeitar a identidade aprovada, o histórico, o isolamento e o custo zero. |

**Separação de ambientes.** A demonstração continua em memória, sem rota de gravação no banco definitivo. Produção começa vazia. Se a configuração real faltar, bloquear o modo real e explicar a indisponibilidade. Nunca preencher um painel real com exemplos. Usar origens, bancos locais e escopos de service worker distintos para testes e produção.

**Critério de entrega em campo.** Depois da preparação online do aparelho, a equipe deve consultar todo o conjunto autorizado preparado, criar e editar registros, fechar e reabrir o aplicativo e enviar o trabalho mais tarde. A tela distingue “salvo neste aparelho”, “confirmado no servidor”, “requer revisão” e “acesso suspenso”. Não prometer que o servidor recebeu algo antes da confirmação.

## 2. Componentes e fronteiras de confiança

| Camada | Responsabilidade proposta |
| --- | --- |
| React e TypeScript | Componentes em `src/features` usam casos de uso e interfaces de repositório. O painel nunca acessa credenciais ou calcula permissão definitiva. |
| Repositório local | IndexedDB cifrado como fonte de leitura da interface. A mesma transação local grava a intenção, a cópia anterior e o estado visível. Online e offline usam o mesmo caminho de escrita. |
| Coordenador de sincronização | Uma fila por conta, aparelho e propriedade. Valida dependências, envia comandos, recebe mudanças e reconcilia projeções. Retoma em primeiro plano. |
| Servidor da aplicação, na mesma origem HTTPS | Rotas `/api` para identificação, sessão, sincronização e arquivos. Usa o SDK oficial do Supabase. O navegador recebe cookies protegidos e respostas filtradas. O servidor fica separado do pacote Vite. |
| PostgreSQL e Supabase Auth | Auth verifica senha, fatores e validade da sessão. O banco autoriza, valida invariantes, registra históricos e define a ordem das confirmações. Uma chamada transacional por comando. |
| Supabase Storage | Objeto privado, versão imutável e metadados no banco. A autorização do arquivo depende do vínculo e do objeto de negócio. |

**Fluxo de confiança**

```text
React → repositório → IndexedDB cifrado (base confirmada + alterações pendentes)
                            ↕ coordenador com o cofre aberto
                   /api na mesma origem HTTPS
                   ├─ sessão → Supabase Auth
                   ├─ JWT do usuário → RPC → PostgreSQL + RLS
                   └─ JWT do usuário → Storage privado + RLS
Administração verificada → adaptador privilegiado isolado → Auth Admin
```

A escolha de um intermediário na mesma origem permite retirar os tokens do JavaScript e limitar tentativas por código. Vite e uma hospedagem de arquivos estáticos sozinhos não fornecem esse intermediário. Desenvolver primeiro com servidor e Supabase locais. A execução real depende de um servidor HTTPS com segredos, limites e custos previamente verificados. Uma função gratuita atrás da mesma origem é uma opção futura. Não há provedor contratado.

**Organização futura.** Manter contratos versionados em `src/domain`, persistência em `src/data/local` e coordenação em `src/sync`. Reservar `server/` para rotas e adaptadores que não entram no bundle, e `supabase/migrations` e `supabase/tests` para SQL revisado e testes de isolamento. Esses diretórios representam o plano.

## 3. Código individual, senha e ciclo de acesso

### 3.1 Identidade e primeiro acesso

1. A primeira proprietária é provisionada por operador autorizado em ambiente seguro, com conferência de identidade fora do aplicativo. Bloquear cadastro público, login anônimo, provedores desnecessários, links mágicos e fluxos de e-mail destinados a usuários finais. Exigir segundo fator TOTP para atos administrativos, depois de validar suporte gratuito e recuperação. Não existe rota pública de “primeira conta”.
2. Cada pessoa tem um único `auth.users.id`. O código de acesso é global a esta instalação, independente do código do animal, de matrícula e de propriedade. Proposta de formato de 8 a 20 caracteres ASCII alfanuméricos, normalizados em maiúsculas, preservando zeros iniciais. Um vínculo por propriedade dá acesso a vários estabelecimentos com a mesma conta. Se forem necessários códigos locais, pedir também um identificador de propriedade antes de resolver o código.
3. A proprietária autenticada solicita o convite. O servidor confere propriedade, sessão recente e segundo fator, reserva o código e cria uma autorização de ativação curta, aleatória, de uso único, armazenada somente como resumo. Entregar pessoalmente por canal verificado. A pessoa define a própria senha em HTTPS. Não há senha padrão nem consulta de senha pela proprietária.
4. Supabase Auth com senha aceita e-mail ou telefone. A proposta usa **um endereço técnico opaco por identidade**, gerado pelo servidor em espaço de nomes controlado, sem caixa de correio pessoal, sem encaminhamento e sem relação previsível com o código. Validar domínio, aceitação pelo Auth e bloqueio de envio antes do piloto. Nenhum funcionário informa e-mail. Não criar endereço, telefone ou segredo nesta etapa.
5. O adaptador administrativo usa `auth.admin.createUser` para a identidade técnica confirmada sob controle administrativo. Criar inicialmente bloqueada para o negócio. Registrar o vínculo e a correspondência privada e só depois concluir a ativação. Como Auth e PostgreSQL não compartilham transação nessa chamada, usar identificador do convite, exclusão mútua, estado intermediário e reconciliação de falhas. Uma conta órfã fica sem vínculo, sem sessão de aplicação e sem acesso. Nunca procurar ou associar conta por nome de pessoa.
6. Para uma conta existente, a proprietária convida e a pessoa aceita autenticada. Não permitir que administrar uma fazenda redefina credenciais globais de alguém também vinculado a outra. Vínculo novo começa sem permissões de negócio.

### 3.2 Sessão online

| Passo | Controle |
| --- | --- |
| `POST /api/session` | Somente HTTPS. Validar origem, método, formato, tamanho e limites antes de consultar o diretório. Senha somente no corpo, sem transformação nem registro em logs. |
| Resolução privada | Buscar pelo HMAC do código normalizado com chave exclusiva do servidor. Nunca enviar mapa, alias ou identificadores de terceiros ao navegador. Conservar códigos retirados como indisponíveis. |
| Validação | Cliente isolado por requisição com chave publicável chama `signInWithPassword` com endereço técnico e senha. Auth mantém os verificadores e aplica sua política de senha. O servidor valida o usuário retornado, estado e associação com o diretório, completa o fator quando exigido e registra o `session_id` emitido por Auth. |
| Continuidade | Usar middleware consolidado de sessão no servidor. Manter os tokens do SDK cifrados no servidor com chave externa ao banco. O navegador recebe somente referência de sessão opaca, aleatória, rotacionada após login e mudança de privilégio, em cookie `Secure`, `HttpOnly`, `SameSite=Strict`, sem `Domain`. Guardar apenas o resumo da referência no servidor. Renovação por sessão com bloqueio entre requisições concorrentes e rotação do refresh token. Invalidar sessão e cookie em falha definitiva. |
| Requisições privadas | Verificar assinatura, emissor, audiência e expiração por SDK oficial, validar sessão ativa e usar cliente por requisição com JWT do usuário. Conferir `Origin` exata e token anti-CSRF vinculado à sessão em mutações. Respostas com `Cache-Control: private, no-store`. Bloquear CORS genérico. |
| Encerramento | Revogar registro da sessão, invalidar refresh tokens pelo Auth, expirar cookies e fechar o cofre. Não confiar só na expiração do JWT. Offline, bloquear localmente e pedir revogação ao reconectar. |

**Barreiras adicionais.** Resposta indistinguível para código ausente, senha errada, conta inativa e bloqueio. Uniformizar tempos dentro de limites práticos, usar orçamento de tentativas por origem, digest do código e serviço, atraso progressivo, limites globais e eventos de segurança sem dados sensíveis. Confiar nos cabeçalhos de IP apenas do proxy configurado. Evitar bloqueio permanente explorável contra um funcionário. Considerar os limites por IP do Auth quando a aplicação passa por um único servidor. Restringir logs de proxy, rastreamento e erros. Nunca salvar senha, alias, cookie, token ou chave em auditoria.

**Sessão de aplicação.** A referência opaca transporta uma sessão do Supabase Auth. Não criar validador de senha, emissor de JWT de login ou alternativa de autenticação local. O middleware deve respeitar vencimento absoluto, inatividade e encerramento no Auth. Separar permissão de leitura de tokens cifrados da função que confere vínculo. Nunca devolver o objeto bruto de usuário ou de sessão do SDK.

**Acesso direto ao provedor.** O alias não é fator de segurança. Mesmo com chave publicável e JWT obtido fora do fluxo, exigir em todas as políticas uma sessão ativa registrada pelo servidor para aquele `auth.uid()` e `session_id`. A abertura do registro é exclusiva do servidor após login validado. Desabilitar fluxos alternativos e testar tentativas diretas contra Auth, REST, RPC e Storage. Se a configuração não garantir a restrição, não habilitar produção.

**Recuperação e desligamento.** Repetir prova de identidade, invalidar sessões, emitir autorização de uso único, exigir nova senha pelo Auth e registrar o ato. Recuperação global cabe ao responsável autorizado pela identidade, com canal independente para a proprietária e plano de contingência para perda do segundo fator. Quem só gerencia um vínculo pode suspendê-lo imediatamente, sem alterar os demais. Rotação do código e desligamento global invalidam sessões, autorizações locais futuras e dispositivos cabíveis.

**Segredos.** Usar `service_role` ou chave secreta equivalente apenas se indispensável ao adaptador administrativo isolado. O cliente das rotas comuns nunca recebe essa chave. Conceder ao resolvedor somente acesso às funções privadas necessárias, com conta técnica limitada ou serviço interno isolado. Separar segredos de diretório, convite e sessão por finalidade e planejar rotação. Variáveis `VITE_` são públicas. Não incluir valores reais em arquivos, relatórios ou exemplos.

## 4. Autorização, isolamento e auditoria

### 4.1 Quem decide

**A proprietária é determinada pela propriedade**, com vínculo ativo obrigatório. Apenas ela concede ou retira ações, convida, suspende e autoriza dispositivos naquela propriedade. Transferir a titularidade é uma operação online excepcional, auditada e atômica com aceite. Impedir remoção do último responsável. Não inferir poderes de campos editáveis pelo usuário, metadados do perfil, nome de cargo ou informação recebida do aparelho.

Para funcionário, manter uma lista positiva de pares recurso e ação por vínculo, sem permissões implícitas. Recursos incluem `animals`, `identifications`, `genealogy`, `lots`, `movements`, `reproduction`, `health`, `management`, `weights`, `nutrition`, `pastures`, `inventory`, `finance`, `documents`, `reports` e `audit`. Distinguir `read`, `create`, `edit`, `correct`, `archive`, `approve`, `reverse`, `download`, `export` e `offline` apenas quando aplicáveis. O catálogo fechado evita combinações inexistentes. Acesso offline exige também leitura e as ações específicas. O identificador de escopo combina propriedade, conta, dispositivo, revisão da política da propriedade, revisão do vínculo e revisão da autorização do dispositivo. Mudar qualquer componente invalida o cursor anterior para aquele cliente. Uma permissão de documentos não abre o financeiro. Atos administrativos são exclusivos da proprietária e não aparecem como concessão comum.

A unidade inicial de autorização é **propriedade + recurso + ação**. Se futuramente houver restrição por lote, exigir revisão das consultas, das projeções, de arquivos, históricos, filas e revogações antes de ativá-la. Não oferecer uma restrição só visual.

### 4.2 Contrato de RLS

- Expor apenas funções permitidas no esquema `api`. Manter tabelas de domínio em `core` e diretório, sessões e infraestrutura em `private` fora dos esquemas expostos. Revogar privilégios padrão de `PUBLIC`, `anon` e quaisquer papéis desnecessários, inclusive `EXECUTE` de funções novas. Habilitar e forçar RLS nas tabelas próprias. Papéis executores sem `BYPASSRLS` e sem propriedade das tabelas. Aplicar políticas específicas em `storage.objects` sem modificar a estrutura gerida do Storage.
- Preferir consultas e funções `SECURITY INVOKER` com grants mínimos. Nenhum DML direto de cliente em tabelas do negócio. Para escrever, a RPC exposta chama uma função privada controlada com papel `NOLOGIN` restrito, capaz de gravar sob RLS. Em qualquer `SECURITY DEFINER` usar `search_path` vazio, nomes qualificados, parâmetros tipados, lista explícita de executores e nenhum SQL dinâmico fornecido pelo cliente. Preservar `auth.uid()` e os claims assinados da requisição. Revalidar privilégios dentro da operação e na política.
- `private.can(property_id, recurso, ação)` obtém internamente a identidade e a sessão assinadas. Exige conta, sessão, aparelho e vínculo válidos, propriedade ativa e titularidade ou concessão exata. Sem identidade, resultado falso. Proteger o próprio catálogo de autorização contra recursão. Um papel de leitura isolado com políticas específicas lê só as colunas de controle e retorna um booleano restrito à pessoa atual. Impedir que o cliente informe o ator ou registre sua própria sessão.
- Em leitura usar `USING`. Em inclusão usar `WITH CHECK`. Em alteração exigir os dois, sobre estado anterior e proposto, mais imutabilidade de propriedade, chaves, autor e campos protegidos. Bloquear `DELETE` por padrão. Uma permissão de edição não autoriza mudar histórico nem identidade. Não combinar políticas permissivas de forma que um `OR` contorne o vínculo.
- Views de produção com `security_invoker` quando suportado, ou RPC com projeções explícitas sob as mesmas regras. Agregados, exportações, histórico, relatórios, buscas, referências de arquivos, totais e sincronização herdam as restrições das origens. Não habilitar publicação Realtime irrestrita.

| Conjunto | Leitura | Gravação e controles adicionais |
| --- | --- | --- |
| Perfil e propriedades | Somente o próprio perfil e propriedades com vínculo ativo. Nomes dos demais apenas em projeção autorizada. | Perfil por lista de campos. Propriedade e vínculo por operação administrativa. Criação inicial reservada. |
| Vínculos, permissões, dispositivos | Próprio escopo efetivo e lista administrativa pela titular. | Titular com fator reforçado e sessão recente. Toda revogação incrementa a revisão do acesso sob o mesmo bloqueio da sincronização. |
| Diretório, convites, sessões, limites | Nenhuma leitura direta pelo aplicativo. | Rotas de servidor especializadas. Nunca replicar os dados de controle privados. |
| Animais, produção e pastagens | `can` para o módulo da linha e dos pais necessários. | Verificar a operação e todas as referências. Transferência entre fazendas exige autorização nas duas pontas ou fluxo de cessão e aceite. |
| Eventos, alvos, correções e projeções | Verificar módulo e vínculo ao fato de origem. | Apenas inserir pelo comando correspondente. Fechar intervalos e atualizar projeções somente pelo executor interno. |
| Estoque e financeiro | Recursos independentes inclusive para totais e documentos. | Exigir ações de todos os efeitos associados. Sem permissão para baixa, a proposta fica pendente até aprovação. Nenhum lançamento parcial. |
| Auditoria, recibos e fluxo de mudanças | Auditoria para titular ou concessão especial com filtro do recurso. Recibo só do solicitante autorizado. Fluxo somente por RPC filtrada. | Acrescentar na transação pelo papel próprio. Sem edição pelo autor. Falhas recusadas geram registro sanitizado separado. |
| Documentos e objetos | Exigir documento, objeto de negócio, propriedade, sessão e versão liberada. | Inserir somente no caminho reservado e validado. Sem sobrescrever, mover, listar livremente ou apagar via cliente. |

**Vínculo entre tabelas e permissões.** O recurso do comando vem de uma lista no servidor. Não aceitar o nome da política do cliente. A mesma verificação vale para as páginas de sincronização e para os metadados de arquivos.

| Família no catálogo | Recurso e condição adicional |
| --- | --- |
| `animals`, `breeds`, `life_events`, `phase_periods` | `animals`. Entregar a identidade global somente pela ficha local. Saída e venda exigem também a autorização do fato causador. |
| `animal_ids`, `genetic_sources`, `pedigree` | `identifications` ou `genealogy` conforme a linha, juntamente com acesso aos animais vinculados. |
| `lots`, `movements`, `lot_memberships`, `transfers` | `lots` para cadastro, `movements` para movimentar. Consultas históricas exigem acesso aos envolvidos. Retorno de uma cessão limitado ao lado autorizado. |
| `paddocks`, `pasture_checks`, `grazing_periods` | `pastures` e acesso a lotes quando houver ocupação. |
| `events`, `event_animals`, `tasks`, `procedures` | Recurso do fato, alvo correspondente e `management` para gerir tarefas e manejos. Sem consulta genérica de eventos brutos. |
| Pesagens, protocolos, aplicações e doses | `weights` ou `health` e acesso ao animal. Baixa de material também exige `inventory`. |
| Estação, serviço, diagnóstico, gestação, parto, crias e desmame | `reproduction`. Incluir `animals.create`, `genealogy.create` e `weights.create` quando criarem registros correspondentes. |
| Produtos, depósitos, lotes de insumo, razão e saldos | `inventory`. Autorizar baixa, transferência, ajuste e estorno explicitamente. |
| Dietas, planos e fornecimentos | `nutrition` e verificação dos alvos. Consumir estoque também exige permissão de baixa. |
| Contrapartes, compras, vendas, títulos, contas e diário | `finance` com ações separadas para propor compra, propor venda, aprovar, liquidar e estornar. Diferenciar `finance.read` de leitura de cadastros zootécnicos. |
| Versões, objetos e documentos | `documents` mais permissão vigente no alvo. Para baixar exigir `documents.download`. |
| Recibos, mudanças, conflitos, checkpoints e auditoria | Consultas internas filtram pelo vínculo e escopo atual. Auditoria só com autorização explícita e campos permitidos. Sem acesso direto à infraestrutura. |

**Exemplo declarativo de autorização de pesagem.** Para ler, exigir `can(P, weights, read)` e leitura do animal em P. Para lançar, exigir também `can(P, weights, create)`, animal válido no instante, sessão registrada, vínculo ativo, comando íntegro e FK composta. Para corrigir, exigir `weights.correct` e uma nova revisão apontando para a anterior. Não oferecer atualização nem exclusão da pesagem original.

### 4.3 Integridade em uma operação

1. Validar versão do contrato, tipos, campos aceitos, tamanho, propriedade, sessão, dispositivo e acesso. Rejeitar campos de servidor no corpo. Adquirir os bloqueios em ordem determinística. Revalidar autorização dentro da transação depois dos bloqueios para serializar também a revogação.
2. Verificar recibo idempotente antes da versão esperada. Trancar agregados relevantes, verificar versões, FKs compostas e regras temporais. Operações envolvendo várias propriedades travam as propriedades ordenadas por UUID.
3. Gravar fato, alvos, efeitos necessários, revisões, projeções, recibo, auditoria e mudanças visíveis num único commit PostgreSQL. Um parto pode incluir a cria, um código interno novo, filiação materna e identificação. Se um vínculo for inválido, impedir gravação parcial.
4. Registrar hora efetiva no campo separada da hora de confirmação do servidor. Usar UTC e fuso IANA da propriedade para apresentação e dia local. Data de nascimento apenas conhecida por dia usa `date` e precisão explícita. Eventos retroativos revalidam a linha de tempo e reconstroem projeções afetadas.
5. Preservar quem fez, em qual propriedade e dispositivo, o que mudou, motivo e referência ao original. Cada correção gera uma nova revisão. Estoque e financeiro usam estorno vinculado e lançamento substituto. Não apagar histórico ao trocar brinco, encerrar lote, bloquear conta ou arquivar animal.

**Documentos.** A RPC reserva versão, caminho e limite. O servidor envia ao bucket privado com contexto do usuário, verifica tamanho, tipo permitido, assinatura do arquivo e SHA-256, e só então confirma a versão em nova transação. Usar caminho opaco contendo propriedade, documento e versão, sem nomes pessoais. Comparar o caminho completo com o registro autorizado em ambas as políticas. Não confiar no prefixo. Download pela rota autenticada, sem cache público. Links assinados, se futuramente inevitáveis, terão validade mínima e exposição explicitamente aceita. Não renderizar HTML/SVG de terceiros na origem da PWA. Bloquear conteúdo suspeito, acompanhar pendências, retentar de forma idempotente e reconciliar objetos órfãos sob política de retenção. Storage e banco não têm commit distribuído.

## 5. Trabalho sem rede

### 5.1 Preparar o aparelho

O primeiro login, habilitação do aparelho, escolha da propriedade e preparação do conjunto local exigem rede. Mostrar módulos, cobertura do acervo, tamanho, horário da última confirmação, quantidade pendente e validade do acesso. Baixar todas as linhas de cada módulo autorizado para campo, inclusive dependências necessárias. Se faltar espaço, obter um escopo menor explicitamente aceito ou impedir declarar o módulo pronto. Anexos precisam ser selecionados ou integralmente baixados e verificados antes de constarem como disponíveis.

O servidor emite uma autorização local **assinada**, vinculada a usuário, aparelho, propriedade, permissões, revisão, escopo e validade. Usar biblioteca JOSE consolidada, chave de verificação pública previamente confiável, algoritmo fixado, emissor e audiência específicos, rotação por identificador de chave e separação completa dos tokens Auth. A autorização só permite desbloquear o conjunto preparado. Nunca é aceita como autenticação da API. Proposta inicial de até 24 horas após verificação online, ajustável após medir o maior intervalo real sem sinal e o risco por módulo. Bloquear regressões suspeitas do relógio e exigir rede na dúvida. O relógio local não é uma autoridade segura.

**Limite inevitável.** Sem conexão, um aparelho não conhece revogações recentes. O prazo limita a janela em um cliente íntegro, sem garantir apagamento remoto ou resistência a um dispositivo comprometido. Ao vencer, bloquear leitura e novas edições, preservar pendências cifradas e exigir revalidação. Permitir em campo cadastro e edição de todos os módulos preparados dentro da concessão, inclusive coleta de anexos. Soma de saldo global, autorização financeira final, administração de acesso e transferência definitiva entre fazendas requerem confirmação online. Sem rede, registrar a intenção sujeita à validação quando cabível. Nunca apresentar estoque, carência sanitária ou saldo desatualizado como garantia de liberação.

### 5.2 IndexedDB e proteção local

Banco isolado por instalação e conta. Dentro do cofre, particionar por propriedade. Uma conta nunca usa fila ou chave da outra. Nomes de banco e índices técnicos usam identificadores opacos. Manter apenas o mínimo necessário em claro, sem nomes, códigos, brincos, senhas, saldos ou conteúdo de documentos.

| Coleção | Chave e conteúdo | Uso |
| --- | --- | --- |
| `vaults` | Conta e dispositivo, versão do esquema, parâmetros de derivação, chave de dados cifrada e autorização assinada protegida | Desbloqueio e rotação |
| `base` | Propriedade, tipo, UUID, revisão e geração da cópia | Último estado confirmado cifrado, inclusive marcadores de remoção |
| `working` | Mesma chave lógica e referência a operações pendentes | Visão mesclada para consultas, cadastro e edição |
| `outbox` | UUID da operação, sequência local, estado, dependências e próxima tentativa | Intenção imutável, versões-base, autor e payload cifrados |
| `conflicts` | Operação e alvo | Base, proposta, versão remota permitida e motivo protegidos |
| `checkpoints` | Escopo, revisão de acesso, geração, cursor confirmado e limite do ciclo | Retomada sem saltos, controle de exclusão mútua de abas |
| `files` | Versão de documento e número do bloco | Blocos cifrados, hash e estado do envio |

- Usar Web Crypto com chave aleatória de dados por cofre, AES-GCM com IV único por chave e autenticação do contexto (conta, aparelho, propriedade, coleção, UUID e versão). Chave de dados cifrada sob chave de desbloqueio. Preferir autenticador de plataforma com WebAuthn PRF testado no aparelho. Alternativa para aparelhos compatíveis com a política de risco, frase local forte independente da senha Auth, PBKDF2-SHA-256 com sal aleatório, custo calibrado segundo OWASP e limitação local de tentativas. PIN curto não basta. Sem mecanismo seguro aprovado, não habilitar o cofre nesse aparelho.
- Manter material decriptado e índices de busca sensíveis só em memória após desbloqueio. Fazer buscas por índice reconstruído ou tokens de igualdade com chave separada, reconhecendo vazamento de padrões. Nunca salvar a senha do Supabase, tokens de sessão ou a chave de dados em claro no IndexedDB. Validar integridade antes de usar dados.
- Bloquear por inatividade, troca de usuário, saída e mudança de propriedade. Fechar conexões, retirar dados da memória e das demais abas e revogar URLs de objetos. Na saída normal, alertar antes de limpar dados ainda não enviados. Após revogação, invalidar o cofre local, descartar a réplica e isolar pendências cifradas sem reexibi-las. Tratar recuperação como incidente com autorização específica. Sem chave de recuperação previamente aprovada pode haver perda definitiva. Não enviar operações como outro usuário.
- Aplicar CSP restritiva, evitar HTML não confiável, minimizar scripts externos e testar chaves e armazenamento em cada navegador. Cifragem em repouso não protege uma sessão desbloqueada com XSS. Limitar dados pessoais e financeiros, exigir bloqueio do sistema operacional e preferir aparelhos gerenciados. Aprovar retenção, descarte, responsabilidades e procedimentos de incidente conforme a LGPD.
- Usar `navigator.storage.estimate()`, solicitar `persist()` quando disponível e monitorar espaço antes da preparação e de anexos. A persistência pode ser negada. Limpeza do navegador, roubo ou quebra antes de sincronizar podem perder dados. Manter aviso visível, sincronizar ao retornar e adotar conferência de fim de turno. Não tratar IndexedDB como backup.
- Service worker com lista de arquivos públicos permitidos. Excluir API, sessão, rotas de autenticação, URLs assinadas, downloads e respostas privadas de Cache Storage e de fallback de navegação. A regra atual para `/api/` sozinha não cobre todos os futuros caminhos. Testar atualização do aplicativo com versões antigas da fila, migração local transacional, falha de espaço, múltiplas abas e retorno à versão compatível sem limpeza automática.


### 5.3 Contrato da fila e sincronização

**Comando.** `op_id` é UUIDv4 gerado uma vez com `crypto.randomUUID()`, independente do UUID do registro. Carregar `schema_version`, `property_id`, `device_id`, `access_revision`, `kind` permitido, UUIDs de alvos, `base_versions` de cada agregado editado, `depends_on`, `occurred_at` com fuso, corpo tipado e versão do formato. O servidor deriva o autor da sessão, compara-o à partição da fila e calcula SHA-256 da representação canônica do comando. Excluir contadores de tentativa e tokens do conteúdo comparado. Tratar revisões e cursores `bigint` como strings decimais em JSON para evitar perda de precisão.

**Gravação local.** Validar as regras conhecidas. Preparar a cifragem antes de abrir a transação curta do IndexedDB. Dentro da transação, conferir se a base continua igual, gravar estado anterior, intenção e visão local juntos. Aguardar `complete` antes de confirmar salvamento. Se falhar, abortar tudo, manter o formulário e indicar a causa. Não esperar rede ou Web Crypto assíncrono dentro de transação que possa fechar. IDs criados fora de linha sustentam relacionamentos imediatos, inclusive cria e mãe cadastradas no mesmo aparelho.

| Estado | Transição e recuperação |
| --- | --- |
| Pendente | Aguarda a confirmação das dependências e a vez do agregado. Sem ciclos. Comandos atômicos agrupam efeitos inseparáveis. |
| Em envio | Um único coordenador usa Web Locks ou concessão temporária com geração em IndexedDB. Ao reiniciar, recuperar envios vencidos com o mesmo `op_id`. |
| Confirmada | Aplicar resposta e versões, registrar confirmação e remover da fila ativa numa transação local. Reaplicar pendências posteriores sobre a base. O recibo de envio não avança o cursor de leitura. |
| Espera | Queda, timeout, `429` ou `5xx` geram tentativas com espera exponencial, aleatoriedade, teto e respeito a `Retry-After`. Mostrar ação manual e fila envelhecida. |
| Bloqueada | `401` exige renovação ou novo login da mesma pessoa. `403` interrompe o escopo e revalida permissões. `422` exige correção por nova operação. Versão de contrato incompatível exige atualização segura. |
| Conflito | `409` congela o agregado e seus dependentes. Manter as duas propostas autorizadas até resolução. Outros agregados continuam. |

**Ciclo de retorno da rede**

1. Disparar ao abrir ou retomar a PWA, por tentativa manual e ao recuperar conectividade. `navigator.onLine` é indício. Confirmar o servidor e a sessão. Background Sync é otimização opcional, sem confiar em execução em segundo plano nem entregar ao worker a chave do cofre.
2. Fazer `/api/sync/handshake`. Validar dispositivo, identidade, vínculo, permissões atuais, contrato, revisão de escopo, cursor mínimo retido e limite superior confirmado. Se mudou o acesso, interromper a replicação anterior, limpar o que deixou de ser permitido, isolar pendências afetadas e preparar nova geração autorizada.
3. **Primeira cópia ou cursor vencido.** Obter marca inicial confirmada `L` antes da primeira página. Copiar estados autorizados em geração separada, por chave imutável com paginação por chave, nunca por deslocamento. Ao fim obter marca `H`, reaplicar tudo em `(L,H]` inclusive remoções, sem substituir uma versão mais nova por antiga. A lista de tabelas e o escopo devem permanecer constantes, senão recomeçar. Verificar referências e trocar a geração ativa atomicamente. Preservar a fila e as bases necessárias à comparação. Se o log deixar de cobrir `L`, reiniciar a cópia.
4. **Incremental.** `/api/sync/pull` devolve transações completas por propriedade em `(cursor,H]`, com imagens versionadas ou tombstones. Processar em ordem, atualizar base, reaplicar pendências e gravar cursor junto com a página em uma transação local. O cursor é a posição examinada pelo servidor, incluindo alterações invisíveis filtradas, sem revelar seus dados. Validar o escopo em cada página. Uma transação maior que o limite só pode ser ativada após todos os fragmentos chegarem.
5. **Envio.** `/api/sync/push` aceita comandos ordenados por dependência, em lotes limitados com resultado individual. Revalidar cada um. Se outro comando do mesmo aparelho for pré-requisito, usar a versão confirmada do antecessor na composição da próxima intenção, antes do primeiro envio desta. Jamais trocar a versão-base por uma versão remota arbitrária. Repetir a leitura incremental e reconciliar mudanças próprias. Marcar sincronizado apenas sem fila, conflitos ou anexos pendentes.
6. Após confirmação local durável, `/api/sync/ack` registra o progresso monotônico do aparelho. Serve para retenção e diagnóstico. Renovar a autorização local somente após revalidar acesso e escopo. Indicadores de saúde incluem idade da pendência mais antiga, última cópia completa, divergências abertas, falhas de arquivo e espaço livre.

**Idempotência e ordem.** Serializar gravações por propriedade com bloqueio transacional da linha de `sync_heads` antes de validar o recibo e atualizar contadores. A transação seguinte só obtém a próxima revisão após a anterior concluir. Um `bigserial` solto, a hora do aparelho ou `updated_at` isolado podem saltar um commit tardio. Aceitar o custo de uma fila curta por fazenda no piloto. Medir contenção, limitar tamanho das transações e nunca aguardar rede mantendo o bloqueio.

Cada recibo é único por propriedade e operação e fica vinculado ao autor, ao dispositivo e ao resumo. Mesma chave e conteúdo já confirmados devolvem o resultado mínimo original, filtrado pelas permissões atuais, antes de aplicar o teste de versão. Mudança de autor, dispositivo ou corpo rejeita reutilização. Não guardar resultados legíveis eternamente. Preservar a chave, resumo, efeito e referência durante todo o período em que possa existir reenvio. Não expirar automaticamente o registro mínimo de comandos aceitos. Se o commit falhar, nada é confirmado. Para recusa de negócio durável, registrar apenas decisão e motivo sanitizado, sem efeitos parciais. Retentativas transitórias permanecem sem recibo final.

**Exclusão e retenção.** Arquivar logicamente no domínio e propagar marcador de retirada com versão. Não permitir que uma edição antiga ressuscite o registro. Separar retenção do fluxo de sincronização da retenção legal de históricos. Compactar o fluxo após confirmações dos dispositivos ativos e janela aprovada, publicar piso mínimo e exigir recópia de aparelhos atrasados. Alterações que reduzam visibilidade exigem retirada explícita ou incremento de revisão e reconstituição do escopo.

### 5.4 Concorrência e duplicidade

| Situação em campo | Decisão |
| --- | --- |
| Resposta perdida depois de registrar um parto | Repetir a operação idêntica. O recibo devolve o mesmo parto, cria e versão sem nova criação. |
| Duas edições no mesmo animal | Comparar versão esperada com atual sob bloqueio. Devolver base autorizada, proposta e estado remoto. No piloto, revisão humana mesmo para campos diferentes. Nova operação com nova chave e versão explícita, vinculada à decisão anterior. |
| Eventos independentes de pesagem | Manter ambos quando válidos e sem conflito. Sinalizar coincidência de animal, instante, origem e valores para revisão. Duas operações com IDs distintos podem representar o mesmo ato. Não deduplicar por peso ou minuto sozinho. |
| Brinco simultâneo, dupla filiação ou dois lotes no mesmo intervalo | Restrições temporais e de genealogia barram o segundo. Conferência pela responsável. Não criar automaticamente outro animal nem sobrescrever histórico. |
| Saída, morte ou transferência confirmada enquanto o outro aparelho estava offline | Conferir hora efetiva, bloquear fatos incompatíveis e exigir decisão com justificativa. Preservar registros anteriores válidos. |
| Consumo de um mesmo saldo, venda ou pagamento duplicado | Bloquear conta de estoque ou título, verificar saldo, unidade e identidade documental. Recusar efeitos inconsistentes em bloco. Exigir estorno formal para corrigir lançamento confirmado. |
| Mesmo arquivo reenviado | Conferir a reserva imutável, versão e hash. Finalizar o mesmo envio. Conteúdo diferente requer nova versão. |
| Aparelho revogado com registros pendentes | Proibir envio e leitura adicional. Preservar material cifrado isolado conforme política de incidentes. Registrar decisão de resgate autorizado ou descarte documentado. |

## 6. Custo, continuidade e dependências externas

**Teto de R$ 0,00.** Não habilitar cobrança, cartão, complementos ou mudança automática de plano. Nenhum serviço foi criado. A consulta à página pública de preços foi bloqueada pela rede deste ambiente. As quantidades abaixo são referências de planejamento sujeitas a mudança, sem confirmação contratual. Conferir no painel e na [tabela oficial de preços](https://supabase.com/pricing) antes de provisionar e periodicamente. Se houver exigência de cobrança ou cota insuficiente, manter o piloto local, reduzir escopo de arquivos e rever capacidade com a proprietária.

| Recurso Free a confirmar | Referência para estimativa | Risco e medida |
| --- | --- | --- |
| PostgreSQL | 500 MB por projeto | Índices, auditoria, versões, recibos e log de sincronização crescem. Medir tamanho total com índices e crescimento mensal antes de estimar duração. |
| Storage | 1 GB | Fotos e documentos podem dominar o uso. Limitar bytes e tipos, gerar miniaturas apenas se necessário, reservar espaço antes do envio e não guardar binários no banco. |
| Tráfego de saída | 5 GB mensais sem cache como referência conservadora | Cópias completas repetidas e downloads privados consomem tráfego. Usar deltas, compressão e anexos sob demanda. Conferir categorias e escopo da organização. |
| Auth e execução | 50 mil usuários ativos por mês e 500 mil invocações mensais de Edge Functions, se usadas | Verificar limites por IP, taxas, CPU, duração, quotas do servidor da aplicação e fatores disponíveis. Não contratar SMS ou provedor de e-mail. |
| Disponibilidade e recuperação | Possível pausa por inatividade, restrições de projetos, logs e restauração | Não presumir SLA, recuperação a um instante ou backups administrados disponíveis. Testar retomada após pausa, expiração de sessão e indisponibilidade longa. |

Proposta de alertas locais em 70% e 85% da menor cota relevante, com bloqueio preventivo de anexos grandes e revisão de capacidade antes da saturação. Estimar **crescimento** a partir de bytes medidos por animal, eventos por mês, tamanho do histórico, número de aparelhos, arquivos, tamanho da primeira carga e frequência de reenvio. Não há volumes reais suficientes para prometer que o gratuito comportará toda a operação.

**Cópia de segurança.** Proposta para o piloto de cópia cifrada diária fora do projeto, usando mídia própria sob responsabilidade da proprietária. Exportar dados, políticas, migrações, catálogos e objetos privados com manifesto de hashes e marca consistente. Conferir separadamente como recuperar Auth, identificadores e vínculos sem presumir que o dump de aplicação contenha usuários, senhas ou arquivos do Storage. Manter chaves de restauração em custódia separada. Ensaiar periodicamente restauração em ambiente isolado, verificar saldo, FKs, permissões, contagens, anexos e capacidade de entrada. Após restauração, invalidar sessões e cursores antigos, reconciliar recibos com aparelhos antes de reabrir envios. Não prometer recuperação do trabalho ainda restrito a um dispositivo. Aprovar tolerâncias de perda e prazo de recuperação antes de usar dados reais.

**Dependências para o piloto.** Validar capacidade gratuita e domínio técnico, origem HTTPS, política de contingência, administrador inicial e segundo fator. Provisionar somente após autorização um ambiente isolado, segredos de servidor, Auth sem cadastro público, extensões disponíveis, RPC, políticas, bucket privado e rotinas de backup. Confirmar duração sem sinal, aparelhos compartilhados, escopos de funcionário, volumes, unidades de manejo, retenção LGPD e responsabilidade pela revisão de conflitos. Nenhuma credencial precisa ser enviada em conversa.

## 7. Entregas incrementais e critérios de saída

| Ordem | Entrega futura | Evidência para prosseguir |
| --- | --- | --- |
| 0 | Aprovar o modelo, riscos e regras pendentes | Validar com a proprietária o código global, o prazo de acesso local, os poderes de cada pessoa e os cenários de perda. |
| 1 | PostgreSQL e Supabase locais, migrações aditivas de propriedade, pessoas e permissões | Testar duas propriedades, grants, RLS, funções, FKs compostas e restauração. Usar dados de teste descartáveis somente no ambiente isolado. |
| 2 | Acesso por código e servidor de sessão | Convite, ativação única, bloqueio, recuperação, TOTP, rotação, revogação e tentativa direta pelo provedor. Nenhum segredo em bundle, cache ou log. |
| 3 | Primeira fatia completa de campo, animais, identificações e pesagens | Criar, consultar e editar offline, reiniciar aparelho, sincronizar com dois usuários e dois aparelhos, sem perda ou duplicação. Manter a demonstração separada. |
| 4 | Lotes, localização, movimentações, reprodução, genealogia e sanidade | Reproduzir histórico em data passada. Validar intervalos, ciclo genealógico, parto atômico, carências, correção e saída. |
| 5 | Manejos coletivos, agenda, pastagens, nutrição, estoque e comercial | Conferir participantes na data do manejo, insumos, transferências e divergências de saldo sob concorrência. |
| 6 | Financeiro, documentos, auditoria e relatórios | Testar estornos, conciliação, privacidade de arquivos, restauração completa, orçamento e filtragem de totais. |
| 7 | Piloto controlado com a proprietária e aparelhos reais | Ensaiar um turno sem rede, inventariar pendências, confirmar cópia de segurança e reconciliar com controle independente antes de expandir. |

Migrar por expansão compatível, preencher em lotes revisados, validar restrições antes de torná-las obrigatórias e aceitar contratos antigos enquanto houver filas válidas. Desativar uma escrita nova por configuração se houver falha. Não apagar esquema ou dados para reverter um cliente. Interromper a expansão se houver perda, autorização indevida, discrepância contábil ou risco financeiro.

### Matriz de testes ainda necessária

- **Banco** — FK de outra propriedade, identificador temporal repetido, concorrência de filiação, lote sobreposto, pais cíclicos, morte retroativa, dupla baixa, débito e crédito incompatíveis, estorno repetido e tentativa de alterar trilha.
- **Autorização** — sem login, sessão expirada, sessão válida sem registro interno, funcionário com leitura apenas, titular, usuário em duas propriedades e conta suspensa. Exercitar leitura, inclusão, alteração e exclusão diretamente e pelas funções, views, agregados, mudanças e Storage. Verificar troca maliciosa de propriedade e de autor, acesso por caminho e remoção de privilégios com JWT ainda válido.
- **Confiabilidade** — duas abas, dois aparelhos, interrupção antes e depois do commit, perda de confirmação, duplicação de lote, dependência ausente, rollback, cursor vencido, remoção durante cópia, download interrompido, quota esgotada, restauração de backup e mudança de esquema com fila antiga.
- **Proteção local** — usuário diferente no mesmo tablet, tentativa de ler a base bloqueada, adulteração do conteúdo, licença vencida, relógio recuado, recusa de persistência, revogação offline e inspeção do cache em busca de dados privados.
- **Operação** — conferir legibilidade e toque sem alterar a identidade aprovada, instalar a PWA em dispositivos reais, simular falta de sinal e medir tempo para preparar, reabrir e reconciliar um turno.

## 8. Referências para a implementação

- [Supabase Auth com senha](https://supabase.com/docs/guides/auth/passwords) · [Administração de usuários](https://supabase.com/docs/reference/javascript/auth-admin-createuser) · [Sessões](https://supabase.com/docs/guides/auth/sessions) · [Chaves](https://supabase.com/docs/guides/api/api-keys)
- [RLS no Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Controle de acesso ao Storage](https://supabase.com/docs/guides/storage/security/access-control) · [Backups](https://supabase.com/docs/guides/platform/backups)
- [Restrições PostgreSQL](https://www.postgresql.org/docs/current/ddl-constraints.html) · [Intervalos e exclusão](https://www.postgresql.org/docs/current/rangetypes.html) · [Políticas de linha](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
- [IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API) · [Cotas e descarte do navegador](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) · [Web Crypto](https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API) · [OWASP sobre armazenamento de senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

As verificações desta etapa são documentais e de regressão da aplicação existente. As políticas, o login, a persistência cifrada e a sincronização descritos aqui ainda precisam ser implementados e testados.
