-- CreateTable
CREATE TABLE "demo_organizations" (
    "organization_id" TEXT NOT NULL,
    "dispatcher_id" TEXT NOT NULL,
    "technician_id" TEXT NOT NULL,
    "customer_user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "demo_organizations_pkey" PRIMARY KEY ("organization_id")
);

-- CreateIndex
CREATE INDEX "demo_organizations_created_at_idx" ON "demo_organizations"("created_at");

-- AddForeignKey
ALTER TABLE "demo_organizations" ADD CONSTRAINT "demo_organizations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
