-- AlterTable
ALTER TABLE "work_orders" ADD COLUMN     "machine_id" TEXT;

-- CreateTable
CREATE TABLE "machines" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "model" TEXT,
    "serial_number" TEXT,
    "location" TEXT,
    "installed_on" DATE,
    "notes" TEXT,
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "machines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "machines_organization_id_name_idx" ON "machines"("organization_id", "name");

-- CreateIndex
CREATE INDEX "machines_customer_id_idx" ON "machines"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "machines_organization_id_serial_number_key" ON "machines"("organization_id", "serial_number");

-- CreateIndex
CREATE INDEX "work_orders_machine_id_idx" ON "work_orders"("machine_id");

-- AddForeignKey
ALTER TABLE "machines" ADD CONSTRAINT "machines_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "machines" ADD CONSTRAINT "machines_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "machines"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
