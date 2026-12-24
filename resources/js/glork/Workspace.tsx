import { router, useHttp, usePage } from '@inertiajs/react';
import { createContext, useCallback, useContext, useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import {
    blankName,
    characterLabels,
    draft,
    fields,
    nameKey,
    sections,
    steps,
    worksheet,
    worksheetKeys,
    type Draft,
    type EditorProps,
    type Fields,
    type SavedProject,
    type Summary,
} from './project';

type Entry = {
    draft?: Draft;
    saved?: SavedProject;
    pending?: Fields & { base: SavedProject };
    refresh?: symbol | 'failed';
    error?: { message: string; uncertain: boolean };
    missing?: boolean;
    saving?: boolean;
    selected?: string;
    removal?: 'pending' | 'uncertain' | 'rejected';
    listedIds?: number[];
    deletion?: 'pending' | 'deleted' | { version: number; status: number };
};
type Entries = Record<number, Entry>;
type Change = (id: number, apply: (entry: Entry) => Entry) => void;
const Workspace = createContext<{ entries: Entries; change: Change } | null>(null);
const listing = 0;

// Recovery follows the worksheet list the writer sees, not snapshots behind a deletion lock.
function reconcileDraft(entry: Entry, currentRead = false): Entry {
    const characters = entry.pending?.characters ?? entry.saved?.characters;
    if (!entry.draft || !characters || entry.removal) return entry;
    const writing = { ...entry.draft.writing };
    const labels = characterLabels(characters);
    // Keep the worksheet's number. A later generation may reuse its label, so persist
    // a separate copy suffix rather than renumbering drafts when one is discarded.
    const used = new Set(Array.from(labels.values(), nameKey));
    const original = new Set(Object.values(writing).map((work) => nameKey(work.label)));
    for (const [id, work] of Object.entries(writing)) {
        let label = labels.get(id) ?? work.label;
        if (!labels.has(id) && used.has(nameKey(label))) {
            let copy = 0;
            do {
                label = `${work.label} · copy ${++copy}`;
            } while (used.has(nameKey(label)) || original.has(nameKey(label)));
        }
        used.add(nameKey(label));
        writing[id] = { ...work, label };
    }
    // A fallback snapshot can predate a committed creation. Only reconcile on a fresh read.
    let scenes = entry.draft.scenes;
    if (currentRead && !entry.pending) {
        scenes = scenes.map((s) => (s.pov && !labels.has(s.pov) ? { ...s, pov: '' } : s));
    }
    return { ...entry, draft: { ...entry.draft, writing, scenes } };
}

function refreshPage(id: number, change: Change) {
    const request = Symbol();
    change(id, (e) => ({ ...e, refresh: request }));
    router.reload({
        onNetworkError: () => false,
        // A successful read or save clears the token before this callback runs.
        onFinish: () => change(id, (e) => (e.refresh === request ? { ...e, refresh: 'failed' } : e)),
    });
}

// Both Glork and Error must keep this provider mounted across Inertia visits.
export function WorkspaceLayout({ children }: { children: ReactNode }) {
    const { project } = usePage<{ project?: SavedProject | null }>().props;
    const [entries, setEntries] = useState<Entries>(() => (project ? { [project.id]: { saved: project } } : {}));
    const change = useCallback<Change>(
        (id, apply) => setEntries((all) => ({ ...all, [id]: apply(all[id] ?? {}) })),
        [],
    );
    const dirty = Object.values(entries).some(
        (e) => e.draft || e.pending || e.removal === 'pending' || e.removal === 'uncertain',
    );
    useEffect(() => {
        if (!dirty) return;
        function warn(e: BeforeUnloadEvent) {
            e.preventDefault();
            e.returnValue = true;
        }
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);
    useEffect(() => {
        // A late read may supply newer prose, but only the latest visit can confirm a refresh.
        let latestVisit: string;
        const stopStart = router.on('start', ({ detail }) => {
            latestVisit = detail.visit.id;
        });
        const stopRead = router.on('success', ({ detail }) => {
            if (detail.page.component !== 'Glork') return;
            const saved = detail.page.props.project as SavedProject | null;
            const current = detail.visitId === latestVisit;
            change(saved?.id ?? listing, (e) => {
                if (!saved) {
                    const { projects, archived } = detail.page.props;
                    return current
                        ? { listedIds: (projects as Summary[]).concat(archived as Summary[]).map((p) => p.id) }
                        : e;
                }
                if (e.saved && e.saved.version > saved.version) return e;
                if (!current) return { ...e, saved };
                return reconcileDraft(
                    { ...e, saved, refresh: undefined, removal: e.removal === 'pending' ? 'pending' : undefined },
                    true,
                );
            });
        });
        const stopHistory = router.on('navigate', ({ detail }) => {
            if (detail.type !== 'history') return;
            const saved = detail.page.props.project as SavedProject | null;
            if (detail.page.component === 'Glork') refreshPage(saved?.id ?? listing, change);
            else router.reload();
        });
        return () => {
            stopStart();
            stopRead();
            stopHistory();
        };
    }, [change]);
    return (
        <Workspace.Provider value={{ entries, change }}>
            {children}
            {Object.values(entries).map(
                ({ pending, error, saving, missing }) =>
                    pending &&
                    !missing && (
                        <Autosave
                            key={pending.base.id}
                            saved={pending.base}
                            pending={pending}
                            paused={!!error || !!saving}
                            change={change}
                        />
                    ),
            )}
        </Workspace.Provider>
    );
}

export function recoveryText({ pending, draft, saved }: Entry) {
    const lines: string[] = [];
    function add(label: string, value: string) {
        if (value) lines.push(`${label}: ${value}`);
    }
    const story = pending ?? (saved && fields(saved));
    if (story) {
        add('Premise', story.premise);
        story.brief.forEach((text, i) => add(`Brief synopsis · ${sections[i]}`, text));
        for (const c of story.characters) {
            lines.push(`Character: ${c.name} (${c.id})`);
            for (const key of worksheetKeys) add(worksheet[key], c[key]);
        }
    }
    if (pending) {
        add('Working title', pending.title);
        for (const [name, value] of Object.entries(pending.metadata)) add(name, value);
        lines.push(pending.archived ? 'Archived' : 'Active');
        pending.progress.forEach((status, i) => add(steps[i], status));
    }
    if (draft) {
        const labels = characterLabels(story?.characters ?? []);
        for (const [step, parts] of Object.entries(draft.plot)) {
            parts.forEach((text, i) => add(`${steps[Number(step) - 1]} · ${sections[i]}`, text));
        }
        for (const [id, character] of Object.entries(draft.writing)) {
            lines.push(`Temporary writing: ${labels.get(id) ?? character.label} (${id})`);
            for (const [name, value] of Object.entries(character.notes)) add(name, value);
        }
        for (const scene of draft.scenes) {
            lines.push(`Scene: ${scene.title}`);
            add('Viewpoint', labels.get(scene.pov) ?? scene.pov);
            add('Chapter', scene.chapter);
            add('Target words', scene.target);
            add('Summary', scene.summary);
            for (const [name, value] of Object.entries(scene.notes)) add(name, value);
        }
    }
    return lines.join('\n\n');
}

export function CharacterCopies({
    p,
    update,
    refreshing,
}: Pick<EditorProps, 'p' | 'update'> & { refreshing: boolean }) {
    const missing = Object.entries(p.writing).filter(([id]) => !p.labels.has(id));
    return missing.map(([id, work]) => {
        const title = `Temporary writing for ${work.label}`;
        function discard() {
            if (!window.confirm(`Discard the temporary narrative and profile for ${work.label}?`)) return;
            const writing = { ...p.writing };
            delete writing[id];
            update({ writing });
        }
        return (
            <section key={id} className="paper grid gap-3">
                <h2>{title}</h2>
                <p>This character is missing from the worksheet list. Copy your writing before closing the tab.</p>
                <textarea
                    aria-label={title}
                    readOnly
                    rows={5}
                    value={Object.entries(work.notes)
                        .filter(([, text]) => text)
                        .map(([label, text]) => `${label}: ${text}`)
                        .join('\n\n')}
                />
                {!refreshing && (
                    <button className="danger justify-self-start" onClick={discard}>
                        Discard temporary writing
                    </button>
                )}
            </section>
        );
    });
}

export function LocalCopies({ projects }: { projects: Summary[] }) {
    const { entries, change } = useContext(Workspace)!;
    const list = entries[listing];
    return Object.entries(entries).map(([key, entry]) => {
        const id = Number(key);
        const verified = !list?.refresh && list?.listedIds && !list.listedIds.includes(id);
        if ((!entry.pending && !entry.draft && !entry.removal) || projects.some((project) => project.id === id))
            return null;
        const title = `${entry.pending?.title || entry.saved?.title || 'Project'} (#${id})`;
        return (
            <section key={id} className="paper mt-5 grid gap-3">
                <h2>Unsaved work from {title}</h2>
                <p className="text-amber-900">
                    {verified && 'This project is no longer available. '}Copy your work before closing or reloading this
                    tab.
                </p>
                <label>
                    <span className="sr-only">Unsaved work from {title}</span>
                    <textarea readOnly rows={7} value={recoveryText(entry)} />
                </label>
                {verified && !entry.saving && entry.removal !== 'pending' && (
                    <button
                        className="danger justify-self-start"
                        onClick={() => {
                            if (window.confirm(`Discard all unsaved work from ${title}?`)) change(id, () => ({}));
                        }}
                    >
                        Discard local copy
                    </button>
                )}
            </section>
        );
    });
}

function Autosave({
    saved,
    pending,
    paused,
    change,
}: {
    saved: SavedProject;
    pending: Fields;
    paused: boolean;
    change: Change;
}) {
    const request = useHttp<{}, SavedProject>();
    const save = useEffectEvent(async () => {
        const { id, version } = saved;
        const { metadata, title, archived, progress, premise, brief } = pending;
        const target = metadata['Target words'].trim();
        function fail(message: string, uncertain = false) {
            change(id, (e) => ({
                ...e,
                saving: false,
                error: e.pending === pending ? { message, uncertain } : undefined,
            }));
        }
        if (blankName(title)) return fail('Enter a working title.');
        if (pending.characters.some((c) => blankName(c.name)))
            return fail('Enter a name for each character in Step 3.');
        if (target && (!/^\d+$/.test(target) || !Number.isSafeInteger(Number(target))))
            return fail('Enter a whole number of target words.');
        const previous = new Map(saved.characters.map((c) => [c.id, c]));
        const changes = pending.characters.flatMap((c) => {
            const before = previous.get(c.id);
            const name = c.name.normalize();
            if (before && before.name === name && worksheetKeys.every((key) => before[key] === c[key])) return [];
            return [{ ...c, name, create: !before }];
        });
        change(id, (e) => ({ ...e, saving: true }));
        request.transform(() => ({
            version,
            character_changes: changes.length ? changes : undefined,
            title: title.normalize(),
            premise,
            initial_situation: brief[0],
            first_turn: brief[1],
            second_turn: brief[2],
            third_turn: brief[3],
            resolution: brief[4],
            archived,
            progress,
            author: metadata.Author,
            genre: metadata.Genre,
            notes: metadata.Notes,
            target_words: target ? Number(target) : null,
        }));
        const unconfirmed = 'Could not confirm the save. Check your connection and retry.';
        let status = 0;
        let validationError: string | undefined;
        try {
            const result = await request.put(`/projects/${id}`, {
                onError: (errors) => {
                    validationError = String(Object.values(errors)[0]);
                },
                onHttpException: (response) => {
                    status = response.status;
                },
            });
            if (validationError) return fail(validationError);
            if (result?.id !== id || result.version !== version + 1 || !result.characters)
                return fail(unconfirmed, true);
            // A newer edit must use the acknowledged version, not the one we just sent.
            change(id, (e) =>
                reconcileDraft({
                    ...e,
                    saved: e.saved && e.saved.version > result.version ? e.saved : result,
                    refresh: undefined,
                    saving: false,
                    pending: e.pending && e.pending !== pending ? { ...e.pending, base: result } : undefined,
                }),
            );
        } catch {
            if (status === 404) {
                change(id, (e) => ({ ...e, saving: false, missing: true }));
                return;
            }
            if (status === 409)
                return fail(
                    'A newer version exists. Your previous save may have succeeded. Copy your edits before loading the latest version.',
                );
            fail(unconfirmed, true);
        }
    });
    useEffect(() => {
        if (paused) return;
        const timer = setTimeout(
            () => void save(),
            pending.progress !== saved.progress || pending.archived !== saved.archived ? 0 : 500,
        );
        return () => clearTimeout(timer);
    }, [paused, pending, saved]);
    return null;
}

function keepDraft(next: Draft) {
    return Object.keys(next.writing).length ||
        next.scenes.length ||
        Object.values(next.plot).some((parts) => parts.some(Boolean))
        ? next
        : undefined;
}

export function useProject(project: SavedProject | null) {
    const { entries, change } = useContext(Workspace)!;
    const request = useHttp<{ version: number }, SavedProject>({ version: 0 });
    const id = project?.id ?? listing;
    const entry = entries[id] ?? {};
    const saved = entry.saved && entry.saved.version >= (project?.version ?? 0) ? entry.saved : project;
    const values = entry.pending ?? (saved && fields(saved));
    const local = entry.draft ?? draft();
    const p = values && {
        ...values,
        ...local,
        labels: characterLabels(values.characters),
    };
    async function removeCharacter(character: string) {
        if (!saved || entry.pending || entry.refresh || entry.removal) return;
        change(id, (e) => ({ ...e, removal: 'pending' }));
        request.transform(() => ({ version: saved.version }));
        let status = 0;
        try {
            const result = await request.delete(`/projects/${id}/characters/${character}`, {
                onHttpException: (response) => {
                    status = response.status;
                },
            });
            if (
                result?.id !== id ||
                result.version !== saved.version + 1 ||
                !result.characters ||
                result.characters.some((c) => c.id === character)
            )
                throw new Error('Unconfirmed removal');
            change(id, (e) => {
                const writing = { ...e.draft?.writing };
                delete writing[character];
                const scenes = e.draft?.scenes.map((s) => (s.pov === character ? { ...s, pov: '' } : s)) ?? [];
                return reconcileDraft({
                    ...e,
                    saved: e.saved && e.saved.version > result.version ? e.saved : result,
                    removal: undefined,
                    refresh: undefined,
                    draft: e.draft && keepDraft({ ...e.draft, writing, scenes }),
                });
            });
        } catch {
            change(id, (e) => ({ ...e, removal: status === 409 || status === 404 ? 'rejected' : 'uncertain' }));
        }
    }
    function edit(changeSet: Partial<Fields>) {
        if (!saved || !values) return;
        // A read can advance the recovery copy, but only our own save can advance a pending edit's base.
        change(id, (e) => {
            const pending = { ...values, ...changeSet, base: e.pending?.base ?? saved };
            const next = { ...e, saved, pending, error: undefined };
            return changeSet.characters ? reconcileDraft(next) : next;
        });
    }
    function update(changeSet: Partial<Draft>) {
        change(id, (e) => {
            const next = { ...(e.draft ?? draft()), ...changeSet };
            return { ...e, saved: saved ?? undefined, draft: keepDraft(next) };
        });
    }
    return {
        p,
        saved,
        edit,
        update,
        entry,
        entries,
        removeCharacter,
        selectPerson: (selected: string) => change(id, (e) => ({ ...e, selected })),
        refresh: () => refreshPage(id, change),
        discard: () => change(id, (e) => ({ saved: e.saved, draft: e.draft, selected: e.selected })),
        setDeletion: (deletion: Entry['deletion']) =>
            change(id, (e) => (deletion === 'deleted' ? { deletion } : { ...e, deletion })),
    };
}
