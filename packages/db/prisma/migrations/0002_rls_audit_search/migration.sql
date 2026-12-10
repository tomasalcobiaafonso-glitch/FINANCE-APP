-- =====================================================================
-- Defesa em profundidade: Row-Level Security por agregado.
-- A API faz SET LOCAL app.household_id = '<uuid>' em cada transação (ver PrismaService).
-- Mesmo com um bug na API, um agregado nunca lê dados de outro.
-- =====================================================================
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'FinancialAccount','Category','Merchant','AutomationRule','Transaction','Settlement','RecurringRule',
    'Budget','Goal','Asset','Liability','NetWorthSnapshot','InvestmentHolding','Document','KpiDefinition','AuditLog'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY household_isolation ON %I USING ("householdId" = current_setting(''app.household_id'', true)::uuid)
         WITH CHECK ("householdId" = current_setting(''app.household_id'', true)::uuid)', t);
  END LOOP;
END $$;

-- Auditoria append-only: a role da aplicação não pode alterar nem apagar logs
CREATE OR REPLACE FUNCTION audit_log_immutable() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'AuditLog é append-only'; END $$ LANGUAGE plpgsql;
CREATE TRIGGER audit_log_no_update BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION audit_log_immutable();

-- Integridade: divisões de uma despesa partilhada somam 100%
CREATE OR REPLACE FUNCTION check_split_total() RETURNS trigger AS $$
DECLARE total numeric;
BEGIN
  SELECT COALESCE(SUM(percentage),0) INTO total FROM "TransactionSplit"
   WHERE "transactionId" = COALESCE(NEW."transactionId", OLD."transactionId");
  IF total <> 0 AND total <> 100 THEN
    RAISE EXCEPTION 'As divisões devem somar 100%% (atual: %)', total;
  END IF;
  RETURN NULL;
END $$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER split_total_100 AFTER INSERT OR UPDATE OR DELETE ON "TransactionSplit"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_split_total();

ALTER TABLE "Transaction" ADD CONSTRAINT tx_amount_positive CHECK (amount > 0);
ALTER TABLE "TransactionSplit" ADD CONSTRAINT split_pct_range CHECK (percentage BETWEEN 0 AND 100);

-- Pesquisa rápida no arquivo digital (comerciante, texto OCR, notas)
CREATE INDEX document_search_trgm ON "Document" USING gin ("searchText" gin_trgm_ops);
CREATE INDEX document_merchant_trgm ON "Document" USING gin ("merchantName" gin_trgm_ops);
CREATE INDEX tx_description_trgm ON "Transaction" USING gin (description gin_trgm_ops);
CREATE INDEX merchant_name_trgm ON "Merchant" USING gin ("normalizedName" gin_trgm_ops);

-- Vista materializada para dashboards mensais (refrescada por job a cada movimento/5 min)
CREATE MATERIALIZED VIEW monthly_totals AS
SELECT "householdId", "ownerId", date_trunc('month', date)::date AS month, type, "categoryId",
       SUM("amountBase") AS total, COUNT(*) AS n
  FROM "Transaction" WHERE "deletedAt" IS NULL
 GROUP BY 1,2,3,4,5;
CREATE UNIQUE INDEX monthly_totals_pk ON monthly_totals ("householdId","ownerId",month,type,"categoryId");
