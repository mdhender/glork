# Hold

**Glork is not ready for Phase 4.** The target fixes the five original iteration 2 reproductions, but two additional cases still compromise character identity. One lets a writer discard another character’s temporary writing under a misleading confirmation. The other permits a visually blank identity in destructive confirmations and scene viewpoints.

All 10 Go feature tests and 29 browser tests passed. Neither blocker is covered by the existing tests.

## 1. Blocking findings

### P3-R3-01 — Recovery can adopt another worksheet’s number during a failed save

**Severity:** Blocker. Related to P3-R2-01.

**Requirements:** README §§2.2, 2.4, 5.2, 8, 9 and 11. Phase 3 requires unambiguous recovery and confirmation of destructive actions.

**Source:** Workspace.tsx:39–64, Workspace.tsx:103–119, Workspace.tsx:195–228.

**Reproduction on the target:**

1. Create three characters named `Way`. Write distinct narratives for each and a profile for the third.
2. Block a worksheet autosave. Wait for **Save not confirmed**.
3. Delete the first character externally.
4. Visit Step 5 in the original tab, allowing a successful Inertia read. Verify that the pending editor still presents the original three numbered characters and their original narratives.
5. Delete the remaining two characters externally. Return to Step 3.
6. Confirm **Discard edits**, which explicitly promises to preserve temporary writing.
7. Inspect the recovery copies, cancel one discard, then confirm it.

The following table records the actual result in disposable project #70.

| Original worksheet | UUID prefix | Original writing | Recovery heading |
|---|---|---|---|
| Way (1) | `95f6c63c` | First | Way (1) · copy 1 |
| Way (2) | `a2149c08` | Second | Way (1) |
| Way (3) | `11c18f19` | Third + Third past | Way (2) |

**Browser evidence:** Immediately before discard, I selected all three worksheets and independently verified their original mappings. After discard, the confirmation asked:

> Discard the temporary narrative and profile for Way (2)?

Cancel preserved all three copies. Confirm removed **the original Way (3)’s narrative and profile**, leaving the original Way (2)’s narrative under Way (1).

I reproduced the misidentification with both forward and reverse drafting order. Blank lines and trailing spaces survived until the incorrectly identified copy was discarded.

**Database evidence:** The project started at version 2. The three external DELETE requests returned 200 and advanced it through versions 3, 4 and 5. Independent server reads and SQLite confirmed an empty character collection. The original blocked worksheet PUT never reached the server.

**Source explanation:** `confirmed()` updates stored draft labels from each incoming server snapshot, even while `useProject()` continues displaying the pending character collection. An intermediate read can therefore renumber recovery identities without the writer ever seeing that numbering. The new copy-suffix logic resolves duplicate strings but cannot reconstruct the previous visible association.

**Smallest correction:** Preserve the last writer-visible worksheet label for each draft while a conflicting or unconfirmed edit controls the displayed collection. Keep advancing the confirmed server snapshot independently. Reconcile labels when the writer actually adopts that collection, allocating copy suffixes only for genuine collisions.

**Regression check:** Add the three-character sequence above, including an intermediate successful read under a failed pending save. Assert the original label, UUID, narrative, profile, accessible recovery name and confirmation for each character. Confirm one discard and verify both surviving copies exactly.

### P3-R3-02 — Braille blank bypasses identifying-name validation

**Severity:** Blocker. Additional case related to P3-R2-04 and P3-R2-05.

**Requirements:** README §§3, 4.3, 4.7–4.9, 9 and 11. Phase 3 requires a nonblank identifying name and recognizable destructive confirmations.

**Source:** project.ts:51–65, projects.go:179–190, projects.go:230–232, Editors.tsx:218.

**Reproduction:**

1. Create a character whose entire name is U+2800 BRAILLE PATTERN BLANK (`⠀`).
2. Assign that character as a viewpoint.
3. Inspect the closed Step 8 selector, the Step 9 plan and the character deletion confirmation.
4. Repeat with two U+2800 characters and with a project title containing only U+2800.

**Expected:** Reject a visually empty identifier, preserve the input for correction and leave persistent data unchanged.

**Actual browser behavior:** Both creation dialogs enabled Create. The application reported a successful save. Some bold labels rendered a fallback glyph, but the normal-weight name field, closed viewpoint, Step 9 viewpoint and destructive confirmation rendered blank. The confirmation effectively read “Delete [blank] and their saved worksheet?”

