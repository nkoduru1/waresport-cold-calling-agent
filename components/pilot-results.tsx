import type { pilotStats } from "@/lib/prospect-outreach";

export default function PilotResults({ stats }: { stats?: Awaited<ReturnType<typeof pilotStats>> }) {
  const overall = stats?.find((row) => row.dimension === "Overall");
  return (
    <section className="rounded-lg border border-gray-200 bg-white p-4">
      <h2 className="text-lg font-semibold">Meetings booked per 100 touches</h2>
      <p className="mt-1 text-sm text-gray-600">First rep-logged meeting per organization. Includes completed calls and sent emails from the outreach queue.</p>
      {overall ? <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-gray-200"><th className="py-2">Group</th><th>Meetings</th><th>Touches</th><th>Per 100</th></tr></thead>
          <tbody>{stats?.map((item, index) => <tr key={`${item.dimension}-${index}`} className="border-b border-gray-100">
            <td className="py-2">{item.dimension === "Overall" ? item.label : `${item.dimension} · ${item.label}`}</td>
            <td>{item.meetings}</td><td>{item.touches}</td><td>{(100 * item.meetings / item.touches).toFixed(1)}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="mt-3 text-sm text-gray-600">{stats ? "No completed touches in this view." : "Loading outcomes…"}</p>}
    </section>
  );
}
