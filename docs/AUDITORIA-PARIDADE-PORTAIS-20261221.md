# Auditoria de paridade — Portal ativo x Desenvolvimento (21/12/2026)

## Fonte e método

Comparação direta entre as árvores de GitHub `paixa-o/portal-bigmaisemcasa` (main) e `paixa-o/portal-bigmaisemcasa-desenvolvimento` (develop-v5.0.8), incluindo diffs de arquivos de execução. Banco Supabase oficial `vhjmucuhtgljqskxuhim` e experimental `lnvasplogizmwksncqhs`, consultados somente para inventário de funções e autorizações. Arquivos exclusivos do DEV **não indicam automaticamente funções faltantes**: incluem dezenas de SQL de homologação, testes e workflows de paridade.

## Recursos funcionais da candidata DEV

| Área | Situação anterior em produção | Tratamento na 7.3.7 |
|---|---|---|
| Cadastro de Produtos (consulta, importação, filtros, edição e exclusão) | Já publicado na 7.3.5/7.3.6 | Preservado, permissões explicitadas |
| Cestas e impressão A4/Argox | Já publicado, mas SKU genérico vazio gastava espaço nas etiquetas | Colunas e espaçamento ajustados; modo marcas preservado |
| Busca de cestas no plural | Hotfix já publicado para SKU 43872 | Preservado |
| Agenda com participantes e detalhes | Já publicada na 7.3.6 | Preservada |
| Coletor, etiquetas de balança para Unidade | Já publicado na 7.3.6 | Preservado, sem substituição das RPCs de designação |
| Manual contextual e PDF | Já publicados | Manual e política de papéis atualizados |
| Acesso rápido: consulta de protocolos, consulta de separação, coletor, açougue | Ausente na tela de login oficial; páginas já existiam e tinham autenticação própria | Quatro atalhos recuperados, com links do próprio domínio |
| Novidades específicas por módulo | Ausente; comunicado completo em todos os módulos | Adicionada visão por página sem trazer mensagens experimentais |

## Permissões vinculadas às funções reais do Supabase

- `bigmais_exp.pode_catalogo_exp()`: sessão ativa, perfil `admin` ou `atendimento`, ação `consultar`. Controla buscas de catálogo e leitura de composições.
- `bigmais_exp.pode_gerenciar_produtos_v1()`: acesso `tipo_acesso='admin'`, `perfil='admin'`, ação `consultar`, registro ativo. Controla criação/importação de produtos, edição, exclusão, departamentos e escrita de cestas.
- **Admin**: consulta, impressão, cadastro, edição, exclusão, composição e departamentos. **Atendimento**: consulta, conferência de SKUs e impressão, sem escrita. **Demais perfis**: não visualizam a guia nem recebem autorização RPC.
- A interface informa esse escopo, mas a autorização efetiva é sempre revalidada no banco; não há concessão de acesso por estar em determinada loja.

## Diferenças que NÃO devem ser copiadas automaticamente

1. **Ambiente**: base e chave publicável Supabase, CSP, URLs de consulta pública, recuperação de senha, páginas PWA, armazenamento offline, identidade de aplicativos, QR Codes e nomes de Edge Functions DEV são diferentes de propósito.
2. **Migrações e testes experimentais**: SQL `supabase/desenvolvimento/paridade-v734-*.sql`, workflows, testes e funções Edge `*-dev` são infraestrutura de homologação; não são melhorias de interface prontas para produção.
3. **Contrato de Produção/Açougue/Coletor**: diferenças de funções de mutação, cancelamento e proteção de designações envolvem dados reais e precisam de testes por perfil, loja e dispositivo. Não substituir funções oficiais por suas variantes do ambiente experimental sem revisão e rollback.
4. **Documentos do DEV**: README, relatórios de paridade e notícias com rótulo DEV/experimental não devem aparecer no domínio oficial.

## Auditoria do banco — inventário de 21/12/2026

Escopo: funções dos esquemas `bigmais_exp`, `bigmais_consulta_privada` e funções `bigmais*` de `public`. Comparação por esquema, nome, assinatura e MD5 de `pg_get_functiondef`.

| Indicador | Contagem |
|---|---:|
| Funções no banco oficial | 325 |
| Funções no banco experimental | 326 |
| Assinaturas presentes no oficial e ausentes no DEV | 0 |
| Assinaturas exclusivas do DEV | 1 |
| Assinaturas comuns com definição divergente | 27 |

A função só no DEV é `public.bigmais_exp_posvenda_importar_referencia_v1`, ainda não promovida. As 27 definições divergentes incluem importação de pedidos, pós-venda, coletor, açougue, autenticação, designações e filtros; várias diferenças são intencionais para isolamento experimental. Uma diferença no hash não prova defeito, mas **impede cópia em bloco**. O oficial já possui contratos `v740` de base, porém a homologação positiva de mutações permanece independente da existência da assinatura.

## Verificações necessárias para futura promoção da 7.4.0

Testar cancelamento e retirada de pedidos, snapshots imutáveis, reserva de complementos, deduplicação de sugestões, autorização por perfil e loja, operação do coletor offline, açougue e migração da API. Nenhum desses fluxos é alterado pela 7.3.7. As versões publicadas devem preservar datas, rotas, grupos e designações históricas.

## Checklist de aceitação da 7.3.7

- Os seis acessos rápidos aparecem na tela de login oficial e abrem a página correspondente sem conceder autorização adicional.
- O SKU 43872 e as cestas 24021/43870/43871 podem ser localizados conforme cadastro; a composição salva deve ser confirmada no banco, sem supor que a etiqueta é dado persistido.
- Impressões genéricas Argox mostram **Qtd. / Produto**, sem coluna SKU vazia. Impressões com marcas mostram **Qtd. / SKU / Produto**. Fonte nunca abaixo de 9 pt; conteúdo longo é aferido e pode ser direcionado a A4.
- Admin tem opções administrativas; Atendimento só consulta/conferencia/impressão; demais perfis não veem Produtos; servidor confirma autorizações.
- Testes automatizados de Produção, Coletor, Solicitações e autenticação não sofrem regressão.

**Observação:** a comparação de código/SQL e os testes automatizados não substituem ensaio físico na Argox nem sessão real de cada perfil. Validar uma etiqueta de cada composição no equipamento antes de imprimir em lote.
