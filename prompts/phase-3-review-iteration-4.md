# Glork Phase 3 independent review, iteration 4

Decide whether Glork is ready for Phase 4: short and extended plot synopses. Review the complete application at `a6b82c9ba6b1e595f70aa1421eba106e479e31da` on local `main` in `mdhender/glork`. Report in this thread only. Leave the original checkout and its databases untouched. Do not implement fixes, start Phase 4, commit or push.

## Establish the scope independently

Verify this ancestry on local `main`, oldest first. Intervening commits are allowed. If a revision is missing or the order differs, ask for the correct checkout. Do not substitute the branch tip or `origin/main`.

- `3e78e045050bb62ace1f578d1782b335029f0888` (reviewed Phase 2)
- `29c700110cb68bb3fa04c173e35dffb3195d8a1f` (Laravel Go upgrade)
- `4fae20d8b3ad3f8b771471d0a03d0433d08eeaa3` (initial Phase 3)
- `18fb9b4ca6ac5ddc0790b02df7a57231816b48ec` (iteration 2 target)
- `d6c0e8051e1bd36fa190e709f3c18c393b1f67d6` (iteration 3 target and comparison baseline)
- `a460e7359ad038db7741d303acd635cdb6fc6d66` (first iteration 3 remediation)
- `1672c2b9dc0037d64c9131f910496aff26fc7199` (recovery labels and U+FFFC remediation)
- `a6b82c9ba6b1e595f70aa1421eba106e479e31da` (iteration 4 target: NFC and letter-or-digit identifier policy)

Read the target’s full `README.md` first. Treat it as authoritative, especially §§2–3, 4.3, 4.5, 4.7–4.9, 5.2–5.3, 6, 8–9, 11 and 13–14. Use the target’s `prompts/phase-3.md` for the phase boundary and verification requirements. Do not consult earlier review prompts or results, thread history, implementation reports or existing screenshots. Exclude `prompts/` from diffs.

Phase 3 persists project details, archive state, progress, premise, five brief synopsis sections, character identities and all eight worksheet fields. Names also save in Steps 5 and 7. Plot expansions, narratives, profiles, scenes and plans remain project-specific drafts in this tab. Step 10 previews stay disabled. Later persistence, revision history, review indicators, export/import, accounts, automatic merging and offline synchronization are deferred.

Titles and character names follow one deliberate identifier policy. The server saves them in Unicode NFC, so composed and decomposed spellings become the same name and are numbered as namesakes. A title or name must contain at least one letter or digit (`\p{L}` or `\p{N}`) that is not a default-ignorable code point. Everything else is accepted by design, including punctuation, symbols, blank-rendering symbols and formatting embedded alongside a letter or digit. Do not hunt for further characters that render blank or look alike. Prose fields keep their exact Unicode and whitespace.

Follow `AGENTS.md`, load relevant skills and consult the installed Laravel Go documentation. Use separate disposable exports for each revision you run, with its own locked dependencies and assets. Clear inherited database overrides including `DATABASE_URL`, `DB_WRITE_URL` and `DB_READ_HOSTS`. Use only synthetic writing and explicit disposable SQLite paths for servers and migrations. Keep the automated suite’s asset rebuild separate from running probe servers.

## Challenge the open findings before reading source or tests

Use Playwright Core and Chrome on both `d6c0e80` and `a6b82c9` with equivalent data. Vary examples and timing on the target. Record the writer-visible labels and exact prose alongside project IDs, character UUIDs and scene identities before each transition. Track save status, request and completion order, HTTP outcomes and versions. Compare settled UI state with request bodies, independent server reads and SQLite. Follow temporary drafts in the same tab. Distinguish cached history, successful Inertia reads, full reloads and a fresh browser launch after restarting the server.

### P3-R3-01: Which draft does the discard confirmation identify?