**Database evidence:** Direct project creation returned 201. Character creation, rename and project update returned 200. SQLite stored `E2A080` exactly, including as the entire character name and project title. One and two Braille blanks produced separate UUIDs without useful visible distinctions in the affected controls.

**Source explanation:** U+2800 is a Unicode symbol outside the whitespace, control, format and default-ignorable categories handled by the new predicates. Client and server agree, but they agree to accept an unusable identifier.

**Smallest correction:** Include U+2800 in the shared conceptual blank-name and comparison policy on both sides. Preserve it inside otherwise meaningful writing. Existing blank-only records should use the same corrective path as other legacy invalid names.

**Regression check:** Exercise single and repeated U+2800, mixtures with U+200B and ordinary spaces, and a valid visible identifier containing U+2800. Verify disabled creation, atomic HTTP rejection, unchanged UUID reservations, corrective editing and visibly identifiable confirmations.

## 2. Iteration 2 dispositions

| Finding | Baseline `18fb9b4` | Target `d6c0e80` | Disposition |
|---|---|---|---|
| P3-R2-01 Recovery identity | Reverse drafting assigned the second character’s prose to Way (1). Discard used the wrong label. | The original two-character case retained both worksheet numbers, exact prose and correct discard behavior. Worksheet-order and second-only controls passed. | **Original reproduction fixed.** Broader recovery remains blocked by R3-01. |
| P3-R2-02 Unicode identity | Composed and decomposed Éva and Café appeared equivalent without reliable distinctions. | Numbered character labels and project IDs distinguished both spellings. Rename, archive, cancellation and confirmed deletion retained the correct associations. | **Fixed.** |
| P3-R2-03 Closed selectors | Both phone projects displayed `Albatro…`; both viewpoints displayed `Alexandra`. Desktop viewpoint suffixes were clipped too. | Both project IDs and viewpoint numbers were visible at both requested sizes. Long names wrapped and the native values matched their corresponding plans. | **Fixed.** |
| P3-R2-04 Invisible character names | U+200B passed browser and server creation and rename. | U+200B failed validation in Steps 3, 5 and 7. Otherwise valid mixed requests returned 422 without partial changes. | **Original reproduction fixed.** R3-02 extends the invalid-input boundary. |
| P3-R2-05 Project title consistency | A direct U+FEFF-only POST returned 201, followed by an unrelated autosave failure. | Browser creation, direct creation, settings and update consistently rejected U+FEFF-only titles. Legacy correction succeeded. | **Original reproduction fixed.** R3-02 also affects titles. |

### Additional recovery and identity controls

The target correctly handled a surviving namesake, literal `Way (1)` and `Way · copy 1` names, rename before deletion and successive same-name recreation. The latter produced separate copies rather than combining the old and new narratives.

For Unicode identity, SQLite retained the distinct encodings `C3897661` and `45CC817661` for the two Éva spellings. Adding a literal decomposed `Éva (1)` caused the generated labels to skip the occupied number. The surviving character after confirmed deletion retained its original UUID and spelling.

At **320×720** and **1360×900**, I inspected fresh screenshots of both closed Albatross selections and both Alexandra Montague selections. The target displayed the distinguishing suffixes, visible focus outlines and matching Step 9 identities. A 100-character unbroken title and 105-character viewpoint wrapped without horizontal overflow. A 255-character title left a small but usable phone editor.

### Validation boundary

The corrected mixed-batch probes included an explicit `create: false` on the existing character.

| Input | Target result |
|---|---|
| U+200B, U+FEFF, U+0085 | Rejected |
| Ordinary and full-width spaces | Rejected |
| Control and formatting characters alone | Rejected |
| Joiners, variation selectors, U+034F and U+3164 alone | Rejected |
| Mixtures of invisible characters and spaces | Rejected |
| U+2800 alone | **Accepted incorrectly** |
| Visible Chinese text, Persian text with an embedded joiner, emoji sequences | Accepted |
| Visible text with embedded zero-width formatting | Accepted; original stored spelling retained |

Rejected batches preserved the existing project row, version, timestamps, worksheet and identity reservations. Reusing a rejected creation ID with a corrected title succeeded.

I also opened a baseline-created invalid character on the target. An unrelated premise edit failed visibly until the name was corrected. Correction saved that pending premise and the original UUID together; a subsequent worksheet edit succeeded. The equivalent legacy U+FEFF project correction preserved the pending premise and subsequent notes.

## 3. Earlier regression checks

