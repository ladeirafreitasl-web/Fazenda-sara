# Agropecuária Vale das Araras · Refinamento do dashboard 08.3.2

## Para avaliar

Abra a **Visão geral** da demonstração. Em **Aparência**, alterne entre os temas claro e escuro. Em telas pequenas, o botão de aparência fica ao lado do sino. Abra o menu para conferir a marca sobre o preto.

**Rebanho por fase** inicia com 216 animais em cria (45%), 168 em recria (35%) e 96 em engorda (20%). Em **Simular distribuição**, altere Recria para 240 e confira o total de 552 e a participação de 43,5% da fase. **Restaurar** volta às 480 cabeças. A simulação pertence somente à demonstração.

## Identidade

- O arquivo `public/matriz-e-cria.webp` permanece intacto. A gravura recebe tinta musgo por uma matriz de cor SVG. Máscaras graduais nas extremidades, transparência e linhas de relevo mais leves deixam os indicadores em primeiro plano, sem desfoque.
- O anel segmentado e o pinheiro sobre fundo escuro recebem preenchimentos musgo e off-white no SVG transparente. `npm run icons` gera a variante `public/marca-escura.svg` a partir da marca original. As formas, os espaços negativos e os contornos são os mesmos.
- A rosca, as legendas e as barras compartilham as variáveis `--plot-cria` (floresta), `--plot-recria` (musgo) e `--plot-engorda` (oliva). O anel da marca no carvão usa musgo `#697951`. Os textos claros usam off-white. As seleções e os ícones do painel e do caderno de campo compartilham a paleta. As cores de perigo e aviso mantêm a função de alertar.

| Fase | Tema claro | Tema escuro |
| --- | --- | --- |
| Cria · floresta | `#20391B` | `#47774A` |
| Recria · musgo | `#475F37` | `#728457` |
| Engorda · oliva fechado | `#737552` | `#949576` |

Sobre o carvão, a luminosidade das séries aumenta o suficiente para se distinguir do fundo. O teste visual exige contraste de pelo menos 3 para 1 entre cada fase e as superfícies do cartão e da barra.

## Capturas no Chromium

| Janela | Claro | Escuro |
| --- | --- | --- |
| Tablet · 834 × 1112 | [Claro](capturas-08.3.2-refinamento/dashboard-tablet-claro.png) | [Escuro](capturas-08.3.2-refinamento/dashboard-tablet-escuro.png) |
| Tablet horizontal · 1024 × 768 | [Claro](capturas-08.3.2-refinamento/dashboard-paisagem-claro.png) | [Escuro](capturas-08.3.2-refinamento/dashboard-paisagem-escuro.png) |
| Celular · 390 × 844 | [Claro](capturas-08.3.2-refinamento/dashboard-celular-claro.png) | [Escuro](capturas-08.3.2-refinamento/dashboard-celular-escuro.png) |
| Celular compacto · 320 × 640 | [Claro](capturas-08.3.2-refinamento/dashboard-compacto-claro.png) | [Escuro](capturas-08.3.2-refinamento/dashboard-compacto-escuro.png) |
| Computador · 1440 × 980 | [Claro](capturas-08.3.2-refinamento/dashboard-desktop-claro.png) | [Escuro](capturas-08.3.2-refinamento/dashboard-desktop-escuro.png) |
| Menu do tablet | [Claro](capturas-08.3.2-refinamento/menu-tablet-claro.png) | [Escuro](capturas-08.3.2-refinamento/menu-tablet-escuro.png) |
| Menu do celular | [Claro](capturas-08.3.2-refinamento/menu-celular-claro.png) | [Escuro](capturas-08.3.2-refinamento/menu-celular-escuro.png) |
| Menu do celular compacto | [Claro](capturas-08.3.2-refinamento/menu-compacto-claro.png) | [Escuro](capturas-08.3.2-refinamento/menu-compacto-escuro.png) |

As janelas foram emuladas com o relógio fixado ao meio-dia e uma tarefa demonstrativa concluída para mostrar os três estados da agenda. A aparência em aparelhos físicos ainda depende de avaliação.

## Validação técnica

- `npm run lint`, `npm run typecheck`, `npm test` (38 testes em sete arquivos) e `npm run build` passaram.
- `npm run test:visual` compara a variante transparente à marca original, confere as três cores renderizadas por fase e verifica opacidade, máscaras, dimensões, contraste de texto, simulador, navegação, temas, instalação da PWA e recarga sem rede. Use `VDA_SCREENSHOTS=1 npm run test:visual` após a compilação para obter novas capturas.
- Uma medição adicional comparou as cores dos textos dos indicadores aos pixels do fundo renderizado sem o texto em 320, 390, 700, 834, 1024, 1440 e 1920 px. Os menores contrastes encontrados foram 5,06 para 1 no claro e 9,82 para 1 no escuro.
- `npm run test:pwa` verificou a fila de cadastro e pesagem durante a recarga offline, a troca de tema e a simulação em outra aba, com envio após o retorno da rede. O teste usa uma API simulada em perfil descartável. Nenhum banco operacional foi usado.
