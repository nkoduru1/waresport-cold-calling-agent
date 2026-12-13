import { NextResponse } from "next/server";
import { authed } from "@/lib/auth";

export const POST = authed(async () => NextResponse.json({
  error: "Automated launch is disabled. Use the Outreach Queue to place a call or send a reviewed email.",
}, { status: 409 }));
