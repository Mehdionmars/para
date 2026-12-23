import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// Who a push subscription belongs to. Customers are addressed by the email on
// their order; staff devices receive the shop's own alerts (new order, low
// stock, booking). Existing rows are all customers, hence the default.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "push_subscriptions" ADD COLUMN IF NOT EXISTS "audience" varchar DEFAULT 'customer' NOT NULL;
    CREATE INDEX IF NOT EXISTS "push_subscriptions_audience_idx" ON "push_subscriptions" USING btree ("audience");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP INDEX IF EXISTS "push_subscriptions_audience_idx";
    ALTER TABLE "push_subscriptions" DROP COLUMN IF EXISTS "audience";
  `)
}
