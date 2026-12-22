# Glork Phase 2: Persistent premise and brief synopsis

Implement Phase 2 in the local `mdhender/glork` checkout on `main`. Confirm that `f2bcdcb359678d7d8efa9777fc8ba79c4ceb6e8d` (Phase 1 remediation) is present in the branch history. Keep subsequent local work intact. Do not reset to that commit or substitute `origin/main`.

Read `README.md` first. Treat it as authoritative, especially §§2–3, 4.1–4.2, 5.1, 6, 8–9, 11 and 13–14. Follow `AGENTS.md`, load the relevant repository skills and consult the installed Laravel Go documentation. Retain the Laravel Go, SQLite, Inertia, React, TypeScript and Tailwind stack.

## What the writer must be able to do

A writer can create a novel with just a title, enter a premise and brief synopsis, wait for confirmation, close the browser, restart the application and resume the same project at either step with the exact saved text. This is README §13 scenario 1.

- Step 1: Keep the live word count and optional guidance of about fifteen words. Allow longer, incomplete and empty premises.
- Step 2: Keep five independently editable sections in story order: initial situation, first, second and third major turning points, and resolution. Keep the premise readily accessible on desktop and phone. Include the ending in the continuous reading view. Derive that view from the sections, never by splitting or rewriting the writer's prose. Allow empty sections anywhere and impose no sentence count or prerequisites.
- Show the current text consistently in the overview, editors and existing references, including the corresponding Step 2 section in Step 4. Revising or clearing one field must leave the others, downstream work and writer-selected progress intact. Preserve meaningful whitespace, Unicode and line breaks, including when autosave runs mid-sentence.

## Integrate with Phase 1

Trace `handlers/projects/projects.go`, `models/project.go`, `bootstrap/app.go`, `resources/js/glork/{project.ts,Workspace.tsx,Editors.tsx}` and `resources/js/pages/Glork.tsx`. Today `Draft` owns the premise and all plot sections, Steps 2, 4 and 6 share an editor, and project saves use versioned snapshots. Make SQLite authoritative for Steps 1 and 2. A temporary Step 4 or 6 edit must neither shadow persisted text nor send temporary work to the server. Check request trimming as well as React state.

Use forward-only migrations. Existing active and archived projects must open with empty Step 1 and 2 content and unchanged Phase 1 data. New projects start equally empty. Archive and restore preserve the documents; confirmed deletion removes only that project's data. Keep modification timestamps meaningful. A metadata, progress or archive write that omits document content must never erase it. Distinguish an intentional clear from omitted or malformed input.

Extend the existing autosave and recovery behavior. Choose the simplest storage and versioning design that meets these guarantees:

- A writer can distinguish pending, saving, confirmed, failed and unconfirmed work. A late acknowledgement cannot replace newer typing, mark it saved or update a different project. Retain the correct project and version across step changes, project switches and Inertia Back/Forward visits.
- Preserve exact unsaved input on failure. Provide retry and explicit discard with a clear description of what will be lost. If refresh fails after discard, show the last confirmed content and version with a visible warning and a way to refresh again. Keep unrelated drafts intact.
- Reject stale writes and stale deletion without silently overwriting newer content. A lost response does not prove a write failed. Preserve a copyable local version if another tab deletes the project. Keep the pending-deletion lock effective through history navigation.
- Warn before leaving with pending work or temporary drafts. Confirmed Steps 1 and 2 alone must no longer trigger a departure warning. Replace Phase 1's blanket temporary-content and save messages wherever they appear so they accurately describe the current content.

Keep Steps 3–9 interactive, project-isolated and temporary across full reloads. Keep Step 10 export and import previews disabled. Leave revision history and review indicators to Phase 8 per §14, including the earlier-version feature described in §4.1. Do not add accounts, automatic merging, offline synchronization or later-phase persistence.

## Verification

Extend the Go HTTP feature tests and Playwright Core browser tests. Keep Phase 1 recovery coverage, updating assertions where the persistence boundary changed. Use synthetic projects and explicit disposable SQLite paths. Clear inherited database overrides and leave existing databases untouched.

1. Test fresh migrations and an upgrade from a populated `f2bcdcb` database. Compare active and archived rows before and after, edit an upgraded project, create another, rerun migrations and verify no unexpected changes.
2. Verify all six text fields through independent reads and SQLite. Use distinct values for two projects, a blank middle section, multiline text and a resolution. Clear one populated section and reload. Pause after a trailing space or newline until acknowledgement, then continue typing without refilling the field. Check that invalid writes leave stored values and versions unchanged.
3. Exercise both desktop and narrow phone widths. Inspect fresh screenshots of editing, continuous reading, references, failure and recovery. Verify direct URLs, full reload, a fresh browser context after server restart, project switching, archive/restore and confirmed deletion. Check that revising a completed step preserves later drafts and progress.
4. Delay a save, type again, change progress and switch projects before releasing it. Separately block a request before transmission, drop a successful response after commit, edit concurrently in another tab, interrupt the refresh after discard and delete a dirty project elsewhere. Verify visible status, exact recoverable text, retry destination and stored versions. Include a control where only acknowledged documents remain and another where a temporary draft still requires a departure warning.
5. Run `env -u DATABASE_URL go test ./...` without a local `.env` in an isolated copy using `.env.testing`, plus `go vet ./...`, `gofmt -l .`, `npm ci`, `npm run types:check`, `npm run check`, `npm run build` and `npm run test:browser`.

Report the diff or local commits, storage and conflict-handling choices, migration and test results, browser evidence, and any failed or unrun checks. State what now passes for README §13 scenarios 1, 6 and 8 and what remains deferred. Do not push or start Phase 3.
