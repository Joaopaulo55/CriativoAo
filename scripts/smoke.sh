#!/usr/bin/env bash
# Teste de fumo da API a correr (precisa de curl). Cada verificação imprime PASS/FAIL; exit code != 0 se alguma falhar.
#   API_URL=http://localhost:4000 ORIGIN=http://localhost:3000 bash scripts/smoke.sh
# ORIGIN tem de estar em CORS_ALLOWED_ORIGINS. NÃO FOI EXECUTADO na ETAPA 3 (a API completa não corre sem npm install).
set -u
API="${API_URL:-http://localhost:4000}"; ORIGIN="${ORIGIN:-http://localhost:3000}"
JAR="$(mktemp)"; TMP="$(mktemp -d)"; fails=0; U="smoke_$(date +%s)"; PW='Frase-Longa-Segura-2026'
trap 'rm -rf "$JAR" "$TMP"' EXIT
check() { if [ "$2" = "$3" ]; then echo "PASS  $1"; else echo "FAIL  $1 (esperado: $3, obtido: $2)"; fails=$((fails+1)); fi; }
code() { curl -s -o "$TMP/body" -w '%{http_code}' "$@"; }
J='Content-Type: application/json'

check "health" "$(code "$API/v1/health")" 200
check "ready (BD acessível)" "$(code "$API/v1/health/ready")" 200
check "rota inexistente => 404" "$(code "$API/v1/nao-existe")" 404
check "/me sem sessão => 401" "$(code "$API/v1/me")" 401

check "registo web => 201" "$(code -c "$JAR" -X POST "$API/v1/auth/register" -H "$J" -H "Origin: $ORIGIN" -d "{\"email\":\"$U@example.test\",\"username\":\"$U\",\"displayName\":\"Smoke\",\"password\":\"$PW\",\"accountType\":\"author\"}")" 201
grep -qi 'HttpOnly' "$JAR" && echo "PASS  cookie de sessão é HttpOnly" || { echo "FAIL  cookie de sessão não é HttpOnly"; fails=$((fails+1)); }
grep -Eq '[A-Za-z0-9_-]{43}' "$TMP/body" && { echo "FAIL  o corpo do registo web NÃO devia conter o token"; fails=$((fails+1)); } || echo "PASS  token não vem no corpo (web)"
check "/me com cookie => 200" "$(code -b "$JAR" "$API/v1/me")" 200
grep -q '"canUseCrao":true' "$TMP/body" && echo "PASS  escritor tem acesso ao CRAO" || { echo "FAIL  canUseCrao devia ser true"; fails=$((fails+1)); }
check "logout sem CSRF => 403" "$(code -b "$JAR" -X POST "$API/v1/auth/logout")" 403
check "logout com CSRF => 200" "$(code -b "$JAR" -c "$JAR" -X POST "$API/v1/auth/logout" -H "Origin: $ORIGIN" -H 'X-Requested-With: criativoao')" 200
check "/me após logout => 401" "$(code -b "$JAR" "$API/v1/me")" 401
check "origem não permitida em POST => 403" "$(code -X POST "$API/v1/auth/login" -H "$J" -H 'Origin: https://evil.example' -d '{"identifier":"x","password":"y"}')" 403
check "login com password errada => 401" "$(code -X POST "$API/v1/auth/login" -H "$J" -d "{\"identifier\":\"$U\",\"password\":\"errada-errada-1\"}")" 401
check "login correto (por email) => 200" "$(code -c "$JAR" -X POST "$API/v1/auth/login" -H "$J" -H "Origin: $ORIGIN" -d "{\"identifier\":\"$U@example.test\",\"password\":\"$PW\"}")" 200

N="${U}_n"
check "registo nativo => 201" "$(code -X POST "$API/v1/auth/register" -H "$J" -H 'X-Client: ios' -d "{\"email\":\"$N@example.test\",\"username\":\"$N\",\"displayName\":\"Nativo\",\"password\":\"$PW\",\"accountType\":\"reader\"}")" 201
TOKEN="$(sed -n 's/.*"token":"\([A-Za-z0-9_-]*\)".*/\1/p' "$TMP/body")"
[ -n "$TOKEN" ] && echo "PASS  token devolvido no corpo (nativo)" || { echo "FAIL  sem token no corpo (nativo)"; fails=$((fails+1)); }
check "/me com Bearer => 200" "$(code -H "Authorization: Bearer $TOKEN" "$API/v1/me")" 200

# PNG 1x1 válido
printf 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==' | base64 -d > "$TMP/t.png"
UP="$(code -X POST "$API/v1/uploads/images" -H "Authorization: Bearer $TOKEN" -F purpose=avatar -F "file=@$TMP/t.png;type=image/png")"
if [ "$UP" = 201 ] || [ "$UP" = 503 ]; then echo "PASS  upload: $UP ($( [ "$UP" = 201 ] && echo 'R2 configurado' || echo 'R2 NÃO configurado: erro explícito, nada simulado' ))"; else echo "FAIL  upload devolveu $UP (esperado 201 ou 503)"; fails=$((fails+1)); fi
printf '<svg xmlns="http://www.w3.org/2000/svg"/>' > "$TMP/e.svg"
UP2="$(code -X POST "$API/v1/uploads/images" -H "Authorization: Bearer $TOKEN" -F purpose=avatar -F "file=@$TMP/e.svg;type=image/png")"
if [ "$UP2" = 415 ] || [ "$UP2" = 503 ]; then echo "PASS  SVG recusado/503 ($UP2)"; else echo "FAIL  SVG devolveu $UP2"; fails=$((fails+1)); fi
check "upload sem sessão => 401" "$(code -X POST "$API/v1/uploads/images" -F purpose=avatar -F "file=@$TMP/t.png;type=image/png")" 401

echo; [ "$fails" -eq 0 ] && echo "TUDO OK" || echo "$fails verificação(ões) falharam"; exit "$fails"
