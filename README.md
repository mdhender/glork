# Glork — Functional Specification

**Version:** 0.1 — Draft  
**Repository:** `github.com/mdhender/glork`  
**Application framework:** Laravel Go  
**Database:** SQLite

## 1. Purpose

Glork is an open-source, browser-based application for planning novels using Randy Ingermanson's Snowflake Method.

The application guides writers through progressively more detailed representations of a story, beginning with a single sentence and culminating in a scene-by-scene plan suitable for writing a manuscript.

Glork is a novel design tool, not a word processor.
Writers are expected to use applications such as Scrivener to write their manuscripts.

Glork is an independent, clean-room implementation of the publicly described methodology.
It must not reproduce proprietary source code, instructional text, examples, templates, or interface assets from Snowflake Pro, Plottr, or other commercial products.

All application guidance and examples must be independently authored.

## 2. Design principles

### 2.1 Progressive elaboration

A novel is developed through successive levels of detail.

Each step produces one or more persistent planning artifacts.
Later steps elaborate earlier artifacts rather than replacing them.

The writer must be able to examine both the original high-level description and its subsequent expansions.

### 2.2 Iterative development

Although the Snowflake Method describes ten numbered steps, the workflow is not strictly sequential.

Discoveries made during later steps frequently require changes to earlier steps.

The application must:

- Allow unrestricted navigation between steps.
- Allow partially completed steps.
- Allow steps to be revisited after completion.
- Preserve work when earlier steps are revised.
- Allow optional steps to be skipped.
- Avoid imposing artificial prerequisites on creative work.

The application guides the writer rather than enforcing a rigid process.

### 2.3 Authorial control

All creative decisions belong to the writer.

The application must not automatically rewrite, expand, summarize, or reconcile story content.

It may identify relationships between artifacts and indicate that related material deserves review, but the writer determines whether changes are necessary.

### 2.4 Persistent identity

Characters and scenes are persistent project entities.

A character developed in one step is the same character developed in subsequent steps.
A scene created during outlining is the same scene elaborated during detailed planning.

The application must not require duplicate character or scene records for different steps.

### 2.5 Data ownership

Writers must be able to export their work in documented, non-proprietary formats.

The application must not depend on an external service for access to project content.

## 3. Projects

A project represents the design of a single novel.

A writer may maintain multiple independent projects.

Each project contains:

- Project metadata.
- Plot summaries at different levels of detail.
- Characters and their associated planning documents.
- An ordered collection of scenes.
- Workflow progress.
- Revision history.

Project metadata should initially include:

- Working title.
- Author.
- Genre.
- Target manuscript word count.
- General notes.
- Creation and modification dates.

Only a working title is required to create a project.

The writer must be able to create, open, rename, archive, export, and delete projects.

Archived projects remain accessible but are excluded from the default active-project listing.

## 4. Snowflake workflow

The application presents the ten steps as a persistent navigation structure within each project.

The following table summarizes the workflow.

| Step | Activity | Output |
|---|---|---|
| 1 | Define the premise | Logline |
| 2 | Establish the plot | Brief synopsis |
| 3 | Establish character arcs | Character worksheets |
| 4 | Expand the plot | Short synopsis |
| 5 | Explore individual perspectives | Character narratives |
| 6 | Develop the plot in depth | Extended synopsis |
| 7 | Develop the characters in depth | Character profiles |
| 8 | Decompose the plot | Ordered scene outline |
| 9 | Elaborate individual scenes | Detailed scene plans |
| 10 | Begin manuscript production | Drafting handoff |

### 4.1 Step 1 — Story premise

**Purpose**

Establish the central idea of the novel in its most compact form.

**Input**

The writer's initial story concept.

**Output**

A single-sentence description of the novel.

**Functional requirements**

Provide a text editor for the premise.

Display a live word count and encourage brevity.
Approximately fifteen words is a useful target, not a mandatory limit.

The premise should communicate the central dramatic situation and what is at stake.

Preserve previous versions when the writer revises the premise.

### 4.2 Step 2 — Brief plot synopsis

**Purpose**

