# Glork Phase 1 — Persistent project management and workspace navigation

Implement Phase 1 of Glork starting from commit `0c25644` on `main`. Read `README.md` before planning and treat it as the authoritative specification, focusing on §3 (Projects), §6 (Workflow progress), §8 (Editing behavior), §9 (Application navigation), §11 (Data integrity), and §14 (Implementation sequence).

## Goal and scope

Replace the in-memory project list and client-only view state in the Phase 0 wireframe with SQLite-backed project persistence and URL-backed Inertia workspace navigation, leaving the application usable across all ten Snowflake steps.

Include in Phase 1:

- Database migration(s), model(s), and Laravel Go resource handlers for projects, storing working title (required), author, genre, target manuscript word count (nullable integer), general notes, archived state, independent writer-controlled progress states for all ten steps (`Not started`, `In progress`, `Complete`, `Skipped`), and creation and modification timestamps.
- Persistent project lifecycle actions: create (working title only required), open, switch, rename, edit metadata, archive, restore, and delete with confirmation. Exclude archived projects from the default active-project listing while keeping them accessible and restorable.
- Clean empty-state handling when zero projects exist or when only archived projects exist, including creating a first project and opening it without errors.
- URL-backed Inertia navigation for the project listing/workspace entry, project overview, project settings, and Snowflake steps 1–10 so reloading the browser preserves the active project and view, while adapting the existing wireframe in `resources/js/pages/Glork.tsx`, `resources/js/glork/`, and `resources/css/glork.css`.
- Honest save status and error visibility (§8): clearly distinguish persisted project fields (metadata, archive state, workflow progress) from save-in-progress and failed saves, retain unsaved edits when a request fails so the writer can retry, and keep a clear notice on steps whose content is not yet persisted to SQLite.

Leave out of Phase 1:

- Persisting plot summaries, characters, scenes, or detailed scene plans (Phases 2–7). Keep Steps 1–9 navigable and interactive in the wireframe, and state clearly that their draft content is not yet saved across reloads.
- Accounts, authentication, and multi-user project ownership enforcement (defer until multi-user support is introduced).
- Revision history, review indicators, and working JSON/Markdown/CSV export or import (Phases 8–9). Keep Step 10 export controls disabled as format previews.
- New frontend or backend frameworks. Keep the existing Laravel Go, SQLite, Inertia, React, TypeScript, and Tailwind stack.

## Architecture and conventions

Follow `AGENTS.md` and load the relevant project skills (`writing-laravel-go-apps`, `database-and-models`, `validation-and-input`, `testing-laravel-go-apps`, `inertia-frontend`) to check the installed `go.laravel.com` documentation before writing framework code. Keep handlers lean and resource-oriented, keep migrations forward-only, and keep `go test ./...` passing without a local `.env` or inherited `DATABASE_URL` (using `.env.testing` with in-memory SQLite).

## Verification

Verify the implementation before reporting completion:

- Write Go HTTP feature tests under `tests/feature/` covering project creation (title-only and blank-title rejection), metadata updates (including numeric validation for target word count), workflow progress updates, archiving and restoring, deletion, zero-project and archived-only states, and persistence of URL-backed views and data.
- Run `env -u DATABASE_URL go test ./...`, `go vet ./...`, `gofmt -l .`, `npm run types:check`, `npm run check`, and `npm run build`, and confirm migrations run cleanly against a fresh disposable SQLite database.
- Exercise the running application in a browser at both desktop and narrow phone widths: create a project, edit metadata and step progress, reload the page and confirm persisted state and current view survive reload, archive/restore/delete projects (including deleting the last project and creating another), verify failed-save feedback retains unsaved input, and inspect screenshots of affected views.

Do not push commits to the remote. Report the commits or diff summary, test and build results, browser verification outcomes, and any remaining limitations or follow-ups for Phase 2.
