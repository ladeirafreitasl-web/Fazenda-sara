# Etapa 08.5 · Iconografia consolidada

[Baixar a prévia interativa em ZIP](Vale-das-Araras-08.5-Consolidada.zip) · [Menu no tema claro](menu-celular-claro.png) · [Ficha no tema escuro](ficha-escuro.png)

Extraia o HTML e abra-o no navegador do tablet. Para conferir a opção C, abra **Menu → Reprodução** ou **Caderno de campo → Rebanho → ficha de um animal → Reprodução**. Use **Configurações → Aparência** para alternar o tema. O módulo continua identificado como planejado.

A prévia abre diretamente no painel. Ela inclui a marca, os estilos, as fontes, os ícones, os componentes da interface e as amostras locais. O caderno é de demonstração e somente leitura. O arquivo não usa credenciais, não se conecta à API e não acessa o cofre nem a fila do aparelho. O navegador pode salvar a preferência de aparência.

## Implementação

O desenho **Fertilidade e fecundação** aprovado na [comparação de quatro conceitos](../reproducao/README.md) passou a ser o SVG padrão de `silhuetas.reproducao`. O menu e o cabeçalho do módulo usam 28 px. A ficha usa 20 px. O teste `tests/reproducao.test.tsx` compara o desenho de produção com a opção C da galeria. A aplicação não depende da galeria para renderizá-lo.

Para gerar o HTML em `.npm-cache/final085/previa/index.html` e verificar a navegação sem rede, execute na raiz do repositório com Chromium disponível.

```sh
npm run build
node galeria/gerar.mjs --final
node galeria/previa/verificar.mjs --final
```

## Validação

- ESLint, TypeScript, 39 testes automatizados, build de produção e `npm run test:visual` passaram. O Chromium instalou e abriu a PWA, recarregou o painel offline e preservou a escolha do tema após reiniciar.
- O HTML foi testado com rede desligada em oito dimensões, nos temas claro e escuro. O verificador conferiu o mesmo SVG no menu, na janela do módulo e na ficha, além da navegação, do simulador, da agenda e do bloqueio de gravação. O ZIP contém o mesmo HTML servido na porta 5173.
- `npm run test:pwa` com API simulada passou, inclusive na verificação de contraste. O backend local com Auth, PostgREST e PostgreSQL reais também passou no ensaio de fechamento e reabertura offline, perda de resposta e reenvio. Veja os [resultados e limites do encerramento](../../docs/etapa-08.5-encerramento.md).

Para conferir a hachura de **Sem informação**, abra **Caderno de campo → Indicadores**. Uma das seis fichas sintéticas do HTML está sem fase. O painel inicial mantém o exemplo com 480 animais. [Ver tema claro](fases-claro.png) · [Ver tema escuro](fases-escuro.png)
