# VALE DAS ARARAS

Gestão de pecuária de corte em ciclo completo. O painel da Vale das Araras roda em modo de demonstração local, sem autenticação. Todos os números e tarefas são exemplos sintéticos. A lista de atividades recentes mostra as tarefas concluídas na sessão, da mais recente à mais antiga. Desmarcar uma tarefa também a remove dessa lista. As alterações ficam em memória. Atualizar a página reinicia a demonstração. Os menus Rebanho, Manejo e Administração oferecem acesso à área operacional. Os demais descrevem recursos planejados.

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
| public/ | Ilustração, marca e ícones de instalação |
| vite.config.ts | Alias @, React, Tailwind e PWA |

A marca da Vale das Araras combina uma arara e curvas do relevo em `public/marca.svg`. A paleta está em `src/index.css`. O fundo off-white e os cartões em branco quente dão contraste ao azul-marinho dos títulos, ícones e ações. O azul acinzentado identifica elementos secundários. O amarelo destaca pequenos detalhes da marca, o item ativo e uma das fases do gráfico. A paisagem de boas-vindas e as gravuras dos indicadores são ilustrações e não representam dados geográficos da propriedade.

As fontes Source Serif 4 e DM Sans são servidas localmente via Fontsource. Mantenha imagens e fontes no cache de arquivos públicos da PWA. Ao atualizar a identidade, gere os PNGs de instalação a partir da marca e confira as cores do tema em `index.html` e `vite.config.ts`.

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
