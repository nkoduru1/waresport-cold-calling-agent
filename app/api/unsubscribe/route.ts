import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db, contacts, emails } from "@/lib/db";
import { parseUnsubscribeLink } from "@/lib/unsubscribe";
import { suppressEmail } from "@/lib/suppression";
import { cancelEmails } from "@/lib/email";

export async function POST(req: NextRequest) {
  const c = req.nextUrl.searchParams.get("c") ?? "";
  const s = req.nextUrl.searchParams.get("s") ?? "";
  const e = req.nextUrl.searchParams.get("e") ?? "";
  const link = parseUnsubscribeLink(c, s, e);
  if (!link) return NextResponse.json({ error: "Invalid link" }, { status: 400 });

  const [contact] = await db.select({ email: contacts.email }).from(contacts).where(eq(contacts.id, c));
  const email = link.email ?? contact?.email?.trim().toLowerCase();
  if (email) {
    await suppressEmail(email);
    await db.update(contacts).set({ emailOptOut: true, updatedAt: new Date() })
      .where(sql`lower(trim(${contacts.email})) = ${email}`);
    try {
      await cancelEmails(sql`lower(trim(${emails.toEmail})) = ${email}`);
    } catch {
      console.error("[outreach] opted out but could not cancel scheduled mail", { contactId: c });
    }
  }

  if (req.headers.get("content-type")?.includes("application/x-www-form-urlencoded")) {
    const body = await req.text();
    if (!new URLSearchParams(body).has("List-Unsubscribe")) {
      const redirect = new URL("/unsubscribe", req.url);
      redirect.search = new URLSearchParams({ c, s, e, done: "1" }).toString();
      return NextResponse.redirect(redirect, 303);
    }
  }
  return NextResponse.json({ ok: true });
}
