**Hold.** Phase 3 is not ready for Phase 4. I found three blockers: ambiguous character identities, loss of a scene’s viewpoint during recovery, and ambiguous project identities. All three are reproducible in Chrome against the specified revision.

The underlying worksheet persistence and optimistic concurrency mechanisms performed well. I found no cross-project database writes, silent overwrites of newer worksheets, or migration-related loss.

## Blockers

### P3-R1-01 — Generated character labels collide with real names

**Requirements:** README §§2.4, 4.3, 5.2, 9 and 11; Phase 3’s distinguishable identity and deletion requirements.

**Source:** project.ts:51–58, Editors.tsx:154–205, Editors.tsx:359–364.

**Reproduction:**

1. Create two characters named `Sol`.
2. Create a third character literally named `Sol (1)`.
3. Inspect the character listing, viewpoint choices and deletion confirmations.

The listing and viewpoint selector both display:

```text
Sol (1)
Sol (2)
Sol (1)
```

I opened deletion dialogs for the first and third characters. Both asked, identically:

> Delete Sol (1) and their saved worksheet? This also removes their temporary narrative and profile and clears their viewpoint assignments. All scenes and plans will stay.

SQLite confirmed distinct identities: `d8dd4334…`, `ac3d82ff…` and `0baf5370…`. The application retained the right records internally, but the writer could not reliably distinguish them.

A second reproduction used a character literally named `Unassigned`. Step 8 offered two `Unassigned` choices, and Step 9 displayed `Viewpoint: Unassigned` even when the real character was assigned.

**Impact:** A writer can assign the wrong viewpoint or confirm removal of the wrong character.

**Smallest correction:** Generate collision-free display labels across the complete character collection, including reserved interface labels. Reuse them in listings, references, scenes and confirmation dialogs. Keep the actual names and UUIDs unchanged.

**Regression check:** Add browser coverage for `Sol`, `Sol`, `Sol (1)` and `Unassigned`, including renaming, assignment, confirmation and removal.

### P3-R1-02 — Editing an unrelated scene can erase a viewpoint during recovery

**Requirements:** README §§2.2, 2.4, 4.8–4.9, 5.3 and 8; Phase 3’s requirement to preserve temporary writing through unrelated discards.

**Source:** Workspace.tsx:355–364, Workspace.tsx:409–425, Editors.tsx:222–235.

**Reproduction:**

1. Create a character and switch to Step 8 before autosave completes.
2. Allow creation to commit, but drop the response.
3. Assign that character to a new scene.
4. Confirm **Discard edits**, then interrupt the refresh.
5. Edit the summary of a different scene.
6. Select **Try again** and inspect both Steps 8 and 9.

I ran this twice, with a control:

| Observation | Control | Failure |
|---|---|---|
| Character | `Control` | `Lost` |
| UUID prefix | `b4d3c907` | `ff92ed26` |
| Creation | v44 → v45, HTTP 200 | v45 → v46, HTTP 200 |
| Acknowledgement | Dropped | Dropped |
| Discard refresh | Blocked | Blocked |
| Edit another scene | No | Yes |
| Successful refresh | Character present | Character present |
| Final viewpoint | Control | **Unassigned** |

SQLite and independent server reads confirmed that both characters existed. The failing scene retained its title and the unrelated scene retained its edited summary. The viewpoint assignment disappeared.

The source explains the difference. `useProject` substitutes an empty viewpoint when the current worksheet snapshot lacks the character. The scene editor subsequently writes that entire derived scene collection back into the draft when editing any scene. A temporary absence becomes a permanent loss of the association.

**Impact:** The recovery dialog promises that temporary writing will stay in the tab. An unrelated edit violates that promise without warning.

**Smallest correction:** Preserve the original viewpoint UUID in the draft while the character’s status remains unresolved. Apply missing-character presentation separately from stored scene data. Clear the reference only when deletion is established or the writer explicitly changes it.

**Regression check:** Reproduce the two runs above, with separate scenes, a committed-but-unacknowledged creation, a failed refresh and an unrelated scene edit. Assert the original viewpoint UUID after successful recovery.

### P3-R1-03 — Project disambiguation and deletion confirmation are ambiguous

**Requirements:** README §§3, 9 and 11.

**Source:** Glork.tsx:98–103, Glork.tsx:498–503, Glork.tsx:547–551.