Establish the overall dramatic structure of the novel.

**Input**

The premise developed in Step 1.

**Output**

A compact synopsis covering the entire story.

**Functional requirements**

Provide five independently editable narrative sections:

1. Initial situation.
2. First major turning point.
3. Second major turning point.
4. Third major turning point.
5. Resolution.

Display the Step 1 premise alongside the editor or make it readily accessible.

Each section should initially be approximately one sentence.

The resolution must be included in the planning document; this artifact is not promotional copy intended to conceal the ending.

Allow the writer to view the sections as a continuous synopsis.

Do not enforce sentence counts or require adherence to a particular dramatic structure.

### 4.3 Step 3 — Character foundations

**Purpose**

Identify the principal characters and establish their individual dramatic journeys.

**Input**

The developing story premise and brief plot synopsis.

**Output**

An initial worksheet for each important character.

**Functional requirements**

Allow the writer to create, edit, and remove characters.

Each character worksheet contains:

| Field | Purpose |
|---|---|
| Name | Identifies the character |
| Role | Describes their function in the story |
| Arc summary | Condenses their personal storyline |
| Motivation | Establishes their underlying desires |
| Objective | Identifies a tangible result they pursue |
| Opposition | Identifies obstacles to that result |
| Transformation | Describes how their understanding or behavior develops |
| Personal synopsis | Summarizes their journey through the novel |

The role field is a Glork convenience rather than a required element of the original methodology.

The application must allow characters whose arcs are incomplete, unresolved, or intentionally static.

Provide a character listing with navigation to individual worksheets.

Characters created here become available throughout the project.

### 4.4 Step 4 — Short plot synopsis

**Purpose**

Develop the story's overall structure into a more substantial narrative outline.

**Input**

The five sections developed in Step 2, informed by the character work in Step 3.

**Output**

A synopsis approximately one page in length.

**Functional requirements**

Provide an expanded text section corresponding to each section of the brief synopsis.

Display the corresponding Step 2 text as reference material.

The writer develops the events, consequences, and causal relationships connecting the major turning points.

Allow the expanded sections to be viewed individually or as one continuous document.

The Step 2 content and Step 4 content must remain independently editable.

### 4.5 Step 5 — Character narratives

**Purpose**

Explore how individual characters experience the events of the novel.

**Input**

The character foundations from Step 3 and the developing plot synopsis.

**Output**

An extended narrative for each important character.

**Functional requirements**

Use the existing character collection.

Provide a long-form narrative editor for each character.

Make the character's Step 3 worksheet accessible while editing their narrative.

The narrative should describe the character's experience of the story, including decisions, relationships, setbacks, and consequences.

Principal characters will generally receive more detailed treatment than supporting characters.

The narrative is a planning artifact written from the perspective of the character's involvement in the story.
It need not be written in the character's voice or in first person.

Do not require every character to have a completed narrative.

### 4.6 Step 6 — Extended plot synopsis

**Purpose**

Develop a sufficiently detailed account of the novel to support scene planning.

**Input**

The short plot synopsis from Step 4 and the character narratives from Step 5.

**Output**

An extended synopsis approximately four pages in length.

**Functional requirements**

Provide an extended narrative section corresponding to each section of the short synopsis.

Make the corresponding Step 4 material accessible during editing.

Allow the writer to develop:

- Intermediate events.
- Character decisions and their consequences.
- Connections between storylines.
- Escalating complications.
- Transitions between major plot developments.
- The eventual resolution.

Allow the complete extended synopsis to be viewed and exported as a continuous document.

Do not enforce page or word-count limits.

### 4.7 Step 7 — Character profiles

**Purpose**

Develop characters beyond their immediate dramatic functions.

**Input**

The character worksheets and narratives developed in Steps 3 and 5.

**Output**

A detailed profile for each relevant character.

**Functional requirements**

Use the existing character collection.

Provide structured fields and free-form notes for character development.

Suggested profile fields include:

