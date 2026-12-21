-- Teto de créditos por ciclo e trava de upgrade (anti-farm de créditos no upgrade de plano)
ALTER TABLE "users" ADD COLUMN "cycle_max_tier" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "users" ADD COLUMN "cycle_max_tier_end" TIMESTAMP;
ALTER TABLE "users" ADD COLUMN "upgrade_locked_at" TIMESTAMP;
