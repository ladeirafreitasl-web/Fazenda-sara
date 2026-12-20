# Fundação local da Agropecuária Vale das Araras

> Este guia registra a etapa 3. Veja a [etapa 08](etapa-08.md) para as três migrações adicionais, novos limites e permissões da réplica, telas operacionais, validação com os serviços locais e capturas.

A [arquitetura](arquitetura.md), o [modelo](modelo-de-dados.md) e os [diagramas](diagrama.md) da etapa 2 continuam sendo o destino do projeto. Este guia registra o subconjunto implementado e as adaptações necessárias para um piloto local. O custo previsto é R$ 0,00 usando equipamento disponível. Não há projeto hospedado, dados iniciais de negócio, contas padrão ou contratação de serviços.

## Limites da entrega

| Caminho | O que funciona nesta etapa |
| --- | --- |
| `/` | Demonstração original em memória, sem conexão ao banco |
| `/campo` | Acesso individual, escolha de propriedade, autorização do cofre, consulta, criação de animais e pesagens e sincronização explícita |
| Equipe no caderno | Titular consulta funcionários vinculados, substitui permissões, suspende ou reativa o vínculo com controle de revisão e segundo fator recente |
| `server/` | Adaptador de sessão, diretório privado por código, limites, SDK Auth, autorização offline assinada e chamadas RPC como usuário |
| `supabase/` | PostgreSQL, Auth, API restrita, seis migrações e catálogo de ações. Storage, Realtime, Studio, funções de borda e dados iniciais estão desativados |

Apenas animais e pesagens chegam à fila e às rotas de gravação do servidor. Identificações, lotes e movimentações já têm comandos transacionais no banco e testes. Suas telas, o fluxo de convites e recuperação, transferências entre propriedades, correções, anexos e os outros módulos ficam para fases posteriores.

## Executar sem conectar serviços externos

Para demonstração, instale as dependências do arquivo de bloqueio com Node 24 e npm 11 e execute `npm run dev -- --host 127.0.0.1`. Acesse `http://127.0.0.1:5173/`. O caderno em `/campo` recusa login quando faltam as coordenadas públicas. Não há acesso alternativo, senha de demonstração ou retorno de dados fictícios.

Para testar com o Supabase local será necessário um ambiente Docker com espaço suficiente e as imagens gratuitas do Supabase. O primeiro download depende do registro oficial de imagens. Em particular, o driver Docker VFS pode exigir muitas vezes o tamanho final da imagem. Prefira um ambiente com camadas compartilhadas. As etapas seguintes só se aplicam a uma instância local isolada deste repositório.

1. Revise `supabase/config.toml` e as migrações. Execute `npm run supabase:start` em shell POSIX, com as portas 54321 e 54322 disponíveis. O script restringe o endereço a 127.0.0.1 e desativa telemetria. Confira os endereços efetivos no Docker. Nunca exponha essas portas em HTTP Preview. Em banco novo a CLI aplica as migrações na ordem dos nomes. Para uma instância local já existente, revise o histórico e aplique apenas pendências com `npx supabase migration up --local`. Não use reset nem associe o diretório a um projeto remoto.
2. Verifique no Auth local o bloqueio de cadastro e acesso anônimo, a confirmação das identidades técnicas, a disponibilidade de TOTP e a correspondência do emissor com a URL local seguida de `/auth/v1`. A API PostgREST deve expor somente `api`. Não envie a saída da CLI a logs públicos.
3. Um operador autorizado deve provisionar uma conta SQL de execução exclusiva da API local, com LOGIN e INHERIT, sem privilégios elevados, sem objetos próprios, sem privilégios de criação e sem associação a outros papéis além de `vda_gateway`. A migração cria esse papel como NOLOGIN. Nunca use postgres, uma chave administrativa ou uma conexão que ignore RLS no processo da aplicação. Confira os privilégios efetivos antes de liberar o serviço.
4. Separe as variáveis indicadas em `.env.example`. Mantenha no `.env.gateway` ignorado pelo Git os endereços locais, a chave **publicável** local, a URL PostgreSQL de execução restrita e o material privado listado abaixo. Limite a leitura do arquivo ao usuário do servidor. Em `.env.local` inclua apenas os campos `VITE_OFFLINE_PUBLIC_X` e `VITE_OFFLINE_PUBLIC_Y`, necessários também no build. Não compartilhe o arquivo privado com Vite.
5. Em terminais distintos execute `npm run server` e `npm run dev -- --host 127.0.0.1`. A API escuta somente em `127.0.0.1:5271` e o Vite encaminha `/api`. Use a mesma origem configurada em `APP_ORIGIN`. Para o teste com o service worker use `npm run build` e `npm run preview -- --host 127.0.0.1 --port 5173 --strictPort` com a porta livre. O service worker é gerado no build de produção.

