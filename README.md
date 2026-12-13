# Waresport Outreach Platform

A rep-led sales workspace for Waresport. The **Outreach Queue** ranks sports organizations using known season dates, size, and tools. Reps reserve one call at a time, review personalized email drafts, record outcomes, and track meetings booked per 100 touches. Existing inbox, campaign history, demo and pipeline screens remain available. Refresh inboxes manually.

- [Rep guide](docs/REP_GUIDE.md)
- [Staging checklist and seed data](docs/PILOT_SMOKE.md)

## Run it locally

For an empty database, set a random `ADMIN_SETUP_TOKEN` of at least 32 characters before opening `/setup`. Create the first admin with that token, then remove it from the environment. OAuth sign-in requires an existing account or an invitation.

Requirements: Node 20+ and Postgres (a free [Neon](https://neon.tech) database works).

```bash
cp .env.example .env.local      # fill in DATABASE_URL and AUTH_SECRET at minimum
npm install
npm run db:migrate
npm run dev                     # http://localhost:3000
```

**Just want to see the UI?** Point `DATABASE_URL` at an *empty* database, then:

```bash
npm run db:migrate
npm run db:seed-demo -- --confirm   # sign in as admin@demo.waresport.com / demo-password
```

The seed creates a demo team, campaigns, replies, hot leads, deals and dedup blocks. Its inboxes are placeholders, so nothing is actually sent or scanned. The seed refuses to run on a database that already has users.

## Connecting Gmail and Outlook (one-time admin setup)

Sign-in and inbox access need an OAuth app per provider. The redirect URIs are:

- Google: `https://YOUR-APP/api/oauth/google/callback`
- Microsoft: `https://YOUR-APP/api/oauth/microsoft/callback`

**Google (Gmail)**
1. In Google Cloud Console, create a project and enable the **Gmail API**.
2. Set up the **OAuth consent screen**:
   - If Waresport uses Google Workspace, choose **Internal**. Only `@waresport.com` accounts can connect, and Google requires no app verification.
   - With **External**, the Gmail scopes need Google's verification before people outside the test-user list can connect.
3. Under **Credentials**, create an **OAuth client ID** of type Web application and add the redirect URI above.
4. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

Scopes requested: `openid email profile gmail.send gmail.readonly`.

**Microsoft (Outlook / Microsoft 365)**
1. In the Azure portal, go to **App registrations → New registration**.
   - Supported accounts: your organization only, or any organization.
   - Add the redirect URI above as type **Web**.
2. Under **Certificates & secrets**, create a client secret.
3. Under **API permissions**, add Microsoft Graph delegated permissions: `Mail.ReadWrite`, `Mail.Send`, `User.Read`, `offline_access`.
4. Set `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, and `MICROSOFT_TENANT_ID` (your tenant ID, or `common`).

Each rep then clicks **Continue with Google / Microsoft** on the login page, or **Settings → Connected inboxes → Connect**.

## AI (OpenAI)

Set `OPENAI_API_KEY` (and optionally `OPENAI_MODEL`, default `gpt-4.1-mini`). Until it's set:
- replies are classified by built-in rules
- suggested replies come from templates
- the AI writer and personalized openers are turned off

Everything else works, and the AI takes over automatically once the key is added.

## System email: Amazon SES or Resend

Campaign emails go out from each rep's own Gmail or Outlook. A separate "system" sender handles:
- invites and password resets
- campaign emails for reps who haven't connected an inbox

Set up **one** of these:

**Amazon SES** (used whenever the `SES_*` variables are set)
1. In the SES console (same region as `SES_REGION`), go to **Identities → Create identity → Domain**. Add the DNS records it shows, so SES can sign mail for your domain.
2. Go to **Account dashboard → Request production access**. Until AWS approves it (usually within a day), SES only delivers to addresses you've verified yourself.
3. In IAM, create a user with only this permission and create an access key for it:
   ```json
   { "Version": "2012-10-17", "Statement": [{ "Effect": "Allow", "Action": "ses:SendEmail", "Resource": "*" }] }
   ```
4. Set `SES_ACCESS_KEY_ID`, `SES_SECRET_ACCESS_KEY`, `SES_REGION` and `EMAIL_FROM`.

**Resend:** verify your domain at resend.com, then set `RESEND_API_KEY` and `EMAIL_FROM`. You can also enter both under Settings → Company.

With either provider, reps whose address is on the same domain as `EMAIL_FROM` (for example `jane@waresport.com`) send as themselves. Everyone else sends as "Name at Waresport" from the `EMAIL_FROM` address. Replies always go to the rep's own address.

Use **Settings → Company & system email → Send test** to check the setup.

## Deploying to Vercel

1. Import the repo into Vercel and add a Postgres database (**Storage → Neon**). This sets `DATABASE_URL`.
2. Add the environment variables from `.env.example`. Set `APP_URL` to your production URL; it must be public for open tracking and webhooks to work.
3. Deploy. Database migrations run automatically (`vercel-build`).
4. Follow the staging checklist before enabling either outbound channel. Configure a company mailing address and public HTTPS `APP_URL` for rep email. Use your connected inbox.
5. Switch on `OUTREACH_ENABLE_REP_DIALING` or `OUTREACH_ENABLE_REP_EMAIL` only after the relevant checks pass. Both are off by default. Rep calls use the device dialer. AI-selected email angles are optional via `OUTREACH_ENABLE_AI_DRAFTS`; reviewed templates work without an API key.

## Hosting on AWS (or any server)

**[deploy/AWS.md](deploy/AWS.md)** walks through going live step by step:
- an EC2 server running Docker, with automatic HTTPS
- an RDS Postgres database
- your own domain

The same `docker compose up -d --build` setup works on any Linux server. To update after a change, run `bash deploy/update.sh` on the server.

## Integrations at a glance

| Service | Purpose | Config |
|---|---|---|
| Google / Microsoft | Sign-in, sending from reps' inboxes, reply scanning | `GOOGLE_*`, `MICROSOFT_*` |
| OpenAI | Reply classification, suggested replies, personalized openers, script/email writer | `OPENAI_API_KEY` |
| Bland.ai | Legacy call history | `BLAND_AI_API_KEY`, caller IDs in Settings |
| Amazon SES **or** Resend | System emails (invites, password resets); backup sender for reps without a connected inbox | `SES_*` + `EMAIL_FROM` (see above), or `RESEND_API_KEY` / Settings → Company |
| Cal.com / Calendly | Track booked demos | Settings → My demo booking link |
| SerpAPI | Club search | `SERP_API_KEY` |

Admins can see what's configured under **Settings → Integration status**.

## Notes and limits

- **Opens.** Open rates rely on a tracking pixel. Apple Mail Privacy Protection and some corporate filters inflate or hide opens, so treat open rate as a trend and reply rate as the truth. Open tracking can be turned off under Settings → Outreach rules.
- **Sending limits.** Each inbox is capped at a configurable number of emails per day (default 150) to protect deliverability.
