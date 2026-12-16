# Plano de homologação e publicação — Portal Bigmais em Casa 7.4.0

**Estado:** candidata no GitHub; **não publicada**, nenhuma migração 7.4.0 aplicada nos dois projetos Supabase conferidos em 16/12/2026.

## Contrato operacional inviolável

- O snapshot de cada designação é a evidência do envio. Não reescrever composição, quantidade, SKU, EAN, observações ou rota por importação posterior.
- Os pedidos cancelados podem ser retirados por operação explícita, com permissão de loja e histórico; outros pedidos permanecem.
- Baixas físicas são preservadas. Complementações são novas designações; apenas quantidades concluídas e conferidas podem somar ao saldo.
- Não liberar complemento parcial, substituído ou divergente por inferência. Não apagar filas locais do coletor. O sistema comercial real continua sendo a referência final.
- Legado sem snapshot permanece no fluxo anterior, sem conversão automática ou backfill comercial.

## Ordem das migrações candidatas (não aplicar isoladamente)

1. `supabase/producao/designacoes-independentes-fase1-v740.sql`
2. `supabase/producao/designacoes-independentes-acougue-fase3a-v740.sql`
3. `supabase/producao/designacoes-independentes-selo-fase3b-v740.sql`
4. `supabase/producao/designacoes-independentes-retirada-fase3c-v740.sql`
5. `supabase/producao/designacoes-independentes-acougue-fase3d-v740.sql`
6. `supabase/producao/designacoes-independentes-acougue-fase3e-v740.sql`
7. `supabase/producao/designacoes-independentes-acougue-fase3f-v740.sql`
8. `supabase/producao/designacoes-independentes-coletor-fase4a-v740.sql`
9. `supabase/producao/designacoes-independentes-coletor-fase4b-v740.sql`
10. `supabase/producao/designacoes-independentes-importacao-fase5a-v740.sql`
11. `supabase/producao/designacoes-independentes-gestao-fase6a-v740.sql`
12. `supabase/producao/designacoes-independentes-gestao-fase6b-v740.sql`
13. `supabase/producao/designacoes-independentes-complemento-fase6c1-v740.sql`
14. `supabase/producao/designacoes-independentes-reserva-fase6c2-v740.sql`
15. `supabase/producao/designacoes-independentes-consumo-fase6c3-v740.sql`
16. `supabase/producao/designacoes-independentes-ciclo-fase6c4-v740.sql`
17. `supabase/producao/designacoes-independentes-gestao-fase6c5-v740.sql`
18. `supabase/producao/designacoes-independentes-offline-fase7a-v740.sql`
19. `supabase/producao/designacoes-independentes-consulta-fase8a-v740.sql`

**Dependências externas:** a última migração adapta `bigmais_consulta_privada.consultar_separacao_v1` (consulta pública vigente), sem alterar limites de acesso nem o endpoint. Exige esse contrato instalado no ambiente de homologação. A consulta pública nunca pode receber campos de CPF, preços, contatos ou outras informações pessoais.

## Evidências existentes

- Fixtures PostgreSQL das fases 1–8A; 6C.5 chama reserva e consumo na mesma transação.
- Teste com duas sessões PostgreSQL independentes: trava de escrita, reenvio idempotente e rejeição de chave concorrente.
- JavaScript de coletor, gestão, emissão e exportação CSV; os arquivos com snapshots não são reconstruídos a partir do pedido atual.
- Fase 7A bloqueia novos complementos quando a última informação de equipamento indica pendência ou situação indefinida.
- A consulta pública 8A soma original e complementos ativos por item, exclui complementos cancelados e preserva o legado.
- O relatório CSV da aba Designações exporta somente snapshots carregados nos filtros, sem inventar histórico anterior.

## Limitações ainda pendentes antes da ativação

1. **Compatibilidade com o esquema real:** funções RPC essenciais têm assinaturas iguais, porém corpos diferentes entre banco oficial e experimental. Validar em um ambiente com o esquema equivalente ao **oficial**, sem copiar dados pessoais.
2. **Equipamentos reais:** testar tablet do açougue, coletor com rede, perda de sinal, fila local, retorno online, conflitos, reabertura da página, scanner, modo de tela e PWA.
3. **Concorrência integral:** ensaiar alterações comerciais/importação enquanto separadores operam em dispositivos distintos; os testes concorrentes atuais cobrem a transação de complemento, não todo o sistema.
4. **Histórico de longa duração:** a gestão ainda usa janela operacional de três dias e filtros locais; o CSV 8B exporta as linhas efetivamente carregadas, não todos os períodos históricos.
5. **Telemetria não é prova absoluta de fila zerada:** um dispositivo offline que não comunicou fila pode estar com registros locais. Exigir conferência física e dos equipamentos antes de cancelar/liberar, sem exclusão de dados locais.
6. **Publicação:** atualizar marcadores de versão, cache/PWA e novidades após a homologação; nunca promover apenas uma parte das migrações.

## Barreiras de publicação

- Nenhuma alteração no `main` ou no Supabase oficial durante desenvolvimento.
- Antes de publicar, confirmar situação atual de designações abertas, monitores e últimas sincronizações, e fazer ensaio com perfis de lojas distintas.
- Validar que a versão 7.3.0 continua acessível para designações legadas.
- Aplicar estrutura compatível do banco antes da troca de Edge Function/UI, com ativação controlada de novos envios.
- Se houver anomalia, interromper **novas criações** 7.4.0 sem apagar snapshots, reservas ou baixas; preservar evidências da execução em vez de executar rollback destrutivo.
- Registrar formalmente os testes finais e aprovação antes de publicação na operação.

## Conferência somente leitura — 16/12/2026

No momento consultado, o banco oficial tinha duas designações abertas; entre dez instalações de coletor monitoradas, seis apresentavam pendência ou valor de pendências indefinido, e todas estavam sem comunicação nos cinco minutos anteriores. O total positivo informado de registros pendentes era zero, **o que não demonstra ausência de fila offline**. Estes dados são transitórios e devem ser lidos novamente antes da publicação.

A candidata **não está liberada para uso** até completar os pontos acima.