### Material de configuração

| Variável | Uso |
| --- | --- |
| `DATABASE_URL` | URI PostgreSQL direta em 127.0.0.1 com conta restrita e senha codificada para URI, sem parâmetros de consulta |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | URL da API e chave no formato publicável do Supabase local |
| `APP_ORIGIN` | Origem exata do front local com IP de loopback e porta |
| `CODE_HMAC_KEY`, `SESSION_COOKIE_KEY`, `SESSION_ENCRYPTION_KEY` | Três chaves independentes de 32 bytes aleatórios cada, fornecidas como 64 caracteres hexadecimais minúsculos |
| `OFFLINE_PRIVATE_JWK` | JWK privada P-256 para ES256, em uma linha, restrita ao servidor |
| `VITE_OFFLINE_PUBLIC_X` e `VITE_OFFLINE_PUBLIC_Y` | Coordenadas públicas em base64url da mesma curva. Nunca incluir a parte privada |

As chaves são responsabilidade do operador autorizado. Não há geração automática na inicialização. Backups, guarda, rotação e separação de chaves devem ser aprovados antes de operar com pessoas reais. A versão atual aceita uma única chave de assinatura de campo identificada por `campo-1` e a versão 1 do HMAC. A troca requer coordenar a renovação das autorizações e preservar pendências.

### Provisionamento assistido

- A titular precisa autorizar individualmente o acesso. O responsável pela identidade usa o fluxo administrativo isolado do Supabase Auth, fora do navegador da aplicação. Vincule uma identidade confirmada a um alias técnico opaco de domínio controlado, sem encaminhamento e sem derivá-lo do código. A pessoa define sua própria senha pelo fluxo seguro do provedor. É necessário verificar a ativação e o cadastro TOTP da titular antes do piloto. A API comum não cria contas e não recebe chave administrativa.
- Registre o UUID retornado pelo Auth em `core.profiles` e a associação em `private.login_directory`. O código é global, com 8 a 20 caracteres ASCII alfanuméricos, em maiúsculas, preservando zeros. `codeDigest` em `server/auth.ts` calcula HMAC-SHA-256 em hexadecimal com a chave exclusiva. Não grave código em claro, senha ou HMAC em logs. Desativar o diretório impede a resolução do login. Em desligamento global desative o perfil e revogue sessões e dispositivos também.
- A criação da propriedade e do vínculo da titular ocorre na mesma transação, por causa da FK diferível. Informe o fuso IANA. Para cada funcionário registre o vínculo individual sem concessões, após autorização e comprovação da identidade. O acesso só é liberado pela titular. Não associar usuários por nome. Se o provisionamento falhar entre Auth e banco, manter a conta desativada até reconciliação.
- Verifique presencialmente o UUID mostrado em **Identificador para autorizar este aparelho**. Registre-o para o usuário em `private.devices` e autorize cada vínculo em `private.device_access` com expiração. O UUID identifica a instalação e não prova posse física. O piloto pressupõe um único usuário por perfil do navegador. A mesma conta pode ter várias propriedades e aparelhos.
- Alterações operacionais do aparelho devem obter o bloqueio da linha `private.sync_heads` da propriedade, incrementar `scope_revision` na autorização, registrar o responsável e impedir reaproveitamento de revisões antigas. Para revogar globalmente marque o dispositivo como revogado e encerre as sessões correspondentes. Nunca reatribua uma fila a outra pessoa.

## Fronteiras de segurança

`POST /api/session` recebe código, senha, aparelho e TOTP quando aplicável. Antes da resolução privada são contabilizados limites por minuto de cinco tentativas por código, trinta por origem de rede e cem no serviço. Não se confia em cabeçalhos de IP encaminhados. O proxy local pode agrupar vários clientes no mesmo IP. Há um piso de tempo de resposta e mensagem comum para recusas. Antes de produção, avaliar diferenças de tempo, política de limpeza das janelas e mitigação contra abuso distribuído.