1. Create three saved `Way` worksheets with distinct roles. Give Way (1), Way (2) and Way (3) different narratives, including blank lines and trailing spaces. Add a recognizable profile to the third. Record the original label-to-UUID-to-writing mapping independently of recovery order.
2. Block transmission of a worksheet edit and wait for **Save not confirmed**. In a second tab delete the original first character. In the first tab visit Step 5 and verify a successful read returned only the two survivors while the failed local edit still shows all three. Select each worksheet and check its writing. This intermediate read is essential.
3. Delete the remaining two externally. Return to Step 3 in the original tab, confirm **Discard edits** and let the refresh settle. Distinguish discarding failed persistent edits from discarding a temporary copy.
4. Compare each recovery heading, accessible textbox name, selectable text and confirmation with the last identities the writer actually saw. Cancel, then confirm discard of Way (2). Verify precisely which narrative and profile disappeared and which survived. Unique headings alone are insufficient. Can a writer choose safely without knowing UUIDs or remembering list positions?

Repeat in reverse drafting order. Contrast no intermediate read, a read visibly adopted without pending edits, and a failed discard refresh followed by retry. Leave one survivor and recreate a namesake under a new UUID. Include literal numbered and `· copy 1` labels. Try a pending rename into or out of a collision, a pending creation, and a committed acknowledgement held across newer typing. Release an older read before and after the fresh read. Check that hidden snapshots cannot relabel drafts, genuine visible changes propagate, and subsequent saves use the correct base version. Verify unaffected scenes, plans, worksheets and other projects after discard.

### P3-R3-02 and P3-R4-01: Does the identifier policy hold at every entry point?

P3-R3-02 accepted names and titles made only of U+2800 BRAILLE PATTERN BLANK. P3-R4-01 found the same with U+FFFC OBJECT REPLACEMENT CHARACTER. The target replaces those blocklists with the letter-or-digit rule above.

Use U+2800, U+FFFC, punctuation-only and emoji-only input, and a letter or digit mixed with those characters. Exercise project creation and settings, character creation and rename in Steps 3, 5 and 7, and otherwise valid direct POST and PUT requests. Check that the browser and server agree, that rejection preserves the input for correction, and that a batch with a valid new character, story changes and an invalid rename of an existing UUID with `create: false` is rejected atomically. Compare every affected row, timestamp, version and UUID reservation. Retry a rejected project creation ID with a valid title. Confirm decomposed input is stored as NFC and that request bodies match stored values.

Create blank-only titles and names on the baseline, then open a disposable copy of that database on the target. Make an unrelated edit before correction, correct the identifiers, save again and reload. Check that the writer can find the invalid record and recover without losing pending writing or changing identity. Repeat with a decomposed `Café` title saved on the baseline.

## Recheck earlier regressions on the target

- P3-R2-01 and P3-R1-05: Draft the second of two namesakes first, delete both before either deletion is observed, and check individual recovery and discard. Repeat with two deleted projects sharing a title. A cached pre-creation listing with a stalled or failed refresh must not authorize discard.
- P3-R2-02, P3-R1-01 and P3-R1-03: Check that composed and decomposed `Éva` and `Café` save as the same NFC spelling and are numbered as namesakes. Compare duplicate `Sol` names, literal and nested generated suffixes, repeated spaces, `Unassigned`, `No viewpoint` and `Unavailable`. Include an archived namesake and a literal title matching a generated project label with its actual ID. Check references, selection, rename, removal and recreation. Revise a worksheet elsewhere with a deletion dialog open. Test a newer same-page read before confirmation and a stale DELETE without that read.
- P3-R2-03: Inspect fresh screenshots of both closed `Albatross` project selections and both `Alexandra Montague` viewpoints at 320×720 and 1360×900. Compare visible labels, accessible names, native values and actual edit targets. Exercise pointer and keyboard selection, focus, resizing, history, long wrapping labels and no viewpoint. Inspect worksheet, reference, mixed save, deletion and recovery states at both sizes.
- P3-R2-04, P3-R2-05 and P3-R1-04: Spot-check that U+200B, U+FEFF, whitespace and control-only input is rejected by both client and server under the letter-or-digit rule, and that creation dialogs and subsequent edits apply the same rule.
- P3-R1-02: Start with two scenes. Assign a newly created character before a read confirms creation. Let creation commit, drop its acknowledgement, discard edits and block refresh. Verify the fallback lacks the worksheet. Edit the other scene’s summary, retry refresh and check the original viewpoint UUID in Step 8 and identity in Step 9. Contrast no edit, reorder, duplication, plan edits, explicit clearing or reassignment, blocked transmission, older history responses and confirmed deletion followed by recreation.

