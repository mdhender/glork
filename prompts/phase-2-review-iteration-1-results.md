**Hold Phase 3.** Phase 2 successfully persists the premise and brief synopsis, including exact whitespace and Unicode, across browser and server restarts. However, I reproduced a recovery defect that displays an older version of a document as saved after browser history navigation. That defect would carry into character persistence.

All seven Go feature tests and all eight committed browser tests passed. The blocker emerged during independent testing beyond the committed suite.

## 1. Review scope

| Item | Verified |
|---|---|
| Phase 2 target | `61b71062adf465732f843b83745d8774682fd9e8` |
| Phase 1 baseline | `f2bcdcb359678d7d8efa9777fc8ba79c4ceb6e8d` |
| Ancestry | Baseline is an ancestor of target; target is on local `main` |
| Framework | Laravel Go v0.4.0 |
| Browser | Google Chrome 159.0.8154.113 |
| Independent viewports | 1366 × 900 and 360 × 780 |
| Committed phone test | 360 × 800 |
| Database | Separate disposable SQLite databases |
| Application changes reviewed | 11 files, 402 additions, 91 deletions |

I reviewed the specified revision in isolated Git archives, using the target README and Phase 2 implementation requirements. I did not consult earlier reviews or implementation reports.

## 2. Blocking finding

### P2-R1-01 — History navigation can present obsolete prose as saved

**Severity: High. Blocks Phase 3.**

Requirements: README §§2.2, 8, 9 and 11; Phase 2's requirements for confirmed versions, history navigation and interrupted recovery.

Relevant source:

- Workspace.tsx:32–38
- Workspace.tsx:212–240
- Glork.tsx:106–123
- Glork.tsx:235–251

**Reproduction, independently verified in Chrome:**

1. Create a project and save the premise `first` at version 2.
2. Navigate to Step 2 and return to Step 1.
3. Change the premise to `second`. Allow SQLite to commit version 3, then drop the HTTP response.
4. Retry the save. The server correctly rejects the stale version with HTTP 409.
5. Discard local edits and successfully reload the server copy. The editor displays `second`.
6. Interrupt subsequent project reads and navigate Back twice.
7. Restore connectivity and enter `third`.

| Observation | Expected | Actual |
|---|---|---|
| Premise after Back | `second` | `first` |
| Save status | Latest confirmed copy or visible refresh warning | Steps 1–2, details and progress saved |
| SQLite premise | `second` | `second` |
| Next outgoing version | 3 | 2 |
| Next save | Accepted | HTTP 409 |

This was project 24 in the disposable database. The database retained `second` at version 3 and the editor retained `third` after the rejected write. **I did not observe a database overwrite.** The failure is that Glork presents superseded prose as confirmed and subsequently uses an obsolete version for editing.

I also reproduced the related warning failure with project 19. After an interrupted discard refresh, Glork correctly displayed “Using last confirmed version.” Back and Forward with the network still unavailable removed that warning and displayed the saved status, although SQLite held a newer resolution.

**Source explanation:** The persistent workspace stores autosave acknowledgements, but a newer document received through an Inertia read is not consistently promoted into that persistent entry. History can therefore restore older page props and fall back to an older cached acknowledgement. Separately, refresh failure is tracked in page-local React state, which does not survive every history visit. The automatic history reload has no corresponding recovery handling.

**Writer impact:** A writer can resume from obsolete prose without realizing that a newer version has already been confirmed. Version checking prevents the subsequent overwrite, but the writer is forced into an avoidable conflict and must reconcile their work manually.

**Smallest correction:** Retain the newest confirmed server snapshot per project in the persistent workspace, including successful Inertia reads. Preserve the version on which pending edits were based. Track failed refreshes per project and clear the warning only after an appropriate successful read or acknowledgement.

**Regression check:** Extend the browser suite with both reproductions above. Assert the visible prose, warning, next PUT version and SQLite contents after failed history reads. Include a second project to verify isolation.

## 3. Non-blocking findings

### P2-R1-02 — Deleted-project recovery can omit recently viewed story content

**Severity: Medium.**

Requirements: README §§2.2, 8 and 11; Phase 2's copyable recovery requirement.

Source: Workspace.tsx:60–75 and Workspace.tsx:224–229.

