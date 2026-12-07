# Especificação — "Ações no grupo" vira o controle de estoque das dinâmicas

Status: **aprovada para implementação** (alinhada em conversa em 07/12/2026). Nada implementado ainda.

## 1. Objetivo

Substituir o caderno das dinâmicas do grupo de WhatsApp por um controle dentro do painel:
baixa automática de estoque ao lançar o pedido, bloqueio quando não há unidades,
conferência rápida de pagamento/entrega e cálculo de custo e lucro. Uso principal: celular, durante a dinâmica.

## 2. Como a dinâmica funciona (contexto do negócio)

- Compra em **caixas de 4 unidades**, venda **por unidade**, preço fixo.
- Os produtos são postados no grupo; o cliente comenta "eu quero", chama no privado e paga por Pix.
- Atendimento **na ordem dos "eu quero"** até esgotar o produto.
- Depois, confere-se o caixa e embalam-se os pedidos.
- Para o cliente **nada muda**: o sistema é só controle interno.

## 3. Decisões tomadas

| Tema | Decisão |
|---|---|
| Onde | Evoluir a área **Ações no grupo** (`/painel/arremates`) do elevvapharma.site |
| Estoque | **Separado** do estoque do site e **contínuo** (sobras de uma dinâmica ficam para a próxima) |
| Produtos | Lista **própria** do grupo, **sem vínculo** com os produtos do site |
| Clientes | **Cadastro de clientes do site** (`customers`, telefone único) |
| Leitura de foto da folha (IA) | **Sai** do fluxo novo |
| Quem usa | **Toda a equipe** opera; **custo, lucro, entradas e resumo só admin** (ver 9) |
| Planilha Excel | Descartada |
| Histórico atual de Ações | Mantido como **somente leitura** e continua somando no Dashboard |
| Isolamento | Regra "não alterar o site" suspensa **só para este módulo**; trabalho em branch, com testes, sem publicar sem aprovação |

## 4. Dados

### Tabelas novas

**grupo_produtos**: nome, unidades_por_caixa (padrão 4), preco_venda (por unidade), estoque_minimo, ativo, estoque (saldo em unidades, mantido pelas mutações), created_at, updated_at

**grupo_entradas**: data, produto_id, caixas, unidades_avulsas, custo_caixa, unidades (= caixas × unidades_por_caixa + avulsas), custo_unitario (= custo_caixa ÷ unidades_por_caixa), criado_por, created_at

**arremate_pedidos**: dinamica_id, customer_id, numero (sequencial dentro da dinâmica = ordem do "eu quero"), status (`reservado` | `pago` | `entregue` | `cancelado`), envio (`motoboy` | `sedex` | null), obs, total, custo_total, pago_em, entregue_em, cancelado_em, criado_por, created_at, updated_at

**arremate_pedido_itens**: pedido_id, produto_id, produto_nome, qtd, preco_unit e custo_unit (**gravados no momento da venda**), valor (= qtd × preco_unit), custo (= qtd × custo_unit)

### Tabelas existentes

- **arremate_dinamicas**: reaproveitada (nome, data, status `aberta`/`encerrada`).
- **customers**: reaproveitada (busca por nome ou telefone; cadastro rápido com nome + telefone, só números, com DDD).
- **arremate_itens, arremate_folhas, arremate_vendas, arremate_padroes**: viram **legado somente leitura** (nada novo é gravado nelas).
- **Configuração das Ações** (nova, documento único): chave Pix e texto do recebedor usados na mensagem do WhatsApp.

## 5. Cálculos (nunca digitados)

- Custo por unidade da entrada = custo_caixa ÷ unidades_por_caixa.
- **Custo médio ponderado** do produto = Σ(unidades × custo_unitario das entradas) ÷ Σ(unidades das entradas). É o valor gravado em `custo_unit` no momento da venda.
- **Estoque** = unidades que entraram − unidades em pedidos não cancelados (o saldo `estoque` é atualizado na mesma transação; deve sempre bater com esta conta).
- Lucro por unidade = preço − custo médio; margem % = lucro ÷ preço.
- Por dinâmica e geral: unidades vendidas, faturamento, custo, lucro, margem, recebido (pago + entregue), falta receber.
- Pedidos **cancelados** não entram em nenhuma soma.
- Valores em R$ com 2 casas (usar `cent()` de `convex/lib/regras`).

## 6. Regras de negócio

