# Glork Phase 2 independent review, iteration 2

Decide whether Glork is ready for Phase 3: character foundations and persistent character identities. Review the complete application at `55fd1ceaece96b49bd5b1950338a92ca677f735d` on local `main`. Report in this thread only. Leave the original checkout and its databases untouched. Do not implement fixes, start Phase 3, commit or push.

## Establish the scope independently

Verify that the target is on local `main`, that `61b71062adf465732f843b83745d8774682fd9e8` (initial Phase 2) precedes it and that `f2bcdcb359678d7d8efa9777fc8ba79c4ceb6e8d` (Phase 1) precedes both. If a revision is missing, ask for the checkout containing it. Do not substitute the branch tip or `origin/main`.

Read the full target `README.md` first. Treat it as authoritative, especially §§2–3, 4.1–4.2, 5.1, 6, 8–9, 11 and 13–14. Use `prompts/phase-2.md` for the phase boundary and verification requirements. Do not consult prior review prompts or results, thread history, implementation reports or existing screenshots.

Phase 2 persists project details, archive state, timestamps, progress, the premise and five brief synopsis sections. Steps 3–9 remain project-specific drafts during in-app navigation. Step 10 previews remain disabled. Earlier versions and review indicators belong to Phase 8. Accounts, automatic merging and offline synchronization are outside scope.

## Establish independent evidence

Follow `AGENTS.md`, load the relevant repository skills and consult the installed Laravel Go docs. Use isolated copies, synthetic projects and explicit disposable SQLite paths. Clear inherited database overrides. Without a local `.env`, run `env -u DATABASE_URL go test ./...` and verify `.env.testing` isolates tests in memory. Run `go vet ./...`, `gofmt -l .`, `npm ci`, `npm run types:check`, `npm run check`, `npm run build` and `npm run test:browser`. Record which tests actually ran.

Exercise the running application independently of the committed tests using Chrome at desktop and narrow phone widths. Inspect fresh screenshots of editing, references, warnings and recovery. For each failure distinguish a blocked request, a committed write with a dropped response and a stale request. Compare the visible text and status, project ID, request version, response and independent SQLite row. Distinguish cached history, successful Inertia reads, full reloads and a fresh browser after restart. A saved label alone proves neither document contents nor version continuity.

## Challenge the four remediation areas

1. **History and version continuity (P2-R1-01).** Create distinct history entries for the same step. Save one premise, commit a second but drop its response, retry, then explicitly discard and successfully load the server copy. Block history reads and return to the older entry. Check the text, warning, retry control and version of the next write after reconnecting. Separately interrupt the discard refresh itself, then traverse Back and Forward while reads still fail. Test both retrying refresh and editing first, with and without a newer server version. Use a second project with the same numeric version to check warning isolation. Compare the critical history sequence on the initial Phase 2 revision and the target.
2. **Recovery after deletion (P2-R1-02).** Start a Step 4 draft before another tab changes the premise and resolution. Read those changes in the first tab without making a persistent edit there. Delete the project elsewhere. Verify that the selectable copy on Projects includes the latest observed prose and exact draft. Repeat with unsent local prose, with and without retrying before navigation. Cancel and confirm discard, checking that only the intended copy disappears and another project's failed save remains recoverable.
3. **Departure protection (P2-R1-03).** Attempt actual full-page departures with pending, failed and acknowledged edits. Cancel a native warning and verify the input. Clear the last temporary section and repeat. Contrast that with whitespace still present, a character or scene still present, and a draft in another project. Check whether removing the final item releases the warning without losing unrelated work.
4. **Word counts (P2-R1-04).** Check zero, one and multiple words in the premise, individual sections and continuous synopsis total. Include whitespace alone, repeated spaces and newlines. Verify that guidance remains optional and does not change the prose.

## Test competing reads and writes beyond the named cases

The newest document a writer has seen and the version their unsent edits began from can differ. Test both independently. Keep a failed edit in one tab, save different text elsewhere, then navigate between steps in the first tab so it receives a newer read. Retry or edit again. Verify that a read cannot authorize overwriting the other tab's work. After explicit discard, check which version the next edit uses.

Hold a committed save response, type again, change progress, switch projects and edit the second project. Traverse history before releasing the response. Separately delay a history read until after a newer save or refresh completes. Reverse completion order and include a late failure. Check whether stale callbacks replace prose, clear or resurrect warnings, misreport confirmation, redirect writes or bypass the deletion lock. Verify both projects after reload. Report any timing case you could not induce.

## Recheck the Phase 2 contract

- Test fresh migrations and a populated upgrade from Phase 1. Compare every old column for active and archived projects, including creation IDs, timestamps, progress and versions. Check all six empty defaults, edit an upgraded project, create a title-only project and rerun migrations.
- Enter Step 2 first. Use distinct text in all six fields of two projects. Pause for acknowledgement after a trailing space and a trailing newline, then continue typing without refilling. Include Unicode, blank lines, a missing middle section and a resolution. Compare editing, continuous reading, overview and Step 2–4 references. Clear a populated section and reload. Close the browser, restart on the same database and open direct Step 1 and 2 URLs in a fresh context. Compare all values with SQLite.
- Mark a step complete, add Step 4 and 6 drafts, revise earlier prose and switch projects. Verify downstream work and progress through navigation, absence of drafts from saves and loss of temporary work only at the documented boundary. Exercise all ten steps, four progress states, a character across Steps 3, 5 and 7, and a reordered scene with a plan.
- Contrast omitted document fields with empty strings, whitespace, null and wrong types on otherwise valid updates. Check atomic rejection, timestamps, stale updates and stale deletion. Exercise creation retry, intentional duplicate titles, metadata validation and clearing, interrupted progress and archive saves, archive of the last active project, restore, cancelled and confirmed deletion, blocked and lost deletion responses and deleted URLs.

After the independent probes, inspect `61b7106..55fd1ce` and the broader `f2bcdcb..55fd1ce` application diff, excluding `prompts/`. Trace `resources/js/glork/{Workspace.tsx,project.ts,Editors.tsx}` and `resources/js/pages/Glork.tsx` through `bootstrap/app.go`, `handlers/projects/projects.go`, `models/project.go` and the migrations. Compare the actual behavior with `tests/browser/recovery.test.mjs` and `tests/feature/projects_test.go`. Identify consequential coverage gaps and regressions outside the four named areas.

## Report the decision

Lead with **Proceed**, **Hold** or **Insufficient evidence**. Hold for demonstrated data loss or alteration, inaccessible work, cross-project writes, misleading confirmation of obsolete prose or another essential workflow failure that would carry into Phase 3. Use Insufficient evidence if an unverified critical behavior could change the decision. State explicitly if there are no blockers.

Give each P2-R1 ID a disposition and supporting observations. Separate blockers, non-blocking improvements and deferred work. For each unresolved or new finding give a `P2-R2-` ID, severity, requirement, target file and line, minimal reproduction, expected and actual behavior, writer impact, smallest correction and regression check. Distinguish browser and database evidence from source inference.

Include revisions, browser, viewport sizes, migration comparison and local checks. Separate initial failures and workarounds from successful reruns and unrun checks. Close with a compact assessment of all nine README §13 scenarios, giving explicit evidence for scenarios 1, 6 and 8.
