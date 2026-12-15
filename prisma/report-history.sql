-- Adiciona metadatos para el historial cronologico del flujo de reportes.
-- Seguro de ejecutar más de una vez.
ALTER TABLE "ReportReview" ADD COLUMN IF NOT EXISTS "action" TEXT;
ALTER TABLE "ReportReview" ADD COLUMN IF NOT EXISTS "actor_name" TEXT;
ALTER TABLE "ReportReview" ALTER COLUMN "process" DROP NOT NULL;

-- Recupera para reportes antiguos su creación y primer envío desde la auditoría.
INSERT INTO "ReportReview" ("report_id", "process", "action", "actor", "actor_name", "created_at")
SELECT a."register_id", NULL, 'CREATED', COALESCE(u."username", 'Usuario'),
       COALESCE(NULLIF(TRIM(CONCAT_WS(' ', u."name", u."lastname")), ''), u."username", 'Usuario'), a."created_at"
FROM "Audit" a
LEFT JOIN "User" u ON u."id" = a."user_id"
WHERE a."model" = 'REPORT' AND a."action" = 'CREATE' AND a."register_id" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "ReportReview" h
    WHERE h."report_id" = a."register_id" AND h."action" = 'CREATED'
      AND h."actor" = COALESCE(u."username", 'Usuario')
      AND ABS(EXTRACT(EPOCH FROM (h."created_at" - a."created_at"))) < 10
  );

-- Los reenvíos ya tienen un evento PENDING en el historial anterior; estos son los envíos iniciales.
INSERT INTO "ReportReview" ("report_id", "process", "action", "actor", "actor_name", "created_at")
SELECT a."register_id", 'PENDING', 'SENT', COALESCE(u."username", 'Usuario'),
       COALESCE(NULLIF(TRIM(CONCAT_WS(' ', u."name", u."lastname")), ''), u."username", 'Usuario'), a."created_at"
FROM "Audit" a
LEFT JOIN "User" u ON u."id" = a."user_id"
WHERE a."model" = 'REPORT' AND a."action" = 'SEND' AND a."register_id" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "ReportReview" h
    WHERE h."report_id" = a."register_id" AND h."process" = 'PENDING'
      AND h."actor" = COALESCE(u."username", 'Usuario')
      AND ABS(EXTRACT(EPOCH FROM (h."created_at" - a."created_at"))) < 10
  );
