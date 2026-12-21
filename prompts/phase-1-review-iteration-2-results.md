**Hold.** Phase 1 is close to ready, but I found two reproducible recovery failures that should be corrected before Phase 2 introduces persistent planning documents. The ordinary project workflow, database upgrade, and most of the targeted recovery cases passed.

I reviewed exactly `2c0189508022868cd843f609aefd612ae0c98812`, which exists on local `main`. All application execution used isolated copies and disposable databases. The original checkout, its databases, and Git history remain untouched.

## 1. Blocking findings

### P1-R2-01 · Concurrent deletion makes unsaved work inaccessible

**Severity:** High  
**Requirements:** README §§8, 9, 11; Phase 1 failed-save recovery and draft continuity.

**Source:** Workspace.tsx:17–53, Glork.tsx:71–79, Error.tsx:9–24, projects.go:128–137.

**Reproduction:**

1. Open project 11, `Lost`, and enter the premise `Ice drift`.
2. Interrupt the metadata autosave after entering `A drift` in Notes.
3. Delete project 11 from another tab.
4. Retry the failed save in the original tab.
5. Navigate to Step 1, then use Back to revisit settings and the previous editor.

**Expected:** The writer can still retrieve or copy the unsaved work, even though the original project no longer exists.

**Observed:**

- Retry reported a concurrent modification and advised copying the edits.
- Selecting Step 1 produced a 404.
- Back to settings and Back again to the previous editor both produced 404 pages.
- The same JavaScript document remained alive throughout the navigation.
- In a separate reproduction, switching to another project removed the deleted project from the selector and listing. A subsequent full-page departure still triggered the unsaved-work warning.

SQLite confirmed that the deleted row was absent and unrelated records survived.

**Source diagnosis:** The persistent workspace retains the dirty entry, but the application requires a successfully loaded server project to render it. The error page provides no recovery interface. The update handler also returns 409 for both a missing project and a version conflict.

**Writer impact:** The unsaved material survives internally but becomes inaccessible through the application. Reloading then destroys the only remaining copy. This is particularly dangerous once the same workspace manages substantive planning documents.

**Smallest correction:** Distinguish missing projects from version conflicts on update, and provide a read-only recovery view for retained dirty entries whose project no longer exists. Permit copying and explicitly discarding the retained work. Do not silently recreate deleted projects.

**Regression check:** A two-tab browser test should delete the dirty project, visit another step and project, traverse history, and verify that the exact pending notes and temporary premise remain recoverable without restoring the deleted database row.

### P1-R2-02 · Discarding failed edits can display stale data as saved

**Severity:** High  
**Requirement:** README §8, especially clear save status and protection against unsafe editing.

**Source:** Workspace.tsx:122–146, Glork.tsx:204–222.

**Reproduction:**

1. Open project settings with empty notes.
2. Enter `saved prior` and wait for acknowledgement.
3. Interrupt the next save after changing the notes to `abort`.
4. Keep the connection unavailable while confirming **Discard edits**, preventing the subsequent refresh from succeeding.

| Evidence | Result |
|---|---|
| Last acknowledged notes | `saved prior` |
| SQLite after discard | `saved prior`, version 3 |
| Notes displayed after discard | Empty |
| Save indicator | Project details and progress saved |
| Fresh request after reconnection | `saved prior` |

**Expected:** Discard should restore the last acknowledged values. A failed refresh should not cause older values to appear as successfully saved.

**Source diagnosis:** `discard()` removes the cached acknowledged project along with pending edits. The component immediately falls back to its original Inertia props. If `router.reload()` fails, those older props remain visible with a successful save indicator.

**Writer impact:** The writer sees apparently missing work and receives an incorrect assurance that the displayed values are saved. The optimistic version check prevents a straightforward stale overwrite, but the interface has lost its reliable account of the saved state.

**Smallest correction:** Preserve `e.saved` when discarding pending changes, clear only the pending/error state, and distinguish a failed refresh from a confirmed refresh.

