# Glork Phase 1 independent review, iteration 3

Decide whether Glork is ready for Phase 2: persistent premise and brief synopsis editing. Review the complete application at `27caad3fb13001bacd1f4f16ad60b7a72367a1d9` on local `main`. Report in this thread only. Leave the original checkout and its databases untouched. Do not implement fixes, start Phase 2, commit, or push.

## Establish the scope independently

Confirm the target exists locally. If missing, ask for the checkout containing it. Do not substitute `origin/main` or the current branch tip. Read the full `README.md` at the target first. Treat it as authoritative, especially §§3, 6, 8, 9, 11, and 14. Use `prompts/phase-1.md` for the phase boundary and verification requirements. Do not consult earlier reviews, thread history, implementation reports, or existing screenshots.

Phase 1 persists project metadata, timestamps, archive state, and writer-controlled progress for ten steps. URLs identify the project and view. Steps 1–9 retain interactive drafts during in-app navigation. Persistence of those documents across full reloads belongs to Phases 2–7. Accounts and ownership enforcement, revision history, review indicators, and working export and import are deferred. Verify that writers can tell what is saved and that Step 10 format previews remain disabled.

## Verify the build and database upgrade

Follow `AGENTS.md` and consult the installed Laravel Go documentation. Use isolated copies, synthetic data and explicit disposable SQLite paths. Clear inherited database overrides. Before creating a local `.env`, run `env -u DATABASE_URL go test ./...` and verify `.env.testing` isolates tests in memory. Run `go vet ./...`, `gofmt -l .`, `npm ci`, `npm run types:check`, `npm run check`, `npm run build`, and `npm run test:browser`. The browser suite uses Playwright Core with installed Chrome. Record which tests actually ran.

Test fresh migrations and an upgrade. Use `5f6eeb9a3bc63ff537ebe6ff6f223a3999321d63` to populate a separate pre-upgrade database with active and archived projects. Record IDs, metadata, timestamps, progress, and versions. Apply the target's forward migrations, compare the records, then edit an existing project and create a new one. Rerun migrations and check for unexpected changes.

## Establish what the writer can recover

Exercise the running application independently of the committed tests. Use desktop and narrow phone widths. Inspect fresh screenshots of empty, editing, failure, and recovery states. Compare visible input and save status with request bodies, responses, fresh reads from a separate client, and SQLite rows. Use distinct values per project and edit. Distinguish Inertia history visits from full reloads, and requests blocked before transmission from committed writes whose responses never reach the browser. Explain how you induced and verified each failure.

Give a separate evidence-backed result for each case below. For the first two, compare the same reproduction on `2c0189508022868cd843f609aefd612ae0c98812` and the target, each with its own database and built assets. Base the readiness decision on the target.

1. **The dirty project disappears.** In A, enter a premise and interrupt a multiline notes save. Delete A in another tab. Retry from the first tab, navigate to another step, traverse Back and Forward, and return to Projects. Can the writer find, select and copy the exact unsaved material through the interface? Check cancellation and confirmation of discarding the local copy, departure warnings, and whether any action recreates A or changes B. Repeat without retrying first, including a draft-only project with no pending metadata. Check material beyond the premise, such as character and scene notes. Contrast deletion with archiving and with a stale update to a project that still exists.
2. **Discard cannot refresh.** Load settings, save notes and wait for acknowledgement without navigating. Enter different notes, block the update, confirm Discard edits, and block the resulting refresh. Keep the initial, acknowledged and rejected values distinct. Compare the displayed notes, status and stored version before reconnecting. In separate runs, try the refresh again and make a new edit without refreshing first. Verify which version the next write uses, whether obsolete warnings clear, and whether temporary drafts survive. Repeat with a newer edit in another tab and check that it cannot be silently overwritten.
3. **A different project disappears.** Keep A's premise and failed notes save while selecting a deleted B from a stale selector. Return through Back. Repeat with a deleted project's single-tab history entry. Check A's exact text, failure notice, retry target and stored values. Check that multiple retained copies stay separate and discarding one leaves the others accessible.
4. **Acknowledgements arrive late or never arrive.** Delay an update, edit again and switch projects before releasing it. Check each row and when the interface claims success. Lose a committed update response and retry. Compare with a genuine concurrent edit, a blocked delete, a committed delete with a lost response, and a stale delete. Verify the writer can tell what happened and recover without losing input. Automatic merging is outside scope.
5. **Typing and creation identity.** Type `North` followed by a space, wait for acknowledgement, then type `Sea` without refilling the field. Compare focused input, response, SQLite and reload. Repeat with a trailing newline in notes. Drop a successful creation response and retry in the same dialog. Compare IDs and row counts with an intentional same-title creation. Check whether writers can distinguish the projects, what happens if they change the retry title, and whether replay after later edits preserves those edits.

## Check the rest of Phase 1

- Start empty. Reject whitespace-only titles on the server, create with just a title, open and switch projects, rename, edit and clear every optional field, and submit invalid word counts. Check timestamps and whether rejected writes change stored values or versions.
- Archive the last active project, check the default listing, open the archive and restore a project. Cancel and confirm deletion. Delete the last project and create another without reloading. Check unrelated records and revisit deleted URLs.
- Reach the listing, overview, settings and all ten steps through the interface and direct URLs. Exercise reload, invalid steps and missing projects. Restart against the same database and reopen a saved step URL.
- Set all four progress states from the overview and editors. Complete empty steps, skip Step 9 and revise a completed step. Compare overview, sidebar, editor and storage across switches and reloads. Interrupt a progress or archive save and verify retry. Check draft isolation, including one character across Steps 3, 5 and 7 and a scene plan after reordering.

After exercising the application, inspect the code and test changes in `2c01895..27caad3` and the broader Phase 1 changes in `0c25644..27caad3`, excluding review material. Trace the React workspace, Laravel Go handlers and SQLite writes. Compare `tests/browser/recovery.test.mjs` and `tests/feature/projects_test.go` with the behavior you observed. Identify consequential gaps in coverage and look for failures beyond the named cases.

## Report the decision

Lead with **Proceed**, **Hold**, or **Insufficient evidence**. Hold for a demonstrated essential workflow failure, inaccessible or silently lost work, cross-project write, or unsafe save behavior that would carry into Phase 2. Use Insufficient evidence if an unverified critical behavior could change the decision. State explicitly if there are no blockers.

List findings in severity order with IDs such as `P1-R3-01`. Separate blockers, non-blocking improvements and deferred work. For each finding cite the requirement and target file and line, give a minimal reproduction, expected and actual behavior, writer impact, smallest correction and regression check. Distinguish browser observations, database evidence and source inference.

Include revisions, browser, viewport sizes, migration results and local checks. Separate initial failures, workarounds and unrun checks from successful reruns. Close with a compact assessment of all nine README §13 scenarios, identifying what passed, failed, remains unverified or is deferred. A saved project or recoverable temporary draft does not establish planning-document persistence.
