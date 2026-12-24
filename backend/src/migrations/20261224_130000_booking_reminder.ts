import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// The reminder a customer gets the evening before their appointment. One more
// label on the notifications type enum, next to the four added by
// 20261224_100000_booking_customer_notifications.
//
// Nothing else changes in the schema: a reminder is a row of the existing
// notifications table, keyed by `dedupe_key`.
//
// Apply this BEFORE the code that writes the new value goes live: an insert
// naming a label the enum does not have is refused by Postgres.
//
// Safe to run twice: IF NOT EXISTS.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TYPE "public"."enum_notifications_type" ADD VALUE IF NOT EXISTS 'BOOKING_REMINDER';
  `)
}

// The label is left in place: Postgres cannot drop a value from an enum, and an
// unused one is harmless.
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`SELECT 1`)
}