- Names and aliases.
- Age or birth date.
- Physical appearance.
- Personal history.
- Family and relationships.
- Occupation and abilities.
- Personality and temperament.
- Beliefs and values.
- Strengths and weaknesses.
- Fears and vulnerabilities.
- Habits and mannerisms.
- Internal and external objectives.
- Personal development throughout the novel.

Existing character information must remain accessible without requiring duplicate entry.

All profile fields are optional except the character's identifying name.

The application should accommodate nonhuman characters, fictional cultures, and settings that do not use conventional calendars.

The precise profile fields are a Glork design decision and may evolve independently of the original methodology.

### 4.8 Step 8 — Scene outline

**Purpose**

Translate the extended synopsis into an ordered collection of scenes.

**Input**

The extended synopsis from Step 6, supported by the character material.

**Output**

An ordered scene outline.

**Functional requirements**

Provide a table or list containing one entry per scene.

Each scene has a persistent identity independent of its position in the outline.

Initial scene fields include:

| Field | Purpose |
|---|---|
| Position | Reading order |
| Title | Short descriptive label |
| Viewpoint character | Character through whose perspective the scene is presented |
| Summary | Brief account of what happens |
| Chapter | Optional manuscript grouping |
| Target word count | Optional estimate of scene length |

The writer must be able to:

- Create scenes.
- Insert scenes between existing scenes.
- Edit scenes.
- Reorder scenes.
- Duplicate scenes.
- Delete scenes.
- Assign or change viewpoint characters.
- Assign scenes to chapters.
- View the complete scene outline.

Scene ordering represents the intended reading order, not necessarily the chronological order of events within the fictional world.

Viewpoint character and chapter assignments are optional.

Display aggregate target word counts when estimates are available.

The application must support novels containing hundreds of scenes.

### 4.9 Step 9 — Detailed scene planning

**Purpose**

Develop individual scenes into more substantial narrative plans before manuscript production.

**Input**

The scene collection created in Step 8.

**Output**

An expanded planning document for each scene the writer chooses to elaborate.

**Functional requirements**

Use the existing scene collection and preserve its ordering.

Provide a long-form editor for each scene.

Display the scene's brief summary, viewpoint character, and chapter assignment.

Provide optional fields for:

- Scene objective.
- Dramatic opposition.
- Outcome.
- Important dialogue ideas.
- Additional notes.

Allow the writer to develop a scene without completing every structured field.

Changes to scene order in Step 8 must be reflected in Step 9.

Detailed scene content must remain associated with its scene when the scene is reordered or reassigned to another chapter.

This entire step is optional.

### 4.10 Step 10 — Manuscript handoff

**Purpose**

Prepare the accumulated planning material for use during manuscript production.

**Input**

The project's available planning artifacts.

**Output**

An exportable novel design package.

**Functional requirements**

Provide a project overview and export options.

Allow the writer to export the project regardless of its completion status.

The export should include:

- All plot summaries.
- Character worksheets.
- Character narratives.
- Character profiles.
- The ordered scene outline.
- Detailed scene plans.
- Project metadata.

The writer may continue revising the project while drafting the manuscript elsewhere.

Glork does not initially provide manuscript composition, typesetting, or publication facilities.

## 5. Relationships between artifacts

The application must preserve the logical relationships between different levels of story development.

### 5.1 Plot development

The plot has four principal representations:

- Step 1: Premise.
- Step 2: Brief synopsis.
- Step 4: Short synopsis.
- Step 6: Extended synopsis.

The five narrative sections in Steps 2, 4, and 6 correspond to one another.

The writer must be able to consult the earlier representation while developing a later representation.

### 5.2 Character development

Each character has three principal representations:

- Step 3: Foundational worksheet.
- Step 5: Personal narrative.
- Step 7: Detailed profile.

These representations belong to the same character.

Renaming a character must update its displayed identity throughout the application.

The application must not automatically replace occurrences of the character's previous name inside narrative text.

### 5.3 Scene development

Each scene has two principal representations:

- Step 8: Outline entry.
- Step 9: Detailed plan.

These representations belong to the same scene.

Changing scene order must not change the scene's identity or detach its associated content.

## 6. Workflow progress

