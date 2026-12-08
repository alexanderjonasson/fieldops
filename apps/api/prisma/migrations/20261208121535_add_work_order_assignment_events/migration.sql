-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "WorkOrderEventType" ADD VALUE 'ASSIGNED';
ALTER TYPE "WorkOrderEventType" ADD VALUE 'STATUS_CHANGED';

-- AlterTable
ALTER TABLE "work_order_events" ADD COLUMN     "assignee_id" TEXT;

-- AddForeignKey
ALTER TABLE "work_order_events" ADD CONSTRAINT "work_order_events_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
