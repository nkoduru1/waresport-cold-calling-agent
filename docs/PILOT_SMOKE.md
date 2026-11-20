# Rep pilot staging checklist

- Use a protected staging environment with disposable PostgreSQL. Run migrations twice. Create the admin before exposing the service, then invite two reps. Keep both outbound flags disabled initially.
- Import a team-approved list. Optional Austin starters can be assigned to one existing rep via `npm run db:seed-pilot -- REP_EMAIL --confirm`. The seed never contacts anyone. Reps verify each channel and gather upcoming season dates.
- Verify rep isolation on both UI and API, an invalid session, and ownership rules when assigning a campaign. Test overlapping and unknown season dates, missing size/tool inputs, and timezone boundaries.
- With test fixtures only, enable dialing and confirm suppression by normalized number across reps, out-of-hours and unreviewed-number blocks, a duplicate reservation conflict, and a final suppression recheck when opening the device dialer. Release one reservation and ensure it does not increase the denominator. Keep device recording off.
- Check disabled-by-default email, missing postal address, HTTPS unsubscribe URL, duplicate opt-outs by email address, and the mail headers/footer in a mocked or team-approved test inbox. Test a provider error and confirm the draft cannot be resent with the same request ID. Verify an explicit inbox refresh can ingest a test reply. No scheduled follow-ups are sent.
- Log and replay a meeting outcome to ensure one attribution and one touch. Check score, channel, and campaign breakdowns.
- Confirm no scheduler jobs remain on the host. Cancel previously scheduled calls and relay emails directly in their provider consoles before cutover. If using the previous Compose stack, remove the old scheduler container using `docker compose up -d --build --remove-orphans`.
- Confirm the deployment rollback, disable outbound flags if any channel fails, and share the rep guide and the launch URL only after these checks.
