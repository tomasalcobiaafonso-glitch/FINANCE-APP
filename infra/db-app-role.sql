-- Role usada pela aplicação: SEM superuser e SEM BYPASSRLS → RLS aplica-se sempre.
DO $$ BEGIN CREATE ROLE fc_app LOGIN PASSWORD 'fc_app' NOSUPERUSER NOBYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
GRANT USAGE ON SCHEMA public TO fc_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO fc_app;
REVOKE UPDATE, DELETE ON "AuditLog" FROM fc_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO fc_app;
-- Em produção a password vem do Key Vault (ou autenticação Entra ID / managed identity).