O servidor cria um cliente Supabase por requisição com persistência desabilitada. Usa `signInWithPassword`, verifica o fator cadastrado, consulta `getUser` no Auth e confere sujeito, emissor, audiência, prazo, nível de garantia e identificador de sessão. O navegador recebe só o identificador opaco em cookie assinado, informações do próprio escopo e token anti-CSRF em memória. O banco guarda o resumo do identificador e o conteúdo cifrado com AES-256-GCM. A sessão é renovada no login por regeneração do identificador. O servidor descarta o refresh token. O prazo absoluto é o menor entre a expiração do JWT e uma hora. O limite de inatividade no servidor é 15 minutos. Exigir novo login limita a exposição enquanto não há rotação concorrente de refresh tokens.

Cookies HttpOnly, SameSite Strict e de sessão com prazo limitado. A exceção de HTTP sem Secure é restrita a loopback neste ambiente. As mutações exigem origem exata, JSON e CSRF após o login. As respostas usam `private, no-store`. A saída invalida a sessão no banco antes de solicitar saída local no Auth. Falha de rede impede garantir revogação remota imediata. Não implantar fora do ambiente local sem HTTPS, cookies Secure, proxy de confiança, CSP, controles de logs e testes de segurança da instalação.

| Rota POST | Condição e efeito |
| --- | --- |
| `/api/sync/handshake` | Valida propriedade, pessoa, instalação, leitura e permissão offline. Assina somente o escopo liberado |
| `/api/sync/push` | Valida contrato estrito, identidade, aparelho e comando. O PostgREST recebe o JWT do usuário |
| `/api/sync/pull` | Exige revisão atual e devolve cópia consistente filtrada por RLS |
| `/api/team` e `/api/team/update` | Titular, AAL2 e sessão iniciada há menos de dez minutos. Controle de revisão impede sobrescrever alteração concorrente |
| `/api/logout` | Encerra a sessão local e solicita revogação ao provedor |

`GET /api/health` informa apenas se a API local responde. Não atesta disponibilidade do banco nem autoriza operações.

## Migrações e integridade

| Versão | Conteúdo |
| --- | --- |
| `20261218000100_acesso.sql` | Perfis ligados a `auth.users`, propriedades, vínculos, catálogo e concessões, dispositivos, diretório, sessões e revisão por propriedade |
| `20261218000200_rebanho.sql` | Registro permanente do animal, eventos e alvos, identificações, lotes, períodos de permanência, movimentos, pesagens, recibos, conflitos e auditoria |
| `20261218000300_politicas.sql` | RLS por propriedade, perfil, sessão, aparelho e permissões. Funções de escopo e propriedades |
| `20261218000400_operacoes.sql` | Transação idempotente de escrita e cópia de campo |
| `20261218000500_equipe.sql` | Listagem restrita da equipe e histórico auditável de concessões e suspensões |
| `20261218000600_sessoes.sql` | Conferência do perfil, inatividade e índice de vencimento |

As 23 tabelas de aplicação usam RLS habilitada e forçada. As tabelas de `core` e `private` não são expostas pelo PostgREST. As funções de privilégio definido fixam o caminho de busca. `vda_acl` verifica acesso, `vda_writer` aplica comandos sob políticas e `vda_gateway` cuida da identificação e sessão. Nenhum desses papéis tem LOGIN ou BYPASSRLS. Um JWT obtido fora do servidor não cria o registro de sessão exigido.

O UUIDv4 é o código permanente do animal. Brinco e chip são intervalos de validade independentes. Chaves compostas incluem propriedade, exclusões GiST impedem períodos sobrepostos e a origem do movimento deve coincidir com a última movimentação. Pesos positivos em kg são decimais, com até três casas. As escritas são fatos com autor, instante e alvo. O servidor não oferece exclusão ou edição direta. A versão do animal avança com pesagem, identificação e movimento.

## Uso em campo e limites

