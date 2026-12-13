import { and, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { db, calls, campaignContacts } from "@/lib/db";
import { getCall, isCallFinished, stopCall } from "@/lib/bland";
import { processCallResult } from "@/lib/automation";

export function toE164(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 11 && digits.startsWith("1") ? `+${digits}` : `+1${digits}`;
}

/** Catches calls whose webhook never arrived (e.g. running locally) by polling Bland. */
export async function syncStaleCalls(opts: { campaignId?: string; deadline?: number; ownerId?: string } = {}) {
  const conds = [
    eq(calls.status, "scheduled"),
    isNull(calls.processedAt),
    lte(calls.scheduledFor, new Date(Date.now() - 2 * 60_000)),
    sql`${calls.blandCallId} is not null`,
  ];
  if (opts.campaignId) conds.push(eq(calls.campaignId, opts.campaignId));
  if (opts.ownerId) conds.push(eq(calls.ownerId, opts.ownerId));
  const stale = await db.select({ id: calls.id, blandCallId: calls.blandCallId }).from(calls).where(and(...conds)).limit(50);

  let synced = 0;
  for (const s of stale) {
    if (opts.deadline && Date.now() > opts.deadline) break;
    try {
      const bc = await getCall(s.blandCallId!);
      if (!isCallFinished(bc)) continue;
      const r = await processCallResult(s.id, bc);
      if (r.processed) synced++;
    } catch (e) {
      console.error("[sync] call", s.blandCallId, e);
    }
  }
  return synced;
}

/** Cancels calls queued for later so a paused campaign stops dialing. */
export async function cancelFutureCalls(campaignId: string) {
  const future = await db
    .select({ id: calls.id, blandCallId: calls.blandCallId, contactId: calls.contactId })
    .from(calls)
    .where(and(eq(calls.campaignId, campaignId), eq(calls.status, "scheduled"), isNull(calls.processedAt),
      gte(calls.scheduledFor, new Date(Date.now() + 60_000))));

  let cancelled = 0;
  let notStopped = 0;
  for (const f of future) {
    const stopped = f.blandCallId ? await stopCall(f.blandCallId) : true;
    if (!stopped) { notStopped++; continue; }
    await db.update(calls).set({ status: "cancelled", outcome: "cancelled", processedAt: new Date() }).where(eq(calls.id, f.id));
    await db.update(campaignContacts)
      .set({ status: "pending", attempts: sql`greatest(${campaignContacts.attempts} - 1, 0)` })
      .where(and(eq(campaignContacts.campaignId, campaignId), eq(campaignContacts.contactId, f.contactId)));
    cancelled++;
  }
  return { cancelled, notStopped };
}
