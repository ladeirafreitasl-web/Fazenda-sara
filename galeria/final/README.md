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
- `npm run test:pwa` usou uma API simulada. O cadastro e a pesagem sobreviveram à recarga offline e à troca de tema. O envio de ambos foi verificado na reconexão. O teste interrompeu na verificação de contraste do gráfico operacional entre Recria e Sem informação, em `tests/pwa.ts:229`. A [pendência anterior](../previa/README.md) permanece. A paleta e os critérios do teste foram preservados.
