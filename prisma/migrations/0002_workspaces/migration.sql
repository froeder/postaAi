-- CreateTable
CREATE TABLE "Workspace" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#6366f1',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Workspace_pkey" PRIMARY KEY ("id")
);

-- Perfil padrão: recebe todas as contas e posts já existentes
INSERT INTO "Workspace" ("id", "name", "updatedAt") VALUES ('default', 'Principal', CURRENT_TIMESTAMP);

-- AlterTable (backfill via DEFAULT e remoção do DEFAULT em seguida)
ALTER TABLE "SocialAccount" ADD COLUMN "workspaceId" TEXT NOT NULL DEFAULT 'default';
ALTER TABLE "SocialAccount" ALTER COLUMN "workspaceId" DROP DEFAULT;

ALTER TABLE "Post" ADD COLUMN "workspaceId" TEXT NOT NULL DEFAULT 'default';
ALTER TABLE "Post" ALTER COLUMN "workspaceId" DROP DEFAULT;

-- CreateIndex
CREATE INDEX "SocialAccount_workspaceId_idx" ON "SocialAccount"("workspaceId");

-- CreateIndex
CREATE INDEX "Post_workspaceId_scheduledAt_idx" ON "Post"("workspaceId", "scheduledAt");

-- AddForeignKey
ALTER TABLE "SocialAccount" ADD CONSTRAINT "SocialAccount_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Post" ADD CONSTRAINT "Post_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