I created projects 7 and 8 with the title `Seven`, then project 9 with the literal title `Seven (#7)`.

The project listing and current-project selector both displayed:

```text
Seven (#7)
Seven (#8)
Seven (#7)
```

Separately, the deletion dialogs for projects 7 and 8 both asked:

> Delete Seven and all its planning material?

Even the ordinary duplicate-title case loses its distinguishing information during destructive confirmation.

**Impact:** A writer can open or delete the wrong novel despite the application maintaining distinct project IDs.

**Smallest correction:** Make project labels collision-free and include an unambiguous project identifier in destructive confirmation. Apply the same rule to recovery-copy descriptions.

**Regression check:** Create duplicate titles and a literal generated-looking title. Verify all three project choices and both duplicate-title deletion dialogs are distinguishable.

This is an existing project-management weakness rather than a character storage regression. It remains a blocker under the requested whole-application review.

## Non-blocking improvements

### P3-R1-04 — Unicode name validation differs between the browser and server

**Requirements:** README §§4.3 and 8; Phase 3’s nonblank identifying-name requirement.

**Source:** projects.go:216–218, Workspace.tsx:269–270, Dialogs.tsx:17–24.

An otherwise valid character creation containing only U+FEFF returned HTTP 200. SQLite stored `EFBBBF`. On the next visit, editing the premise failed locally with:

> Enter a name for each character in Step 3.

Correcting the character name allowed the premise and worksheet to save together.

Go’s `strings.TrimSpace` and JavaScript’s `trim()` disagree on this input. The normal creation dialog prevents this particular value, so the demonstrated failure requires a direct request.

Use equivalent blank-name rules at both boundaries and add Unicode whitespace cases to the HTTP and browser tests.

### P3-R1-05 — Recovery copies of namesakes share the same confirmation text

**Requirements:** README §§8, 9 and 11.

**Source:** Workspace.tsx:174–207.

I externally deleted two successive characters named `Way`, one with profile writing and the other with narrative writing. Both recovery headings read `Temporary writing for Way`, and both confirmations asked whether to discard the temporary narrative and profile for `Way`.

The writing was separately selectable, and confirming the second discard preserved the first copy. The underlying behavior is correct, but the confirmation does not identify which copy is being discarded.

Include a distinguishing identity in recovery headings and confirmation messages. Test two orphaned namesakes with different prose.

## Save, deletion and recovery results

The following are independent browser and database observations. Character IDs are abbreviated to their first eight hexadecimal digits.

### 1. Late acknowledgement — Passed

Project 3, character `d8dd4334`, submitted objective `held2` at v17. The server committed v18, and I held its response.

Before releasing it, I changed the objective to `newer`, selected namesake `836790b7`, entered role `twin`, changed progress to In progress and switched to project 4.

Project 4 saved `other book2` for character `db4699ad` at v13 → v14. Releasing project 3’s response caused its queued update to use v18 → v19. Both worksheets and progress survived reload.

I repeated this with character creation `8d75c8da`:

- Creation committed v19 → v20 while the response was held.
- I entered role `late`; the UI continued to display `Saving project…`.
- Releasing the response produced an update against v20, not another creation.
- Reload showed one character with role `late` at v21.

### 2. Competing writers — Passed

I exercised both ordered stale requests and independent browser contexts with delayed transmission.

| Project and base | First committed operation | Delayed operation | Result |
|---|---|---|---|
| 7, v2 | Objective `win1` | Premise `loser1` | 200 / 409 |
| 7, v3 | Premise `win2` | Role `loser2` | 200 / 409 |
| 7, v4 | Create `e73dd697` | Notes `late metadata` | 200 / 409 |
| 7, v5 | Remove `e73dd697` | Archive | 200 / 409 |
| 7, v6 | Create `1d31e05b` | Complete Step 3 | 200 / 409 |
| 7, v11 | Edit `65de5074` | Edit `1d31e05b` | 200 / 409 |

After a successful newer read, retry and further typing still submitted the original conflicting base. `still local` remained available after rejection. SQLite retained `win2` and `win1`.

No delayed request erased or resurrected a character. The application did not silently merge conflicting versions.

### 3. Blocked requests versus lost responses — Passed, with the recovery exception in P3-R1-02

