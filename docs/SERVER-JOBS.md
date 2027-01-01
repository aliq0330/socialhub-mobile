# Server jobs (2026-12-29)

One Edge Function, `supabase/functions/server-jobs/`, does what SQL alone cannot. The database calls it (pg_cron + pg_net); nobody else can: every call carries a secret that lives only in the database.
Migration `20270303000000_server_jobs.sql`, check `supabase/verification/local_server_jobs.py`.

| Job | When | What |
| --- | --- | --- |
| `register` | after a deploy (`deploy.yml`) | the function tells the database its address; the database makes the secret |
| push | right after a notification is written | sends it to the person's phones (`docs/PUSH-NOTIFICATIONS.md`) |
| receipts | every few minutes | asks Expo what became of what was sent; addresses of phones that are gone are forgotten |
| lost files | once a day | deletes files of posts that belong to nothing any more: uploads never posted, posts and comments deleted more than 30 days ago, and pictures of problem reports that are older than 30 days or belong to no report |

- If the deploy cannot register the function, the workflow warns and the app works as before: no notifications on phones, no cleaning.
- **Never proven yet:** a run on the live project. It goes live with the merge; look at the job `functions` of `deploy.yml` afterwards.

## Usage of the free plan
Settings → Management → Usage (`AdminUsageScreen`, staff only) shows the size of the database, of the files and the number of people active in the month, next to the limits of Supabase's free plan (`moderation/domain/plan.ts`: change the numbers there after a change of plan).
