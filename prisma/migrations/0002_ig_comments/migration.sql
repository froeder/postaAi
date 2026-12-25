-- CreateEnum
CREATE TYPE "CommentStatus" AS ENUM ('PENDING', 'APPROVED', 'SENDING', 'REPLIED', 'IGNORED', 'FAILED');

-- CreateTable
CREATE TABLE "IgComment" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "mediaCaption" TEXT NOT NULL DEFAULT '',
    "mediaUrl" TEXT,
    "username" TEXT NOT NULL DEFAULT '',
    "text" TEXT NOT NULL,
    "commentedAt" TIMESTAMP(3) NOT NULL,
    "category" TEXT,
    "reply" TEXT NOT NULL DEFAULT '',
    "status" "CommentStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "approvedAt" TIMESTAMP(3),
    "repliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IgComment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "IgComment_externalId_key" ON "IgComment"("externalId");

-- CreateIndex
CREATE INDEX "IgComment_status_approvedAt_idx" ON "IgComment"("status", "approvedAt");

-- AddForeignKey
ALTER TABLE "IgComment" ADD CONSTRAINT "IgComment_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "SocialAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
