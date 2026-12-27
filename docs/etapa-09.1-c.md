# Agropecuária Vale das Araras · Etapa 09.1-C

Base `32a6588`. A etapa B está encerrada tecnicamente. Permanecem as limitações do piloto em campo e a necessidade de autorização separada para qualquer implantação.

## Diagnóstico e contrato

O [dicionário](modelo-de-dados.md), a [arquitetura](arquitetura.md), o [planejamento](etapa-09.1-planejamento.md) e as migrações já previam o UUID permanente, identificações com vigências, versões de ficha, eventos, permissões e recibos. O cadastro individual e coletivo, consulta por códigos antigos, cálculo de pesos dos lotes, cofre e resolução pela titular foram reaproveitados. O contrato anterior permitia a reutilização após o fim da vigência. Não distinguia perda, dano, marca principal e brinco eletrônico.

A [migração autorizada](../supabase/migrations/20261228000100_identificacoes.sql) é para testes em bancos locais descartáveis. Não houve alteração de produção. Preserva dados e amplia os tipos admitidos. A tabela `core.identification_changes` guarda uma linha por evento de identificação com chave composta por propriedade e evento, versão única por animal e vínculo obrigatório com o evento daquele animal. RLS forçada, sem escrita direta pelo cliente. O comando estendido verifica sessão, dispositivo, propriedade, revisão, permissões, versão e valor vigente. Na mesma transação fecha ou inicia a vigência aplicável, registra o evento, a revisão, a autoria e o recibo. A decisão de conflito permanece na central da etapa B.

O bloqueio por propriedade serializa as escritas. A verificação antes da inserção reserva o valor na propriedade em todos os tipos, inclusive em cadastros antigos e encerrados. Duplicações históricas preexistentes não são apagadas. Vigora uma identificação por tipo por vez. Mantém-se o limite técnico preexistente de 48 caracteres de A a Z, dígitos, hífen ou sublinhado. Não há máscara numérica nova. O adaptador de entrada conserva zeros e normaliza letras. Não há conexão com leitores RFID.

A marca principal é a última seleção explícita de tipo ainda vigente. Uma substituição conserva a preferência. Perda ou dano encerram a marca. Na ausência de preferência, exibe-se primeiro o brinco visual ou a primeira identificação vigente. Sem identificação, a ficha continua disponível por UUID. O código abreviado é apenas uma pista visual.

O endpoint `/api/sync/animals` usa a nova cópia `api.animal_snapshot`. A titular pode conferir o identificador do responsável, os funcionários veem o próprio e os demais ficam ocultos. Dados adicionais são opcionais em cópias anteriores. Atualizar banco, API e PWA em conjunto antes de habilitar os novos tipos em ambiente operacional. Clientes antigos podem recusar os novos tipos. Nunca limpar filas para atualizar. O limite adicional é de 10.000 eventos de identificação por cópia, com recusa de cópia parcial.