**Reproduction:** In project 20, I entered a Step 4 draft, updated the premise and resolution elsewhere, visited Step 1 and Step 4 to confirm the newer server content was visible, added another temporary section, and deleted the project externally.

The recovery copy contained both temporary sections, but omitted the recently displayed premise `New story` and resolution `last`.

The draft entry retained its original saved snapshot. Recovery used that snapshot rather than the newer one the writer had seen.

The writer's locally authored temporary work survived, so I classify this separately from the blocker. The same confirmed-snapshot correction should address both findings.

**Regression check:** Create a temporary draft before receiving a newer server document, delete the project externally, and verify that recovery contains the latest observed story and every temporary draft.

### P2-R1-03 — Removing the final temporary edit leaves a departure warning

**Severity: Low.**

Requirement: README §8, protection against accidental departure.

Source: Workspace.tsx:19–31 and Workspace.tsx:224–229.

I entered text in an otherwise empty Step 4, removed all of it, and attempted a full reload. Chrome still presented the departure warning.

The workspace treats the existence of a draft object as evidence of unsaved work, even when its contents have returned to their initial empty state.

**Correction:** Remove an empty draft entry or determine whether it contains material at risk. Retain warnings for actual character, scene and plot drafts, including those belonging to other projects.

**Regression check:** Compare untouched, populated and subsequently emptied temporary drafts, including an unrelated populated project.

### P2-R1-04 — Singular word counts use the plural label

**Severity: Cosmetic.**

Requirement: README §4.1, live word count.

Source: Editors.tsx:39 and Editors.tsx:64.

A one-word premise displays `1 words`. The numeric count is correct. Use the singular label for one and retain the plural for zero and larger counts.

## 4. Persistence and migration results

### Fresh installation and upgrade passed

I ran all seven migrations against a fresh database. Separately, I built and ran the Phase 1 baseline, created active and archived projects, populated their metadata and progress, and upgraded that database with the Phase 2 executable.

| Upgrade check | Result |
|---|---|
| Existing migrations | Six |
| Newly applied migrations | One |
| Existing project columns compared | All 12 |
| Existing column differences | None |
| New document columns | Six, initially empty |
| Active and archived editors | Both opened with empty story fields |
| Editing an upgraded project | Version 2 → 3 |
| Creating a title-only project | Version 1, six empty fields |
| Rerunning migrations | No pending migrations; no row changes |

The comparison included creation IDs, nullable values, timestamps, archive state, progress and versions.

The forward migration preserves the Phase 1 schema and adds empty-default text columns.

### Document persistence passed

I created two independent projects, entered their documents, closed Chrome, stopped the application, restarted it against the same SQLite database and opened their Step 1 and Step 2 URLs in a fresh browser.

These were the independently verified stored values. Quoted strings use escape notation to expose whitespace.

| Field | Ocean, ID 1, v12 | Sky, ID 2, v5 |
|---|---|---|
| Premise | `"North Sea revised"` | `"  Sky  城  "` |
| Initial situation | `"Start"` | `"B0"` |
| First turning point | `"Tide\nRises"` | `"B1"` |
| Second turning point | `"Middle"` | `"B2"` |
| Third turning point | `"  Flood  🌊\n\n Wave  "` | `"B3"` |
| Resolution | `"End Ω"` | `"B4"` |

All twelve values matched independent server reads, SQLite and the reopened editors.

Additional checks passed:

- Entering Step 2 before Step 1.
- Empty, incomplete and sixteen-word premises.
- Typing `North `, waiting for acknowledgement, then continuing with `Sea`.
- Typing a trailing newline, waiting for acknowledgement, then continuing the same synopsis section.
- Unicode, tabs, repeated spaces, blank lines and whitespace-only content.
- Out-of-order section editing, a blank middle section, continuous reading with the ending included, and clearing a populated section through reload.
- Overview and Step 2–4 references at desktop and phone widths.
- Keeping Step 4 and Step 6 drafts out of persistent PUT requests.

### HTTP validation and concurrency passed

The request transformations, typed updates and versioned deletion behaved correctly in the tested cases.

