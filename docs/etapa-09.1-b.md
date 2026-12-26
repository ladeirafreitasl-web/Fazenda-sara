# Agropecuária Vale das Araras · Etapa 09.1-B

A entrega parte de `01cefdb` e está na branch `vale-das-araras/etapa-09.1-b`. O primeiro commit, `150e346`, integra a navegação. O segundo reúne a central, o registro da decisão, os testes e o material para avaliação. A Etapa 09.1-C continua fora do escopo.

## Avaliação no tablet

[Baixar a prévia HTML em ZIP](../galeria/rebanho/Vale-das-Araras-09.1-B.zip). Extraia o arquivo e abra o HTML em um navegador que permita JavaScript local. Ele inicia no dashboard. Não exige credenciais, APIs, instalação ou conexão com a propriedade.

1. Abra o menu e escolha **Rebanho**. A visão geral dá acesso a Animais, Lotes, Pesagens e Movimentações. Consulte o brinco D-101, abra a ficha, volte ao painel e retorne ao Rebanho para conferir a preservação do estado.
2. Em **Lotes**, abra Cedro e consulte os integrantes. Na área de Movimentações, combine identificação, período e tipo. Confira também os atalhos do **Caderno de campo**.
3. Toque na nuvem do cabeçalho. Há quatro propostas para comparar com a base de exemplo. Abra a pesagem D-104, a transferência D-106, a edição D-101 e o brinco duplicado D-102.
4. Use **Simular sem rede**. A decisão fica indisponível. Acione **Simular reconexão**, informe o motivo e escolha **Simular decisão**. Confira a proposta original em **Decisões registradas**. Use **Restaurar cenários** para repetir.
5. Alterne a aparência pelo cabeçalho. O modo automático acompanha o dispositivo.

A prévia combina a demonstração já existente do painel com uma amostra independente de seis animais para as consultas. Seus totais têm universos diferentes. Os formulários operacionais são de avaliação. A simulação roda em memória até recarregar. A preferência visual pode ficar salva no navegador. A geração exclui os módulos da API real e do cofre. A política do arquivo bloqueia conexões e envio de formulários.

| Capturas em Chromium | Tema claro | Tema escuro |
| --- | --- | --- |
| Painel, 1.280 px | [Abrir](../galeria/rebanho/painel-claro.png) | [Abrir](../galeria/rebanho/painel-escuro.png) |
| Rebanho, 834 px | [Abrir](../galeria/rebanho/rebanho-claro.png) | [Abrir](../galeria/rebanho/rebanho-escuro.png) |
| Central, 834 px | [Abrir](../galeria/rebanho/central-claro.png) | [Abrir](../galeria/rebanho/central-escuro.png) |
| Central, 390 px | [Abrir](../galeria/rebanho/central-celular-claro.png) | [Abrir](../galeria/rebanho/central-celular-escuro.png) |
| Integrantes, 390 px | [Abrir](../galeria/rebanho/integrantes-claro.png) | [Abrir](../galeria/rebanho/integrantes-escuro.png) |
| Movimentações, 390 px | [Abrir](../galeria/rebanho/movimentos-claro.png) | [Abrir](../galeria/rebanho/movimentos-escuro.png) |

## Integração operacional

O menu usa `#painel`, `#rebanho` e `#campo` na mesma aplicação. A rota técnica `/campo` continua disponível. A interface compartilhada em `App`, `Navigation`, `Field` e `Workspace` mantém o estado das consultas durante a navegação na sessão. O atalho do caderno abre os formulários existentes. Não há nova regra de classificação ou cálculo.

O dashboard principal conserva o rótulo de demonstração. A base operacional fica no Rebanho após autenticação ou desbloqueio de uma cópia autorizada. Os indicadores usam a base confirmada. A fila é identificada separadamente. A consulta de movimentos respeita o fuso já configurado ou indica UTC.

## Sincronização e conferência

O diagnóstico identificou que o sistema já possuía cofre cifrado, permissões por dispositivo, versões, recibos idempotentes, histórico e bloqueio por propriedade. O recibo de conflito não registrava a proposta completa nem uma decisão auditável. A [migração aditiva](../supabase/migrations/20261227000100_conferencia.sql) foi autorizada e testada **somente em bancos locais descartáveis**. Não foi aplicada em produção.

