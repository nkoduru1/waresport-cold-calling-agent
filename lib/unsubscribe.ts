import { decrypt, encrypt, sign, verifySignature } from "@/lib/crypto";
import { appUrl } from "@/lib/env";

export function unsubscribeUrl(contactId: string, oneClick = false, email?: string) {
  const token = email ? encrypt(email.trim().toLowerCase()) : "";
  const params = new URLSearchParams({ c: contactId, s: sign(token ? contactId + ":" + token : contactId) });
  if (token) params.set("e", token);
  return `${appUrl()}/${oneClick ? "api/unsubscribe" : "unsubscribe"}?${params}`;
}

export function parseUnsubscribeLink(contactId: string, signature: string, token: string) {
  if (!/^[0-9a-f-]{36}$/i.test(contactId) || token.length > 1000) return null;
  if (!verifySignature(token ? contactId + ":" + token : contactId, signature)) return null;
  const email = token ? decrypt(token) : null;
  if (token && !email) return null;
  return { contactId, email };
}
