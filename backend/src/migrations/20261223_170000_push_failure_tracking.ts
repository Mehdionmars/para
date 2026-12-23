import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// Failure tracking for push subscriptions. A subscription the push service
// answers 404/410 for is deleted at once; one that merely errors (a push
// service outage, a rotated VAPID key answered with 403) is counted, and only
// removed once it has been failing for days — see lib/notifications/push.ts.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "push_subscriptions" ADD COLUMN IF NOT EXISTS "failure_count" numeric DEFAULT 0;
    ALTER TABLE "push_subscriptions" ADD COLUMN IF NOT EXISTS "failing_since" timestamp(3) with time zone;
    ALTER TABLE "push_subscriptions" ADD COLUMN IF NOT EXISTS "last_error" varchar;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "push_subscriptions" DROP COLUMN IF EXISTS "failure_count";
    ALTER TABLE "push_subscriptions" DROP COLUMN IF EXISTS "failing_since";
    ALTER TABLE "push_subscriptions" DROP COLUMN IF EXISTS "last_error";
  `)
}
