-- Web Push (PWA) substitui o Expo Push: as subscrições guardam endpoint + chaves do cliente.
DELETE FROM "PushToken";
ALTER TABLE "PushToken" ADD COLUMN "p256dh" TEXT;
ALTER TABLE "PushToken" ADD COLUMN "auth" TEXT;
ALTER TABLE "PushToken" ADD COLUMN "userAgent" TEXT;
