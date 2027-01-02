# Vale das Araras · Roteiro de avaliação da 09.1-D

[HTML interativo](../galeria/ciclo-lotes/Vale-das-Araras-09.1-D.html) · [ZIP para tablet](../galeria/ciclo-lotes/Vale-das-Araras-09.1-D.zip) · [Capturas](../galeria/ciclo-lotes/README.md) · [Relatório técnico](etapa-09.1-d.md)

## Como abrir

Extraia o ZIP. Abra o único arquivo HTML em um navegador que permita JavaScript em arquivos locais. O visualizador de anexos pode bloquear a interação. A tela inicial é o dashboard com seis animais de demonstração. No menu, abra **Rebanho → Lotes**.

Todos os dados desta prévia são fictícios. As alterações de negócio duram até recarregar o arquivo. O botão **Simular confirmação** aplica na memória as operações de lotes pendentes. A nuvem com quatro conflitos contém exemplos anteriores para conferência. Nenhum dado é enviado à fazenda. Use somente dados fictícios.

## Percurso sugerido

| Passo | Ação | Resultado esperado |
| --- | --- | --- |
| 1 | Abra **Filtros** e alterne entre todos, ativos e encerrados. | A amostra inicial tem quatro lotes, três ativos e **D04 · Baixada** encerrado. |
| 2 | Selecione **Ativos**, finalidade **Terminação**, categoria **Bois** e fase do lote **Engorda**. Pesquise `D03`. | Aparece **Porteira**. A fase dos animais é um filtro independente. Toque em **Limpar filtros**. |
| 3 | Abra **D01 · Cedro** e toque em **Encerrar lote**. | O aviso aponta quatro animais vinculados e bloqueia a confirmação. Volte à visão geral e confira os animais. |
| 4 | Volte a **Todos os lotes** e abra **D03 · Porteira**. Abra **Dados do lote** e anote o código, o identificador e a versão. | O lote está ativo, vazio e na versão 1. |
| 5 | Toque em **Editar lote**. Tente salvar o nome `cedro` com espaços nas extremidades. Em seguida, use **Porteira Norte**, altere a finalidade e registre uma observação. | A primeira tentativa avisa sobre o nome em uso. A segunda exibe a proposta pendente e mantém o nome confirmado. |
| 6 | Toque em **Simular confirmação**. Confira os dados e a aba **Histórico**. | O nome muda, a versão passa para 2 e as chaves permanecem iguais. O histórico compara os valores anteriores e posteriores. |
| 7 | Em **Visão geral**, escolha **Encerrar lote**. Tente confirmar sem motivo e depois sem marcar a confirmação. Preencha os dois requisitos e confirme. | O lote segue ativo com encerramento pendente. Após **Simular confirmação**, aparece encerrado, na versão 3, sem indicadores operacionais. |
| 8 | Em **Histórico**, expanda **Pesagens** na passagem de **D-106**. Consulte também **Movimentações**. | A entrada e a saída permanecem visíveis. A amostra tem 481 kg e 501 kg separados por 25 dias, com GMD de 0,800 kg/dia. |
| 9 | Em **Visão geral**, toque em **Reativar lote**. Informe o motivo, confirme e simule a confirmação. | O lote fica ativo na versão 4, sem integrantes. A abertura, a edição, o encerramento, a reativação e a passagem anterior continuam acessíveis. |
| 10 | Em **Configurações de aparência**, alterne entre claro, escuro e automático. Gire o tablet. | Confira leitura dos nomes, avisos, campos e justificativas, inclusive em orientação horizontal. |

## Outros cenários

- Na central de sincronização, use **Simular sem rede**. Salve uma edição de lote. O botão de confirmação fica indisponível até **Simular reconexão**. Para começar outra avaliação, recarregue a página ou use **Restaurar cenários**.
- Para avaliar um conflito de nome na reativação, edite **Baixada** enquanto encerrado e dê a ele o nome **Cedro**. Simule a confirmação e tente reativá-lo. O nome já está em uso por um lote ativo. Edite o nome novamente, confirme a edição e tente reativar.
- Em **Cedro**, anote a composição, edite apenas a categoria ou fase do lote e simule a confirmação. As fichas e a composição por fase dos animais devem permanecer iguais.

## O que observar no futuro piloto físico

A persistência após fechar o aplicativo e as disputas entre aparelhos pertencem à PWA com servidor. O HTML serve à avaliação visual e funcional em memória. Os [testes locais](etapa-09.1-d-resultados.txt) cobriram essas situações com o aplicativo e os serviços reais em ambiente descartável.

No piloto ainda pendente, registrar o modelo do aparelho, o navegador, a legibilidade ao sol, a facilidade de toque, a orientação e o comportamento após perda e retorno do sinal. Anotar em qual passo ocorreu qualquer divergência, com o resultado observado e o esperado. Esta entrega termina na 09.1-D.
