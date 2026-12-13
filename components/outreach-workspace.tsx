"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { TOOL_CATEGORIES, TOUCH_OUTCOMES } from "@/lib/prospect-signals";
import PilotResults from "@/components/pilot-results";
import type { loadOutreach } from "@/lib/prospect-outreach";

type Data = Awaited<ReturnType<typeof loadOutreach>>;
type Touch = Data["history"][number];
type Draft = { id: string; channel: "call" | "email"; subject: string; text: string; source: string };
type Result = { ok?: boolean; contactId?: string; phone?: string; callOpener?: string; subject?: string; text?: string; source?: string };

const button = "rounded-md border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50";
const primary = "rounded-md bg-brand-500 px-3 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50";
const input = "mt-1 w-full rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm";
const box = "rounded-lg border border-gray-200 bg-white p-4";

export default function OutreachWorkspace() {
  const [data, setData] = useState<Data | null>(null);
  const [selection, setSelection] = useState("");
  const [q, setQuery] = useState("");
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [campaign, setCampaign] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [sentRequest, setSentRequest] = useState("");
  const [nextCampaign, setNextCampaign] = useState("");
  const [includePreview, setIncludePreview] = useState(false);

  const reload = useCallback(async () => {
    const response = await fetch("/api/outreach", { cache: "no-store" });
    if (!response.ok) throw new Error("Could not load outreach. Check your session and refresh.");
    const updated: Data = await response.json();
    setData(updated);
    setSelection((current) => updated.rows.some((item) => item.contact.id === current) ? current : updated.rows[0]?.contact.id ?? "");
  }, []);

  useEffect(() => {
    reload().catch((error: Error) => setProblem(error.message));
  }, [reload]);

  function selectContact(id: string) {
    setSelection(id);
    setDraft(null);
    setSentRequest("");
    setCampaign("");
    setIncludePreview(false);
    setProblem("");
    setNotice("");
  }

  async function run(payload: Record<string, unknown>, completed?: (response: Result) => void) {
    setBusy(true);
    setProblem("");
    setNotice("");
    try {
      const response = await fetch("/api/outreach", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "The action failed.");
      completed?.(result);
      await reload();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Could not reach the server.");
      await reload().catch(() => null);
    } finally {
      setBusy(false);
    }
  }

  const active = data?.rows.find((row) => row.contact.id === selection);
  const contact = active?.contact;
  const org = active?.org;
  const priority = active?.priority;
  const preview = active?.preview;
  const logoSource = contact?.site && /^https?:\/\//i.test(contact.site) ? contact.site : null;
  const owned = contact?.ownerId === data?.viewerId;
  const rows = data?.rows.filter(({ contact, org }) =>
    `${contact.name} ${contact.city} ${contact.state} ${org?.sport ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()),
  ) ?? [];
  const views = org ? (data?.previewViews ?? []).filter((view) => view.orgId === org.id).sort((a, b) => b.day.localeCompare(a.day)) : [];
  const group = org ? data?.history.filter((touch) => touch.orgId === org.id) ?? [] : [];

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const tools = Object.fromEntries(TOOL_CATEGORIES.map((category) => [category, fields[category]]));
    void run({ ...fields, tools, action: "save", contactId: selection }, () => setNotice("Organization saved."));
  }

  async function savePreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get("logo");
    let logo: string | null | undefined = form.get("removeLogo") ? null : undefined;
    if (file instanceof File && file.size) {
      if (file.size > 200 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
        setProblem("Choose a PNG, JPEG or WebP logo under 200 KB.");
        return;
      }
      try {
        logo = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      } catch {
        setProblem("Could not read the logo file. Choose it again.");
        return;
      }
    }
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const published = submitter?.getAttribute("value") === "publish" ? true : undefined;
    await run({ action: "preview", contactId: selection, accent: form.get("accent"), logo, published },
      () => setNotice(published ? "Preview published." : "Branding saved."));
  }

  function reserveCall(next: boolean) {
    const callCampaign = next ? nextCampaign : data?.campaigns.find((item) => item.id === campaign)?.channel === "call" ? campaign : "";
    void run({
      action: next ? "next" : "call", contactId: selection, campaignId: callCampaign || null, requestId: crypto.randomUUID(),
    }, (result) => {
      const contactId = result.contactId ?? selection;
      if (next) selectContact(contactId);
      setNotice("Call reserved. Open the phone dialer in the timeline.");
    });
  }

  function generateDraft(channel: Draft["channel"]) {
    setSentRequest("");
    void run({ action: "draft", contactId: selection, includePreview: channel === "email" && includePreview }, (result) => setDraft({
      id: crypto.randomUUID(), channel, subject: result.subject ?? "", source: result.source ?? "",
      text: (channel === "call" ? result.callOpener : result.text) ?? "",
    }));
  }

  function outcome(touch: Touch, value: string) {
    void run({ action: "outcome", touchId: touch.id, outcome: value }, () => {
      setNotice(value === "release" ? "Reservation released." : "Outcome saved.");
    });
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-5 sm:p-7">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Outreach Queue</h1>
          <p className="mt-1 text-sm text-gray-600">Seasonal organizations 3–8 weeks from kickoff appear first.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Campaign for next call" className="rounded-md border border-gray-200 bg-white px-2 py-2 text-sm" value={nextCampaign} onChange={(event) => setNextCampaign(event.target.value)}>
            <option value="">No call campaign</option>
            {data?.campaigns.filter((item) => item.channel === "call" && item.ownerId === data.viewerId)
              .map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <button className={primary} disabled={!data?.callingEnabled || busy} onClick={() => reserveCall(true)}>Reserve next call</button>
        </div>
      </header>
      {problem && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{problem}</p>}
      {notice && <p role="status" className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p>}
      {data && (!data.callingEnabled || !data.emailEnabled) && <p className="text-sm text-gray-600">
        {(!data.callingEnabled && !data.emailEnabled) ? "Calling and email sending are disabled."
          : !data.callingEnabled ? "Calling is disabled." : "Email sending is disabled."}
      </p>}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(230px,0.8fr)_minmax(0,2fr)]">
        <section className={box}>
          <label className="text-sm font-medium">Search contacts<input className={input} value={q} onChange={(event) => setQuery(event.target.value)} placeholder="Organization, city or sport" /></label>
          <p className="mt-3 text-sm text-gray-600"><Link href="/contacts" className="underline">Find or import contacts</Link></p>
          <ul className="mt-3 max-h-[40rem] divide-y divide-gray-100 overflow-auto">
            {rows.map(({ contact, priority, org }) => <li key={contact.id}>
              <button type="button" aria-pressed={selection === contact.id}
                className={`w-full rounded-md px-2 py-2 text-left hover:bg-gray-50 ${selection === contact.id ? "bg-brand-50" : ""}`}
                disabled={busy} onClick={() => selectContact(contact.id)}>
                <span className="block text-sm font-semibold text-gray-900">{contact.name}</span>
                <span className="block text-xs text-gray-600">{[contact.city, contact.state].filter(Boolean).join(", ")}{org?.sport ? ` · ${org.sport}` : ""}</span>
                <span className="block text-xs text-gray-600">{priority?.total != null ? `Score ${priority.total}${priority.inWindow ? " · In season window" : ""}` : org ? "Season unknown" : "Needs profile"}</span>
              </button>
            </li>)}
          </ul>
          {!rows.length && <p className="py-3 text-sm text-gray-600">{data ? "No matching contacts." : "Loading outreach…"}</p>}
        </section>
        <div className="min-w-0 space-y-4">
          {contact && <section className={box}>
            <h2 className="text-lg font-semibold">{contact.name}</h2>
            <p className="text-sm text-gray-600">{[contact.contactName, contact.city, contact.state].filter(Boolean).join(" · ")}</p>
            {priority && <dl className="mt-3 grid gap-2 rounded-md bg-gray-50 p-3 text-sm sm:grid-cols-4">
              <div><dt>ICP score</dt><dd className="font-semibold">{priority.total ?? "Unknown"}</dd></div>
              <div><dt>Timing</dt><dd>{priority.timing === null ? "Unknown" : `${priority.timing}/60`}</dd></div>
              <div><dt>Size</dt><dd>{priority.size === null ? "Unknown" : `${priority.size}/20`}</dd></div>
              <div><dt>Tools</dt><dd>{priority.fragmentation === null ? "Unknown" : `${priority.fragmentation}/20`}</dd></div>
            </dl>}
            <form key={contact.id} onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium">Sport<input className={input} name="sport" defaultValue={org?.sport ?? ""} /></label>
              <label className="text-sm font-medium">Season start<input className={input} type="date" name="seasonStart" defaultValue={org?.seasonStart ?? ""} /></label>
              <label className="text-sm font-medium">Team count<input className={input} name="teams" type="number" min="0" defaultValue={org?.teams ?? ""} /></label>
              <label className="text-sm font-medium">Player count<input className={input} name="players" type="number" min="0" defaultValue={org?.players ?? ""} /></label>
              {TOOL_CATEGORIES.map((category) => <label key={category} className="text-sm font-medium capitalize">{category} tool<input className={input} name={category} defaultValue={org?.tools[category] ?? ""} /></label>)}
              <label className="text-sm font-medium">Confirmed timezone<input className={input} name="timezone" defaultValue={org?.timezone ?? ""} placeholder="America/Chicago" /></label>
              <label className="text-sm font-medium">Signal source<input className={input} name="signalSource" defaultValue={org?.signalSource ?? ""} placeholder="Official schedule URL or verified notes" /></label>
              <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" name="outreachPhoneReviewed" defaultChecked={contact.outreachPhoneReviewed} /> I verified this number against the pilot’s calling and suppression policy.</label>
              <div className="sm:col-span-2"><button type="submit" disabled={busy} className={button}>Save organization</button></div>
            </form>
          </section>}
          {contact && org && data?.previewEnabled && <section className={box}>
            <h2 className="mb-2 text-lg font-semibold">Branded preview</h2>
            <p className="text-sm text-gray-600">Use a logo and color reviewed from the organization’s public materials. The published link shows only the organization name, sport, branding, and illustrative modules.</p>
            {logoSource && <a href={logoSource} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm underline">Check the organization’s website</a>}
            <form key={contact.id} onSubmit={savePreview} className="mt-4 flex flex-wrap items-end gap-3">
              <label className="text-sm font-medium">Logo<input className={input} name="logo" type="file" accept="image/png,image/jpeg,image/webp" /></label>
              <label className="text-sm font-medium">Brand color<input className={input} name="accent" type="color" defaultValue={preview?.accent ?? "#174C42"} /></label>
              {preview?.hasLogo && <label className="pb-2 text-sm"><input type="checkbox" name="removeLogo" /> Remove current logo</label>}
              <button type="submit" value="save" className={button} disabled={busy}>Save branding</button>
              {!preview?.url && <button type="submit" value="publish" className={primary} disabled={busy}>Publish preview</button>}
            </form>
            {preview?.url && <div className="mt-3 flex flex-wrap items-center gap-2">
              <a href={preview.url} target="_blank" rel="noreferrer" className="text-sm font-medium underline">Open public preview</a>
              <button type="button" className={button} disabled={busy} onClick={() => {
                if (window.confirm("Replace the link? The previous preview link will stop working.")) {
                  setDraft(null);
                  void run({ action: "preview", contactId: selection, rotate: true }, () => setNotice("New preview link published."));
                }
              }}>Replace link</button>
              <button type="button" className={button} disabled={busy} onClick={() => {
                setIncludePreview(false);
                setDraft(null);
                void run({ action: "preview", contactId: selection, published: false }, () => setNotice("Preview unpublished."));
              }}>Unpublish</button>
            </div>}
          </section>}
          {contact && org && <section className={box}>
            <h2 className="mb-3 text-lg font-semibold">Contact</h2>
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="Campaign for this contact" className="rounded-md border border-gray-200 bg-white px-2 py-2 text-sm" value={campaign} onChange={(event) => setCampaign(event.target.value)}>
                <option value="">No campaign</option>
                {data?.campaigns.filter((item) => item.ownerId === contact.ownerId).map((item) =>
                  <option key={item.id} value={item.id}>{item.name} ({item.channel})</option>)}
              </select>
              <button className={button} disabled={!owned || !data?.callingEnabled || !contact.phone || !contact.outreachPhoneReviewed || busy} onClick={() => reserveCall(false)}>Reserve call</button>
              <button className={button} disabled={busy} onClick={() => generateDraft("call")}>Draft call opener</button>
              <button className={button} disabled={!contact.email || busy} onClick={() => generateDraft("email")}>Draft email</button>
            </div>
            {preview?.url && <label className="mt-3 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={includePreview} onChange={(event) => setIncludePreview(event.target.checked)} />
              Include the published preview link when drafting email
            </label>}
            {draft?.channel === "call" && <div className="mt-4 rounded-md border border-gray-200 p-3">
              <p className="text-xs text-gray-600">{draft.source} · Review before calling.</p>
              <p className="mt-2 whitespace-pre-line text-sm text-gray-900">{draft.text}</p>
            </div>}
            {draft?.channel === "email" && <form className="mt-4 space-y-3" onSubmit={(event) => {
              event.preventDefault();
              if (sentRequest === draft.id) return;
              if (!window.confirm("Send this reviewed email from your connected inbox?")) return;
              setSentRequest(draft.id);
              void run({ action: "send", contactId: contact.id, requestId: draft.id, text: draft.text, subject: draft.subject,
                campaignId: data?.campaigns.find((item) => item.id === campaign)?.channel === "email" ? campaign : null },
              () => { setDraft(null); setNotice("Email sent."); });
            }}>
              <p className="text-xs text-gray-600" role="status">{draft.source} · Review before sending.</p>
              <label className="block text-sm font-medium">Subject<input className={input} required maxLength={200} value={draft.subject} onChange={(event) => setDraft({ ...draft, subject: event.target.value })} /></label>
              <div>
                <label className="block text-sm font-medium" htmlFor="outreach-draft-message">Message</label>
                <textarea id="outreach-draft-message" className={input} rows={8} maxLength={10000} required value={draft.text} onChange={(event) => setDraft({ ...draft, text: event.target.value })} />
              </div>
              <button className={primary} disabled={busy || !owned || !data?.emailEnabled || sentRequest === draft.id}>Send reviewed email</button>
            </form>}
          </section>}
          {org && <section className={box}>
            <h2 className="mb-2 text-lg font-semibold">Timeline</h2>
            {!group.length && !views.length && <p className="text-sm text-gray-600">No outreach recorded.</p>}
            {views.length > 0 && <ul aria-label="Recent public preview views" className="mb-3 divide-y divide-gray-100">
              {views.map((view) => <li key={view.id} className="py-2 text-sm">
                <span className="font-medium">Preview views</span> · {view.count}{view.count >= 256 ? "+" : ""} · {view.day} UTC
              </li>)}
            </ul>}
            <ul className="divide-y divide-gray-100">
              {group.map((touch) => <li key={touch.id} className="py-2">
                <p className="text-sm font-medium capitalize">{touch.channel} · {TOUCH_OUTCOMES[touch.outcome as keyof typeof TOUCH_OUTCOMES] ?? touch.outcome ?? (touch.replyAt ? "Reply" : touch.status)}</p>
                <p className="mb-2 text-xs text-gray-600">{new Date(touch.createdAt).toLocaleString()} · {touch.campaign ?? "No campaign"}</p>
                {(touch.status === "completed" || touch.status === "reserved") && <div className="flex flex-wrap gap-1">
                  {Object.entries(TOUCH_OUTCOMES).map(([value, label]) => <button key={value} disabled={busy} className={button} onClick={() => outcome(touch, value)}>{label}</button>)}
                  <button disabled={busy} className={button} onClick={() => outcome(touch, touch.channel === "call" ? "do-not-call" : "unsubscribe")}>{touch.channel === "call" ? "Do not call" : "Unsubscribe"}</button>
                  {touch.status === "reserved" && <button disabled={busy || !data?.callingEnabled} className={primary}
                    onClick={() => void run({ action: "dial", touchId: touch.id }, (result) => {
                      if (result.phone) window.location.href = `tel:${result.phone}`;
                    })}>Open phone dialer</button>}
                  {touch.status === "reserved" && <button disabled={busy} className={button} onClick={() => outcome(touch, "release")}>Release without dialing</button>}
                </div>}
                {(touch.status === "review" || touch.status === "sending") && <div className="space-y-2">
                  <p className="text-sm text-gray-600">Check the mailbox’s Sent folder before resolving this email.</p>
                  <div className="flex flex-wrap gap-1">
                    {([true, false] as const).map((sent) => <button key={String(sent)} type="button" disabled={busy} className={button}
                      onClick={() => {
                        const prompt = sent ? "Confirm this email appears in the Sent folder?" : "Confirm this email did not send and can be retried?";
                        if (window.confirm(prompt)) void run({ action: "resolve-email", touchId: touch.id, sent }, () => setNotice("Email status saved."));
                      }}>{sent ? "Confirm sent" : "Confirm no send"}</button>)}
                  </div>
                </div>}
              </li>)}
            </ul>
          </section>}
        </div>
      </div>
      <PilotResults stats={data?.stats} />
    </div>
  );
}