| Finding | Result |
|---|---|
| P3-R1-01 Character labels | Passed the literal, nested, repeated-space and reserved-name cases. Two Sol records became Sol (3) and Sol (4) when the first two suffixes were occupied. A newer same-page worksheet read dismissed the old deletion dialog; a stale DELETE without that read was rejected. |
| P3-R1-02 Viewpoint recovery | Passed. A committed creation with dropped acknowledgement retained the original viewpoint UUID through failed discard refresh and unrelated scene editing. Retry restored the identity in Steps 8 and 9. |
| P3-R1-03 Project labels | Passed. Canonically equivalent titles, archived namesakes and a literal generated project label remained distinguishable. Separate deleted-project recovery copies retained their own prose and plans. |
| P3-R1-04 Blank names | Previously reported whitespace and invisible-name cases passed. R3-02 identifies a remaining visual-blank case. |
| P3-R1-05 Recovery | Project-level recovery passed. A stalled and then failed pre-creation listing offered no discard action. Character-level recovery still has the R3-01 blocker. |

For viewpoint recovery, I separately exercised an unchanged second scene, an edited second scene, duplication, explicit reassignment, explicit clearing, blocked creation and external deletion followed by same-name recreation.

I also held a version-1 history GET across a committed version-2 creation, dropped the acknowledgement and blocked the discard refresh. Releasing the older GET either before or after the successful fresh read preserved the original viewpoint UUID. The fallback reported **Unavailable** until confirmation. Explicit clearing and reassignment survived, while genuinely absent characters did not transfer their assignments to replacements.

## 4. Persistence, migration and concurrency

### Migration comparison

I populated a disposable Phase 2 database with active and archived projects, then upgraded a copy using the target.

| Check | Result |
|---|---|
| Fresh target migrations | Eight migrations completed |
| Populated Phase 2 upgrade | One new migration completed |
| Original project data | All 18 original columns matched exactly across both projects |
| Existing characters | Both upgraded projects started empty |
| Subsequent edits | Upgraded project accepted new metadata and a worksheet |
| Title-only creation | Started with no characters and accepted a new worksheet |
| Archive and restore | Archived the last active project, then restored an existing project |
| Project deletion | Returned 204; deleted URL returned 404; unrelated worksheet survived |
| Migration rerun | No pending migrations |
| SQLite foreign-key check | No violations |

The comparison included all six story fields, creation IDs, progress arrays, timestamps, versions and archive flags.

### Writing and restart

I began directly at Step 3, populated all eight fields, cleared Opposition independently and marked the worksheet complete. I typed after separate acknowledgements for trailing spaces and a newline without refilling the editor.

The final personal synopsis retained the exact suffix `unchanged  sails\naway`. After stopping and restarting the server and launching a fresh Chrome instance, the application, independent server read and SQLite agreed on the writing and character UUID `c4945515-4381-4331-be7e-b487188befdf`.

I also verified:

- Premise and brief synopsis references, word counts and continuous reading with an empty middle section and a populated resolution.
- Renaming Néo to Sora without rewriting occurrences of Néo in prose.
- Independent short and extended synopsis drafts, narrative and profile drafts, and two reordered scene plans through project switching.
- Temporary writing absent from persistent requests and gone after a fresh launch.
- All ten direct step URLs, all four progress states and disabled Step 10 previews.
- Invalid target word counts, subsequent correction and independent metadata clearing.
- A real departure warning for a whitespace-only draft and successful departure after clearing it.

### Concurrent and uncertain writes

The target’s transaction and version checks held in the exercised cases.

A held worksheet acknowledgement on project #54 crossed newer typing, another worksheet edit, a progress change and a successful save in project #55. The initial request used version 8. The queued request used version 9. The final server state retained the newer writing, separate worksheet changes and progress, with no cross-project writes.

After an external edit advanced the project beyond version 10, the conflicting save, retry and further typing each continued using version 10 and returned 409. A successful intervening read did not silently rebase the conflicting edit.

Competing story and worksheet writes in both orders, separate worksheet writes, stale archive and metadata changes, malformed batches, foreign UUIDs and removed-ID reuse were rejected as expected. During a held character deletion, Back and Forward both displayed the deletion lock. The surviving namesake retained its scene assignment and plan.

The existing browser suite additionally exercised lost project creation responses, dropped worksheet creation/update/deletion acknowledgements, failed history reads after reload, retry, interrupted discard and real departure warnings across projects.

## 5. Non-blocking improvements and deferred work