Each step has an independently maintained progress state.

Suggested states are:

| State | Meaning |
|---|---|
| Not started | No work has begun |
| In progress | Work has begun but is unfinished |
| Complete | The writer considers the current work sufficient |
| Skipped | The writer has elected not to perform the step |

Completion is determined by the writer, not by automated analysis of the content.

The application may display informational indicators such as word counts, incomplete fields, or the number of developed characters.

These indicators must not prevent completion.

The project overview should show the status of all ten steps and provide direct navigation to each step.

## 7. Revision and consistency management

Story planning is iterative.
Earlier decisions may change as the writer develops later material.

### 7.1 Revision history

The application should retain previous versions of substantive planning content.

The writer should be able to:

- Examine previous versions.
- Identify when a revision was created.
- Compare previous and current content.
- Restore an earlier version.

Restoring an earlier version must not destroy the current version.

Revision history should apply to individual planning artifacts rather than requiring restoration of the entire project.

### 7.2 Review indicators

When an earlier artifact changes, related later artifacts may become inconsistent.

For example:

- Revising the premise may affect the brief synopsis.
- Revising a plot turning point may affect its expanded descriptions.
- Changing a character's objective may affect their personal narrative.
- Changing a scene summary may affect its detailed plan.

The application should support a non-blocking indication that related material may need review.

A review indication does not mean that the affected material is necessarily incorrect.

The writer must be able to acknowledge the indication without editing the affected artifact.

Review indications are independent of workflow completion status.

The application must never automatically discard or rewrite downstream content.

## 8. Editing behavior

The application should provide a consistent editing experience throughout the workflow.

Common editing facilities include:

- Plain-text or Markdown editing.
- Word counts.
- Clear save status.
- Automatic saving.
- Protection against accidental navigation away from unsaved content.
- Access to relevant earlier planning artifacts.
- Revision history.

The application must not silently lose content when a save fails.

If concurrent edits conflict, the application must not silently overwrite newer content.

A failed save must be clearly distinguishable from a successful save.

The initial release does not require real-time collaborative editing or offline synchronization.

## 9. Application navigation

The application should provide the following primary views.

| View                | Purpose |
|---------------------|---|
| Project listing     | Select or manage novels |
| Project overview    | Examine workflow progress |
| Snowflake workspace | Navigate and edit the ten steps |
| Character directory | Access all character material |
| Character detail    | Examine one character across multiple steps |
| Scene outline       | Examine and organize the scene collection |
| Scene detail        | Examine and elaborate an individual scene |
| Export              | Generate portable project documents |
| Project settings    | Manage metadata and project lifecycle |

The Snowflake workspace should maintain a consistent navigation structure.

The writer should always be able to identify:

- The current project.
- The current step.
- The current character or scene, where applicable.
- The save status of the current content.

The existing application wireframe should be retained where practical and adapted to these functional requirements.

## 10. Export and portability

### 10.1 Structured project export

Provide a versioned JSON representation of the project.

The structured export must preserve:

- Project metadata.
- Planning artifacts.
- Character identities and relationships.
- Scene identities and ordering.
- Workflow progress.

The format should be documented and suitable for subsequent import.

### 10.2 Human-readable export

Provide a Markdown document or collection of Markdown documents containing the project's planning material.

The exported content must be readable without Glork.

The writer should be able to select individual artifacts or export the complete project.

### 10.3 Scene outline export

Provide a CSV export of the ordered scene outline.

Include scene titles, summaries, viewpoint characters, chapter assignments, and target word counts.

### 10.4 Project import

Support restoration of a project from a compatible structured export.

Imported projects must preserve internal relationships and scene ordering.

Importing a project must not overwrite an existing project without explicit authorization.

### 10.5 Scrivener interoperability

The initial release should support transferring planning material into Scrivener using ordinary document formats.

Native Scrivener project generation and OPML export may be considered later.

Bidirectional synchronization with Scrivener is outside the initial scope.

## 11. Data integrity and privacy

Project content is private to its owner.

Where multiple accounts are supported, every operation must enforce project ownership.

