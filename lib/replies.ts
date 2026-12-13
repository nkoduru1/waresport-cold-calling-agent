import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { randomUUID } from "crypto";
import { db, contacts, emails, inboundMessages, users } from "@/lib/db";
import { activeMailboxFor, replySubject, withMailbox } from "@/lib/mail";
import { unsubscribeUrl } from "@/lib/email";
import { getOrgSettings } from "@/lib/settings";
import { isEmailSuppressed } from "@/lib/suppression";
import { renderEmail } from "@/lib/templates";
import { appUrl, isPublicUrl } from "@/lib/env";

export class OutreachEmailPreflightError extends Error {}

async function outreachMessage(subject: string, text: string, contactId: string, to: string) {
  if (process.env.OUTREACH_ENABLE_REP_EMAIL !== "true") throw new OutreachEmailPreflightError("Rep email is disabled.");
  const org = await getOrgSettings();
  if (!org.mailingAddress.trim()) throw new OutreachEmailPreflightError("Set the company mailing address before sending.");
  if (!isPublicUrl(appUrl()) || !appUrl().startsWith("https://")) {
    throw new OutreachEmailPreflightError("A public HTTPS APP_URL is required for unsubscribe links.");
  }
  if (await isEmailSuppressed(to)) throw new OutreachEmailPreflightError("This address is unsubscribed.");
  const unsubscribe = unsubscribeUrl(contactId, true, to);
  return {
    ...renderEmail({ subject, body: text }, {}, {
      companyName: org.companyName, mailingAddress: org.mailingAddress, unsubscribeUrl: unsubscribeUrl(contactId, false, to),
    }, { renderVariables: false }),
    headers: { "List-Unsubscribe": `<${unsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

/** Sends a reply in the same thread as an inbound message, from the inbox it arrived in. */
export async function sendReply(inboundId: string, text: string) {
  const [msg] = await db.select().from(inboundMessages).where(eq(inboundMessages.id, inboundId)).limit(1);
  if (!msg || !msg.contactId) throw new Error("Message not found");
  const [owner] = await db.select().from(users).where(eq(users.id, msg.ownerId)).limit(1);
  const mb = await activeMailboxFor(msg.ownerId, msg.mailboxId);
  if (!mb || mb.id !== msg.mailboxId) throw new Error("The inbox this reply came to isn't connected anymore — reconnect it in Settings.");

  const subject = replySubject(msg.subject || "Following up");
  const message = await outreachMessage(subject, text, msg.contactId, msg.fromEmail);
  const sent = await withMailbox(mb, (api, token) => api.send(token, {
    fromName: owner.name,
    fromEmail: mb.email,
    to: msg.fromEmail,
    ...message,
    thread: { threadId: msg.threadId, messageIdHeader: msg.messageIdHeader, providerMessageId: msg.providerMessageId },
  }));
  const now = new Date();
  await db.insert(emails).values({
    ownerId: msg.ownerId, contactId: msg.contactId, campaignId: msg.campaignId, kind: "reply",
    dedupeKey: `reply:${msg.id}:${randomUUID()}`, toEmail: msg.fromEmail, subject, subjectTemplate: null,
    html: message.html, text: message.text, sendAt: now, sentAt: now, status: "sent",
    mailboxId: mb.id, providerMessageId: sent.id, threadId: sent.threadId, messageIdHeader: sent.messageIdHeader,
  });
  await db.update(inboundMessages).set({ status: "replied", handledAt: now }).where(eq(inboundMessages.id, msg.id));
}

/** Sends a one-off email to a contact, continuing the latest thread with them when there is one. */
export async function composeToContact(
  contactId: string, userId: string, text: string, subject?: string,
  pilot?: { campaignId: string | null; dedupeKey: string; expectedEmail: string },
) {
  const [contact] = await db.select().from(contacts).where(and(eq(contacts.id, contactId), eq(contacts.ownerId, userId))).limit(1);
  if (!contact?.email) throw new OutreachEmailPreflightError("This contact has no email address.");
  if (contact.emailOptOut) throw new OutreachEmailPreflightError("This contact unsubscribed from emails.");
  if (contact.emailBounced) throw new OutreachEmailPreflightError("This contact’s email previously bounced.");
  if (pilot && contact.email !== pilot.expectedEmail) throw new OutreachEmailPreflightError("The contact email changed. Refresh before sending.");
  const [owner] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const mb = await activeMailboxFor(userId);
  if (!mb) throw new OutreachEmailPreflightError("Connect your Gmail or Outlook inbox in Settings first.");

  const [last] = await db.select().from(emails)
    .where(and(eq(emails.contactId, contactId), eq(emails.mailboxId, mb.id), inArray(emails.status, ["sent"]), isNotNull(emails.threadId)))
    .orderBy(desc(emails.sentAt)).limit(1);
  const subj = subject?.trim() || (last ? replySubject(last.subject) : `Quick follow-up for ${contact.clubName}`);
  const message = await outreachMessage(subj, text, contact.id, contact.email);
  const sent = await withMailbox(mb, (api, token) => api.send(token, {
    fromName: owner.name, fromEmail: mb.email, to: contact.email!, ...message,
    thread: last && !subject?.trim() ? { threadId: last.threadId, messageIdHeader: last.messageIdHeader, providerMessageId: last.providerMessageId } : undefined,
  }));
  const now = new Date();
  const [record] = await db.insert(emails).values({
    ownerId: userId, contactId, campaignId: pilot ? pilot.campaignId : last?.campaignId ?? null, kind: "followup",
    dedupeKey: pilot?.dedupeKey ?? `followup:${contactId}:${randomUUID()}`, toEmail: contact.email, subject: subj, subjectTemplate: subj,
    html: message.html, text: message.text, sendAt: now, sentAt: now, status: "sent",
    mailboxId: mb.id, providerMessageId: sent.id, threadId: sent.threadId, messageIdHeader: sent.messageIdHeader,
  }).returning({ id: emails.id });
  return { id: record.id, sentAt: now };
}
