# Diagrama relacional • VALE DAS ARARAS

[Documento técnico](arquitetura.md) · [Dicionário completo](modelo-de-dados.md)

A visão geral destaca o núcleo do rebanho. As oito pranchas seguintes mostram todas as entidades do catálogo. Abra cada figura para ampliar.

**Leitura.** A seta vai da tabela com a chave estrangeira para a tabela referenciada. Cada linha aponta para um registro de destino ou, com `?`, para zero ou um. Vários registros podem apontar para o mesmo destino, salvo unicidade ou PK compartilhada no dicionário. Quando duas funções usam o mesmo destino, a figura agrupa a seta. Linhas tracejadas representam verificações compostas adicionais.

**Escopo.** P inclui a propriedade em toda referência local. G é global, com acesso restrito. PK identifica a chave primária. Um número ao lado do destino indica a prancha externa. Na visão geral, duas setas P destacam o isolamento de fichas e vínculos. As demais FKs de propriedade, os autores técnicos comuns e os campos escalares ficam no catálogo para reduzir cruzamentos. A tabela gerida `auth.users` aparece uma vez.

## 00 · Núcleo do rebanho

Vínculos que preservam o histórico

![00 · Núcleo do rebanho](diagramas/00.svg)

## 01 · Propriedades, identidade e permissões

A conta é única. As permissões e o acesso ao aparelho pertencem à propriedade.

![01 · Propriedades, identidade e permissões](diagramas/01.svg)

## 02 · Identidade animal, genealogia e ciclo

Cada ficha conserva a identidade permanente, mesmo quando o animal troca de propriedade.

![02 · Identidade animal, genealogia e ciclo](diagramas/02.svg)

## 03 · Lotes, pastagens e movimentações

A localização deriva do lote do animal e da ocupação do piquete no instante consultado.

![03 · Lotes, pastagens e movimentações](diagramas/03.svg)

## 04 · Fatos de campo, manejo, pesagem e sanidade

Um evento identifica o autor e a operação. Os animais participantes são registrados no campo.

![04 · Fatos de campo, manejo, pesagem e sanidade](diagramas/04.svg)

## 05 · Reprodução, genética e desmame

A gestação pode ter mais de uma cria. Mãe genética e receptora são papéis distintos.

![05 · Reprodução, genética e desmame](diagramas/05.svg)

## 06 · Nutrição, insumos e estoque

O atendimento de um lote liga a dieta aos insumos e às baixas de estoque.

![06 · Nutrição, insumos e estoque](diagramas/06.svg)

## 07 · Compras, vendas e financeiro

Uma venda liga os itens aos títulos. A baixa referencia o lançamento de partidas dobradas.

![07 · Compras, vendas e financeiro](diagramas/07.svg)

## 08 · Documentos, sincronização e auditoria

O recibo vincula o comando aos efeitos confirmados. O log de sincronização tem retenção própria.

![08 · Documentos, sincronização e auditoria](diagramas/08.svg)