| Request | Observed result |
|---|---|
| Omit all six document fields while changing metadata, progress and archive status | Existing documents preserved |
| Omit selected document fields | Unspecified fields preserved |
| Explicit empty string | Selected document cleared |
| Whitespace alone | Preserved exactly |
| `null`, number, boolean, array or object in a document field | HTTP 422 |
| Valid edits combined with malformed prose | Entire update rejected |
| Invalid title or target word count | HTTP 422 |
| Stale update | HTTP 409 |
| Stale deletion | HTTP 409 |
| Valid update | Version increments and modification time advances |

Rejected requests left the compared SQLite row unchanged, including its modification timestamp and version.

## 5. Save and recovery challenges

### 1. Late acknowledgement — Pass

I held a successfully committed PUT response for project 5, entered newer prose, changed progress to Skipped, switched to project 8, edited it, and traversed history before releasing the original response.

| Project | Confirmed result |
|---|---|
| 5 | `early` at v2, followed by `later` at v3; Skipped |
| 8 | `other` at v2; Not started |

While the response was held, project 5 displayed `later` with a saving status. SQLite still held `early`. The acknowledgement did not replace the newer typing or redirect the subsequent write.

### 2. Blocked request, lost response and concurrent editing — Pass

I exercised three distinct conditions.

| Condition | Database evidence | Browser evidence |
|---|---|---|
| Block before transmission | Project 4 remained at v1 | Exact local input retained; retry committed v2 |
| Drop response after commit | Project 4 contained `lost` at v3 | Save unconfirmed; retry returned 409 |
| Concurrent edit | Project 16 contained `newer` at v2 | Stale `older` remained editable after 409 |

The conflict message correctly acknowledges that a previous save may have succeeded and advises copying edits before loading the latest version.

The history regression in P2-R1-01 occurs during subsequent recovery.

### 3. Interrupted refresh after discard — Partial failure

The immediate discard behavior worked.

I distinguished initial, acknowledged and unsent content, cancelled discard, confirmed it, and interrupted the refresh. The confirmation described the affected persistent content and explained that temporary drafts would remain.

| Project | Recovery action | Result |
|---|---|---|
| 10 | Retry refresh | Confirmed v2 restored |
| 11 | Edit without refreshing | PUT used v2; accepted as v3 |
| 12 | Retry with newer server content | Remote v3 displayed |
| 13 | Edit without refreshing against newer server content | HTTP 409; local and remote prose preserved |

Temporary Step 4 drafts remained intact.

**The warning and confirmed version do not remain reliable through failed Back/Forward refreshes.** That is the blocking finding.

### 4. Deletion and history — Pass for unsaved work, with one limitation

I deleted dirty projects externally both with and without first retrying their failed saves.

Projects 14 and 15 retained their exact local resolution and temporary Step 4 content through navigation. Their recovery text was selectable in full. Cancelling discard preserved the copy; confirming removed it.

I also verified that:

- Visiting a missing project left another project's failed edit recoverable.
- A confirmed, held deletion replaced the editor with `Deleting…` through Back and Forward.
- Blocking deletion retained the original database row.
- Dropping a committed deletion response left the row absent; retry returned 404.
- A normal confirmed deletion removed only the selected project.
- Reopening a deleted URL returned 404.

P2-R1-02 covers the additional limitation involving newer server content and an older temporary draft snapshot.

### 5. Departure warnings — Partial pass

I used actual Chrome reload attempts and dismissed the resulting native dialogs.

| State | Warning |
|---|---|
| Pending persistent edit | Yes |
| Failed persistent edit | Yes |
| Only acknowledged Steps 1–2 | No |
| Temporary draft in another project | Yes |
| Temporary draft subsequently emptied | Yes, unnecessarily |

Cancelling departure retained the tested input.

## 6. Phase 1 regression assessment

The following workflows passed:

- Blank-title rejection and title-only creation.
- Creation retry after dropping a successful response. Project 21 was reused rather than duplicated.
- Intentional same-title creation produced separate project 22. Deleting it preserved project 21.
- Metadata clearing and invalid target word count rejection.
- All four progress states, including interrupted progress saves and retry.
- Interrupted archive save and retry.
- Archiving the final active project, opening the archived listing and restoring it with its documents intact.
- Navigation to all ten steps.
- A character named Luna retaining distinct worksheet, narrative and profile content across Steps 3, 5 and 7.
- A scene plan remaining associated with scene A after reordering from A/B to B/A.
- Disabled JSON, Markdown, CSV and import previews in Step 10.

