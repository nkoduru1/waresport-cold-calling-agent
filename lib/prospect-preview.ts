import { createHash, randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { canAccess, type SessionUser } from "@/lib/auth";
import { contacts, db, prospectOrgs, prospectPreviews, prospectPreviewViews } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { OutreachError } from "@/lib/outreach-error";

export const previewsEnabled = () => process.env.OUTREACH_ENABLE_PREVIEWS === "true";
const ACCENT = /^#[0-9a-f]{6}$/i;
const MAX_IMAGE_BYTES = 200 * 1024;
const MAX_VIEWERS_PER_DAY = 256;
const lookupToken = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validateLogo(input: unknown) {
  if (typeof input !== "string" || input.length > Math.ceil(MAX_IMAGE_BYTES * 4 / 3) + 32) {
    throw new OutreachError("Choose a PNG, JPEG or WebP logo under 200 KB.");
  }
  const [, format, base64] = input.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/) ?? [];
  if (!format) throw new OutreachError("Choose a PNG, JPEG or WebP logo under 200 KB.");
  const image = Buffer.from(base64, "base64");
  const valid = format === "png" ? image.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
    : format === "jpeg" ? image.subarray(0, 3).toString("hex") === "ffd8ff"
    : image.toString("ascii", 0, 4) === "RIFF" && image.toString("ascii", 8, 12) === "WEBP";
  if (!valid || image.length > MAX_IMAGE_BYTES || image.toString("base64") !== base64) {
    throw new OutreachError("This logo is invalid or exceeds 200 KB.");
  }
  return input;
}

export const previewLink = (token: string) => appUrl() + "/preview/" + token;

export async function validatePreviewLinks(orgId: string, text: string) {
  const base = new URL(appUrl());
  for (const match of text.matchAll(/https?:\/\/[^\s<>"']+/g)) {
    const raw = match[0].replace(/[),.;!?]+$/, "");
    const link = URL.canParse(raw) ? new URL(raw) : null;
    if (!link || link.origin !== base.origin || !link.pathname.startsWith("/preview/")) continue;
    const token = link.pathname.slice("/preview/".length).replace(/\/$/, "");
    const [preview] = previewsEnabled() && lookupToken.test(token) ? await db.select({ orgId: prospectPreviews.orgId })
      .from(prospectPreviews).where(and(eq(prospectPreviews.token, token), eq(prospectPreviews.published, true))).limit(1) : [];
    if (preview?.orgId !== orgId) {
      throw new OutreachError("The message contains an invalid preview link. Replace it with the current link for this organization.", 409);
    }
  }
}

export async function updateProspectPreview(user: SessionUser, contactId: string, input: Record<string, unknown>) {
  if (!previewsEnabled()) throw new OutreachError("Branded previews are disabled.", 404);
  const [contact] = await db.select({ ownerId: contacts.ownerId, orgId: contacts.prospectOrgId })
    .from(contacts).where(eq(contacts.id, contactId)).limit(1);
  if (!contact?.orgId || !canAccess(user, contact.ownerId)) throw new OutreachError("Organization not found.", 404);
  const orgId = contact.orgId;
  if (input.accent !== undefined && (typeof input.accent !== "string" || !ACCENT.test(input.accent))) {
    throw new OutreachError("Enter a valid brand color.");
  }
  const accent = typeof input.accent === "string" ? input.accent : undefined;
  const logo = input.logo === null ? null : input.logo === undefined ? undefined : validateLogo(input.logo);
  const published = typeof input.published === "boolean" ? input.published : undefined;
  const token = randomUUID();
  const [preview] = await db.insert(prospectPreviews).values({ orgId, token, accent, logo, published })
    .onConflictDoUpdate({
      target: prospectPreviews.orgId,
      set: {
        accent: accent ?? sql`${prospectPreviews.accent}`, logo: logo === undefined ? sql`${prospectPreviews.logo}` : logo,
        published: published ?? sql`${prospectPreviews.published}`,
        token: input.rotate === true || published === false ? token : sql`${prospectPreviews.token}`,
      },
    }).returning({ token: prospectPreviews.token, published: prospectPreviews.published });
  return { url: preview.published ? previewLink(preview.token) : null };
}

export async function getPublicPreview(token: string) {
  if (!previewsEnabled() || !lookupToken.test(token)) return null;
  const [preview] = await db.select({
    name: prospectOrgs.name, sport: prospectOrgs.sport, accent: prospectPreviews.accent, logo: prospectPreviews.logo,
  }).from(prospectPreviews).innerJoin(prospectOrgs, eq(prospectOrgs.id, prospectPreviews.orgId))
    .where(and(eq(prospectPreviews.token, token), eq(prospectPreviews.published, true))).limit(1);
  return preview ?? null;
}

export async function recordPreviewView(token: string, viewer: unknown) {
  if (!previewsEnabled() || !lookupToken.test(token) || typeof viewer !== "string" || !lookupToken.test(viewer)) return;
  const day = new Date().toISOString().slice(0, 10);
  const fingerprint = createHash("sha256").update(token + day + viewer).digest("hex").slice(0, 24);
  await db.execute(sql`
    insert into ${prospectPreviewViews} (org_id, day, viewers)
    select org_id, ${day}, array[${fingerprint}]::text[] from ${prospectPreviews}
    where token = ${token}::uuid and published
    on conflict (org_id, day) do update
    set viewers = array_append(${prospectPreviewViews.viewers}, ${fingerprint}), last_viewed_at = now()
    where not (${fingerprint} = any(${prospectPreviewViews.viewers}))
      and cardinality(${prospectPreviewViews.viewers}) < ${MAX_VIEWERS_PER_DAY}
  `);
}