**Regression check:** A browser test should acknowledge one edit, reject the next, interrupt the discard refresh, and compare the displayed value and version with the last successful response and SQLite.

## 2. Non-blocking improvements

### P1-R2-03 · Changing the title during a creation retry silently ignores the new title

**Requirements:** README §§3, 8, 9.

**Source:** Dialogs.tsx:17–29, Glork.tsx:193–201, projects.go:78–95.

Create `Mist`, lose its successful response, change the still-open dialog to `Fog`, and submit again.

The retry sent `Fog` with the original creation identifier. The server correctly returned the existing project, ID 7, titled `Mist`. The dialog closed and opened `Mist` without explaining that the changed title had been ignored.

The idempotency behavior protects against duplicates and overwriting later edits. The weakness is that the dialog accepts a change it cannot guarantee will take effect.

**Correction:** Preserve the original submission identity and explain the recovered title when it differs from the retry input. Offer an explicit rename rather than automatically overwriting the existing project.

**Regression check:** Cover changed-title retries after both an untransmitted request and a committed request, including a subsequent independent rename.

### P1-R2-04 · A lost update acknowledgement is reported as somebody else's edit

**Requirement:** README §8.

**Source:** Workspace.tsx:90–109, projects.go:128–145.

I saved `committed` in Notes and suppressed the successful HTTP 200 response after SQLite had advanced to version 22. Retry submitted the old version and received 409.

The interface reported:

> Save failed. Project changed elsewhere. Copy your edits before reloading.

No other writer had changed the project. The submitted content was already stored.

The application retained the input and prevented overwriting newer content, so this is not independently blocking. However, its explanation is misleading.

**Correction:** On an ambiguous retry conflict, retrieve the current record and recognize an exact match with the attempted save. Otherwise retain the conflict warning. No automatic merging is necessary.

**Regression check:** Contrast a lost successful acknowledgement with a genuinely conflicting second-tab edit.

### P1-R2-05 · Same-title projects are difficult to distinguish

**Requirements:** README §§3, 9.

**Source:** Glork.tsx:155–175, Glork.tsx:430–444, projects.go:16–21.

I intentionally created two `Twin` projects, IDs 12 and 13. Both appeared simply as `Twin` in the selector and listing.

The records are independent, but the writer cannot reliably identify which one to open without examining them individually.

**Correction:** Include a distinguishing detail for duplicate titles, such as creation date and a short project identifier. Continue allowing duplicate titles.

**Regression check:** Create two identical titles, distinguish them through the interface, edit one, and verify the other remains unchanged.

## 3. Results of the four requested recovery cases

| Case | Result | Evidence |
|---|---|---|
| Navigation through an error | **Pass for both specified cases** | Pending notes, premise, failure feedback and retry target survived Inertia error navigation. P1-R2-01 concerns deletion of the dirty project itself. |
| Typing across autosaves | **Pass** | Spaces and trailing newlines survived acknowledgement, continued typing, SQLite storage and reload. |
| Creation identity | **Pass with qualification** | Same-dialog retry reused the original project. Intentional creation produced another ID. Changed-title retry exposed P1-R2-03. |
| Deletion outcomes | **Pass** | Stale, uncertain and absent outcomes were distinguishable. Newer and unrelated records survived. |

### Navigation through an error

I exercised both requested sequences independently.

| Case | Retained premise | Pending notes | SQLite before retry | SQLite after retry |
|---|---|---|---|---|
| Stale selector after another tab deleted B | `Ice tide` | `A tide` | Project 1, version 17, `A pending` | Project 1, version 18, `A tide` |
| Deleted project's single-tab history entry | `Ice ebb` | `A ebb` | Project 1, version 18, `A tide` | Project 1, version 19, `A ebb` |

Both retained the failure notice and Retry action. The deleted projects remained absent.

I placed a JavaScript marker on the document before navigating. It survived the 404 and history traversal, establishing that these were Inertia visits rather than full reloads. A separate attempted reload raised the browser's departure warning; dismissing it preserved the work.