| Operation | Blocked before transmission | Committed response dropped |
|---|---|---|
| Create | Retry at v14 created `39ce73fa` once | `7695ff6b` committed v16; retry at v15 returned 409, with one row |
| Update | Retry at v17 saved `block  星\n\n` exactly | `drop  星\n\n` committed v19; retry at v18 returned 409 |
| Delete | `39ce73fa` remained after recovery | `7695ff6b` disappeared from SQLite; its narrative remained recoverable |

Unconfirmed writes displayed **Save not confirmed**, with Retry and Discard edits. A genuine conflict displayed **Save failed**. Further typing did not overwrite the newer row.

An uncertain character deletion displayed a selectable local copy, **Load latest changes** and **Projects**. The dropped deletion retained `prose drop`; the blocked deletion retained `prose block`.

Creation retry is duplicate-safe, although a lost response requires recovery from a version conflict rather than returning a successful idempotent character-creation response.

### 4. Discard and history — Passed for worksheets

I used distinct acknowledged, unsent and externally saved values.

- Project 3 acknowledged `ack1` at v32. After a blocked `unsent1`, another writer saved `outside1` at v33.
- I held an older history GET, failed the discard refresh and released the older GET. The interface continued to show `ack1`, **Using last confirmed version**, and **Try again**.
- Retry loaded `outside1`. The unrelated narrative `draft1` remained.
- I reversed completion order with `ack2`, `unsent2` and `outside2`. Editing `pre-refresh` submitted v34 and received 409 against v35. Retry preserved the same base.
- After a full reload established `fresh baseline` at v36, I returned to an older cached step with its network read blocked. The reference still showed `fresh baseline`; the next rename used v36 and committed v37.

Canceling discard retained the failed input. The scene-association exception is documented separately in P3-R1-02.

### 5. Destructive confirmation — Passed for identity binding and concurrency; failed for displayed identity

A fresh deletion removed `ac3d82ff` from project 3 at v13 → v14. Before confirmation I canceled and verified the character remained.

After confirmation:

| Scene order | Summary | Plan | Viewpoint |
|---|---|---|---|
| 1. S2 | `Sol sea2` | `Plan Sol2` | Unassigned |
| 2. S1 | `Sol sea1` | `Plan Sol1` | Sol |

Recreating `Luna` produced `836790b7`, with no inherited worksheet, narrative, profile or viewpoint.

I also verified:

- A newer same-page read closed an open character dialog and an open project dialog without issuing a DELETE.
- History refresh disabled destructive controls until the read completed.
- A second browser changed project 7’s worksheet while confirmation was open. Character DELETE at v9 and project DELETE at v10 both received 409. SQLite retained `tab edit2` at v11.
- Holding a committed character DELETE at project 3 v21 through Back and Forward showed only `Deleting character…`, with no available editor or conflicting buttons. Releasing it settled at v22.

The remaining risk is the indistinguishable confirmation text in P3-R1-01 and P3-R1-03.

### 6. External deletion — Passed for writing recovery

I tested external character deletion with failed worksheet writing, narrative-only writing, profile-only writing, and recreation under the former name.

The failed worksheet `Failed  ✨\n\n` remained local after deletion and recreation. Retry returned 409. Discarding the persistent edit retained the original temporary narrative without attaching it to the recreated character.

I also verified these project-level cases:

- Project 4 was deleted externally at v23 without retrying first. A subsequent step visit returned 404. Projects provided a selectable recovery copy containing `dirty  星\n\n`, both orphaned narratives and profile writing.
- Project 5 was deleted externally at v2. Retrying first returned 404 and displayed **Local copy only**, with **Recover unsaved work**.
- Chrome’s clipboard contents matched the complete selected recovery text in both tested recovery paths.
- Canceling discard preserved the copy. Confirming discard removed only that copy.
- A pre-creation cached listing with a stalled refresh offered the local writing without authorizing discard. A separately failed listing refresh showed the stale-list warning and Try again, also without discard authorization. Successful refresh restored the project listing.

Another project remained accessible throughout. The namesake recovery-label weakness is P3-R1-05.

### 7. Departure warnings — Passed

I attempted real browser reloads, dismissing native warnings and checking retained writing.

