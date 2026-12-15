# Integração do açougue — candidata v7.3.0 (não publicada)
Base oficial: 637fab0400cbb28a97b51cb09610e482bca3a6f4 (v7.2.18).
Origem homologada: 547aac13c3ec3400148b883654d34ac18aa8e4e2; execução DEV 49617929728 concluída com sucesso.
Esta etapa inclui módulos isolados de interface e estilo; não ativa o painel no oficial e não altera dados ou APIs oficiais.
## Regras a manter
- Designação por departamento açougue ou grupo perecíveis de balcão. Primeira abertura determina canal. Designações por pedido misturadas continuam no coletor convencional.
- Tablet somente previsão de hoje, em America/Sao_Paulo. Gestão consulta outras datas; histórico independente.
- Faltas com ou sem proposta; atendimento consulta cliente fora do portal e confirma peso/corte; alternativas autorizadas têm prioridade após o item atual. Avulsas sem pedido importado. Encerramento automático somente quando todos os itens e alternativas resolvidos.
- Preservar autenticação, retomada da sessão, medição e fila offline v7.2.18, orientação, conciliação de cortes/inclusões/retiradas e registro de encerramento.
## Bloqueios de integração
1. Oficial possui regras de conciliação diferentes do DEV. Não substituir RPC convencional. Adaptar a nova RPC aos contratos oficiais, preservando snapshots de encerramento e sem tratar proposta pendente como substituição preparada. Conferir revisão de origem e escopo de loja nas novas operações.
2. Integrar a aba ao controlador oficial e a navegação persistida; expor canal nas consultas de gestão sem substituir suas validações. Adaptar Edge com operações explícitas e preservar validação de monitoramento e payloads existentes. Garantir exclusão mútua de canal inclusive clientes antigos.
3. Integrar o modo açougue ao app oficial sem retroceder autenticação/contingência. Não reaproveitar fila DEV nem registros locais incompatíveis; manter pendências convencionais protegidas.
4. QR gerado e decodificado localmente com o endereço oficial https://bigmaisemcasa.github.io/portal-bigmaisemcasa/coletor/index.html?modo=acougue . Não foi usado o QR DEV. A abertura do destino ainda depende da integração e publicação.
5. Na verificação prévia, designações oficiais 12 e 19 estavam em execução e 18 a iniciar, todas POR PEDIDO. Não modificar canal, registros nem andamento desses itens. Não importar dados experimentais.
6. Validar backend e interface integrados antes de atualizar main, confirmar publicação oficial e verificar regressão no coletor convencional.

## Etapa 2 — candidato de banco e API
- DDL aditiva consolidada em `supabase/producao/acougue-v730.sql`, derivada das funções DEV vigentes e adaptada aos contratos oficiais. Não aplicada.
- RPC convencional permanece intacta. A nova RPC encaminha operações convencionais quando a flag `BIGMAIS_ACOUGUE_OFICIAL_ATIVO=sim` for habilitada na Edge; a flag está desligada por padrão.
- Designações por pedido e previamente iniciadas sem canal continuam convencionais. Gestão usa situação da consulta oficial e snapshot dos encerramentos.
- Proposta pendente não grava SKU de substituição no item convencional; alternativa autorizada e preparada é registrada na tabela própria. Necessário homologar interação com alterações de pedido/CRM e conciliação antes de ativar.
- Envio vinculado pela gestão exige falta registrada. Avulsas mantêm autorização explícita. A execução do tablet exige dia vigente para originais e alternativas vinculadas.
- Ainda pendentes: testes SQL transacionais, verificação de escopo de lojas e destinatários, integração do controlador/app oficial, filtro de designações convencionais na gestão e testes Edge. Não houve deploy de Edge nem alteração do banco oficial.

## Etapa 3 — interface candidata
- Aba Açougue antes do acesso ao coletor; permissões reutilizam consulta de designações e autorização do servidor.
- App oficial preserva orientação vertical do coletor convencional e sua sessão/fila offline. Tablet usa sessão própria e rede obrigatória; a fila local convencional mantém operações convencionais e bloqueia designações com registros pendentes, sem redirecionamento automático.
- Metadados de canal adicionados às consultas oficiais. Designações iniciadas pelo açougue saem somente da lista convencional de designações, não dos mapas/relatórios.
- Candidata não publicada; validar testes e revisar SQL antes de ativar.

## Etapa 4 — versão e validações
Manifesto candidato 7.3.0 e novidades atualizados. Workflow exclusivo da ramificação candidata valida sintaxe e regressões sem publicar. Os testes não criam pedidos nem produtos no banco oficial. SQL/API ainda não aplicados.

## Controle de ativação
A chave inicialmente desligada será mantida na tabela privada `producao_acougue_config_v1`, substituindo a proposta de variável de ambiente. O servidor usa a RPC existente de forma transparente enquanto desligada e não há designações do açougue. Uma desativação posterior jamais devolve designações já assumidas ao coletor. A migração usa bloqueio compartilhado com as operações de produção, com limite de espera de três segundos. Não há alteração dos dados operacionais.
