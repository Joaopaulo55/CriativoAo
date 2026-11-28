# db/ — esquema PostgreSQL (Aiven)

**Estado: escrito e verificado estaticamente (ordem de dependências, nomes duplicados, parênteses). NÃO executado em PostgreSQL.**
Nenhuma afirmação de "funciona" é válida até correres os passos abaixo e o `verify.sql` passar.

## Ordem
`migrations/0001 → 0002 → 0003 → 0004 → 0005`, depois `seeds/0001_reference_data.sql`.
`0006_search_optional.sql` só depois de confirmar as extensões na Aiven.

## Como verificar localmente (Docker, sem Aiven)
```bash
docker run --rm -d --name pg-criativoao -e POSTGRES_PASSWORD=dev -p 5433:5432 postgres:16
export DATABASE_URL="postgres://postgres:dev@localhost:5433/postgres"
for f in db/migrations/000{1,2,3,4,5}_*.sql db/seeds/0001_reference_data.sql; do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f "$f" || break
done
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/verify.sql
```
Resultado esperado: 43 tabelas criadas (`\dt` mostra 43), 45 linhas `NOTICE:  OK ...` e no fim
`NOTICE:  TODAS AS VERIFICAÇÕES PASSARAM`. Qualquer erro SQL ou `FALHOU:` = esquema com defeito: reporta-me a mensagem.

## Notas
- Sem `BEGIN/COMMIT` nos ficheiros: o executor de migrações (ou `--single-transaction`) trata da transação.
- Aiven exige TLS: usa a connection string com `sslmode=require` e o CA da Aiven (ver `.env.example`).
- A escolha da ferramenta de migrações (node-pg-migrate vs Drizzle Kit vs SQL simples) está em aberto: decisão D6 em `docs/02`.