### Typing across autosaves

I entered `North `, waited for acknowledgement, then continued typing `Sea` without refilling the input.

The focused input, HTTP response and SQLite record retained the space. Reload displayed `North Sea`. Repeating the experiment with `Line\n` followed by `Next` produced the two intended lines.

Direct whitespace-only creation and update requests both returned HTTP 422.

### Creation identity

- A committed creation whose response was dropped produced project 5.
- Retrying in the same dialog reopened project 5 without creating another row.
- Replaying the original request after renaming project 5 returned the current title, `Changed`, at version 2.
- An intentional new creation using the original title produced project 6.
- Changing the retry title produced the qualification described in P1-R2-03.

### Deletion outcomes

| Condition | Browser result | SQLite result |
|---|---|---|
| Stale deletion | 409, review latest changes | Newer notes preserved |
| Stale update | 409, input retained | Newer notes preserved |
| Delete blocked before transmission | Could not confirm deletion | Row remained |
| Successful delete response lost | Could not confirm deletion | Row absent |
| Retry after committed deletion | 404, already deleted | Row remained absent |

Loading the latest changes displayed the newer content. Discarding stale edits after a successful refresh also recovered the newer content. Returning to Projects cleared the obsolete deletion warning.

For network failures, I used two distinct browser interception methods: aborting the request before transmission, and forwarding it to the application, obtaining its successful response, then aborting delivery to the browser. I checked SQLite independently in both cases.

## 4. Verification

### Local checks

All six requested checks passed against the isolated target.

| Check | Result |
|---|---|
| `env -u DATABASE_URL go test ./...` | Pass |
| `go vet ./...` | Pass |
| `gofmt -l .` | Pass, no discrepancies |
| `npm run types:check` | Pass |
| `npm run check` | Pass |
| `npm run build` | Pass |

The Go tests ran before creating any local `.env`. The target's `.env.testing` specifies `sqlite::memory:`, and the test client uses `laraveltest.RefreshDatabase`. I confirmed the behavior against the installed Laravel Go v0.4.0 documentation.

No application build or test failure required a workaround. The initial browser interception harness failed while simulating an interrupted request; I replaced it and repeated the affected case with distinct input and independently checked the database. No requested local check remains unrun.

### Database migrations

**Fresh installation:** All six migrations applied successfully to an explicitly selected disposable SQLite database.

**Upgrade:** I built `5f6eeb9a3bc63ff537ebe6ff6f223a3999321d63`, applied its five migrations to a separate database, and populated its schema with synthetic active and archived projects.

| Field | Active project | Archived project |
|---|---|---|
| ID | 44 | 55 |
| Title | Oak | Fir |
| Author | Jen | Len |
| Genre | SF | Mystery |
| Target words | 80,000 | NULL |
| Notes | first | second |
| Archived | No | Yes |
| Version | 7 | 9 |
| Initial progress | Complete, In progress, Skipped | Skipped, In progress, Skipped |
| Remaining seven steps | Not started | Not started |
| Created | 2026-01-02 00:00:00 | 2026-01-02 00:00:00 |
| Modified | 2026-01-03 01:02:03 | 2026-01-03 01:02:03 |

The target applied only the creation-ID migration. Every original field and timestamp survived; both existing creation IDs were NULL.

I then edited Oak through the browser, advancing it to version 8, and created Birch as ID 56 with a creation identifier. Fir remained unchanged. Rerunning migrations reported no pending migrations, and the project-table dump was identical before and after that rerun.

### Browser and workflow

I used Google Chrome 159.0.8154.108 through Playwright at **1440 × 950** and **375 × 812**. I captured and inspected fresh empty, editing, failed-save and recovered-state screenshots at both widths.

