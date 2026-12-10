# Instalação em casa (Docker + Tailscale)

A app corre num computador vosso que fica ligado (um portátil antigo, um mini-PC, um NAS com Docker ou um Raspberry Pi 4/5 com 4 GB).
Os telemóveis chegam-lhe pela VPN **Tailscale**. Nada fica exposto à Internet.

```
Android (Chrome, app instalada) ──Tailscale (WireGuard)──▶ computador de casa
                                                            ├─ tailscale serve  :443 HTTPS ─▶ 127.0.0.1:3000
                                                            └─ docker compose: web · api · db (PostgreSQL) · backup
```

## 1. Preparar o computador

1. Instalar o **Docker** ([Docker Desktop](https://docs.docker.com/get-docker/) no Windows/macOS; `curl -fsSL https://get.docker.com | sh` no Linux).
2. Instalar o **Tailscale** ([tailscale.com/download](https://tailscale.com/download)) e entrar com a vossa conta.
3. Na consola do Tailscale ([login.tailscale.com/admin/dns](https://login.tailscale.com/admin/dns)):
   ative **MagicDNS** e **HTTPS Certificates**. Sem HTTPS, o Android não deixa instalar a app nem ativar notificações.
4. Configurar o computador para não suspender (ou a app fica inacessível enquanto dorme).

## 2. Instalar

```bash
git clone <este repositório> financas-casal
cd financas-casal
./scripts/instalar.sh
```

O script:

* pergunta o endereço (propõe o nome Tailscale do computador, p.ex. `casa.tail1234.ts.net`);
* cria o `.env` com palavras-passe e segredos aleatórios (permissões 600; **guardem uma cópia num gestor de passwords**);
* constrói as imagens, gera as chaves das notificações (VAPID) e arranca tudo com `docker compose up -d`.

A seguir, publique a app dentro da VPN:

```bash
tailscale serve --bg 3000
tailscale serve status      # mostra https://casa.tail1234.ts.net
```

(`--bg` mantém a configuração depois de reiniciar o computador.)

## 3. Telemóveis Android

1. Instalar a app **Tailscale** e entrar com a mesma conta (ou partilhar o computador com a conta da outra pessoa:
   consola → *Machines* → *Share*).
2. Abrir no **Chrome** `https://casa.tail1234.ts.net` → menu **⋮** → **Instalar app**.
3. Primeira vez: **Criar conta** (só a primeira pessoa consegue registar-se). Depois, em **Definições → Convidar a outra pessoa**
   (sem email configurado, o link do convite aparece em `docker compose logs api`).
4. Em **Definições → Notificações no telemóvel → Ativar** e **Enviar teste**.
5. Recomendado: **Definições → Segurança → Configurar 2FA**.

Pressão longa no ícone da app → atalhos *Nova despesa* e *Faturas*.

## 4. Dia a dia

| Tarefa | Comando |
|---|---|
| Estado | `docker compose ps` |
| Registos (erros, links de convite/recuperação sem email) | `docker compose logs -f api` |
| Atualizar depois de `git pull` | `docker compose up -d --build` (as migrações correm sozinhas) |
| Parar / arrancar | `docker compose stop` / `docker compose start` |

### Email (opcional)

Para "Esqueci-me da password" chegar por email, preencha no `.env`, por exemplo com uma *password de app* do Gmail:

```
SMTP_URL=smtps://o.seu.email%40gmail.com:abcd-efgh-ijkl-mnop@smtp.gmail.com:465
MAIL_FROM=o.seu.email@gmail.com
```

e `docker compose up -d`. Sem isto, os emails ficam no registo da API.

## 5. Cópias de segurança

O serviço `backup` faz, ao arrancar e todos os dias às 03:30:

* `backups/db/financas-AAAA-MM-DD.dump` — base de dados completa (guarda 30 dias, `BACKUP_KEEP_DAYS`);
* `backups/documentos/` — espelho das faturas.

**Copie a pasta `backups/` e o ficheiro `.env` para outro sítio** (disco externo, Google Drive/OneDrive sincronizado…).
Sem o `.env` (`FIELD_ENCRYPTION_KEY`) os campos cifrados não podem ser lidos.

Restaurar num computador novo:

```bash
# com o .env antigo na pasta do projeto
docker compose up -d db
docker compose cp backups/db/financas-2026-12-10.dump db:/tmp/r.dump
docker compose exec db pg_restore -U fc -d financas --clean --if-exists /tmp/r.dump
docker compose run --rm --no-deps -v "$PWD/backups/documentos:/r:ro" --user root --entrypoint sh api -c "cp -a /r/. /data/documentos/ && chown -R node:node /data/documentos"
docker compose up -d
```

## 6. Segurança

* A Web só escuta em `127.0.0.1`; o único acesso de fora é pelo Tailscale (dispositivos da vossa conta).
* Tráfego cifrado duas vezes (WireGuard + HTTPS). Passwords com argon2id, 2FA opcional, sessões revogáveis em Definições.
* Na base de dados, cada agregado só vê os seus dados (Row-Level Security) e a API usa uma role sem permissão para o contornar.
* Faturas no volume Docker `documentos`, servidas apenas a quem tem sessão.
* `ALLOW_REGISTRATION=0` (por omissão): ninguém mais cria contas, mesmo que obtenha o endereço.

## 7. Problemas comuns

| Sintoma | Causa provável |
|---|---|
| Telemóvel mostra "Sem ligação ao servidor" | Tailscale desligado no telemóvel, ou computador desligado/suspenso |
| Chrome não oferece "Instalar app" | Abriu por `http://` ou pelo IP — use o endereço `https://….ts.net` |
| "Notificações bloqueadas" | Android → Definições → Apps → Finanças → Notificações |
| "O servidor não tem as chaves de notificações" | `VAPID_*` vazias no `.env` — corra `./scripts/instalar.sh` outra vez |
| Precisam de recriar uma conta | `ALLOW_REGISTRATION=1` no `.env`, `docker compose up -d`, registar, voltar a `0` |
