# AGROPECUÁRIA VALE DAS ARARAS

Gestão de pecuária de corte em ciclo completo. Antes do desbloqueio, o painel da Agropecuária Vale das Araras apresenta exemplos sintéticos. O HTML de avaliação usa a mesma amostra no dashboard e no Rebanho. Na aplicação, ao desbloquear o cofre autorizado, o painel passa a exibir apenas indicadores da base confirmada. O simulador e as tarefas de demonstração ficam indisponíveis. Na demonstração, a lista de atividades recentes mostra as tarefas concluídas na sessão, da mais recente à mais antiga. Desmarcar uma tarefa também a remove dessa lista. As alterações ficam em memória. Atualizar a página reinicia a demonstração. Os menus Rebanho, Manejo e Administração oferecem acesso à área operacional. Os demais descrevem recursos planejados.

## Etapa 09.1-D · Gestão do ciclo de vida dos lotes

Em **Rebanho → Lotes**, consulte o cadastro, edite os dados, encerre um lote vazio ou reative um lote encerrado. O histórico reúne alterações, justificativas e desempenho por passagem. A prévia começa no painel e usa dados de demonstração. Experimente **Cedro** para ver o bloqueio e **Porteira** para percorrer o ciclo completo.

[Prévia HTML autocontida](galeria/ciclo-lotes/Vale-das-Araras-09.1-D.html) · [ZIP para tablet](galeria/ciclo-lotes/Vale-das-Araras-09.1-D.zip) · [Roteiro funcional](docs/etapa-09.1-d-roteiro.md) · [Capturas](galeria/ciclo-lotes/README.md) · [Relatório técnico](docs/etapa-09.1-d.md) · [Resultados](docs/etapa-09.1-d-resultados.txt)

## Etapa 09.1-C · Refinamento para avaliação

Em **Rebanho → Animais**, a ficha distingue datas exatas e estimadas, nascimento desconhecido e idade aproximada na data de referência. As datas antigas mantêm a precisão não informada. Confira **D-104** para a idade e **D-101** para a evolução do peso e o ganho médio diário. A prévia abre no dashboard e usa apenas dados de demonstração.

[Prévia HTML autocontida](galeria/fichas/refinamento/Vale-das-Araras-09.1-C.html) · [ZIP para tablet](galeria/fichas/refinamento/Vale-das-Araras-09.1-C.zip) · [Roteiro, relatório e testes](docs/etapa-09.1-c-refinamento.md) · [Capturas nos dois temas](galeria/fichas/refinamento/capturas)

## Etapa 09.1-C · Identificações e ficha individual

Abra **Rebanho → Animais** para consultar a ficha. A nova aba **Identificações** registra brinco visual, eletrônico, chip RFID e identificação alternativa. A pesquisa inclui valores anteriores. O código permanente é independente das trocas. A ficha separa o desempenho confirmado das operações pendentes e dos conflitos.

[Relatório e metodologia](docs/etapa-09.1-c.md) · [Prévia para tablet em ZIP](galeria/fichas/Vale-das-Araras-09.1-C.zip) · [Capturas](galeria/fichas)

## Etapa 09.1-B · Rebanho e sincronização

O menu **Rebanho** abre o módulo operacional na aplicação principal. O **Caderno de campo** reúne atalhos. Com a cópia desbloqueada, o botão de nuvem abre a central de sincronização. A conferência de conflitos exige o backend local com a migração aditiva de revisão. O módulo mantém a separação entre o painel demonstrativo e a base autorizada da propriedade.

[Relatório técnico e roteiro de avaliação](docs/etapa-09.1-b.md) · [Baixar prévia HTML em ZIP](galeria/rebanho/Vale-das-Araras-09.1-B.zip) · [Consulta de lotes da 09.1-A](docs/etapa-09.1-a.md)

## Etapa 08.5 · Iconografia consolidada

A opção C, **Fertilidade e fecundação**, é o ícone de Reprodução na navegação institucional. Consulte a [prévia interativa para tablet e as validações](galeria/final/README.md).

O [encerramento técnico da Etapa 08.5](docs/etapa-08.5-encerramento.md) detalha a hachura de **Sem informação**, os testes offline com API simulada e serviços locais reais, as limitações do piloto e a proposta para a próxima etapa.

## Etapa 08.3 · Distribuição do rebanho

No painel, use **Rebanho por fase → Simular distribuição** para digitar quantidades ou ajustá-las com os botões de mais e menos. **Restaurar** recupera os valores iniciais. O caderno de campo usa a mesma visualização somente para leitura dos animais ativos confirmados. Consulte a [galeria e as regras de cálculo](docs/etapa-08.3-painel.md).

## Etapa 08.2 · Aparência e temas

Em **Configurações → Aparência**, escolha **Tema claro** (padrão), **Tema escuro** ou **Automático**. A preferência vale para o painel e o caderno, inclusive offline, e fica salva no navegador separadamente das tarefas de demonstração. Consulte a [galeria de temas e o roteiro de validação](docs/etapa-08.2-temas.md).

