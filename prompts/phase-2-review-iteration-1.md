# Glork Phase 2 independent review, iteration 1

Decide whether Glork is ready for Phase 3: character foundations and persistent character identities. Review the complete application at `61b71062adf465732f843b83745d8774682fd9e8` on local `main`. Report in this thread only. Leave the original checkout and its databases untouched. Do not implement fixes, start Phase 3, commit, or push.

## Establish the scope independently

Confirm the target is on local `main` and that `f2bcdcb359678d7d8efa9777fc8ba79c4ceb6e8d` (Phase 1 remediation) is its ancestor. If either revision is missing, ask for the checkout containing it. Do not substitute `origin/main` or the current branch tip. Read the full `README.md` at the target first. Treat it as authoritative, especially §§2–3, 4.1–4.2, 5.1, 6, 8–9, 11 and 13–14. Use `prompts/phase-2.md` for the phase boundary and verification requirements. Do not consult prior reviews, thread history, implementation reports or existing screenshots.

Phase 2 adds durable storage for the premise and five brief synopsis sections to Phase 1's project metadata, timestamps, archive state and writer-controlled progress. Steps 3–9 remain interactive, project-isolated drafts during in-app navigation. They do not survive a full reload. Check that writers can tell what is saved and that Step 10 export and import previews remain disabled. Earlier versions and review indicators belong to Phase 8, including the history requirement in §4.1. Accounts, automatic merging and offline synchronization are outside scope.

## Verify the build and database upgrade

Follow `AGENTS.md`, load the relevant repository skills and consult the installed Laravel Go documentation. Use isolated copies, synthetic data and explicit disposable SQLite paths. Clear inherited database overrides. Without a local `.env`, run `env -u DATABASE_URL go test ./...` and verify `.env.testing` isolates tests in memory. Run `go vet ./...`, `gofmt -l .`, `npm ci`, `npm run types:check`, `npm run check`, `npm run build` and `npm run test:browser`. The browser suite uses Playwright Core with installed Chrome. Record which tests actually ran.

Test fresh migrations and a separate upgrade from `f2bcdcb`. Populate active and archived projects using the old revision. Compare every existing column before and after applying the target's forward migrations, including creation IDs, timestamps, progress and versions. Open both kinds of project and verify all six new fields start empty. Edit an upgraded project, create a title-only project, rerun migrations and check for unexpected changes.

## Prove what survives a restart

Exercise the running target independently of the committed tests at desktop and narrow phone widths. Inspect fresh screenshots of empty and populated editors, continuous reading, references, failure and recovery. Use distinct text in each field of two projects. Compare visible input and save status with request bodies, responses, independent reads and SQLite rows. Distinguish Inertia visits, full reloads and a fresh browser context after a server restart.

- Start empty, create with just a title and enter Step 2 before Step 1. Try incomplete, empty and longer premises. Check live word counts and optional guidance. Type `North` followed by a space, wait for acknowledgement, then type `Sea` without refilling the field. Repeat with a trailing newline in a synopsis section. Check leading whitespace, Unicode, blank lines and repeated spaces through reload.
- Fill the five sections in a different order from the story. Leave a gap in the middle, include a multiline section and a resolution, then switch between editing and continuous reading. Verify story order, the ending and exact section boundaries. Clear one populated section and reload. Compare the overview, Step 2 premise reference, Step 3 references and corresponding Step 4 sections on both screen sizes.
- Mark a step complete, add distinct Step 4 and 6 drafts, then revise and clear earlier text. Check progress, references and later drafts across step changes, project switches, Back and Forward. Inspect outgoing saves for temporary content. Wait for confirmation, close the browser, restart against the same database and open each project's Step 1 and 2 URLs directly in a fresh context. Compare all six values and confirm temporary work is gone.
- Send otherwise valid updates that omit some or all document fields, including metadata, progress and archive changes. Contrast omission with an explicit empty string, whitespace alone, `null` and wrong types. Check that a malformed field cannot partially apply other edits. Compare modification times, versions and unrelated fields after accepted, rejected and stale requests.