## Verify the complete phase

Run the six verification groups in `prompts/phase-3.md`. In particular:

- Compare every original column before and after upgrading populated active and archived `3e78e04` projects. Also test fresh and repeated migrations, empty character collections, edits, title-only creation, archive of the last active project, restore, deletion, surviving rows and foreign keys.
- Start at Step 3. Exercise all eight fields, partial and static arcs, independent clears, word counts and earlier references. Continue typing after separate acknowledgements for a trailing space and newline. Verify exact writing and IDs after restart. Revise a completed worksheet with downstream drafts and reordered plans. Check project isolation, write bodies and reload behavior.
- Race story and worksheet writes in both orders, separate worksheets, and metadata, progress or archive changes crossing creation or removal. Test stale retries after newer reads, omitted fields, explicit clears, malformed batches, foreign and retired UUIDs. Contrast blocked requests with lost committed create, update and delete responses. Exercise Back and Forward during deletion and blocked history reads after reload.
- Attempt real departures with confirmed work alone, pending or failed edits, whitespace-only drafts, another project’s draft and the last draft cleared. Check ten direct step URLs, four progress states, lost project creation responses, metadata clearing, invalid word counts, deleted URLs and continuous reading with a missing middle section and a resolution.

After independent probes, inspect `d6c0e80..a6b82c9` and `3e78e04..a6b82c9`. Trace `resources/js/pages/Glork.tsx`, `resources/js/glork/{project.ts,Workspace.tsx,Editors.tsx,Dialogs.tsx}`, `resources/css/glork.css`, bootstrap middleware, routes, handlers, `actions/projects.go`, models and migrations. Compare observations with `tests/feature/{projects,characters}_test.go` and `tests/browser/recovery.test.mjs`. Investigate consequential gaps beyond the named cases.

In a clean target export without a local `.env`, verify `.env.testing` selects in-memory SQLite. Run `env -u DATABASE_URL go test ./...`, `go vet ./...`, `gofmt -l .`, `npm ci`, `npm audit`, `npm run types:check`, `npm run check`, `npm run build` and `npm run test:browser`. Record which tests actually ran.

## Report the decision

Lead with **Proceed**, **Hold** or **Insufficient evidence**. Hold for demonstrated loss or alteration of writing or associations, identity confusion, inaccessible work, cross-project writes, misleading save confirmation, unsafe deletion or another essential failure that would carry into Phase 4. Use Insufficient evidence if an unverified critical behavior could change the decision. State explicitly if there are no blockers.

A title or name that satisfies the identifier policy but renders blank, looks like another name or uses unusual Unicode is not a blocker. It blocks only if you demonstrate that a writer loses writing, deletes or discards the wrong record, or cannot reach their work. Otherwise list it as a non-blocking note at most.

Give P3-R3-01, P3-R3-02 and P3-R4-01 separate dispositions with baseline, target and control evidence. Include the recovery mapping before and after discard and the validation outcomes for blank, embedded and legacy inputs. Summarize the ten earlier findings by ID. Distinguish unresolved findings, regressions and new issues. Number new findings from `P3-R4-02`.

List blockers first, then non-blocking improvements and deferred work. For each open finding cite the requirement and target file and line, minimal reproduction, expected and actual behavior, writer impact, smallest correction and regression check. Separate browser observations, database evidence and source inference.

Include revisions, Chrome version, viewport sizes, migration comparison and local check results. Separate initial failures and workarounds from successful reruns, unrun checks and timing cases you could not induce. Close with a compact assessment of all nine README §13 scenarios. Give explicit evidence for scenarios 1, 2, 4, 6 and 8, distinguishing persistent behavior, in-tab behavior and deferred requirements.