## Etapa 08.1 · Identidade visual

[Galeria de telas, arquivos e validação da atualização offline](docs/etapa-08.1.md). As capturas da Etapa 08 ficam preservadas como referência histórica.

## Etapa 08 · Propriedade e rebanho

Na rota `/campo`, o caderno permite cadastrar e editar animais individualmente, registrar grupos, acompanhar pesagens, genealogia, identificações, lotes, entradas e saídas. Os indicadores operacionais usam somente registros confirmados. A configuração administrativa da propriedade exige conexão e segundo fator para salvar.

Consulte o [guia da etapa 08, validação e capturas de tela](docs/etapa-08.md). A [fundação local](docs/fundacao.md) explica as variáveis privadas e o provisionamento assistido.

## Desenvolvimento

Use Node.js 24 e npm 11 no diretório do repositório. O painel de demonstração dispensa conta e variáveis. Para o caderno de campo em `/campo`, siga o [guia da fundação local](docs/fundacao.md).

```sh
npm ci
npm run dev
```

Para validar e servir a versão de produção localmente, execute em sequência.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run preview
```

## Arquitetura

SPA em React e TypeScript estrito, empacotada com Vite. O domínio do painel mantém os exemplos separados da apresentação. Cada módulo futuro deve reunir seus tipos, consultas, regras e testes dentro de features. Encapsule a comunicação com o Supabase em adaptadores para que a interface não dependa do formato das tabelas.

| Caminho | Responsabilidade |
| --- | --- |
| src/main.tsx e src/App.tsx | Entrada, navegação e diálogos acessíveis com Radix |
| src/features/dashboard/ | Painel, gráfico, agenda e dados de demonstração |
| src/components/ui/ | Componentes shadcn/ui adaptados localmente |
| src/lib/utils.ts | Combinação de classes Tailwind |
| src/index.css e components.json | Tokens e configuração do shadcn/ui |
| src/App.test.tsx | Testes de interação com Vitest e Testing Library |
| public/ | Marca, favicon e ícones de instalação |
| vite.config.ts | Alias @, React, Tailwind e PWA |

O símbolo do Vale das Araras é o pinheiro geométrico dentro do anel segmentado de `public/marca.svg`. A navegação em carvão, as ações em verde musgo e as superfícies claras seguem os tokens de `src/index.css`. As fontes Source Serif 4 e DM Sans são servidas localmente via Fontsource.

Use `npm run icons` para gerar a variante de fundo escuro, o favicon e os PNGs a partir da matriz vetorial. Confira o tema em `index.html` e `vite.config.ts` e rode `npm run test:visual` após o build. O ensaio usa Chromium local em perfil temporário.

O menu lateral recolhível vira um diálogo em telas pequenas. Os cartões se adaptam à largura disponível. Preserve foco de teclado, redução de movimento e equivalentes textuais do gráfico em cabeças e percentuais.

## PWA e hospedagem opcional

O build gera o manifesto e um service worker que armazena os arquivos públicos da aplicação. Teste em localhost ou HTTPS. Após a primeira carga e ativação do worker, recarregue sem rede. Para instalar em celular, use a opção de instalação do navegador ou Adicionar à Tela de Início no Safari. A instalação física depende do dispositivo.

Uma hospedagem estática isolada não atende às rotas privadas da aplicação. A fundação desta etapa se restringe a execução local, sem publicação externa.

## Etapa 2 · Projeto de dados, acesso e campo

A etapa de arquitetura é documental. O código individual será resolvido no servidor e o Supabase Auth verificará a senha. A proprietária administrará permissões por propriedade. A proposta de operação offline usa IndexedDB cifrado, fila idempotente e revisão de conflitos.

- [Arquitetura, riscos, limites gratuitos e implantação incremental](docs/arquitetura.md) · [PDF completo](docs/arquitetura.pdf)
- [Diagrama relacional com visão geral e oito áreas](docs/diagrama.md) · [Pranchas em PDF](docs/diagrama.pdf)
- [Modelo de dados, chaves, restrições e índices](docs/modelo-de-dados.md)

## Etapa 3 · Fundação local

A rota `/` mantém a demonstração em memória. A rota `/campo` usa servidor próprio na mesma origem, Supabase Auth, PostgreSQL com RLS e cofre cifrado em IndexedDB. O piloto registra animais e pesagens. O provisionamento de pessoas e aparelhos é assistido e a sincronização exige conferência. Não carregar `demo.ts` no banco.

- [Guia de configuração, segurança, fluxo e limites](docs/fundacao.md)
- [Migrações versionadas](supabase/migrations) e [API local](server)
- [Testes de banco, autenticação, fila e PWA](tests)

A demonstração e os testes automatizados não exigem credenciais reais. Mantenha somente as coordenadas públicas da chave de verificação em `VITE_`.