1. Com rede, entre, selecione a propriedade e defina uma frase local forte e independente. Para acesso a animais, conceda `animals.read` e `animals.offline` e, para cadastrar, `animals.create`. Para pesagens acrescente `weights.read`, `weights.offline` e `weights.create` conforme a função. A titular possui acesso implícito. Prepare o aparelho antes do trabalho e confira o prazo.
2. Sem rede, reabra `/campo` na PWA instalada, escolha a impressão do cofre e desbloqueie com a frase. Uma autorização ES256 verificada localmente limita o prazo a 24 horas ou ao vencimento do aparelho, o que ocorrer primeiro. Não serve de login no servidor. Há bloqueio por inatividade local de cinco minutos e proteção básica contra recuo do relógio. Um navegador comprometido ou relógio manipulado ainda é um risco.
3. Cadastro e pesagem usam a mesma fila online e offline. A chave aleatória de dados AES-GCM é protegida por AES-KW com PBKDF2-SHA-256, sal individual e 600 mil iterações. O cofre contém cópia confirmada, autorização, fila e conflitos cifrados. Apenas identificadores opacos e metadados técnicos ficam em claro. A interface deriva a projeção a partir da base e da fila. Uma transação IndexedDB confere a revisão antes de substituir o bloco cifrado. Outra aba não pode sobrescrever uma revisão mais nova.
4. Com sessão aberta use **Sincronizar**. Se abriu o cofre sem rede, bloqueie-o e entre online com a mesma identidade, propriedade e frase. A abertura online envia a fila e confere a cópia atual. Não há envio silencioso em segundo plano. Repetir o envio após perda de resposta preserva `op_id`. O banco serializa por propriedade, verifica autor, aparelho, revisão e versão do agregado e grava efeito, recibo e auditoria na mesma transação. A resposta de sucesso só é aceita com o identificador, sequência e registro confirmados no retorno. O cliente só retira o lote da fila com a gravação local da cópia conferida.
5. Conflitos de versão, duplicidade ou integridade ficam separados para revisão. Dependências ficam retidas e não são aplicadas por cima do fato remoto. A correção supervisionada e a recuperação de pendências após troca de permissão ainda precisam de fluxo próprio. Não limpe o armazenamento para resolver problemas. Uma recusa de acesso no envio bloqueia o cofre, descarta a réplica legível e preserva pendências cifradas. Durante desconexão o servidor não pode revogar imediatamente uma autorização já entregue.

**Adaptação de escala.** Um bloco cifrado e uma cópia integral por propriedade substituem temporariamente as páginas de alterações e confirmações incrementais. Assim, o piloto confirma dependências, dados e sequência em conjunto, sem depender de um cursor incompleto. Limites de 2.000 animais ativos e 5.000 pesagens por cópia. A operação falha se exceder o limite, sem entregar uma lista parcial. O custo de leitura e recifragem cresce com o volume. Adotar paginação consistente, tombstones e confirmação incremental antes de ampliar o piloto.

**Risco de perda local.** IndexedDB não é backup. O navegador pode negar persistência ou descartar armazenamento. A perda do aparelho, da frase ou do perfil pode eliminar dados ainda não confirmados. Conferir fila e conflitos no fim de cada turno. Ainda são necessários teste em dispositivos físicos, política de recuperação, armazenamento sob pressão, revisão de privacidade e acompanhamento de retenção de sessões e registros.

## Reproduzir a validação

- `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` verificam o projeto. Vitest usa PostgreSQL descartável via PGlite com `btree_gist` e contrato mínimo de claims do Auth. Há testes de HTTP com provedores simulados, inclusive o SDK oficial com transporte interceptado, e fila com IndexedDB em memória ligada às RPCs reais das migrações.
- `VDA_PG_BIN=/caminho/para/bin npm run test:postgres` exige PostgreSQL 17 local com `initdb`, `pg_ctl` e `btree_gist`, em usuário sem privilégios de root. Inicializa um diretório descartável privado, sem TCP, aplica migrações, verifica o adaptador SQL restrito, limite e sessão, dois envios concorrentes e revogação. Não utiliza o endereço de banco configurado para a aplicação.
- `CHROMIUM_BIN=/caminho/para/chromium npm run test:pwa` usa Playwright Core e Chromium local. O teste monta build separado com chave efêmera, API simulada na origem de loopback e perfil descartável. Verifica recarga real sem rede, lançamentos offline, reconexão com novo login, larguras de 360, 768 e 1440 px e ausência da API em Cache Storage.
- A validação de ponta a ponta ainda exige a pilha Supabase local real. Confirmar configuração de cadastro e TOTP, sessão e saída, token sem sessão registrada, grants efetivos no PostgREST, duas propriedades, dois aparelhos, queda de conexão durante escrita, expiração e revogação em dispositivo físico. Nenhum teste simulado substitui essa verificação antes de trabalhar com dados reais.
