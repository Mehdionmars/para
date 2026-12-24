import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// What the customer is told about their own appointment: received, confirmed,
// cancelled, rescheduled. Four labels on the notifications type enum, next to
// BOOKING_REQUESTED, which is the shop's alert (20261016_100000_bookings).
//
// Nothing else changes in the schema: the messages are rows of the existing
// notifications table, keyed by `dedupe_key`.
//
// Apply this BEFORE the code that writes the new values goes live: an insert
// naming a label the enum does not have is refused by Postgres.
//
// Safe to run twice: IF NOT EXISTS.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TYPE "public"."enum_notifications_type" ADD VALUE IF NOT EXISTS 'BOOKING_RECEIVED';
    ALTER TYPE "public"."enum_notifications_type" ADD VALUE IF NOT EXISTS 'BOOKING_CONFIRMED';
    ALTER TYPE "public"."enum_notifications_type" ADD VALUE IF NOT EXISTS 'BOOKING_CANCELLED';
    ALTER TYPE "public"."enum_notifications_type" ADD VALUE IF NOT EXISTS 'BOOKING_RESCHEDULED';
  `)
}

// The labels are left in place: Postgres cannot drop a value from an enum, and
// unused ones are harmless.
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`SELECT 1`)
}