The temporary character, scene and downstream plot behavior remains appropriately separate from Phase 2 persistence.

## 7. Local verification and coverage

| Check | Result |
|---|---|
| `env -u DATABASE_URL go test ./...` | Pass |
| Uncached verbose feature tests | 7 passed |
| `go vet ./...` | Pass |
| `gofmt -l .` | No output |
| `npm ci` | Pass, dependency advisory |
| `npm run types:check` | Pass |
| `npm run check` | Pass |
| `npm run build` | Pass |
| `npm run test:browser` | 8 passed, 0 skipped |

The isolated checkout had no `.env`. Its `.env.testing` selected `sqlite::memory:`, consistent with the installed Laravel Go testing documentation. No test SQLite file appeared in the checkout.

The seven Go tests were the Laravel version check, first project, creation retry, project workspace, story snapshots, invalid edits, and archive/restore/delete.

The eight browser tests covered deleted-project recovery, interrupted discard, deletion locking, lost acknowledgements and concurrency, creation retries, story restart and phone reading, late acknowledgements, and story recovery.

**Initial failures and workarounds:** The first disposable migration invocation stopped at Laravel's production safeguard. I reran it with an explicit local environment. Initial synthetic HTTP requests without the appropriate same-origin context were rejected by CSRF protection. I corrected the request setup. Several independent browser probes also needed selector or browser-context corrections before successful reruns. None of the required committed checks failed.

**Dependency advisory:** `npm audit` reported one high-severity advisory for `ws@8.22.2`, introduced through Vite Plus's browser testing dependency. It is outside the Phase 2 application diff. I did not change dependencies.

### Consequential coverage gaps

The existing HTTP tests provide good coverage of omission, clearing, malformed fields and stale versions.

The existing browser recovery tests should be extended in four places:

1. Successful recovery of a newer snapshot followed by failed history reloads.
2. Interrupted discard followed by Back and Forward while still disconnected.
3. External deletion after receiving newer server documents while retaining an existing temporary draft.
4. Actual browser departure after clearing the final temporary draft.

The first two are necessary before proceeding.

## 8. Deferred work

The following remain outside this review's acceptance boundary:

- Persistent character identities and worksheets: Phase 3.
- Persistent short and extended synopses: Phase 4.
- Persistent character narratives and profiles: Phase 5.
- Persistent scenes and detailed plans: Phases 6–7.
- Revision history and review indicators, including previous premise versions: Phase 8.
- Export and import: Phase 9.
- Account-based ownership, automatic merging and offline synchronization.

## 9. README §13 acceptance scenarios

| Scenario | Assessment | Evidence |
|---|---|---|
| 1. Begin a novel | **Pass** | Two projects, twelve exact document values, SQLite comparison, browser closure, server restart and fresh direct URLs |
| 2. Develop a character | Partial | Same temporary character retained worksheet, narrative and profile content; persistence deferred |
| 3. Revise the story | Partial | Later drafts survived earlier revisions; persistent expansions and history deferred |
| 4. Organize scenes | Partial | Scene A retained its plan after reordering; persistence deferred |
| 5. Skip optional work | Partial | Step 10 accessible without prerequisites; export disabled by design |
| 6. Resume an earlier step | **Pass within Phase 2** | Completed premise remained Complete after clearing and revision; distinct Step 4 and 6 drafts survived navigation and project switching |
| 7. Export and restore | Deferred | Export and import controls correctly disabled |
| 8. Recover from a failed save | **Fail** | Ordinary retry, conflict rejection and immediate recovery passed; failed history refresh displayed obsolete prose as saved |
| 9. Protect project ownership | Deferred | Project isolation verified within one installation; separate account ownership remains unverified |

**Recommendation:** Correct P2-R1-01 before beginning Phase 3. Address P2-R1-02 alongside it because both involve retaining the latest confirmed project snapshot. Then run an independent second review focused on history, recovery and version continuity.

The original checkout and its databases remain untouched. I stopped the disposable servers and removed the isolated review environment. No fixes, commits or pushes were made.
