import { NextResponse } from "next/server";
import { updateProspectPreview } from "@/lib/prospect-preview";
import { authed } from "@/lib/auth";
import {
  dialReservedCall, isUuid, loadOutreach, logOutcome, OutreachError, prepareCall, prepareNextCall,
  prospectDraft, resolveEmailSend, saveProspect, sendProspectEmail,
} from "@/lib/prospect-outreach";

export const maxDuration = 45;

export const GET = authed(async (_req, _ctx, user) => NextResponse.json(await loadOutreach(user)));

export const POST = authed(async (req, _ctx, user) => {
  const body = await req.json().catch(() => null);
  if (!body || typeof body.action !== "string") return NextResponse.json({ error: "Choose an action." }, { status: 400 });
  const { action, contactId, requestId, touchId, campaignId } = body;
  try {
    if (action === "dial" && isUuid(touchId)) return NextResponse.json(await dialReservedCall(user, touchId));
    if (action === "resolve-email" && isUuid(touchId) && typeof body.sent === "boolean") {
      await resolveEmailSend(user, touchId, body.sent);
      return NextResponse.json({ ok: true });
    }
    if (action === "outcome" && isUuid(touchId) && typeof body.outcome === "string") {
      await logOutcome(user, touchId, body.outcome);
      return NextResponse.json({ ok: true });
    }
    if (campaignId != null && !isUuid(campaignId)) throw new OutreachError("Choose a valid campaign.");
    if (action === "next" && isUuid(requestId)) {
      return NextResponse.json(await prepareNextCall(user, campaignId ?? null, requestId));
    }
    if (!isUuid(contactId)) throw new OutreachError("Choose a contact.");
    if (action === "save") return NextResponse.json({ orgId: await saveProspect(user, contactId, body) });
    if (action === "preview") return NextResponse.json(await updateProspectPreview(user, contactId, body));
    if (action === "draft") return NextResponse.json(await prospectDraft(user, contactId, body.includePreview === true));
    if (action === "call" && isUuid(requestId)) {
      return NextResponse.json(await prepareCall(user, contactId, campaignId ?? null, requestId));
    }
    if (action === "send" && isUuid(requestId)) {
      const text = typeof body.text === "string" ? body.text.trim() : "";
      const subject = typeof body.subject === "string" ? body.subject.trim() : "";
      if (!subject || subject.length > 200 || !text || text.length > 10_000) throw new OutreachError("Enter a subject and message.");
      await sendProspectEmail(user, contactId, campaignId ?? null, requestId, text, subject);
      return NextResponse.json({ ok: true, touchId: requestId });
    }
    throw new OutreachError("Choose a valid action.");
  } catch (error) {
    if (error instanceof OutreachError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("[outreach] action failed", { action, contactId, touchId, requestId });
    return NextResponse.json({ error: "Outreach could not finish the action. Refresh before trying again." }, { status: 500 });
  }
});
