# Glork Phase 2 independent review, iteration 2

**Hold Phase 3.** Phase 2 passes its committed tests, and the four original remediation cases work under their specified conditions. However, independent testing exposed two remaining history and recovery defects and a deletion race that can remove another tab’s newer work.

## 1. Scope and decision

| Revision | Purpose | Verified |
|---|---|---|
| `f2bcdcb` | Phase 1 baseline | Ancestor of both Phase 2 revisions |
| `61b7106` | Initial Phase 2 | Ancestor of review target |
| `55fd1ce` | Phase 2 remediation | Reviewed application |
| `e3b5cb8` | Local `main` | Only adds the iteration 2 review prompt |

I reviewed `55fd1ceaece96b49bd5b1950338a92ca677f735d` from an isolated archive, using separate application instances and disposable SQLite databases. I read the target specification and phase requirements before conducting independent browser probes, then examined the implementation and committed tests.

**The persistence design is sound for ordinary editing.** SQLite preserves the six story fields, updates use optimistic concurrency, and pending edits retain their original write version even after newer reads. The remaining blockers concern which asynchronous results the interface is allowed to treat as authoritative.

The original checkout remained clean during review. I made no implementation changes, commits or pushes.

## 2. Previous findings

| Finding | Disposition | Independent evidence |
|---|---|---|
| P2-R1-01: History and version continuity | **Partially resolved** | The original reproduction passes. Two additional history sequences still expose obsolete content. |
| P2-R1-02: Recovery after deletion | Resolved for the specified sequence | A newer premise and resolution appeared alongside an older Step 4 draft in the selectable recovery copy. Unsent prose also survived deletion, with and without retry. See the additional reload case below. |
| P2-R1-03: Departure protection | Resolved | Real Chrome departure warnings behaved correctly for pending, failed, acknowledged and temporary work. |
| P2-R1-04: Word counts | Resolved | Zero, singular and plural counts were correct in individual editors and the continuous synopsis total. |

### P2-R1-01: The original failure is fixed

I ran the same sequence against both Phase 2 revisions:

1. Save premise `A`, producing version 2.
2. Navigate away and return to create separate history entries.
3. Save `B`, let SQLite commit version 3, and drop the HTTP 200 response.
4. Retry version 2, receive HTTP 409, then discard and successfully refresh.
5. Block history reads and navigate back to the older Step 1 entry.
6. Reconnect and enter `C`.

| Observation | Initial `61b7106` | Target `55fd1ce` |
|---|---|---|
| SQLite before Back | `B`, v3 | `B`, v3 |
| Visible premise after Back | `A` | `B` |
| Status | Saved | Using last confirmed version |
| Refresh control | Absent | Try again |
| Next PUT version | 2 | 3 |
| Result | 409 | 200, committed v4 |

I also interrupted the discard refresh itself and traversed Back and Forward while reads remained blocked.

| Recovery choice | Server unchanged | Server advanced |
|---|---|---|
| Retry refresh | Loaded v2, next write succeeded | Loaded v3, next write succeeded |
| Edit before refresh | Wrote from v2 successfully | Wrote from v2, received 409 and retained local text |

An unrelated project at the same numeric version did not inherit the refresh warning.

## 3. Blockers

### P2-R2-01 · High · A late history response clears a newer failed-refresh warning

**Requirement:** README §§8–9 and Phase 2 recovery requirements. Failed refreshes must remain distinguishable from confirmation, and an obsolete response must not establish that obsolete prose is current.

**Location:** `resources/js/glork/Workspace.tsx:19–28,46–59`, `resources/js/pages/Glork.tsx:215–233`.

**Reproduction:**

1. Save `Dawn` at version 2.
2. Navigate to Step 2 and return using Back.
3. Let the history GET retrieve version 2, but hold its response.
4. Enter `Dusk`. Allow the PUT to commit version 3 and drop its response.
5. Retry, receive 409, then explicitly discard.
6. Block the discard refresh. Observe `Dawn`, the warning and **Try again**.
7. Release the older history GET.

