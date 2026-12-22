import { router, useHttp, usePage } from '@inertiajs/react';
import { createContext, useCallback, useContext, useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { draft, fields, sections, steps, type Draft, type Fields, type SavedProject, type Summary } from './project';

type Entry = {
    draft?: Draft;
    saved?: SavedProject;
    pending?: Fields & { base: SavedProject };
    refresh?: symbol | 'failed';
    error?: { message: string; uncertain: boolean };
    missing?: boolean;
    saving?: boolean;
    deletion?: 'pending' | 'deleted' | { version: number; status: number };
};
type Entries = Record<number, Entry>;
type Change = (id: number, apply: (entry: Entry) => Entry) => void;
const Workspace = createContext<{ entries: Entries; change: Change } | null>(null);
const listing = 0;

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
    const dirty = Object.values(entries).some((e) => e.draft || e.pending);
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
                if (saved && e.saved && e.saved.version > saved.version) return e;
                return { ...e, saved: saved ?? undefined, refresh: current ? undefined : e.refresh };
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

function recoveryText({ pending, draft, saved }: Entry) {
    const lines: string[] = [];
    function add(label: string, value: string) {
        if (value) lines.push(`${label}: ${value}`);
    }
    const story = pending ?? (saved && fields(saved));
    if (story) {
        add('Premise', story.premise);
        story.brief.forEach((text, i) => add(`Brief synopsis · ${sections[i]}`, text));
    }
    if (pending) {
        add('Working title', pending.title);
        for (const [name, value] of Object.entries(pending.metadata)) add(name, value);
        lines.push(pending.archived ? 'Archived' : 'Active');
        pending.progress.forEach((status, i) => add(steps[i], status));
    }
    if (draft) {
        for (const [step, parts] of Object.entries(draft.plot)) {
            parts.forEach((text, i) => add(`${steps[Number(step) - 1]} · ${sections[i]}`, text));
        }
        for (const character of draft.characters) {
            lines.push(`Character: ${character.name}`);
            for (const [name, value] of Object.entries(character.notes)) add(name, value);
        }
        for (const scene of draft.scenes) {
            lines.push(`Scene: ${scene.title}`);
            add('Viewpoint', draft.characters.find((c) => c.id === scene.pov)?.name ?? '');
            add('Chapter', scene.chapter);
            add('Target words', scene.target);
            add('Summary', scene.summary);
            for (const [name, value] of Object.entries(scene.notes)) add(name, value);
        }
    }
    return lines.join('\n\n');
}

export function LocalCopies({ projects }: { projects: Summary[] }) {
    const { entries, change } = useContext(Workspace)!;
    const verified = !entries[listing]?.refresh;
    return Object.entries(entries).map(([key, entry]) => {
        const id = Number(key);
        if ((!entry.pending && !entry.draft) || projects.some((project) => project.id === id)) return null;
        const title = entry.pending?.title || entry.saved?.title || `Project ${id}`;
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
                {verified && (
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
        if (!title.trim()) return fail('Enter a working title.');
        if (target && (!/^\d+$/.test(target) || !Number.isSafeInteger(Number(target))))
            return fail('Enter a whole number of target words.');
        change(id, (e) => ({ ...e, saving: true }));
        request.transform(() => ({
            version,
            title,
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
            if (result?.id !== id || result.version !== version + 1) return fail(unconfirmed, true);
            // A newer edit must use the acknowledged version, not the one we just sent.
            change(id, (e) => ({
                ...e,
                saved: e.saved && e.saved.version > result.version ? e.saved : result,
                refresh: undefined,
                saving: false,
                pending: e.pending && e.pending !== pending ? { ...e.pending, base: result } : undefined,
            }));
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

export function useProject(project: SavedProject | null) {
    const { entries, change } = useContext(Workspace)!;
    const id = project?.id ?? listing;
    const entry = entries[id] ?? {};
    const saved = entry.saved && entry.saved.version >= (project?.version ?? 0) ? entry.saved : project;
    const values = entry.pending ?? (saved && fields(saved));
    const p = values && { ...values, ...(entry.draft ?? draft()) };
    function edit(changeSet: Partial<Fields>) {
        if (!saved || !values) return;
        // A read can advance the recovery copy, but only our own save can advance a pending edit's base.
        change(id, (e) => ({
            ...e,
            saved,
            pending: { ...values, ...changeSet, base: e.pending?.base ?? saved },
            error: undefined,
        }));
    }
    function update(changeSet: Partial<Draft>) {
        change(id, (e) => {
            const next = { ...(e.draft ?? draft()), ...changeSet };
            const hasWork =
                next.characters.length ||
                next.scenes.length ||
                Object.values(next.plot).some((parts) => parts.some(Boolean));
            return { ...e, saved: saved ?? undefined, draft: hasWork ? next : undefined };
        });
    }
    return {
        p,
        saved,
        edit,
        update,
        entry,
        entries,
        refresh: () => refreshPage(id, change),
        discard: () => change(id, (e) => ({ saved: e.saved, draft: e.draft })),
        setDeletion: (deletion: Entry['deletion']) =>
            change(id, (e) => (deletion === 'deleted' ? { deletion } : { ...e, deletion })),
    };
}
