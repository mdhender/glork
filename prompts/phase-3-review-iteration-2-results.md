**Hold Phase 4.** The target fixes the original viewpoint-loss case and substantially improves identity handling, but I reproduced a misleading destructive confirmation during namesake recovery. I also found remaining character and project identity ambiguities.

The persistence and concurrency implementation performed well. All 10 Go feature tests and all 27 browser tests passed, including the new remediation tests. Those tests do not cover the most consequential failure below.

## 1. Blocking findings

| Finding | Classification | Impact |
|---|---|---|
| P3-R2-01 | Regression in the P3-R1-05 remediation | Recovery can reverse character identities and invite the writer to discard the wrong draft. |
| P3-R2-02 | Unresolved identity edge case | Visually identical Unicode names and titles bypass disambiguation. |
| P3-R2-03 | Unresolved identity edge case | Closed selectors conceal the distinguishing part of otherwise distinct labels. |
| P3-R2-04 | Newly discovered validation gap | An invisible character name can be created, saved and selected without a visible identity. |

### P3-R2-01 — Recovery reverses namesake identities

**Requirements:** README §§2.4, 5.2, 8, 9 and 11. The Phase 3 prompt requires recovery to preserve identity and destructive actions to identify the intended character.

**Source:** Workspace.tsx:187–196, Editors.tsx:189–197.

This is the strongest reason to hold.

I reproduced it twice, including in project #52, `Night roads`:

1. Create two characters named `Way`.
2. Select **Way (2) first** and enter a narrative and profile.
3. Select Way (1) and enter different writing.
4. Delete both characters externally before the original tab reads the changes.
5. Return to Step 3 and inspect the recovery copies.

| Original worksheet | UUID prefix | Original writing | Recovery heading |
|---|---|---|---|
| Way (1) | `8f604acd` | `Daybreak\n\nroute 1  `, `Belongs to 1` | Temporary writing for **Way (2)** |
| Way (2) | `fc28ec03` | `Daybreak\n\nroute 2  `, `Belongs to 2` | Temporary writing for **Way (1)** |

**Browser evidence:** The original Step 5 selection and reference correctly identified Way (2). Recovery subsequently presented that character's writing as Way (1). The copyable text preserved its blank line and trailing spaces.

The confirmation asked:

> Discard the temporary narrative and profile for Way (1)?

Accepting it removed the writing originally belonging to Way (2). The writing originally belonging to Way (1) remained.

**Database evidence:** Both external deletions succeeded, advancing project #52 from version 2 through version 4. No character rows remained. The surviving temporary copy was entirely in the original tab.

**Source inference:** Recovery enumerates `p.writing` in insertion order and generates new labels from that subset. The insertion order reflects which character received temporary writing first, rather than the original worksheet order. The UUID association remains internally correct, but the displayed identity changes.

This is more dangerous than the baseline's two identical recovery headings because the target supplies a convincing but incorrect distinction.

**Smallest correction:** Retain the last displayed identity with each character's temporary work. Resolve recovery-label collisions without assigning a former character's identifying number to a different draft.

**Regression check:** Write to character 2 before character 1, delete both, assert each recovery heading and confirmation against the original UUID and prose, cancel, then discard one. Repeat with successive deletion generations and a literal numbered name.

### P3-R2-02 — Canonically equivalent Unicode identities collide

**Requirements:** README §§2.4, 3, 4.3, 4.8, 5.2, 9 and 11.

**Source:** project.ts:55–71, Glork.tsx:98–103, Editors.tsx:201–206.

Create these two names using different Unicode representations:

- `Éva` — precomposed É.
- `Éva` — E followed by a combining acute accent.

Both revisions displayed visually identical character buttons, viewpoint options, scene identities and deletion prompts. Neither received a distinguishing suffix.

On the target, the selected viewpoint UUIDs were `be9bf657-…` and `6a18b05a-…`. Confirming deletion of the second issued a DELETE against its correct UUID at version 4. SQLite and the subsequent browser read showed version 5, the first character surviving and only the second viewpoint cleared.

The equivalent project test, `Café` and `Café`, produced indistinguishable project links. SQLite confirmed distinct titles in projects #36 and #37, with hex values `436166C3A9` and `43616665CC81`.

**Expected:** The writer can distinguish these identities before choosing or deleting one.

**Actual:** Correct UUID targeting depends on the writer remembering the position of two visually identical choices.

**Smallest correction:** Normalize the display comparison keys to NFC before whitespace normalization, grouping and literal-label collision checks. Preserve the author's original stored spelling.