**Expected:** The failed-refresh warning remains until an applicable, newer refresh establishes the server state.

**Actual:** The older successful GET clears the warning and removes the retry control. Glork labels `Dawn` saved while SQLite contains `Dusk`.

| Evidence | Result |
|---|---|
| Held history response | HTTP 200, v2 |
| Dropped write response | HTTP 200, v3 |
| Retry | HTTP 409 |
| Failed discard refresh | Warning displayed correctly |
| After releasing old GET | `Dawn`, saved, no warning |
| Independent SQLite read | `Dusk`, v3 |
| Fresh browser read | `Dusk` |
| Subsequent edit in desktop reproduction | PUT v2, HTTP 409 |

I reproduced this independently on desktop and at 360px phone width and inspected fresh screenshots of the warning, subsequent false confirmation and actual server contents.

**Cause:** The refresh token protects the `onFinish` callback, but the global Inertia success listener clears `refresh` for any accepted equal-version project response. It does not establish whether that response belongs to the current refresh attempt.

**Writer impact:** A writer can mistake an older premise for the current saved document precisely when recovering from an uncertain write. The next edit conflicts unexpectedly.

**Smallest correction:** Associate refresh confirmation with the applicable request generation. A superseded response must not clear failed or newer refresh state merely because its document version equals the cached version. Preserve the existing monotonic document-version check.

**Regression check:** Hold the original history response across a lost write, conflict and failed discard refresh. Release it and assert the warning and retry control remain. Then retry successfully and verify the next PUT uses version 3.

### P2-R2-02 · High · A full reload fails to establish the history recovery baseline

**Requirement:** README §§2.2, 8–9 and Phase 2’s last-confirmed-content and version-continuity guarantees.

**Location:** `resources/js/glork/Workspace.tsx:30–59,238–261`.

**Reproduction:**

1. Open a new project directly at Step 1, version 1.
2. Save `first` at version 2.
3. Visit Step 2 and return to Step 1.
4. Save `second` at version 3.
5. Fully reload the browser. Verify that `second` is displayed and confirmed.
6. Block subsequent history GETs.
7. Navigate Back twice to the original Step 1 entry.

**Expected:** The browser retains the version 3 document it just loaded successfully, with a warning that it cannot refresh.

**Actual:** The editor becomes empty and reports **Using last confirmed version**. SQLite still contains `second` at version 3. Entering `third` sends version 1 and receives HTTP 409.

This also affects recovery after deletion. In a separate reproduction, I successfully reloaded a saved premise, returned to an older cached Step 4 entry with its refresh blocked, entered a temporary draft, and deleted the project elsewhere. The Projects recovery copy contained the temporary draft but omitted the premise successfully observed immediately after reload.

**Cause:** The persistent workspace begins with an empty entries collection and records subsequent successful Inertia visits. The initial server-rendered page after a full reload is not established as the workspace’s confirmed baseline before cached history replaces its props.

**Writer impact:** Content the writer has just verified can disappear from view during a connection interruption. The fallback version regresses, and the copy available after deletion can omit previously observed prose.

**Smallest correction:** Initialize the workspace’s confirmed project snapshot from the initial page’s authoritative project props. Preserve the newest confirmed version across later history visits without treating arbitrary cached history entries as fresh server reads.

**Regression check:** Add a real full reload between successful editing and blocked history traversal. Assert the latest prose, warning, next request version and recovery copy, including a case where the older entry predates all story edits.

### P2-R2-03 · High · An open deletion confirmation silently advances to a newer version

**Requirement:** README §§8 and 11. Concurrent changes must not be silently overwritten or deleted, and destructive operations require meaningful confirmation.

**Location:** `resources/js/pages/Glork.tsx:135–149,464–468`, `resources/js/glork/Dialogs.tsx:95–116`.

**Reproduction:**