1. Salvar o pedido = status **Reservado** e **baixa imediata** do estoque, na mesma transação.
2. Sem estoque suficiente, **nada é gravado** e o erro diz quanto há: "Só há X unidades de <produto>".
3. Fluxo: Reservado → Pago → Entregue, com um toque. Também pode voltar um passo, caso tenha sido marcado errado.
4. **Cancelado devolve as unidades** ao estoque. Reabrir um cancelado volta a conferir o estoque.
5. Um pedido pode ter **vários produtos**, sem limite; o mesmo cliente pode ter **vários pedidos** na dinâmica.
6. Editar itens só enquanto o pedido estiver **Reservado**, sempre conferindo o estoque de novo.
7. Mudar o preço do produto **não altera** pedidos antigos, porque o preço já está gravado no item.
8. Dinâmica **encerrada** não aceita pedidos novos; os existentes ainda podem mudar de status.
9. Toda mudança relevante é registrada na auditoria (`registrar`).

## 7. Telas (dentro de Ações no grupo, pensadas para celular)

1. **Lançar pedido** (tela principal): dinâmica aberta já selecionada → busca do cliente por nome ou telefone (ou cadastro rápido) → produtos com o **disponível** ao lado e botões − / + → envio (opcional) → Salvar.
2. **Conferência**: lista dos pedidos da dinâmica na ordem do nº, com cliente, itens, total, status e envio.
   - Filtros: **Todos / Falta pagar / Falta entregar**.
   - Caixa: esperado, recebido, falta receber.
   - Status com um toque.
   - Botão **Copiar mensagem**.
3. **Estoque**: disponível por produto, com os que estão abaixo do mínimo em destaque.
4. **Produtos e Entradas**: cadastro de produtos e registro de compras (caixas e/ou unidades avulsas).
5. **Resumo**: por dinâmica e geral.
6. **Histórico**: vendas antigas de Ações (legado), só para leitura.

Mensagem copiada (exemplo):

```
Olá, Maria! Seu pedido #3 na Dinâmica 1:
• 2x Produto A — R$ 160,00
Total: R$ 160,00
Pix: <chave>
Envio: Motoboy
```

## 8. Dashboard e metas

O faturamento de "Ações no grupo" passa a ser: vendas legadas + pedidos novos **não cancelados** (`api.arremates.resumo` soma as duas fontes). Os gráficos e as metas continuam funcionando.

## 9. Permissões

- Hoje a área é só para admin (`StaffLayout`: `admin: true`; `convex/arremates.ts`: `exigirAdmin`). O novo módulo passa a ser usado por **toda a equipe**.
- **Toda a equipe** (`exigirEquipe`): lançar pedido, cadastrar cliente, conferência, mudar status e envio, copiar a mensagem e ver o estoque disponível.
- **Só admin** (`exigirAdmin`): custo, lucro e margem; entradas (compras e custo da caixa); cadastro e edição de produtos e preços; resumo financeiro; abrir e encerrar dinâmicas; configuração do Pix; histórico legado.
- A proteção vale **no servidor**: consultas usadas por vendedores nunca devolvem custo nem lucro. Esconder só na tela não basta.

## 10. Fora do escopo

Integração com o estoque ou o checkout do site, pagamentos online, nota fiscal, leitura de foto da folha.

## 11. Teste de aceitação (deve virar teste automático)

1. Produto A: caixa de R$ 200,00 → custo por unidade R$ 50,00; venda a R$ 80,00.
2. Entrada de 3 caixas → estoque **12**.
3. Dinâmica 1: Cliente 1 pega 2 un, Cliente 2 pega 3 un, Cliente 3 pega 1 un e depois cancela.
4. Esperado: estoque **7** | faturamento **R$ 400,00** | custo **R$ 250,00** | lucro **R$ 150,00**.
5. Tentar vender **8** unidades deve ser **bloqueado** (com a mensagem "Só há 7 unidades").

Também testar:
- Mudar o preço para R$ 85,00 não altera a Dinâmica 1.
- Uma segunda compra com outro custo gera custo médio ponderado.
- Cancelar e reabrir um pedido confere o estoque de novo.
- Pedido em dinâmica encerrada é recusado.

## 12. Ordem de implementação

1. Schema + mutações (produtos, entradas, pedidos, status) + testes da seção 11.
2. Telas Produtos/Entradas e Estoque.
3. Tela Lançar pedido.
4. Conferência + mensagem do WhatsApp.
5. Resumo, Histórico (legado) e ajuste do Dashboard.
6. Permissões, revisão e publicação **somente após aprovação**.