| State | Native warning |
|---|---|
| Confirmed worksheets alone | No |
| Pending worksheet edit | Yes |
| Failed worksheet edit | Yes |
| Whitespace-only narrative | Yes |
| Profile in another project | Yes |
| Newly created scene | Yes |
| Final temporary writing cleared | No |

The mixed-workspace notice distinguishes autosaved names from temporary narratives, profiles, plot expansions, scenes and plans. The ordinary save labels matched the observed request states.

## Persistence and migration evidence

I verified the requested ancestry on local `main`:

| Revision | Role |
|---|---|
| `3e78e045050bb62ace1f578d1782b335029f0888` | Reviewed Phase 2 baseline |
| `29c700110cb68bb3fa04c173e35dffb3195d8a1f` | Laravel Go v0.5.0 upgrade |
| `4fae20d8b3ad3f8b771471d0a03d0433d08eeaa3` | Exact Phase 3 review target |

I used isolated Git archives, disposable SQLite databases and synthetic writing. The original checkout remained clean and its databases were not used.

**Migration results:**

- Fresh installation ran eight migrations.
- The Phase 2 installation ran seven migrations; upgrading it ran exactly one additional migration.
- SQL-quoted snapshots of all **18 original columns in both active and archived projects matched exactly** before and after upgrade.
- This included all six story fields, metadata, creation UUIDs, progress arrays, archive state, timestamps and versions.
- Both upgraded projects returned empty character collections.
- The upgraded active project accepted a worksheet and premise revision. A new title-only project accepted a separate worksheet.
- Rerunning migrations reported no pending migrations.
- Archiving the last active project produced Active (0), Archived (3). Restore retained the original character.
- Deleting the new project removed its worksheet and preserved the upgraded project’s worksheet. Its overview, Step 3 and settings URLs subsequently returned 404.
- Foreign-key checks returned no violations. Deleted UUID reservations remained, as intended.

**Exact writing and restart:** Chrome and the server were both restarted against the same database. The restored worksheet included:

| Field | Confirmed value |
|---|---|
| Name | Sol |
| Role | `船  north gate` |
| Arc summary | Rise |
| Motivation | Hope |
| Objective | Find |
| Opposition | Wind |
| Transformation | Static |
| Personal synopsis | `Sun\n\nSol stays` |

I paused after the trailing space in `船  north ` and after the blank line in `Sun\n\n`, waited for acknowledgement and continued typing without refilling. Browser values, independent Inertia reads and SQLite agreed.

The premise `Snow  falls` and synopsis sections `New A`, `B`, empty, `D`, `End` survived restart. Continuous reading and the overview showed `New A B D End`.

Narratives, profiles, Step 4 and 6 expansions, scenes and plans survived in-app visits and project switching but disappeared after restart, as required. Their synthetic text was absent from captured persistent write bodies. Local and session storage were empty during the draft checks.

## Input validation and transaction integrity

The server’s versioned project transaction is the strongest part of this implementation. SaveProject checks the project version, applies character changes and reads the resulting collection in one transaction.

Independent requests established:

| Input or operation | Observed outcome |
|---|---|
| Partial worksheet update | 200; omitted fields preserved |
| Explicit empty role | 200; objective remained `win` |
| Whitespace-only optional prose | 200; exact whitespace preserved |
| Ordinary blank name | 422 |
| Null or numeric worksheet field | 422 |
| Unknown worksheet key | 422 |
| Duplicate UUID in batch | 422 |
| Another project’s UUID | 409 |
| Removed UUID update, deletion or recreation | 409 |
| Mixed story edit, valid creation and invalid second change | Rejected; no partial changes |

For failed batches I compared the entire projects, characters and character-ID tables before and after, including timestamps and versions. They matched. The unused first UUID could subsequently be created successfully.

The Unicode exception is P3-R1-04.

## Local verification and coverage

**All requested standard checks passed.**

| Check | Result |
|---|---|
| `env -u DATABASE_URL go test ./...` | Passed |
| `go vet ./...` | Passed |
| `gofmt -l .` | No files listed |
| `npm ci` | Passed; two dependency deprecation notices |
| `npm audit` | Zero vulnerabilities |
| `npm run types:check` | Passed |
| `npm run check` | Passed |
| `npm run build` | Passed |
| `npm run test:browser` | 23 passed, 0 failed, 0 skipped |