1. Save a project at version 2 and visit Settings.
2. Navigate away from Settings.
3. In another tab, change the premise and commit version 3.
4. Return to Settings with Back, holding the history refresh response containing version 3.
5. Click **Delete project** while the cached version 2 Settings page is visible.
6. Release the version 3 refresh while the confirmation dialog remains open.
7. Click **Confirm deletion**.

**Expected:** Confirmation remains bound to the version originally presented for deletion. Either the DELETE uses version 2 and conflicts, or the interface invalidates the confirmation and requires the writer to review the changed project.

**Actual:** The dialog remains open with identical wording. Confirmation sends `DELETE /projects/31` with version 3, receives HTTP 204, and removes the row containing the other tab’s newer premise.

I ran a control with the refresh blocked completely. That DELETE retained the original version, returned HTTP 409 and preserved the newer row.

**Cause:** The confirmation dialog calls the latest rendered `remove` callback. That callback takes `saved.version` at confirmation time rather than retaining the version associated with opening the dialog.

**Writer impact:** Another tab’s newer writing can be permanently deleted without the initiating writer seeing it or renewing their confirmation. The server’s version guard cannot help because the client supplies the newer version.

**Smallest correction:** Bind the confirmation to the project ID and version at opening, or invalidate the open dialog when that identity or version changes. Also prevent initiating deletion while the project is refreshing.

**Regression check:** Hold a newer Settings refresh across the opening of the deletion dialog. Release it before confirmation and verify the newer row survives without a fresh confirmation.

## 4. Non-blocking improvements

### P2-R2-04 · Medium · A cached Projects listing can falsely report that a project was deleted

**Requirement:** README §§8–9. Recovery messages must describe the known state accurately.

**Location:** `resources/js/glork/Workspace.tsx:54–59,121–146`, `resources/js/pages/Glork.tsx:490`.

**Reproduction:** Start at Projects, create a project, enter a Step 4 draft, block the listing refresh and navigate back to the Projects history entry that predates creation.

**Expected:** Glork distinguishes an unavailable listing refresh from a confirmed missing project.

**Actual:** The page offers **Discard local copy** and states that the project is no longer available. SQLite still contains it, and Forward successfully reopens it.

**Writer impact:** The writer receives an incorrect deletion diagnosis and an unnecessary destructive recovery option. The underlying work remains available unless explicitly discarded.

**Smallest correction:** Track listing refresh failure and avoid inferring confirmed deletion from absence in an unverified cached listing. Keep the copy accessible while offering a listing retry.

**Regression check:** Return to a pre-creation Projects history entry with its GET blocked. Verify the draft remains available without a definitive deletion message, then reconnect and refresh.

### P2-R2-05 · Low · Development dependency audit warning

**Requirement:** Dependency maintenance; unrelated to Phase 2 document persistence.

**Location:** `package-lock.json:3412`.

`npm ci` succeeded but reported one high-severity advisory for development-only `ws@8.22.2`, pulled in through Vite Plus and Vitest’s browser package. `npm audit --omit=dev` reported zero vulnerabilities.

The advisory concerns memory exhaustion through automatic pong responses ([GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr)). I did not establish application exposure.

Update the affected transitive dependency in a separate maintenance change and rerun the frontend checks and browser suite. This does not independently block Phase 3.

## 5. Independent verification

### Storage and migration

| Check | Result |
|---|---|
| Fresh SQLite installation | Seven migrations completed |
| Populated Phase 1 upgrade | One additional migration completed |
| Active and archived historical rows | All 12 pre-existing columns identical |
| Six new document columns | Non-null text, empty defaults |
| Upgraded active project | Edited successfully, version 7 → 8 |
| Upgraded archived project | Preserved version 18 and original data |
| Title-only creation | HTTP 201, version 1, six empty fields |
| Migration rerun | No pending migrations, unchanged rows |

The migration comparison included IDs, creation IDs, title, author, genre, nullable target words, notes, archive state, complete progress arrays, both timestamps and version.

