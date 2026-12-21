# Glork Phase 1 independent review, iteration 2

Decide whether Glork is ready for Phase 2: persistent premise and brief synopsis editing. Review the complete application at `2c0189508022868cd843f609aefd612ae0c98812` on local `main`. Report in this thread only. Leave the original checkout and its databases untouched. Do not implement fixes, start Phase 2, commit, or push.

## Establish the scope independently

Confirm the target exists locally. If it is missing, ask for the checkout containing it. Do not substitute `origin/main` or the current branch tip. Read the full `README.md` at the target first. Treat it as authoritative, especially §§3, 6, 8, 9, 11, and 14. Use `prompts/phase-1.md` for the phase boundary and verification requirements. Do not consult earlier reviews, thread history, implementation reports, or existing screenshots.

Phase 1 persists project metadata, timestamps, archive state, and writer-controlled progress for ten steps. URLs identify the project and view. Steps 1–9 retain interactive drafts during in-app navigation. Persistence of those documents across full reloads belongs to Phases 2–7. Accounts and ownership enforcement, revision history, review indicators, and working export and import are deferred. Verify that writers can tell what is saved and that Step 10 format previews remain disabled.

## Verify the local build and database upgrade

Follow `AGENTS.md` and consult the installed Laravel Go documentation. Work in isolated copies with synthetic data and explicit disposable SQLite paths. Before creating a local `.env`, run `env -u DATABASE_URL go test ./...` and verify `.env.testing` isolates tests in memory. Run `go vet ./...`, `gofmt -l .`, `npm run types:check`, `npm run check`, and `npm run build`.

Test both a fresh migration and an upgrade. Use `5f6eeb9a3bc63ff537ebe6ff6f223a3999321d63` to populate a separate pre-upgrade database with active and archived projects. Record IDs, metadata, timestamps, progress, and versions. Apply the target's forward migrations, compare the records, then edit an existing project and create a new one. Rerun migrations and check for unexpected changes.

## Exercise the complete Phase 1 workflow

Run the target at desktop and narrow phone widths. Inspect fresh screenshots of empty, editing, failure, and recovery states. Compare the browser with fresh requests and SQLite rows. Use distinct project names, notes, progress, and drafts unless testing same-title projects.

- Start empty. Reject whitespace-only titles, create with just a title, open and switch projects, rename, edit and clear every optional field, and submit invalid word counts. Check server validation, creation and modification times, and whether rejected writes change stored values or versions.
- Archive the last active project, check the default listing, open the archive and restore a project. Cancel and confirm deletion. Delete the last project and create another without reloading. Verify unrelated records and revisit deleted URLs.
- Reach the listing, overview, settings, and all ten steps through the interface and direct URLs. Exercise reload, Back, Forward, invalid steps, and missing projects. Restart against the same database and reopen a saved step URL.
- Set all four progress states from the overview and editors. Complete empty steps, skip Step 9, and revise a completed step. Compare overview, sidebar, editor, and storage across switches and reloads. Check draft isolation and session continuity, including adding a character and revisiting it in Steps 3, 5, and 7.

## Challenge save and recovery behavior

Distinguish a request blocked before transmission from a write committed to SQLite whose response never reaches the browser. Describe how you induced each condition. Delay an update, edit again before it returns, and switch projects. Check which row receives each edit and when the interface claims success. Interrupt progress or archive saving and verify retry and reload. Test an attempted full-page departure with unsaved work.

Give a separate evidence-backed result for each of these four cases:

1. **Navigation through an error.** In A, enter a premise and interrupt a notes save. Delete B in another tab, select B from A's stale selector, and return through Back. Repeat using a deleted project's single-tab history entry. Check the exact draft, pending notes, failure notice, retry target, and stored rows before and after retry. Distinguish Inertia navigation from a full reload.
2. **Typing across autosaves.** Type `North` followed by a space, wait for acknowledgement, then type `Sea` without refilling the field. Compare the focused input, response, SQLite value, and reloaded title. Repeat with a trailing newline in notes. Confirm blank titles still fail on the server.
3. **Creation identity.** Drop a successful creation response and retry in the same dialog. Compare project IDs and row counts. Contrast this with a new intentional creation using the same title. Check replay after later edits and what happens if the writer changes the title before retrying.
4. **Deletion outcomes.** Save in one tab, then try deleting and updating from a stale tab. Check newer content, unsaved input, and the recovery controls. Separately block a delete before transmission, then lose the response to a committed delete and retry. Verify the writer can distinguish a conflict, an uncertain outcome, and an absent project. Check that obsolete warnings clear and unrelated projects survive. Automatic merging is outside scope.

After exercising the application, inspect `5f6eeb9..2c01895` and the broader Phase 1 changes since `0c25644`. Trace the React workspace, Laravel Go handlers, and SQLite writes. Identify consequential gaps in regression coverage and look for issues beyond the four cases.

## Report the decision

Lead with **Proceed**, **Hold**, or **Insufficient evidence**. Hold for a demonstrated essential workflow failure, silent loss, cross-project write, or unsafe save behavior that would carry into Phase 2. Use Insufficient evidence if an unverified critical behavior could change the decision. State explicitly if there are no blockers.

List findings in severity order with IDs such as `P1-R2-01`. Separate blockers, non-blocking improvements, and deferred work. For each finding cite the requirement and target file and line, give a minimal reproduction, expected and actual behavior, writer impact, smallest correction, and regression check. Distinguish browser observations, database evidence, and source inference.

Include the revision, browser, viewport sizes, migration results, and local checks. Separate initial failures, workarounds, and unrun checks from successful reruns. Close with a compact assessment of all nine README §13 scenarios, identifying what passed, failed, remains unverified, or is deferred. A saved project or temporary draft does not establish planning-document persistence.
