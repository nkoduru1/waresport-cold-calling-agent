import { NextResponse } from "next/server";
import { authed } from "@/lib/auth";
import { syncMailboxes } from "@/lib/inbox-sync";
import { wakeSnoozed } from "@/lib/background";

export const maxDuration = 60;

export const POST = authed(async (_req, _ctx, user) => {
  try {
    const sync = await syncMailboxes({ userId: user.id, staleMs: 10_000, deadline: Date.now() + 25_000 });
    await wakeSnoozed();
    return NextResponse.json({ ok: true, sync });
  } catch {
    console.error("[outreach] inbox refresh failed", { userId: user.id });
    return NextResponse.json({ error: "Could not refresh the inbox. Check your mailbox connection." }, { status: 502 });
  }
});