- A central mostra conexão, última sincronização confirmada no aparelho, pendências, processamento, falhas, conflitos e até 50 recibos recentes. O contador de confirmações é local e começa com a nova versão. Uma mudança de revisão de acesso reinicia a contagem.
- O envio reaproveita o identificador original. O cliente retira o lote da fila cifrada depois de conferir recibos e a cópia confirmada. Interrupções mantêm o lote disponível para reenvio. Conflitos de cadastro impedem o envio indevido de registros dependentes, inclusive lote de destino e filiação.
- A API exige sessão e proteção contra requisições forjadas. O PostgreSQL revalida propriedade, dispositivo, versão de acesso e permissões com RLS. A proposta se vincula ao recibo pelo identificador e pela verificação do conteúdo. Uma dependência recusada gera recibo próprio sem executar o comando dependente.
- Funcionários consultam as próprias propostas no aparelho e na revisão de acesso autorizados. A proprietária acessa as propostas de sua propriedade. A tela identifica usuários pelo código de autoria disponível, sem importar o diretório de pessoas. Certos registros do retrato atual não trazem o autor da última alteração. A central evita atribuí-los por inferência.
- **Revisar depois** mantém o conflito aberto. **Manter versão do servidor** exige proprietária online, acesso válido, fila local conferida e justificativa. O servidor bloqueia a revisão da propriedade na transação e exige a mesma sequência que foi exibida. Uma alteração concorrente exige nova leitura. O original, a decisão e o evento de auditoria permanecem vinculados. Uma correção posterior usa os formulários e as validações normais.
- A recusa de acesso bloqueia a leitura do cofre e preserva as pendências cifradas. Uma operação de outra revisão de acesso não é reatribuída. A reutilização de um identificador com outro conteúdo exige conferência de segurança. Não há opção para forçar gravação.

## Validações executadas

| Verificação | Resultado |
| --- | --- |
| ESLint, TypeScript da aplicação e da galeria, build | Passaram. O Vite descartou anotações de otimização do Zod. O build gerou a PWA com 22 arquivos no pré-cache. |
| Vitest | 54 testes em 11 arquivos. Inclui contratos, cálculos existentes, permissões, RLS, fila e revisão. |
| API simulada e IndexedDB de teste | 500 operações, relógio avançado 12 horas, quatro interrupções incluindo a leitura final, reaberturas e reenvios. Foram confirmados 500 registros únicos. A autorização expirada foi recusada. |
| PWA com API simulada | Chromium carregou a aplicação offline, registrou animal e pesagem, voltou a sincronizar e não armazenou respostas da API no cache. |
| PGlite e identidades de teste | Duas cópias cifradas e outra propriedade. Ordens de envio invertidas, edição, baixa, pesagens, transferências incompatíveis, brinco e código de lote repetidos, dependências, revogação, decisão desatualizada e resposta perdida. |
| PostgreSQL nativo com identidade de teste | Migrações, permissões, reenvios concorrentes e revogação. Duas decisões concorrentes produziram uma confirmação e uma recusa. A repetição idêntica conservou uma única decisão e auditoria. |
| Backend local real | PostgreSQL, Supabase Auth, PostgREST, API e Chromium. Dois contextos e dois usuários distintos lançaram pesagens offline sobre o mesmo animal. O banco confirmou uma pesagem, uma proposta original, uma decisão da titular e um evento de auditoria. A revogação com nova pesagem pendente devolveu HTTP 403 e bloqueou o cofre. |
| Reabertura com backend real | Sessão com segundo fator, cadastros, edição, movimentação e pesagem. Sete pendências preservadas depois de fechar e reabrir o navegador offline. Perda de resposta depois da gravação, reenvio com o mesmo recibo e contagens finais sem duplicação. |
| HTML isolado | Chromium sem rede, controles táteis, dez larguras entre 320 e 1.440 px, claro e escuro, preferência automática, filtros, ficha, retorno, atalhos e quatro propostas. Sem estouro horizontal nas áreas verificadas. A verificação de texto em fundos sólidos da central encontrou mínimos de 5,59:1 e 6,72:1. O ZIP foi descompactado e comparado byte a byte. |

Para reproduzir a validação, execute na raiz com as dependências do repositório. Os testes nativos usam os binários locais indicados por `VDA_PG_BIN`, `VDA_AUTH_BIN` e `VDA_REST_BIN`. As execuções de `test:live` usam as mesmas portas e devem ser sequenciais.

```sh
npm run lint
npm run typecheck
node_modules/.bin/tsc -p galeria
npm test
npm run build
node galeria/gerar.mjs --integrada
node_modules/.bin/tsx tests/integrated-preview.ts
npm run test:pwa
npm run test:postgres
VDA_PAIR=1 npm run test:live
VDA_BROWSER=1 npm run test:live
```

## Limites e próximos controles

- O Chromium gerenciado do Cloud bloqueou a navegação direta em `file://` com `ERR_BLOCKED_BY_ADMINISTRATOR`. Os testes carregaram os mesmos bytes do HTML em memória e por resposta interceptada, sem rede. A abertura no tablet físico e a rotina real em campo seguem pendentes.
- A sincronização é iniciada pelo usuário ou na abertura autenticada. Ao reabrir só com a frase local, é necessário renovar a sessão online para enviar. O servidor só consegue aplicar uma revogação no aparelho desconectado no próximo contato. A cópia depende do prazo assinado, de até 24 horas. Não apagar dados do navegador enquanto houver pendências.
- O teste de 500 operações mediu a fila com transporte simulado. Não é uma medição de capacidade do backend nem de conectividade em campo. Permanecem os limites da cópia integral. O histórico de conferência é consultado por propriedade e pode exigir paginação no servidor com o crescimento do volume.
- A migração é pré-requisito do novo fluxo no ambiente operacional. Sua aplicação fora dos testes locais precisa de autorização específica. Nenhum serviço pago ou hospedagem externa foi ativado.
