import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarDays, ClipboardList } from "lucide-react";
import PreviewView from "@/components/preview-view";
import { getPublicPreview } from "@/lib/prospect-preview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Organization preview · Waresport", robots: { index: false, follow: false }, referrer: "no-referrer",
};

const examples = [
  { title: "Registration", icon: ClipboardList, introduction: "Give families one place to find and complete team sign-ups.", items: ["Season registration", "Tryout sign-up", "Registration forms"] },
  { title: "Scheduling", icon: CalendarDays, introduction: "Keep practices and fixtures together so families can see what’s coming up.", items: ["Team practice", "League fixture", "Schedule update"] },
];

export default async function OrganizationPreview({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const preview = await getPublicPreview(token);
  if (!preview) notFound();
  return (
    <main className="min-h-screen bg-[#f6f7f4] px-5 py-10 text-[#161c18] sm:py-16">
      <PreviewView token={token} />
      <div className="mx-auto max-w-4xl space-y-7">
        <header className="overflow-hidden rounded-2xl border border-[#dce3db] bg-white">
          <div className="h-2" style={{ backgroundColor: preview.accent }} />
          <div className="space-y-5 p-6 sm:p-9">
            <p className="text-xs font-semibold tracking-wide text-[#4f5f55]">Waresport product preview</p>
            <div className="flex items-center gap-4">
              {/* Rep-reviewed raster assets are uploaded directly. The preview never fetches a remote image. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {preview.logo && <img src={preview.logo} alt="" className="h-16 w-16 rounded-lg border object-contain p-1.5" />}
              <div>
                <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{preview.name}</h1>
                {preview.sport && <p className="mt-1 text-sm text-[#536056]">{preview.sport}</p>}
              </div>
            </div>
            <p className="max-w-xl text-sm leading-6 text-[#536056]">See how your organization could manage registrations and scheduling in Waresport. The examples below are illustrative. This preview has no live club data.</p>
          </div>
        </header>
        <div className="grid gap-4 sm:grid-cols-2">
          {examples.map(({ title, icon: Icon, introduction, items }) => (
            <section key={title} className="rounded-2xl border border-[#dce3db] bg-white p-6">
              <Icon className="mb-3 h-5 w-5 text-[#4f5f55]" aria-hidden="true" />
              <h2 className="text-lg font-semibold">{title}</h2>
              <p className="mt-1 text-sm leading-6 text-[#536056]">{introduction}</p>
              <ul className="mt-4 divide-y divide-[#e2e7e1] rounded-lg border border-[#e2e7e1]">
                {items.map((item) => <li key={item} className="px-3 py-2.5 text-sm">{item}</li>)}
              </ul>
            </section>
          ))}
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3 text-sm text-[#536056]">
          <span>Illustrative preview by Waresport</span>
          <a className="font-semibold text-[#174c42] underline underline-offset-4" href="https://www.waresport.com/">Explore Waresport</a>
        </footer>
      </div>
    </main>
  );
}
