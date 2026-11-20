import fs from "node:fs";
import postgres from "postgres";

for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(file)) process.loadEnvFile(file);
}
const ownerEmail = process.argv[2]?.trim().toLowerCase();
if (!process.env.DATABASE_URL || !ownerEmail || !process.argv.includes("--confirm")) {
  console.error("Usage: npm run db:seed-pilot -- REP_EMAIL --confirm");
  process.exit(1);
}
const databaseUrl = new URL(process.env.DATABASE_URL);
databaseUrl.searchParams.delete("channel_binding");
const sql = postgres(databaseUrl.toString(), { max: 1 });

const cityDirectory = "https://www.austintexas.gov/parks/youth-sports-partners";
const records = [
  {
    name: "Town & Country Optimist Club", sport: "Multi-sport",
    site: "https://www.tandcsports.org/", source: "https://www.tandcsports.org/",
    email: "programs@tandcsports.org", phone: "",
    tools: { registration: "PlayMetrics (winter futsal); SportsEngine (spring softball and kickball)" },
  },
  {
    name: "North Austin Soccer Alliance", sport: "Soccer",
    site: "https://www.northaustinsoccer.org/", source: cityDirectory,
    email: "admin@northaustinsoccer.org", phone: "5127794034", tools: {},
  },
  {
    name: "Greater East Austin Youth Association", sport: "Baseball and softball",
    site: "https://geaya.org/", source: cityDirectory, email: null, phone: "", tools: {},
  },
];

try {
  const count = await sql.begin(async (tx) => {
    const [rep] = await tx`select id from users where email = ${ownerEmail} and not disabled for update`;
    if (!rep) throw new Error("No active rep found with that email.");
    let added = 0;
    for (const record of records) {
      const identity = record.name.toLowerCase() + "|austin|tx";
      await tx`insert into prospect_orgs (identity, name, sport, timezone, signal_source, tools)
        values (${identity}, ${record.name}, ${record.sport}, 'America/Chicago', ${record.source}, ${tx.json(record.tools)})
        on conflict (identity) do nothing`;
      const [{ id: orgId }] = await tx`select id from prospect_orgs where identity = ${identity}`;
      const [contact] = await tx`select id, prospect_org_id from contacts where owner_id = ${rep.id}
        and (prospect_org_id = ${orgId} or lower(club_name) = lower(${record.name})
          or (${record.phone} <> '' and phone = ${record.phone})) limit 1`;
      if (contact) {
        if (!contact.prospect_org_id) await tx`update contacts set prospect_org_id = ${orgId} where id = ${contact.id}`;
        continue;
      }
      await tx`insert into contacts (owner_id, prospect_org_id, club_name, phone, email, website, city, state, source)
        values (${rep.id}, ${orgId}, ${record.name}, ${record.phone}, ${record.email}, ${record.site}, 'Austin', 'TX', 'manual')`;
      added++;
    }
    return added;
  });
  console.log(`Added ${count} real organization contacts. Phone review and missing season data are still required.`);
} finally {
  await sql.end();
}