## Challenge save and recovery behavior

Give a separate evidence-backed result for each case. Describe how you induced each failure and verified whether the server committed the write. Track project IDs, versions, exact text and visible status throughout.

1. **Late acknowledgement.** Hold a save response, type again, change progress and switch projects before releasing it. Edit the second project too. Traverse Back and Forward. Check that the earlier response cannot replace newer typing, mark it saved prematurely or redirect the next write. Verify both rows after reload.
2. **Blocked save versus lost response.** Block a request before transmission. Check the retained input, status and retry destination after navigating away and back. Separately let SQLite commit, drop the response and retry. Contrast both with a genuine concurrent edit in another tab. Attempt a stale update and stale deletion. Check that newer work survives and that the writer can recover the local text without guessing whether the earlier write succeeded.
3. **Discard cannot refresh.** Keep the initial, acknowledged and unsent text distinct. Without navigating after acknowledgement, block the next save. Cancel discard, then confirm it and interrupt the refresh. Check the loss description, last confirmed text and version, visible warning and unrelated drafts. In separate runs retry refresh and edit without refreshing first. Repeat with a newer server version. Check the next write's version and when the warning clears.
4. **Deletion and history.** Delete a dirty project elsewhere while it has unsaved document text and a temporary draft. With and without retrying first, visit another step, traverse history and return to Projects. Can the writer select and copy the exact material, cancel discard and discard only that copy? Check that visiting a missing project leaves another project's failed save recoverable. Separately hold a confirmed deletion through Back and Forward. Verify the editing lock, blocked deletion, lost deletion response and eventual removal without affecting other projects.
5. **Departure warnings.** Attempt a full-page departure with pending work, after failure, with only acknowledged Steps 1–2, and with a temporary draft in another project. Check which cases warn, whether cancelling preserves input and whether the warning clears when no work remains at risk.

## Check Phase 1 regressions and source coverage

Check title validation, creation retry after a lost response, intentional same-title projects, metadata clearing and invalid word counts. Archive the last active project, reopen and restore it, cancel and confirm deletion, and revisit deleted URLs. Verify documents and unrelated projects throughout. Reach all ten steps, exercise all four progress states, interrupt progress and archive saves, and retry. Check a character across Steps 3, 5 and 7 and a scene plan after reordering.

After exercising the application, inspect `f2bcdcb..61b7106`, excluding prompt and review material. Trace `resources/js/pages/Glork.tsx` and `resources/js/glork/{project.ts,Workspace.tsx,Editors.tsx}` through request transformations in `bootstrap/app.go`, `handlers/projects/projects.go`, `models/project.go` and the migrations. Compare `tests/feature/projects_test.go` and `tests/browser/recovery.test.mjs` with observed behavior. Identify consequential coverage gaps and look for failures beyond the named cases.

## Report the decision

Lead with **Proceed**, **Hold**, or **Insufficient evidence**. Hold for a demonstrated essential workflow failure, silent alteration or loss of prose, inaccessible work, cross-project writes or unsafe save behavior that would carry into Phase 3. Use Insufficient evidence if an unverified critical behavior could change the decision. State explicitly if there are no blockers.

List findings in severity order with IDs such as `P2-R1-01`. Separate blockers, non-blocking improvements and deferred work. For each finding cite the requirement and target file and line, give a minimal reproduction, expected and actual behavior, writer impact, smallest correction and regression check. Distinguish browser observations, database evidence and source inference.

Include revisions, browser, viewport sizes, migration comparisons and local checks. Separate initial failures, workarounds and unrun checks from successful reruns. Close with a compact assessment of all nine README §13 scenarios, identifying what passed, failed, remains unverified or is deferred. Give explicit evidence for scenarios 1, 6 and 8. A save label or a draft retained during navigation does not establish document persistence.