The isolated target contained no local `.env`. Its `.env.testing` specified `DATABASE_URL=sqlite::memory:`. I verified the installed framework’s testing and database configuration documentation and checked the read-host and write-URL overrides.

The uncached verbose Go rerun executed ten feature tests: API version, character worksheets, character isolation and rollback, malformed character changes, first project, creation retry, project workspace, story snapshots, invalid project edits, and archive/restore/delete. Other packages reported no test files.

The browser suite ran all 16 earlier recovery, project and story tests plus seven character tests covering restart, downstream drafts, late acknowledgement, lost responses, stale removal, departure warnings and competing saves.

**Browser environment:** Google Chrome `159.0.8154.113`, Playwright Core, desktop 1366 × 900 and narrow phone 360 × 780. I inspected freshly captured screenshots of the empty and populated worksheets, references, mixed failed-save state, destructive confirmation and uncertain-deletion recovery.

I exercised all ten direct step URLs and all four progress states. Step 10’s four export/import previews remained disabled. Invalid target counts, metadata clearing, duplicate project creation, interrupted progress and archive saves, retries and deleted URLs were also checked.

**Initial failures and workarounds:** The baseline migration initially declined to run because the isolated environment defaulted to production. I reran it with `APP_ENV=local`. An initial independent Playwright interception attempted to handle a route twice; I replaced that probe mechanism and repeated the affected cases. I also repeated the populated upgrade comparison with the application’s exact progress strings. These were review setup issues, not application test failures.

No requested standard check remains unrun. The timing probes used controlled request and response ordering rather than an exhaustive enumeration of every possible network interleaving.

### Consequential coverage gaps

I inspected both requested diffs excluding `prompts/`, and traced the frontend, handlers, actions, models, routes, migration and committed tests. The intermediate revision changes the framework dependency from v0.4.0 to v0.5.0 without application-source changes. The demonstrated blockers arise in application presentation and draft handling; I found no evidence attributing them to the framework upgrade.

The existing tests are substantial, but they do not cover:

- Generated labels colliding with literal character names, project titles or reserved viewpoint choices.
- Editing an unrelated scene while a committed character creation is absent from the failed-refresh fallback.
- Multiple orphaned drafts with identical character names.
- Browser/server agreement on Unicode blank-name classification.

These are the regression cases I would require alongside remediation.

## Deferred work

I did not treat the following as Phase 3 defects: persistent plot expansions, narratives, profiles, scenes and plans; revision history; review indicators; export/import; accounts and ownership enforcement; automatic merging; or offline synchronization.

## README §13 acceptance assessment

| Scenario | Phase 3 assessment |
|---|---|
| **1. Begin a novel** | **Pass for persistent scope.** Title, premise, independent synopsis sections, resolution and progress survived browser and server restart. |
| **2. Develop a character** | **Hold.** Eight worksheet fields and UUIDs persist. Distinct narratives and profiles follow the correct UUID in-tab. Generated-label collisions prevent reliable identification. Later writing persistence remains deferred. |
| **3. Revise the story** | Partial. Step 4 and 6 drafts survived earlier revisions in-tab. Persistent expansions and revision history are deferred. |
| **4. Organize scenes** | **Hold.** Reordering preserved both summaries and detailed plans in-tab, and ordinary removal cleared only the intended viewpoint. Interrupted recovery can lose a valid assignment. Scene persistence is deferred. |
| **5. Skip optional work** | Partial. Navigation to handoff is unrestricted; export remains disabled by design. |
| **6. Resume an earlier step** | **Pass for ordinary revision.** Revising a completed worksheet preserved progress, other worksheets, narratives, profiles and reordered plans. See the separate recovery defect. |
| **7. Export and restore** | Deferred. |
| **8. Recover from a failed save** | **Hold.** Exact failed worksheet input, retry, conflict protection, fallback, stale-history handling and copyable recovery worked. The demonstrated viewpoint loss prevents an unconditional pass. |
| **9. Protect project ownership** | Deferred. Character operations correctly enforce project identity, which is distinct from account-level authorization. |

**Recommendation:** Remediate P3-R1-01 through P3-R1-03 and run a focused independent second review before beginning Phase 4. Include P3-R1-04 and P3-R1-05 in the remediation if practical.

No application files were changed. Nothing was committed or pushed, and Phase 4 was not started.
