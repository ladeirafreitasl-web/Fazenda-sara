# Reprodução · Quatro conceitos para a Etapa 08.5

[Baixe a prévia em ZIP](avaliacao/Vale-das-Araras-08.5-Reproducao.zip), extraia o HTML e abra-o no navegador. O arquivo inclui todos os recursos para uso offline. A demonstração usa o caderno em modo de leitura e não acessa dados operacionais.

Toque em uma opção e em **Ver no menu** para avaliá-la a 28 px. Em telas menores, feche o menu e toque em **Comparar opções** para voltar aos desenhos ampliados. O botão de lua ou sol alterna o tema. Os botões **A**, **B**, **C** e **D** também trocam o ícone diretamente na demonstração. Ao reabrir o arquivo, a seleção volta a A.

| Conceito              | Desenho                                                      | Menu lateral                  |
| --------------------- | ------------------------------------------------------------ | ----------------------------- |
| A · Genética          | Dupla hélice de DNA com duas fitas em diagonal.              | [Ver A](avaliacao/menu-A.png) |
| B · Reprodução bovina | Cornos uterinos simétricos e ovários em oliva.               | [Ver B](avaliacao/menu-B.png) |
| C · Fertilidade       | Fecundação representada pela aproximação dos gametas.        | [Ver C](avaliacao/menu-C.png) |
| D · Reprodução animal | Símbolo feminino integrado ao contorno de uma cabeça bovina. | [Ver D](avaliacao/menu-D.png) |

[Claro](avaliacao/comparacao-claro.png) · [Escuro](avaliacao/comparacao-escuro.png) · [Tablet](avaliacao/tablet.png) · [Celular](avaliacao/celular.png)

## Verificação da prévia

Os SVGs em `variantes.tsx` usam o provedor `Amostras` exclusivamente para `reproducao`. A seleção nesta galeria é temporária. A opção C foi aprovada e incorporada à [versão consolidada](../final/README.md). Para gerar e verificar a prévia, execute os comandos na raiz do repositório.

```sh
npm run build
node galeria/gerar.mjs --reproducao
node galeria/reproducao/verificar.mjs
```

O teste carrega `.npm-cache/reproducao085/previa/index.html` em memória no Chromium sem rede e confere as quatro opções, o tamanho no menu e a preservação dos outros 12 ícones nos dois temas e em cinco dimensões de tela. Para usar outro executável do Chromium, defina `CHROMIUM_BIN`.