| Workflow | Result |
|---|---|
| Empty and archived-only listings | Pass |
| Title-only creation and blank-title rejection | Pass |
| Rename, edit and clear optional metadata | Pass |
| Invalid word counts and unchanged rejected versions | Pass |
| Creation and modification timestamps | Pass |
| Archive, restore, cancel deletion, confirm deletion | Pass |
| Delete last project and immediately create another | Pass |
| Listing, overview, settings and all ten step URLs | Pass |
| Invalid steps and deleted-project URLs | Pass, 404 |
| Back, Forward and reload | Pass for ordinary navigation |
| Restart and reopen saved step URL | Pass |
| Four writer-controlled progress states | Pass |
| Complete empty steps and skip Step 9 | Pass |
| Revise completed work without resetting later drafts | Pass |
| Temporary drafts across project switches | Pass |
| Shared character across Steps 3, 5 and 7 | Pass |
| Scene plan retained after reordering | Pass |
| Disabled Step 10 export and import controls | Pass |
| Interrupted metadata, progress and archive saves | Pass for ordinary retry |
| Failed-save recovery under additional conditions | **Fail**, P1-R2-01 and P1-R2-02 |

The delayed-save experiment held an update containing `early`, accepted a subsequent edit containing `late`, and switched to another project before releasing the request. Project 1 advanced from version 19 to 21 and stored `late`. Project 5 remained unchanged. The original project showed a saving indicator before acknowledgement.

The temporary-draft notice was visible in the editors and remained visible when returning to settings with draft content. The phone layout exposed failure and recovery controls without requiring desktop navigation.

## 5. Source review and regression coverage

I examined both `5f6eeb9..2c01895` and the wider `0c25644..2c01895` changes.

The underlying design is suitable for Phase 2 once the recovery issues are addressed. The workspace separates per-project drafts, acknowledged values and pending edits. Autosave serializes successive changes against acknowledged versions. The Go handlers condition updates and deletions on project identity and version. The forward migration provides a unique, nullable creation identifier without rewriting existing records.

The most consequential coverage gap is that the project feature tests verify HTTP and database behavior, while the remaining failures arise from the interaction between React state, Inertia navigation and interrupted network requests.

Before Phase 2, prioritize regression coverage for:

1. Recovery of unsaved content belonging to a concurrently deleted project.
2. Discarding failed edits when the refresh also fails.
3. Lost successful acknowledgements followed by retry.
4. Creation replay after later edits and changed-title retries.
5. Delayed autosaves, project switches and history traversal through errors.

The existing HTTP tests should remain in place. They cover important server guarantees that browser tests alone would not establish.

## 6. README §13 acceptance scenarios

| # | Scenario | Assessment |
|---|---|---|
| 1 | Begin a novel | **Partial.** Project and progress persistence passed. Premise and brief synopsis persistence are deferred to Phase 2. |
| 2 | Develop a character | **Partial.** Shared identity and editing passed within the session. Persistent character material is deferred to Phases 3 and 5. |
| 3 | Revise the story | **Partial.** Revising the brief synopsis preserved the extended draft. Persistent documents, history and review indicators are deferred. |
| 4 | Organize scenes | **Partial.** Reordering retained the associated scene plan within the session. Persistent scene management is deferred to Phases 6–7. |
| 5 | Skip optional work | **Partial.** Skipping Step 9 and reaching handoff passed. Export is deferred to Phase 9. |
| 6 | Resume an earlier step | **Pass within Phase 1.** Completed steps remained editable without resetting later temporary work. |
| 7 | Export and restore | **Deferred.** Format previews are correctly disabled. |
| 8 | Recover from a failed save | **Fail within Phase 1.** Ordinary retry works, but the two blocking recovery cases remain. Persistent planning-document recovery is not yet implemented. |
| 9 | Protect project ownership | **Deferred.** Accounts and ownership enforcement are outside Phase 1. |

**Recommendation:** Correct P1-R2-01 and P1-R2-02, add their browser regressions, and repeat the recovery review before starting Phase 2. The remaining findings can be addressed without changing the persistence architecture.

No fixes were implemented, no Phase 2 work was started, and nothing was committed or pushed.