### Story editing and persistence

I created two distinct projects, entered Step 2 before Step 1, and populated all six fields independently. The test included Unicode, leading and trailing whitespace, embedded blank lines, and a resolution.

I paused through acknowledgements after both a trailing space and a newline, then continued typing using keyboard input without refilling the field.

- Both projects matched independent SQLite reads.
- Clearing the second turning point left the other five fields intact.
- Continuous reading preserved section order and included the resolution.
- The overview, Step 2 premise reference, Step 3 references and Step 4 corresponding sections agreed.
- After closing Chrome and restarting the application on the same SQLite database, fresh browser contexts opened the direct Step 1 and Step 2 URLs and matched all six stored values for projects 24 and 25, at versions 7 and 6 respectively.

### Save ordering and competing edits

| Probe | Observed result |
|---|---|
| Blocked PUT before transmission | Local input retained; retry succeeded |
| Committed PUT with dropped response | Unconfirmed status; stale retry rejected |
| Failed local edit followed by newer read | Retry still used the original write version |
| Further typing after newer read | Original version retained; HTTP 409 preserved remote prose |
| Explicit discard after conflict | Server document loaded; subsequent write used its version |
| Held committed save, additional typing, progress and project switch | Original project received its queued edit and progress; second project retained its own prose |
| Held save overtaken by another tab’s successful write and newer read | Late acknowledgement did not replace the newer observed document |
| Delayed history success after a newer acknowledged save | Newer document retained |
| Delayed history failure after a newer acknowledged save | No spurious warning |
| Delayed history success or failure after a newer successful discard refresh | Newer document retained |
| Delayed history success after a newer **failed** discard refresh | **P2-R2-01** |
| Deletion pending during history navigation | Editing remained locked |
| Newer read during an open deletion confirmation | **P2-R2-03** |

The first project in the queued-save test ended at version 3 with premise `later` and Step 1 Complete. The second ended at version 2 with premise `other` and unchanged progress. Fresh reads verified both projects.

### Recovery, departure and temporary work

The deletion recovery probes preserved exact local line breaks and spaces, including a Step 4 draft containing Unicode. I tested both navigating directly to Projects and retrying after external deletion, which returned HTTP 404.

Cancelling discard retained the copy. Confirming discard removed only the intended copy, and another project’s failed premise remained recoverable and saved successfully afterward.

Native Chrome full-page departure results:

| State | Warning |
|---|---|
| Pending persistent edit | Yes |
| Failed persistent edit | Yes |
| Acknowledged persistent edit alone | No |
| Temporary plot text | Yes |
| Whitespace-only temporary text | Yes |
| Temporary text in another project | Yes |
| Last temporary section cleared | No |
| Character present | Yes |
| Last character removed | No |
| Scene present | Yes |
| Last scene removed | No |

Cancelling the native warning preserved the actual editor input.

### HTTP validation and lifecycle

I submitted otherwise valid updates with each of the six story fields independently set to null, a number, a boolean, an object and an array. All 30 malformed cases returned HTTP 422, with the complete SQLite row unchanged.

Omitted story fields preserved their values. An empty string cleared only the intended field. Whitespace-only content remained literal. Valid changes advanced modification timestamps and versions; stale updates and stale deletion returned HTTP 409.

Creation retry reused the original creation ID after a dropped HTTP 201 and returned the existing project. Intentional duplicate titles produced distinct projects.

I also verified invalid metadata, metadata clearing, interrupted progress and archive writes, archive of the last active project, restore, cancelled deletion, blocked deletion, dropped successful deletion responses, confirmed deletion and direct deleted-project URLs returning HTTP 404.

### Browser and visual evidence

- Chrome **159.0.8154.113**, Playwright Core.
- Desktop **1366 × 900**.
- Narrow phone **360 × 780**.

I inspected fresh screenshots of the editors, continuous reading view, phone reference drawer, failed-save warning, recovery copy and the obsolete saved-status reproduction. I found no additional blocking layout defect.

