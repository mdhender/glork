import { router, useHttp } from '@inertiajs/react';
import { createContext, useContext, useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { draft, fields, type Draft, type Fields, type SavedProject } from './project';

type Entry = {
    draft?: Draft;
    saved?: SavedProject;
    pending?: Fields;
    error?: string;
    saving?: boolean;
};
type Entries = Record<number, Entry>;
type Change = (id: number, apply: (entry: Entry) => Entry) => void;
const Workspace = createContext<{ entries: Entries; change: Change } | null>(null);

// The persistent layout keeps drafts and in-flight saves alive across history navigation.
export function WorkspaceLayout({ children }: { children: ReactNode }) {
    const [entries, setEntries] = useState<Entries>({});
    const change: Change = (id, apply) => setEntries((all) => ({ ...all, [id]: apply(all[id] ?? {}) }));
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
    useEffect(
        () =>
            router.on('navigate', (e) => {
                if (e.detail.type === 'history') router.reload();
            }),
        [],
    );
    return (
        <Workspace.Provider value={{ entries, change }}>
            {children}
            {Object.values(entries).map(
                ({ pending, saved, error, saving }) =>
                    pending &&
                    saved && (
                        <Autosave
                            key={saved.id}
                            saved={saved}
                            pending={pending}
                            paused={!!error || !!saving}
                            change={change}
                        />
                    ),
            )}
        </Workspace.Provider>
    );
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
        const { metadata, title, archived, progress } = pending;
        const target = metadata['Target words'].trim();
        function fail(error: string) {
            change(id, (e) => ({ ...e, saving: false, error: e.pending === pending ? error : undefined }));
        }
        if (!title.trim()) return fail('Enter a working title.');
        if (target && (!/^\d+$/.test(target) || !Number.isSafeInteger(Number(target))))
            return fail('Enter a whole number of target words.');
        change(id, (e) => ({ ...e, saving: true }));
        request.transform(() => ({
            version,
            title,
            archived,
            progress,
            author: metadata.Author,
            genre: metadata.Genre,
            notes: metadata.Notes,
            target_words: target ? Number(target) : null,
        }));
        let message = 'Check your connection and retry.';
        try {
            const result = await request.put(`/projects/${id}`, {
                onError: (errors) => fail(String(Object.values(errors)[0])),
                onHttpException: (response) => {
                    if (response.status === 409)
                        message = 'Project changed elsewhere. Copy your edits before reloading.';
                },
            });
            if (!result) return;
            // A newer edit must use the acknowledged version, not the one we just sent.
            change(id, (e) => ({
                ...e,
                saved: result,
                saving: false,
                pending: e.pending === pending ? undefined : e.pending,
            }));
        } catch {
            fail(message);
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
    const id = project?.id ?? 0;
    const entry = entries[id] ?? {};
    const saved =
        entry.saved && (entry.pending || entry.saved.version > (project?.version ?? 0)) ? entry.saved : project;
    const values = entry.pending ?? (saved && fields(saved));
    const p = values && { ...values, ...(entry.draft ?? draft()) };
    function edit(changeSet: Partial<Fields>) {
        if (!saved || !values) return;
        change(id, (e) => ({ ...e, saved, pending: { ...values, ...changeSet }, error: undefined }));
    }
    function update(changeSet: Partial<Draft>) {
        change(id, (e) => ({ ...e, draft: { ...(e.draft ?? draft()), ...changeSet } }));
    }
    return {
        p,
        saved,
        edit,
        update,
        entry,
        entries,
        discard: () => change(id, (e) => ({ draft: e.draft })),
        forget: () => change(id, () => ({})),
    };
}
