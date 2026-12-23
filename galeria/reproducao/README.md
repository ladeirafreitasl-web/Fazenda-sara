# Reprodução · Prévia 08.5

[Baixe o HTML em ZIP](avaliacao/Vale-das-Araras-08.5-Reproducao.zip), extraia o arquivo e abra-o no navegador. A demonstração é autocontida, usa a amostra de leitura do caderno e não acessa dados operacionais.

Selecione uma opção e toque em **Ver no menu**. Feche o menu em telas menores e use **Comparar opções** para reabrir a comparação ou os botões **A**, **B** e **C** para alternar diretamente. O botão de lua ou sol alterna o tema. A escolha do desenho é temporária e começa em A.

| Opção               | Composição                                                              | Menu a 28 px                  |
| ------------------- | ----------------------------------------------------------------------- | ----------------------------- |
| A · Perfil clássico | Matriz à direita e bezerro em oliva, sob o ventre.                      | [Ver A](avaliacao/menu-A.png) |
| B · Passo aberto    | Matriz à esquerda e bezerro em primeiro plano, com as pernas afastadas. | [Ver B](avaliacao/menu-B.png) |
| C · Cabeça baixa    | Matriz com a cabeça inclinada e bezerro voltado na mesma direção.       | [Ver C](avaliacao/menu-C.png) |

[Claro](avaliacao/comparacao-claro.png) · [Escuro](avaliacao/comparacao-escuro.png) · [Celular](avaliacao/celular.png)

A prévia usa o provedor `Amostras` apenas para `reproducao`. Os desenhos estão em `variantes.tsx`. Nenhum foi incorporado à aplicação. Para reproduzir a avaliação, execute na raiz do repositório

```sh
npm run build
node galeria/gerar.mjs --reproducao
node galeria/reproducao/verificar.mjs
```

O HTML é gerado em `.npm-cache/reproducao085/previa/index.html`. O teste carrega o arquivo em memória no Chromium sem rede e confere as três opções e os outros 12 ícones nos dois temas e em cinco dimensões de tela. Para usar outro executável do Chromium, defina `CHROMIUM_BIN`.