## 6. Local checks and committed coverage

| Command | Result |
|---|---|
| `env -u DATABASE_URL go test ./...` | Pass |
| Uncached verbose Go feature tests | 7 passed |
| `go vet ./...` | Pass |
| `gofmt -l .` | No files reported |
| `npm ci` | Pass, audit warning noted above |
| `npm run types:check` | Pass |
| `npm run check` | Pass |
| `npm run build` | Pass |
| `npm run test:browser` | 12 passed, 0 failed, 0 skipped |

The isolated target had no `.env`. Its `.env.testing` specified `DATABASE_URL=sqlite::memory:`, and the test client used `laraveltest.RefreshDatabase`. The isolated Go run created no local SQLite database file. I consulted the installed Laravel Go `v0.4.0` documentation.

The seven Go tests were the API version check, first project, creation retry, workspace, story snapshots, invalid project edits, and archive/restore/delete.

The twelve browser tests covered deleted-project recovery, failed discard refresh, recovered history, newer story recovery, departure protection, word counts, deletion locking, conflicting saves, creation retry, restart and archive, late acknowledgement, and combined story recovery.

**Coverage gaps:** `tests/browser/recovery.test.mjs` exercises the original failures well, but does not distinguish a delayed obsolete successful read from the newer failed refresh it supersedes. It also lacks the full-reload-to-older-history transition, a confirmation dialog spanning a version change, and a failed cached listing refresh predating project creation. `tests/feature/projects_test.go` covers malformed story input through a representative field rather than all six.

**Initial failures and reruns:** No required repository check failed. Some independent probe attempts required correcting Playwright selectors, browser-context creation, dialog handling and an intercepted reload. I reran the affected behaviors with corrected harnesses or fresh browser contexts. Those harness failures are separate from the application findings above.

All required check commands ran. I did not test other browser engines, production deployment, broad concurrency stress or later-phase functionality. The timing cases listed above were induced directly; they do not constitute an exhaustive exploration of all possible network orderings.

## 7. README §13 acceptance scenarios

| # | Scenario | Assessment |
|---|---|---|
| 1 | Begin a novel | **Pass for Phase 2.** Two projects persisted exact premise and synopsis content through browser closure, server restart and fresh direct URLs, independently checked against SQLite. |
| 2 | Develop a character | Temporary interaction passes. One character retained worksheet, narrative and profile material across Steps 3, 5 and 7. Persistent identity remains deferred. |
| 3 | Revise the story | Temporary downstream drafts survived earlier revisions. Persistent extended synopsis and revision history remain deferred. |
| 4 | Organize scenes | Temporary behavior passes. A scene moved from first to second position and retained its detailed plan. Persistence remains deferred. |
| 5 | Skip optional work | Navigation and all four progress states work. Step 10 remains accessible with export and import controls disabled as specified. |
| 6 | Resume an earlier step | **Pass within Phase 2 scope.** Revised a completed Step 2 after entering Step 4 and 6 drafts. Both drafts, character work and Complete status survived project switching. The persistent PUT excluded temporary content. Full reload cleared temporary work as documented. |
| 7 | Export and restore | Deferred to Phase 9. |
| 8 | Recover from a failed save | **Partial, blocking.** Ordinary interruption, retry, lost acknowledgement, concurrent edits, explicit discard and copy recovery work. P2-R2-01 and P2-R2-02 prevent full acceptance. |
| 9 | Protect project ownership | Deferred. No accounts or ownership enforcement are required in this phase. |

## Recommendation

Repair **P2-R2-01 through P2-R2-03** before starting Phase 3. Include the cached-listing correction if practical, and add deterministic browser regressions for all four application findings.

The six-field persistence model and versioned server updates do not need a redesign. The next remediation should concentrate on establishing the initial confirmed snapshot, ordering refresh confirmations, and binding destructive confirmation to the reviewed version.

**Phase 3 readiness: Hold pending remediation and another independent review.**