**Creation whitespace policy.** Dialogs.tsx:25 trims identifiers before invoking creation, whereas direct requests and subsequent edits preserve surrounding spaces. I observed `  漢 👩‍🚀  ` submitted as `漢 👩‍🚀` and a padded Café title submitted as `Café`. This predates the target. The specification explicitly protects meaningful whitespace in prose, so I would clarify the identifier policy rather than block Phase 4 on this difference. Add a creation-versus-rename test once that policy is settled.

**Phone navigation.** The closed selectors are substantially improved. At 320 pixels, several primary navigation words still wrap inside individual words. The controls remain usable. This is a presentation improvement, not an additional identity blocker.

Later persistence, revision history, review indicators, export/import, accounts, automatic merging and offline synchronization remain appropriately deferred.

## 6. Review scope and local checks

I verified the requested ancestry on local `main`, oldest first:

| Revision | Purpose |
|---|---|
| `3e78e04` | Reviewed Phase 2 |
| `29c7001` | Laravel Go upgrade |
| `4fae20d` | Initial Phase 3 |
| `18fb9b4` | Comparison baseline |
| `d6c0e80` | Reviewed target |

Local `main` was at `45183eb`. I reviewed the specified target rather than substituting that tip. I exported and built all five revisions independently, consulted the installed Laravel Go v0.5.0 documentation and excluded `prompts/` from the comparisons.

**Browser:** Google Chrome 159.0.8154.113, Playwright Core, macOS arm64. Principal viewports were 320×720 and 1360×900.

| Check | Result |
|---|---|
| `.env.testing` without `.env` | `DATABASE_URL=sqlite::memory:` |
| `env -u DATABASE_URL go test ./...` | Passed |
| Uncached verbose Go feature rerun | 10 passed |
| `go vet ./...` | Passed |
| `gofmt -l .` | No files listed |
| `npm ci` | Passed on all five exports |
| `npm audit` | Zero vulnerabilities |
| `npm run types:check` | Passed |
| `npm run check` | Passed |
| `npm run build` | Passed |
| `npm run test:browser` | 29 passed, zero failed, zero skipped |

The Go tests covered the API version, three character tests and six project tests. The browser run completed all 29 tests in `recovery.test.mjs`.

**Initial failures and workarounds:** The browser test command rebuilt assets while independent disposable servers were running. Those servers temporarily returned 404 for obsolete asset filenames. Restarting them against the rebuilt assets resolved the problem, and I reran the affected probes. I also corrected exploratory automation assumptions about native confirmations, collapsed scene editors, required request fields and the **Try again** refresh control. The findings above use the corrected runs.

**Verification limits:** Native popup arrow-key selection was not reliably observable through headless Chrome automation. Keyboard type-ahead, native selected values, text and arrow pointer targets, focus appearance and closed-selector rendering were exercised. I did not exhaust every permutation of simultaneous metadata, archive, progress and removal timing. The two blockers were independently reproducible without relying on those unverified permutations.

The original checkout remained clean. I stopped the disposable servers and removed the temporary exports and databases. No fixes, commits, pushes or Phase 4 implementation were made.

## 7. README §13 acceptance assessment

| Scenario | Phase 3 assessment |
|---|---|
| 1. Begin a novel | **Pass.** Premise, brief synopsis including resolution, metadata and progress survived a server restart and fresh browser launch. |
| 2. Develop a character | **Partial.** Worksheets and persistent identities survived restart. Narratives and profiles followed the same UUID in-tab. R3-01 and R3-02 prevent acceptance of the complete identity behavior. Later prose persistence remains deferred. |
| 3. Revise the story | In-tab preservation works. Persistent extended synopsis, history and review indicators are deferred. |
| 4. Organize scenes | **Pass within the phase boundary.** Tide and Harbor retained their distinct scene IDs, summaries, Sora viewpoints and matching plans after reordering. Persistent scenes and plans remain deferred. |
| 5. Skip optional work | Navigation and skipped progress work. Handoff previews remain disabled and export is deferred. |
| 6. Resume an earlier step | **Pass within the phase boundary.** Revising the completed worksheet preserved completion, other worksheets, temporary plot sections, narratives, profiles and reordered plans through project switching. |
| 7. Export and restore | Deferred. |
| 8. Recover from a failed save | **Partial.** Retry, conflict rejection, uncertainty, fallback snapshots and viewpoint recovery worked. R3-01 makes recovery discard unsafe in a demonstrated case. |
| 9. Protect project ownership | Account-level ownership is deferred. Phase 3 project-scoped character mutations and cross-project rejection passed. |

**Decision: Hold Phase 4 until P3-R3-01 and P3-R3-02 are corrected and covered by regression tests.** The persistence and concurrency foundation otherwise performed well in this review.
