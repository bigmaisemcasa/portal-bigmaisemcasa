#!/usr/bin/env bash
set -euo pipefail
# Somente PostgreSQL descartável do GitHub Actions, com fixtures 6C.4/6C.5/7A.
psql_=(psql -X -h 127.0.0.1 -U postgres -d fixture -v ON_ERROR_STOP=1 -tA)
uid="00000000-0000-4000-8000-000000000001"
sess="00000000-0000-4000-8000-000000000002"
key="00000000-0000-4000-8000-000000000205"
qty_before="$("${psql_[@]}" -c "SELECT count(*) FROM bigmais_exp.producao_designacoes;")"
root="$("${psql_[@]}" -c "SELECT designacao_origem FROM bigmais_exp.producao_reservas_complemento_v740 WHERE chave='$key';")"
hash="$("${psql_[@]}" -c "SELECT conferencia FROM bigmais_exp.producao_reservas_complemento_v740 WHERE chave='$key';")"
expected="$("${psql_[@]}" -c "SELECT designacao_id FROM bigmais_exp.producao_designacao_itens WHERE reserva_complemento_v740='$key';")"
args="('$uid'::uuid,'$sess'::uuid,'criar_complemento_v740',jsonb_build_object('designacao_id','$root','item_id','140','conferencia','$hash','chave','$key','confirmacao',true))"
call="public.bigmais_exp_producao_mutacao_v2$args"

# Duas conexões independentes disputam a trava de escrita da produção.
# Verificar bloqueio real, e não apenas a existência da instrução no SQL.
"${psql_[@]}" -c 'BEGIN; SELECT pg_advisory_xact_lock(6192026,2); SELECT pg_sleep(2); COMMIT;' >/dev/null &
holder=$!
trap 'kill "$holder" 2>/dev/null || true' EXIT
locked=0
for _ in $(seq 1 30); do
  n="$("${psql_[@]}" -c "SELECT count(*) FROM pg_locks WHERE locktype='advisory' AND classid=6192026 AND objid=2 AND granted;")"
  if [[ "$n" =~ ^[1-9] ]]; then locked=1; break; fi
  sleep 0.1
done
if [ "$locked" != 1 ]; then echo 'Trava não adquirida pelo primeiro cliente' >&2; exit 1; fi
set +e
blocked="$("${psql_[@]}" -c "SET lock_timeout='250ms'; SELECT $call;" 2>&1)"
code=$?
set -e
if [ "$code" -eq 0 ] || ! grep -qi 'lock timeout' <<<"$blocked"; then
  echo "Segundo cliente não respeitou exclusão transacional: $blocked" >&2; exit 1
fi
wait "$holder"
trap - EXIT

# Reenvios simultâneos de uma mesma chave histórica são idempotentes.
"${psql_[@]}" -c "SELECT $call->>'id';" > /tmp/comp740-a &
p1=$!
"${psql_[@]}" -c "SELECT $call->>'id';" > /tmp/comp740-b &
p2=$!
wait "$p1"
wait "$p2"
test "$(cat /tmp/comp740-a)" = "$expected"
test "$(cat /tmp/comp740-b)" = "$expected"

# Uma chave diferente para o mesmo item não deve gerar outro envio.
newkey="00000000-0000-4000-8000-000000000444"
other="public.bigmais_exp_producao_mutacao_v2('$uid'::uuid,'$sess'::uuid,'criar_complemento_v740',jsonb_build_object('designacao_id','$root','item_id','140','conferencia','$hash','chave','$newkey','confirmacao',true))"
if "${psql_[@]}" -c "SELECT $other;" >/tmp/comp740-other 2>&1; then
  echo 'Saldo repetido indevidamente enviado' >&2; exit 1
fi
test "$("${psql_[@]}" -c 'SELECT count(*) FROM bigmais_exp.producao_designacoes;')" = "$qty_before"
echo 'OK: duas sessões concorrentes, trava efetiva, reenvio idempotente e chave distinta bloqueada'