Deleting a character referenced by scenes must not silently delete those scenes.

Deleting a scene must not affect unrelated scenes.

Destructive operations must require confirmation or provide a reliable recovery mechanism.

The application must preserve project content across application restarts and database migrations.

Project content must not be transmitted to external services without the writer's explicit authorization.

## 12. Initial release exclusions

The following capabilities are explicitly outside the scope of the initial release:

- Manuscript composition.
- Manuscript formatting and publication.
- AI-generated story content.
- Automated literary criticism.
- Real-time collaboration.
- Project sharing.
- Offline editing and synchronization.
- Graphical plot timelines.
- Worldbuilding encyclopedias.
- Dedicated location management.
- Research-document management.
- Image and multimedia attachments.
- Custom workflow designers.
- Commercial Snowflake Pro file compatibility.
- Bidirectional integration with external writing applications.

These exclusions are intended to keep Glork focused on its primary purpose.

## 13. Acceptance scenarios

The initial release should satisfy the following end-to-end scenarios.

### Scenario 1 — Begin a novel

A writer creates a project, enters a premise, develops a brief synopsis, closes the application, and later resumes work without losing content.

### Scenario 2 — Develop a character

A writer creates a character in Step 3, develops their narrative in Step 5, and completes additional profile information in Step 7.

All three representations remain associated with the same character.

### Scenario 3 — Revise the story

A writer completes the extended synopsis and subsequently revises the brief synopsis.

The extended synopsis remains intact.
The writer can review the earlier version and determine whether the extended synopsis needs revision.

### Scenario 4 — Organize scenes

A writer creates several scenes, assigns viewpoint characters, and develops detailed plans for selected scenes.

The writer then changes the scene order.

All detailed plans remain associated with their original scenes.

### Scenario 5 — Skip optional work

A writer completes the scene outline but elects not to develop detailed scene plans.

The application permits the writer to proceed to manuscript handoff and export the available material.

### Scenario 6 — Resume an earlier step

A writer marks a step complete, continues to subsequent steps, and later returns to revise the completed step.

The application permits the revision without deleting or resetting subsequent work.

### Scenario 7 — Export and restore

A writer exports a project, imports the export as a new project, and verifies that plot summaries, characters, scene ordering, and relationships have been preserved.

### Scenario 8 — Recover from a failed save

A writer edits a planning document while the server is temporarily unavailable.

The application identifies the save failure and retains the unsaved content so the writer can retry.

### Scenario 9 — Protect project ownership

Two writers maintain separate projects on the same installation.

Neither writer can access or modify the other writer's project through the interface or direct requests.

## 14. Suggested implementation sequence

Implementation should proceed through small, independently testable increments.

1. Project management and persistent workspace navigation.
2. Premise and brief synopsis.
3. Character foundations and persistent character identities.
4. Short and extended plot synopses.
5. Character narratives and detailed profiles.
6. Scene management and ordering.
7. Detailed scene planning.
8. Revision history and review indicators.
9. Project export and import.
10. Documentation, deployment, and acceptance testing.

Each increment should leave the application in a usable state.

The existing Laravel Go application and wireframe are the starting point.
This specification does not authorize replacing the existing application architecture or introducing additional frameworks without justification.

## 15. Definition of success

Glork succeeds when a writer can begin with an undeveloped novel concept, progressively develop its plot and characters, organize the resulting story into scenes, revise earlier decisions without losing subsequent work, and export a complete novel design package for manuscript production.

The application should make the Snowflake Method easier to practice without making the creative process more restrictive.

## 16. Attribution

Glork implements the novel-planning methodology developed by Randy Ingermanson.

Public methodological reference:

https://www.advancedfictionwriting.com/articles/snowflake-method/

Glork is an independent open-source project.
It is not affiliated with or endorsed by Randy Ingermanson, Snowflake Pro, or Plottr.

## License

Glork is open-sourced software licensed under the [MIT license](https://opensource.org/licenses/MIT).

Laravel for Go is open-sourced software licensed under the [MIT license](https://opensource.org/licenses/MIT).
