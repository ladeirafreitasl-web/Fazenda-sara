# Agropecuária Vale das Araras · Identidade visual 08.4

Base visual [08.3.2](etapa-08.3.2-refinamento.md), commit `87aad7e`. A composição, a navegação, os dados e as operações de campo permanecem iguais.

## Marca e gravura

[Marca no tema claro](capturas-08.4-identidade/marca-claro.png) · [Marca no tema escuro](capturas-08.4-identidade/marca-escuro.png)

- O anel e as duas partes do pinheiro compartilham um único preenchimento verde-musgo. A marca usa `#42593A` sobre o off-white e `#566C46` no menu, no login e no cabeçalho escuro. Os seis traçados, os contornos e os espaços transparentes foram conferidos contra a versão anterior.
- `npm run icons` produz a variante para fundo escuro, o favicon e os [ícones de instalação](../public/icon-512.png). Os dois SVGs institucionais preservam a transparência. Os ícones de instalação conservam a base off-white e as margens existentes.
- A opacidade da gravura subiu de 57% para 62% no claro e de 41% para 47% no escuro. A matriz de cor aumenta o contraste interno dos traços. A imagem original, as máscaras e o degradê da paisagem permanecem intactos.

## Rebanho por fase

| Fase | Tema claro | Tema escuro |
| --- | --- | --- |
| Cria · floresta | `#1C301B` | `#50704D` |
| Recria · musgo | `#42593A` | `#6C815D` |
| Engorda · oliva acinzentado | `#6D755F` | `#909780` |

Cada cor vale para a fatia, a legenda e a barra. O grafite das superfícies passou de `#20221E` para `#1C1E1B` para manter contraste mínimo de 3 para 1 com Cria. Para conferir as proporções na demonstração, alterne os temas em **Aparência**, abra **Simular distribuição**, altere Recria de 168 para 240 e use **Restaurar**. O total deve passar de 480 para 552 e voltar para 480.

## Capturas da demonstração

| Vista | Claro | Escuro |
| --- | --- | --- |
| Tablet · 834 × 1112 | [Claro](capturas-08.4-identidade/dashboard-tablet-claro.png) | [Escuro](capturas-08.4-identidade/dashboard-tablet-escuro.png) |
| Tablet horizontal · 1024 × 768 | [Claro](capturas-08.4-identidade/dashboard-paisagem-claro.png) | [Escuro](capturas-08.4-identidade/dashboard-paisagem-escuro.png) |
| Celular · 390 × 844 | [Claro](capturas-08.4-identidade/dashboard-celular-claro.png) | [Escuro](capturas-08.4-identidade/dashboard-celular-escuro.png) |
| Celular compacto · 320 × 640 | [Claro](capturas-08.4-identidade/dashboard-compacto-claro.png) | [Escuro](capturas-08.4-identidade/dashboard-compacto-escuro.png) |
| Computador · 1440 × 980 | [Claro](capturas-08.4-identidade/dashboard-desktop-claro.png) | [Escuro](capturas-08.4-identidade/dashboard-desktop-escuro.png) |
| Menu do tablet | [Claro](capturas-08.4-identidade/menu-tablet-claro.png) | [Escuro](capturas-08.4-identidade/menu-tablet-escuro.png) |
| Menu do celular | [Claro](capturas-08.4-identidade/menu-celular-claro.png) | [Escuro](capturas-08.4-identidade/menu-celular-escuro.png) |
| Menu compacto | [Claro](capturas-08.4-identidade/menu-compacto-claro.png) | [Escuro](capturas-08.4-identidade/menu-compacto-escuro.png) |
| Login no celular | [Claro](capturas-08.4-identidade/login-celular-claro.png) | [Escuro](capturas-08.4-identidade/login-celular-escuro.png) |

O Chromium emulou as dimensões indicadas. As capturas do painel usam uma tarefa demonstrativa concluída e o relógio fixado ao meio-dia para mostrar os estados da agenda.

## Verificação

- `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` passaram. A suíte executou 38 testes.
- `npm run test:visual` verificou o contraste da marca e do gráfico, as cores do pinheiro nos recursos gerados, a transparência dos SVGs, o simulador, os temas e a instalação da PWA. A variável `VDA_SCREENSHOTS=1` habilita as capturas do painel. O login foi conferido separadamente em `/campo`.
- Em sete larguras de 320 a 1920 px, a medição adicional do contraste dos textos dos indicadores sobre o fundo renderizado encontrou mínimos de 5,51 para 1 no tema claro e 9,82 para 1 no escuro.
- `npm run test:pwa` verificou recarga sem rede, preservação da fila de cadastro e pesagem e envio na reconexão com uma API simulada, em perfil isolado. A verificação em dispositivo físico continua pendente.