**Regression check:** Include composed and decomposed names and titles, distinct worksheets, viewpoints, recovery headings and deletion confirmations. Assert exact stored text separately from displayed labels.

### P3-R2-03 — Closed selectors hide distinguishing suffixes

**Requirements:** README §§4.8 and 9. The writer should always be able to identify the current project and applicable character.

**Source:** Glork.tsx:220–241, Editors.tsx:358–371.

I created two projects called `Albatross` and two characters called `Alexandra Montague`. I captured the closed controls after selecting different projects and characters.

| Control | Actual selections | Visible closed control |
|---|---|---|
| Project, 320 px phone | Albatross (#34), Albatross (#35) | Both `Albatro…` |
| Viewpoint, 1360 px desktop | Alexandra Montague (1), Alexandra Montague (2) | Both `Alexandra Monta` |

Even the shorter `Lake (#3)` project label lost its numeric distinction on the narrow phone.

**Browser evidence:** Opening the options or inspecting their values distinguished the records. The closed controls did not. The desktop viewpoint values were different UUIDs.

**Impact:** A writer can resume writing in the wrong novel or assign a scene to the wrong namesake without noticing. The target's improved label generation cannot solve this when the layout hides the distinguishing text.

**Smallest correction:** Provide a visible, wrapping current-selection label where the native selector truncates, or put the distinguishing token where it remains visible. Preserve natural display for ordinary unique names.

**Regression check:** Compare screenshots of both selections at phone and desktop widths using realistic long names. Assert the actual selected IDs independently.

### P3-R2-04 — Invisible identifying names remain valid

**Requirements:** README §§4.3 and 9 and the Phase 3 requirement for a nonblank identifying name.

**Source:** project.ts:51–56, projects.go:179–181, Dialogs.tsx:16–24.

Enter only U+200B, a zero-width space, in the character creation dialog.

Both revisions accepted the character. The target saved it, displayed a button with no visible or accessible name, offered an empty-looking viewpoint option and rendered a confirmation effectively reading:

> Delete  and their saved worksheet?

SQLite retained `E2808B` for character `39a44eb3-…` in project #36. The same issue also allows a visually empty project title.

**Expected:** An identifying name contains something the writer can identify.

**Smallest correction:** Make the client and server agree on a visibility check for identifiers consisting entirely of whitespace and invisible formatting characters. Preserve meaningful formatting characters within otherwise visible names.

**Regression check:** Exercise creation, rename, direct mixed updates, existing invalid records and correction. Include U+200B alone, surrounded by spaces, and inside a valid name.

## 2. Disposition of the five original findings

| Original finding | Disposition |
|---|---|
| P3-R1-01 — Character identity | **Partially resolved.** Literal and reserved labels fixed. Unicode and closed-control ambiguities remain. |
| P3-R1-02 — Viewpoint recovery | **Resolved in the exercised cases.** |
| P3-R1-03 — Project identity | **Partially resolved.** Literal suffixes and deletion confirmations fixed. Unicode and narrow-control ambiguities remain. |
| P3-R1-04 — Blank names | **Resolved for the specified whitespace cases.** Additional invisible-input gap in P3-R2-04. |
| P3-R1-05 — Namesake recovery | **Partially resolved, with a regression.** Copies are distinct, but their labels can reverse. |

### P3-R1-01 — Character identity

The baseline produced duplicate `Sol (1)` and `Sol (2)` labels when literal numbered characters were present. It also allowed character choices to coincide with interface choices.

The target correctly reserved literal names and generated these labels in project #3:

| Stored name | Displayed label |
|---|---|
| Sol, first | Sol (4) |
| Sol, second | Sol (5) |
| Sol (1) | Sol (1) |
| Sol (2) | Sol (2) |
| Sol with repeated spaces before (3) | Sol (3) |
| Unassigned | Unassigned (1) |
| No viewpoint | No viewpoint (1) |
| Unavailable | Unavailable (1) |
| Ari | Ari |

The same labels appeared in the character directory, references, viewpoint options, collapsed outlines, plans and deletion confirmation. Renaming into and out of another group worked.

The first Sol, `c154bf30-…`, was renamed and restored through versions 2 → 3 → 4. Cancellation preserved its worksheet. Confirmed removal returned HTTP 200 and version 5. Recreating Sol used `78f1bd99-…` and version 6.

The surviving Sol retained its distinct `Sol 5/1` narrative and `Sol 7/1` profile. The removed character's scene retained `Sol stays.` as its plan, with no viewpoint. Recreation did not inherit the old association.

### P3-R1-02 — Viewpoint recovery

I reproduced the original defect on the baseline and verified the correction independently.

In target project #15, the two scenes were `One` and `Two`. I created Frost, assigned `40da200f-2576-495a-b31b-146566612a8a` to One before creation was acknowledged, allowed the version-1 PUT to commit, dropped its HTTP 200 response, confirmed discard and blocked the refresh.

| Probe | Baseline | Target |
|---|---|---|
| Failed refresh fallback | Unassigned | Unavailable, original UUID retained |
| Retry without intervening edit | Frost restored | Frost restored |
| Edit Two's summary to `other change` | One lost its viewpoint | One retained Frost |
| Reorder One | Viewpoint lost | Frost retained |
| Duplicate and reorder | Viewpoint lost | Original and duplicate retained Frost |
| Explicitly clear | Unassigned | Unassigned |
| Creation blocked before transmission | Unassigned after read | Unassigned after read |
| Delete and recreate Frost under a new UUID | No inherited assignment | No inherited assignment |

Step 9 displayed Frost after recovery, matching the original SQLite UUID. Editing the plan and navigating between Steps 8 and 9 also preserved the assignment.

Additional target probes held an older version-2 history GET across a committed version-3 creation and discard. Releasing it before the fresh read did not dismiss the fallback warning. Releasing it afterward did not rewind the result. Explicit reassignment from South to North survived both the fresh read and the late callback.

The correction in Workspace.tsx:38–51 is consistent with the observed behavior.

### P3-R1-03 — Project identity

The baseline gave two different projects the same displayed `Lake (#1)` label. Its deletion dialog named only Lake.

The target distinguished `Lake (#3)`, `Lake (#4)`, the literal title `Lake (#3) (#5)` and a nested collision `Lake (#3) (#5) (#6)`. Archived project #7 remained distinguishable. Renaming another project into the group produced `Lake (#50)`.

The target confirmation explicitly identified project #3 or #4. Cancellation preserved #3. Confirming #4 sent version 2, returned HTTP 204 and removed only its rows.

Two concurrency controls passed:

- A same-page settings read arriving after another tab revised the worksheet from version 2 to 3 dismissed the existing project deletion dialog.
- A stale version-2 DELETE without that read returned HTTP 409. Project #33 and its `newer` worksheet survived.

The underlying deletion protection is sound in these cases. The remaining issues concern identifying which project the writer is viewing.

### P3-R1-04 — Blank names

The baseline accepted direct U+FEFF creation and mixed updates containing otherwise blank names. It also enabled creation for U+0085 even though the server rejected it.

The target consistently disabled the creation action and retained invalid rename input for correction for all five requested blank combinations:

- U+FEFF
- U+0085
- Ordinary space
- Full-width space
- Mixed full-width, U+0085, ordinary space and U+FEFF

Otherwise valid direct creations and mixed updates returned HTTP 422. I compared complete `projects`, `characters` and `character_ids` snapshots before and after rejected batches. The valid companion creation, story change, timestamps, versions and UUID reservations remained unchanged.

The nonblank control `　雪 ☃ ﻿` survived a direct update exactly, including the surrounding characters. Subsequent unrelated writing saved.

I also migrated a copy containing two legacy invalid names. Correcting only one left saving blocked by the second invalid name. Correcting both together produced HTTP 200, preserving the other character fields.

### P3-R1-05 — Namesake recovery

The baseline presented two identical `Temporary writing for Way` headings, accessible names and discard prompts. The target distinguished them when the original writing order matched worksheet order.

I verified multiline recovery text, including blank lines and trailing spaces, cancellation and individual discard. Successive deletion generations with a recreated namesake also retained separate draft copies. The surviving worksheets and scenes remained available.

With a literal `Way (1)` and a surviving `Way`, recovery can still reuse labels occupied by live characters. More importantly, reversing writing order produced P3-R2-01.

Project-level recovery improved correctly. Two externally deleted Flood projects became `Flood (#27)` and `Flood (#28)`, with distinct prompts and separate multiline writing. Discarding #27 preserved #28 and the unrelated project.

For a cached pre-creation listing, I held and then aborted the refresh. The recovery text contained `The last line.` throughout. Neither state offered **Discard local copy**. Successful retry restored the project and its draft.

## 3. Persistence, concurrency and migration evidence

### Migration comparison

I used separate disposable SQLite databases for fresh installation, the earlier Phase 3 revision, the target, a populated Phase 2 upgrade and legacy invalid records.

| Check | Result |
|---|---|
| Fresh target installation | Eight migrations applied |
| Populated `3e78e04` upgrade | One character migration applied |
| All 18 original project columns | Exact before/after comparison passed for both active and archived rows |
| Existing character collections | Empty |
| Upgraded project editing | Passed |
| Title-only creation and character addition | Passed |
| Repeated migrations | No pending migrations |
| Archive last active project | Passed |
| Restore archived project | Passed |
| Delete one project | Only its character rows removed |
| Foreign-key and integrity checks | No foreign-key violations; integrity check `ok` |

The comparison included all six story fields, creation IDs, progress arrays, timestamps, versions, archive state and metadata.

### Exact writing and restart

I started directly at Step 3 in project #30, `Mistral`, without earlier writing. Its character `36c14fd2-a3f4-413e-bc5b-cea28ad8017f` was initially Zoë, renamed to Ada in Step 5 and Ana in Step 7.

After nine successful versioned writes, a server restart and a fresh Chrome launch, the UI, independent Inertia read and SQLite agreed at version 10.

| Field | Final stored value |
|---|---|
| Name | Ana |
| Role | `keeper at sea` |
| Arc summary | `No change.` |
| Motivation | `Casa` |
| Objective | `Keep the fire` |
| Opposition | Empty, independently cleared |
| Transformation | `Static` |
| Personal synopsis | `朝\n\nNight.  ` |

I waited for acknowledgement after `keeper ` and after `朝\n\n`, then continued typing without refilling. Neither the space nor the blank line disappeared.

The premise was `A light burns.` The continuous synopsis read `Here. There. Away. Home.` with the middle section absent and the resolution present. Step 3 remained Complete.

Before reload, the following temporary work survived project switching, successful reads, renaming and worksheet revision:

- Short synopsis: `short temp`
- Extended synopsis: `long temp`
- Narrative: `Zoë sails`
- Profile history: `Zoë childhood`
- Blue's reordered scene plan: `Blue plan`

The scene had ID `a7547e6b-6323-4c2a-b9b3-8969abfc774f`. Its plan followed it to the second position. Renaming did not rewrite the old name in prose.

None of this temporary writing appeared in the persistent request bodies. After reload and restart, the temporary editors were empty and the worksheets remained.

### Concurrent and failed writes

| Probe | Observed outcome |
|---|---|
| Story before worksheet, and reverse | Winner committed; stale request returned 409 |
| Separate worksheet edits | Stale write rejected |
| Creation crossing archive or metadata | Stale write rejected in both orders |
| Removal crossing progress | Stale write rejected in both orders |
| Foreign character ID | 409, transaction rolled back |
| Reuse of removed UUID | 409, transaction rolled back |
| Malformed batch | 422, no partial update |
| Omitted worksheet fields versus explicit clear | Omission preserved values; explicit clear removed only the supplied value |
| Blocked character DELETE | Uncertainty reported; fresh read restored the worksheet |
| Committed DELETE with lost response | Recoverable local copy retained |
| Back and Forward during removal | Both displayed the deletion lock |

For the delayed acknowledgement case, project #46 committed `Early` at version 3 while its response was held. I typed `Late`, selected another character, entered `B work`, marked the step Complete and switched projects. Project #48 independently saved `Sea alone` at version 2. Releasing the first response caused the queued write to use version 3 and produce version 4 in #46. Both worksheets retained the correct text.

For conflict recovery, project #49 rejected three version-2 writes before and after a newer read and additional typing. Explicit discard and refresh established version 3. The next edit saved at version 4, preserving the competing premise `Elsewhere`.

The committed browser suite also exercised dropped creation and update acknowledgements, idempotent creation retry, interrupted discard, failed history reads after full reload, stale removal and departure warnings. I independently verified that whitespace-only temporary narrative triggered a real departure warning and clearing it allowed departure.

### Navigation and metadata

All ten direct step URLs rendered. All four progress states persisted. Clearing metadata removed its stored values. Negative, fractional and unsafe-integer target counts produced Save failed without advancing the version. Correcting the count resumed saving. A deleted project URL returned 404.

All four Step 10 export/import controls remained disabled.

## 4. Non-blocking improvements and deferred work

**P3-R2-05 — Project title validation differs between server and client.** README §§3 and 8. projects.go:91–96, projects.go:144–151 and Workspace.tsx:279.

A direct title-only POST containing U+FEFF created project #40 on the target, as it also did on the baseline. Its switcher label was empty, and subsequent character autosave reported Save failed because the client considered the title blank. Ordinary spaces, U+0085 and an oversized title were properly rejected.

Apply the same identifier validation to project creation and updates, with a regression test covering the subsequent unrelated save. Existing records can be corrected through settings. I classify this separately because the normal creation dialog already prevents this particular input.

The following remain appropriately deferred: later-step persistence, revision history, consistency indicators, export/import, accounts, automatic merging and offline synchronization. I did not count their absence against Phase 3.

## 5. Review scope and local checks

I verified the requested ancestry on local `main`:

| Revision | Role |
|---|---|
| `3e78e04` | Reviewed Phase 2 |
| `29c7001` | Laravel Go upgrade |
| `4fae20d` | Initial Phase 3 |
| `18fb9b4` | Exact review target |

I reviewed both requested diffs excluding `prompts/`, traced the frontend, middleware, routes, handlers, transactional actions, models and migrations, and compared the probes with the committed Go and browser tests.

**Environment:** Chrome 159.0.8154.113, Playwright Core, desktop 1360 × 900 and narrow phone 320 × 720. I inspected newly captured screenshots of the worksheet, references, closed selections, confirmations, failed refresh and recovery states.

| Check | Result |
|---|---|
| `env -u DATABASE_URL go test ./...` | Pass |
| Uncached verbose Go rerun | 10 feature tests passed |
| `go vet ./...` | Pass |
| `gofmt -l .` | No files reported |
| `npm ci` | Pass; dependency deprecation warning |
| `npm audit` | Zero vulnerabilities |
| `npm run types:check` | Pass |
| `npm run check` | Pass |
| `npm run build` | Pass |
| `npm run test:browser` | 27 passed, 0 failed, 0 skipped |

The Go tests comprised three character tests, six project/story tests and one API test. Browser coverage included all 27 registered recovery, navigation, persistence, identity, concurrency and departure tests.

The isolated Go test copy had no local `.env`; `.env.testing` selected `sqlite::memory:`. I cleared inherited database overrides and used explicit disposable SQLite paths.

**Initial issues and reruns:** The first manual migration invocation declined to run under the framework's production default. I reran it in the isolated local environment. Independent probe setup initially needed corrections for Inertia version headers, native confirmation dialogs, selection of the enabled reorder button and a separate browser page. Corrected probes ran successfully. An initial mixed validation request omitted the required `create` boolean; I repeated the matrix with otherwise valid requests before drawing conclusions.

I did not exercise every possible network interleaving or perform a hundreds-of-scenes performance assessment. The held-response, stale-read and recovery cases described above were actually induced. The demonstrated identity failures are sufficient to decide the phase without relying on unverified timing assumptions.

## 6. README §13 acceptance assessment

| Scenario | Phase 3 assessment |
|---|---|
| 1. Begin a novel | **Pass for implemented scope.** Exact premise and brief synopsis survived browser closure and server restart. |
| 2. Develop a character | **Hold.** Worksheets persist and narratives/profiles follow UUIDs in-tab, but recovery can misidentify their owner. Later prose persistence is deferred. |
| 3. Revise the story | Partial. Temporary expansions survive earlier revisions. Persistent expansions and history are deferred. |
| 4. Organize scenes | **Partial.** Reordered plans, UUID associations and interrupted viewpoint recovery passed in-tab. Visible identity ambiguities remain. Scene persistence is deferred. |
| 5. Skip optional work | Partial. Navigation and skipping work; actual export is deferred. |
| 6. Resume an earlier step | **Pass for implemented scope.** Completed worksheets remained editable without resetting progress or downstream drafts. |
| 7. Export and restore | Deferred. Preview controls remain disabled. |
| 8. Recover from a failed save | **Partial.** Retry, conflict protection, selectable writing and fallback recovery worked. Reversed namesake recovery labels make destructive recovery unsafe. |
| 9. Protect project ownership | Deferred. Project-scoped character mutations passed; account isolation is not implemented. |

**Recommendation:** Resolve the four blocking findings before beginning Phase 4. Prioritize P3-R2-01, then rerun the reverse-order recovery and visible-identity checks alongside the existing suite. The storage and versioning design does not require replacement.

The original checkout and its databases were left untouched. I removed the disposable review copies and stopped the review servers. No fixes, commits or pushes were made.
