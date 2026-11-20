import { and, eq, sql } from "drizzle-orm";
import { contacts, db, prospectSuppressions } from "@/lib/db";

export function emailKey(email: string) {
  return "email:" + email.trim().toLowerCase();
}

export async function suppressEmail(email: string) {
  await db.insert(prospectSuppressions).values({ key: emailKey(email) }).onConflictDoNothing();
}

export async function isEmailSuppressed(email: string) {
  const [durable] = await db.select({ key: prospectSuppressions.key }).from(prospectSuppressions)
    .where(eq(prospectSuppressions.key, emailKey(email))).limit(1);
  if (durable) return true;
  const [legacy] = await db.select({ id: contacts.id }).from(contacts).where(and(
    sql`lower(trim(${contacts.email})) = ${email.trim().toLowerCase()}`, eq(contacts.emailOptOut, true),
  )).limit(1);
  return Boolean(legacy);
}
