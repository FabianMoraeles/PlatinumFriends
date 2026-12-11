ALTER TABLE "users" RENAME COLUMN "accent" TO "theme";
ALTER TABLE "users" ALTER COLUMN "theme" SET DEFAULT 'clasico';
UPDATE "users" SET "theme" = 'clasico';
