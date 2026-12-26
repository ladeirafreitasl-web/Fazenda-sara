# Etapa 08.5 · Encerramento técnico

A versão visual aprovada permanece em [9b898a3](https://github.com/ladeirafreitasl-web/Fazenda-sara/commit/9b898a386817b679b877cac167fb7272baa88578). A única mudança visual na aplicação foi o preenchimento de **Sem informação**. A correção usa os tokens existentes de primeiro plano e superfície. Ícones, marca, ilustração, tipografia, temas, degradês e layouts permanecem iguais. Não houve mudança de dados operacionais, backend, migrações, autenticação, permissões ou protocolo de sincronização.

## Gráfico e prévia

Abra a [prévia para tablet](../galeria/final/README.md) e entre em **Caderno de campo → Indicadores**. Uma das seis fichas sintéticas do HTML, D-105, exemplifica a ausência de fase. O painel inicial mantém seu exemplo independente de 480 cabeças e o simulador. A prévia é autocontida e o caderno é somente leitura.

| Gráfico em tema claro | Gráfico em tema escuro |
| --- | --- |
| ![Hachura escura e três verdes sobre fundo claro](../galeria/final/fases-claro.png) | ![Hachura clara e três verdes sobre fundo escuro](../galeria/final/fases-escuro.png) |

A rosca, a legenda e a barra usam hachuras diagonais neutras. O contraste calculado entre a base da hachura e Recria é 2,56:1 no claro e 2,80:1 no escuro. Entre os traços e o fundo da própria hachura, é 18,24:1 e 14,76:1, respectivamente. A textura oferece uma pista adicional à cor.

A verificação continua comparando cada par dos três verdes e o par Recria e Sem informação. Para diferenciar a categoria neutra das demais, o teste verifica também o padrão nas três representações e o contraste interno mínimo de 3:1. Os testes de atualização cobrem o aparecimento da fatia em 25%, sua expansão a 100% e a remoção ao reclassificar os animais. A simulação de Recria de 168 para 240 atualizou o total de 480 para 552 e a restauração voltou a 480.

## Resultados reproduzíveis

Todos os cenários usaram bases descartáveis e perfis de teste. Os requisitos dos binários locais e das portas estão no [guia da Etapa 08](etapa-08.md). O ensaio integrado usou o servidor da aplicação, Supabase Auth, PostgREST e PostgreSQL em loopback.

| Execução | Resultado e alcance |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` | Passaram. 39 testes em 8 arquivos. Build de produção com service worker e 22 recursos no pré-cache. |
| Vitest com PGlite, IndexedDB de teste e adaptadores simulados | Validou políticas SQL, isolamento, negação de escrita, revogação, dependências em conflito e preservação das pendências isoladas quando o acesso se perde. |
| `npm run test:pwa` com **API simulada** | Chromium e service worker reais. Cadastro e pesagem mantidos após recarga offline, troca de tema, reconexão e envio. Nenhuma resposta de API no cache. A verificação de contraste que impedia o encerramento passou nos dois temas. |
| `npm run test:postgres` com **PostgreSQL nativo** e contrato local de Auth | Dois envios simultâneos do mesmo cadastro geraram um animal e recibos idênticos. Duas identidades com aparelhos distintos disputaram a mesma versão. O banco preservou a pesagem de 310,250 kg e registrou um único conflito para 311,000 kg mesmo com reenvio. Recusou a pesagem sem a concessão necessária, a revisão antiga após retirada da permissão e a sessão revogada. |
| `VDA_BROWSER=1 npm run test:live` com **API, Auth, PostgREST e PostgreSQL reais locais** | Cadastro público bloqueado, senha e segundo fator verificados, isolamento por propriedade e negação após saída. O Chromium restaurou as sete pendências depois de encerrar o processo e reabrir offline. Na reconexão, o teste descartou uma resposta após a gravação real. O reenvio devolveu o mesmo recibo. A consulta SQL final confirmou quatro animais, um deles baixado, seis versões de ficha, uma movimentação e uma pesagem. |
| `npm run test:visual` | Claro padrão, escuro persistente, automático, troca de abas, responsividade, instalação e reabertura da PWA no Chromium. |
| `node galeria/gerar.mjs --final` e `node galeria/previa/verificar.mjs --final` | HTML com rede desligada em oito dimensões por tema, incluindo navegação, agenda, simulador e os quatro segmentos no caderno. O ZIP foi conferido byte a byte contra o HTML após extração. |

O turno offline incluiu um cadastro individual, três inclusões coletivas, edição do brinco de T-101 para T-110, movimentação e pesagem. A segunda abertura ocorreu com o mesmo perfil e sem rede. Após desbloquear a cópia local, o teste verificou o brinco e o peso. Na volta da rede, houve nova autenticação e sincronização. A falha de transporte foi induzida pelo navegador. O servidor de integração processou o comando normalmente.

## Limites

- O HTML foi carregado em memória no navegador sem rede e também pela porta local 5173 com HTTP 200, seguido de navegação offline. A política do Chromium do Cloud bloqueou o protocolo `file://` com `ERR_BLOCKED_BY_ADMINISTRATOR`. A abertura direta por arquivo no tablet físico ainda requer conferência.
- O ensaio local cobre reinício do navegador. Ainda falta o piloto com dois usuários em dois aparelhos físicos, reinício do aparelho e conexão rural intermitente. As duas identidades do teste SQL são controladas. Não houve acesso a produção.
- Continuam os [limites do piloto](etapa-08.md), inclusive renovação do acesso local em até 24 horas e conferência de conflitos sem mesclagem automática. Preservar o armazenamento local até conciliar o turno.

## Etapa 09 · Revisão do planejamento, sem implementação

O [plano incremental original, seção 7](arquitetura.md#7-entregas-incrementais-e-critérios-de-saída) enumera entregas por ordem técnica. Ele não define uma etapa expressamente numerada 09. A proposta abaixo deriva das entregas 3 e 4 e das seções 2 a 5 do [modelo de dados](modelo-de-dados.md). A delimitação depende da autorização da proprietária.

- **Escopo proposto.** Completar as lacunas de lotes, localização e histórico de movimentações, aproveitando as fichas e a filiação existentes. O mesmo bloco do plano prevê reprodução, genealogia e sanidade. Definir quais desses fluxos entram na primeira entrega antes da implementação.
- **Dependências.** Validar o piloto de dois usuários e dois aparelhos, confirmar regras de localização, filiação, parto e carências sanitárias, delimitar permissões por ação e propriedade e manter compatibilidade com revisões e filas anteriores.
- **Critérios de aprovação.** Reconstruir a situação em uma data passada, impedir intervalos incompatíveis e ciclos genealógicos, gravar parto e nascimento em uma única transação, respeitar carências e manter a trilha de correções e saídas. Exigir isolamento por propriedade, rejeição de operações não autorizadas e reconciliação offline sem perda ou duplicidade.
