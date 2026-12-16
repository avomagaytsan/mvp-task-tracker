<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- Data pages (employees, projects) read/write Supabase directly from the browser via React Query; only signed-in users may read/write (RLS), enforced by AuthGate in __root — why: internal team data must not be public.
- Assignee suggestion logic lives in src/lib/assign.ts (pure, tested in src/test/assign.test.ts) — why: business rule must be testable apart from UI.
- Roles: one row per user in public.user_roles (manager / employee / none, default none via auth.users trigger); data RLS uses private.has_access(); self-change and last-manager removal blocked by a DB trigger; user↔employee link in public.profiles — why: role checks must not be bypassable from the browser.
- Design rules live in .lovable/design.md (antislop filter, single accent token --stamp) — why: user chose the anti-slop skill.
- Letters rights: only managers insert/delete/edit any field; an employee may update only status and comment of letters assigned to them (RLS + letters_assignee_guard, errcode 42501); UI mirrors this and treats 0 affected rows as a rights error — why: role rules must hold in the database, not just the UI.
- Letter status history (public.letter_status_history) is written only by the SECURITY DEFINER trigger log_letter_status_change on letters; no write policies — why: history must not be forgeable from the browser.
- Product events go to public.events via logEvent() in src/lib/events.ts (fire-and-forget, errors swallowed); letters.initial_assignee_id is set and frozen by trigger letters_initial_assignee_guard — why: analytics must never block saving, and initial choice must not be editable.
- Tester role (app_role 'tester'): sees and fully manages only is_demo letters/projects/employees/vacations via RLS + private.is_tester and letters_assignee_guard; UI treats tester as manager on the tasks page and forces is_demo — why: testers must never touch real data.
- Mutations use networkMode always and retry false, enforced both in the router and on the mounted mutation cache; shared reachability monitoring and a fresh bounded read before each write augment browser online/offline events, and reconnect only invalidates letters — why: retained preview clients and inaccurate navigator.onLine must not queue offline writes.
- Telegram report formatting stays in a pure tested module; authenticated TanStack functions check the caller's database role before loading privileged helpers, and public bot/scheduler handlers validate their own secrets — why: private reports must not depend on UI-only authorization.
- Digest claims use renewable, owner-fenced database leases and persist immutable message chunks plus confirmed IDs; retry continues the same record — why: parallel invocations must not overwrite progress or resend confirmed parts.
- Telegram credentials are server-only runtime bindings, not browser settings — why: Supabase function secrets are not automatically available to the app server.
- Telegram webhook origin comes from server runtime PUBLIC_APP_URL; validate it in the pure config helper, and expose only token presence to managers — why: published domains may change and secrets must stay server-only.
- Telegram reports are on demand only (bot /report); no scheduled daily route — why: owner decided against automatic daily sending.

- Telegram weekly launch filtering uses seven Moscow calendar dates including the report day, latest non-initial launch history with planned-date fallback; projects with recent launches remain even without current work — why: report counts and sections must use the same window.
- Letter subject, launch date and deletion history (public.letter_change_history, no FK to letters so deletion records survive) is written only by the SECURITY DEFINER trigger log_letter_change; rules for inline edits live in the pure src/lib/letter-edit.ts and the vacation warning reuses suggestAssignee unchanged — why: history must not be forgeable, and the list must not grow a second picker.
- Field hints use the shared Hint component with texts in HINTS (src/components/hint.tsx); the first-visit guide is tracked per account in public.guide_views (own-row insert/select only), not in browser storage — why: one wording per term, and "seen once" must follow the user across devices.
- Theme choice is per device: localStorage key in src/components/theme-toggle.tsx, applied by the inline head script in __root before paint; colours come only from the :root/.dark tokens — why: a server-rendered page must not flash light, and components must not hard-code theme colours.
