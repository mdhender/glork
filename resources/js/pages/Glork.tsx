import { useEffect, useRef, useState } from 'react';
import { Link, router, useHttp } from '@inertiajs/react';
import {
    blankName,
    displayName,
    nameKey,
    statuses,
    steps,
    subjects,
    synopsis,
    type Summary,
    type SavedProject,
    type EditorProps,
} from '../glork/project';
import { CharacterCopies, LocalCopies, recoveryText, WorkspaceLayout, useProject } from '../glork/Workspace';
import { Plot, Characters, Scenes, Reference, Handoff, IdentitySelect } from '../glork/Editors';
import { CreateButton, DeleteButton } from '../glork/Dialogs';
import '../../css/glork.css';

function Progress({ p, edit, step }: EditorProps) {
    const status = p.progress[step - 1];
    return (
        <select
            className="status"
            aria-label={`${steps[step - 1]} status`}
            data-status={status}
            value={status}
            onChange={(e) => edit({ progress: p.progress.with(step - 1, e.target.value) })}
        >
            {statuses.map((s) => (
                <option key={s}>{s}</option>
            ))}
        </select>
    );
}

function Overview(props: EditorProps) {
    const { p, go } = props;
    const count = p.progress.filter((s) => s === 'Complete').length;
    return (
        <>
            <section className="paper bg-teal-50/50">
                <div className="row justify-between">
                    <h2 className="kicker">Story premise</h2>
                    <button className="link" onClick={() => go(1)}>
                        Edit premise ↗
                    </button>
                </div>
                <p className="mt-3 font-serif text-xl leading-relaxed italic whitespace-pre-wrap">
                    {p.premise || 'What’s at stake in your story?'}
                </p>
                <div className="row mt-5 justify-between border-t pt-4">
                    <h2 className="kicker">Brief synopsis</h2>
                    <button className="link" onClick={() => go(2)}>
                        Edit synopsis ↗
                    </button>
                </div>
                <p className="mt-3 font-serif leading-relaxed whitespace-pre-wrap">
                    {synopsis(p.brief) || 'How does the story unfold and end?'}
                </p>
            </section>
            <section className="paper">
                <div className="row justify-between">
                    <h2>Snowflake progress</h2>
                    <span className="muted">{count} of 10 complete</span>
                </div>
                <div className="my-4 flex gap-1" aria-hidden>
                    {p.progress.map((s, i) => (
                        <span key={steps[i]} data-status={s} className="bar" />
                    ))}
                </div>
                {steps.map((name, i) => (
                    <div key={name} className="flex items-center gap-2 border-t border-stone-100 py-2">
                        <button
                            className="flex flex-1 items-center gap-3 text-left hover:underline"
                            onClick={() => go(i + 1)}
                        >
                            <span className="muted tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                            {name}
                        </button>
                        <Progress {...props} step={i + 1} />
                    </div>
                ))}
            </section>
        </>
    );
}

type Props = { projects: Summary[]; archived: Summary[]; project: SavedProject | null; step: number };

export default function Glork({ projects: listed, archived: hidden, project, step }: Props) {
    const { p, saved, entry, entries, update, edit, discard, refresh, setDeletion, selectPerson, removeCharacter } =
        useProject(project);
    const id = project?.id;
    const projects = [...listed, ...hidden].map((item) => {
        const latest = entries[item.id]?.saved;
        return latest && latest.version > item.version ? latest : item;
    });
    const active = projects.filter((item) => !item.archived);
    const archived = projects.filter((item) => item.archived);
    const byTitle = Object.groupBy(projects, (item) => nameKey(item.title) || 'Title required');
    function projectLabel(item: Summary) {
        const title = blankName(item.title) ? 'Title required' : displayName(item.title);
        const key = nameKey(title);
        return byTitle[key]!.length > 1 || / \(#\d+\)$/.test(key) ? `${title} (#${item.id})` : title;
    }
    const create = useHttp<{ title: string }, SavedProject>({ title: '' });
    const deletion = useHttp<{ version: number }>({ version: 0 });
    const deleteError = typeof entry.deletion === 'object' ? entry.deletion : undefined;
    const refreshing = typeof entry.refresh === 'symbol';
    const refreshFailed = entry.refresh === 'failed' && !entry.pending;
    const deleteStatus =
        deleteError && deleteError.version === saved?.version && !entry.pending ? deleteError.status : undefined;
    const [showArchive, setShowArchive] = useState(false);
    const [scene, selectScene] = useState('');
    const [nav, setNav] = useState(false);
    const [reference, setReference] = useState(false);
    const main = useRef<HTMLElement>(null);
    useEffect(() => {
        const wide = matchMedia('(min-width: 1024px)');
        function resetPanels() {
            setNav(wide.matches);
            setReference(wide.matches);
        }
        resetPanels();
        wide.addEventListener('change', resetPanels);
        return () => wide.removeEventListener('change', resetPanels);
    }, []);
    function go(next: number) {
        const suffix = next === 0 ? '' : next === -1 ? '/settings' : `/steps/${next}`;
        router.visit(`/projects/${id}${suffix}`, { preserveState: true });
        if (window.matchMedia('(max-width: 1023px)').matches) {
            setNav(false);
            setReference(false);
        }
        main.current?.scrollTo(0, 0);
    }
    async function remove() {
        if (!saved) return;
        setDeletion('pending');
        deletion.transform(() => ({ version: saved.version }));
        let status = 0;
        try {
            await deletion.delete(`/projects/${saved.id}`, {
                onHttpException: (response) => {
                    status = response.status;
                },
            });
            setDeletion('deleted');
            if (location.pathname === `/projects/${saved.id}/settings`) router.visit('/', { replace: true });
        } catch {
            setDeletion({ version: saved.version, status });
        }
    }
    if (entry.deletion === 'pending' || entry.deletion === 'deleted') {
        return (
            <main className="glork items-center justify-center gap-4">
                <h1>{saved?.title}</h1>
                <p role="status">{entry.deletion === 'pending' ? 'Deleting…' : 'Project deleted.'}</p>
                {entry.deletion === 'deleted' && (
                    <Link className="link" href="/">
                        Return to Projects
                    </Link>
                )}
            </main>
        );
    }
    if (entry.removal)
        return (
            <main className="glork items-center justify-center gap-4 p-5">
                <h1>{saved?.title}</h1>
                {entry.removal === 'pending' ? (
                    <p role="status">Deleting character…</p>
                ) : (
                    <>
                        <p role="alert">
                            {entry.removal === 'uncertain'
                                ? 'Character deletion not confirmed. Check the latest version before continuing.'
                                : 'Project changed elsewhere. Review the latest version before deleting.'}
                        </p>
                        <label className="w-full max-w-2xl">
                            Local copy
                            <textarea readOnly rows={8} value={recoveryText(entry)} />
                        </label>
                        {refreshFailed && <p>Could not refresh this project.</p>}
                        <button className="primary" disabled={refreshing} onClick={refresh}>
                            Load latest changes
                        </button>
                        <Link className="link" href="/">
                            Projects
                        </Link>
                    </>
                )}
            </main>
        );
    const character = p?.characters.find((c) => c.id === entry.selected) ?? p?.characters[0];
    const current = p?.scenes.find((s) => s.id === scene) ?? p?.scenes[0];
    const props = p && { p, update, edit, step, go };
    const group = Object.values(subjects).find((numbers) => numbers.includes(step));
    return (
        <div className="glork" data-nav={nav} data-reference={reference}>
            <header className="row justify-between border-b bg-white px-4 py-3 sm:px-6">
                <div className="flex items-center gap-2 font-serif text-2xl font-semibold tracking-tight text-teal-900 sm:mr-3">
                    <svg width="30" height="30" viewBox="-16 -16 32 32" aria-hidden>
                        {[0, 60, 120, 180, 240, 300].map((angle) => (
                            <path
                                key={angle}
                                transform={`rotate(${angle})`}
                                d="M0 0V-15 M-5 -10L0 -6L5 -10"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                            />
                        ))}
                    </svg>
                    <span className={p ? 'max-sm:sr-only' : ''}>Glork</span>
                </div>
                {p && (
                    <Link href="/" className="link">
                        Projects
                    </Link>
                )}
                {saved && (
                    <IdentitySelect label={projectLabel(saved)}>
                        <select
                            aria-label="Current project"
                            value={id}
                            onChange={(e) => router.visit(`/projects/${e.target.value}`)}
                        >
                            {active.map((item) => (
                                <option key={item.id} value={item.id}>
                                    {projectLabel(item)}
                                </option>
                            ))}
                            {archived.length > 0 && (
                                <optgroup label="Archived">
                                    {archived.map((item) => (
                                        <option key={item.id} value={item.id}>
                                            {projectLabel(item)}
                                        </option>
                                    ))}
                                </optgroup>
                            )}
                        </select>
                    </IdentitySelect>
                )}
                <span
                    role="status"
                    className="order-last w-full text-xs text-teal-800 empty:hidden sm:order-none sm:ml-auto sm:w-auto"
                >
                    {p &&
                        deleteStatus === undefined &&
                        (entry.missing
                            ? 'Local copy only'
                            : entry.error
                              ? entry.error.uncertain
                                  ? 'Save not confirmed'
                                  : 'Save failed'
                              : entry.saving
                                ? 'Saving project…'
                                : entry.pending
                                  ? 'Unsaved project changes'
                                  : refreshing
                                    ? 'Refreshing project…'
                                    : refreshFailed
                                      ? 'Using last confirmed version'
                                      : 'Steps 1–3, details and progress saved')}
                </span>
                <CreateButton
                    title="New project"
                    label="Working title"
                    create={async (title, creationId) => {
                        create.transform(() => ({ title, creation_id: creationId }));
                        let message = 'Enter a valid working title.';
                        const created = await create.post('/projects', {
                            onError: (errors) => {
                                message = String(errors.title ?? message);
                            },
                        });
                        if (!created) return message;
                        router.visit(`/projects/${created.id}`);
                    }}
                />
            </header>
            {refreshFailed && (
                <div className="row bg-amber-50 px-4 py-2 text-amber-900" role="alert">
                    {project
                        ? 'Could not refresh this project. Showing the last confirmed version.'
                        : 'Could not refresh Projects. This list may be out of date.'}
                    <button className="link" onClick={refresh}>
                        Try again
                    </button>
                </div>
            )}
            {entry.missing && (
                <div className="row bg-red-50 px-4 py-2 text-red-900" role="alert">
                    This project was deleted. Your work is still in this tab.
                    <Link href="/" className="link">
                        Recover unsaved work
                    </Link>
                </div>
            )}
            {entry.error && (
                <div className="row bg-red-50 px-4 py-2 text-red-900" role="alert">
                    {entry.error.message}
                    <button className="link" onClick={() => edit({})}>
                        Retry
                    </button>
                    <button
                        className="danger"
                        onClick={() => {
                            if (
                                window.confirm(
                                    'Discard unsaved character additions, names, worksheets, premise, brief synopsis, project details and progress? Glork will reload the server copy. Temporary writing in Steps 4–9 will stay in this tab.',
                                )
                            ) {
                                discard();
                                refresh();
                            }
                        }}
                    >
                        Discard edits
                    </button>
                </div>
            )}
            {deleteStatus !== undefined && (
                <p className="row bg-red-50 px-4 py-2 text-red-900" role="alert">
                    {deleteStatus === 404 ? (
                        <>
                            This project has already been deleted.
                            <Link href="/" className="link" replace>
                                Return to Projects
                            </Link>
                        </>
                    ) : deleteStatus === 409 ? (
                        <>
                            Project changed elsewhere. Review the latest changes before deleting.
                            <button className="link" onClick={() => router.reload()}>
                                Load latest changes
                            </button>
                        </>
                    ) : (
                        'Could not confirm deletion. Check your connection and try again.'
                    )}
                </p>
            )}
            {p && props ? (
                <>
                    <nav className="row justify-between border-b bg-white px-4 py-2" aria-label="Workspace">
                        <button
                            className="outline-btn"
                            aria-expanded={nav}
                            onClick={() => {
                                setNav(!nav);
                                if (innerWidth < 1024) setReference(false);
                            }}
                        >
                            ☰ Steps
                        </button>
                        <div className="order-last flex w-full justify-center gap-1 sm:order-none sm:w-auto sm:gap-3">
                            {Object.entries(subjects).map(([name, numbers]) => (
                                <button
                                    key={name}
                                    className="tab"
                                    aria-current={numbers.includes(step)}
                                    onClick={() => go(numbers[0])}
                                >
                                    {name}
                                </button>
                            ))}
                        </div>
                        <button
                            className="outline-btn"
                            aria-expanded={reference}
                            onClick={() => {
                                setReference(!reference);
                                if (innerWidth < 1024) setNav(false);
                            }}
                        >
                            {step > 0 ? 'Reference' : 'Project details'} ☷
                        </button>
                    </nav>
                    <div className="flex min-h-0 flex-1">
                        <aside className="left-pane border-r">
                            <h2 className="kicker mb-4 px-2">Snowflake method</h2>
                            {steps.map((name, i) => (
                                <button
                                    key={name}
                                    className="step"
                                    aria-current={step === i + 1}
                                    onClick={() => go(i + 1)}
                                >
                                    <span className="number" data-status={p.progress[i]}>
                                        {i + 1}
                                    </span>
                                    {name}
                                    <span className="ml-auto text-teal-800" title={p.progress[i]}>
                                        {['', '◐', '✓', '–'][statuses.indexOf(p.progress[i])]}
                                    </span>
                                </button>
                            ))}
                            <button className="step mt-6 border-t" aria-current={step === -1} onClick={() => go(-1)}>
                                Project settings
                            </button>
                        </aside>
                        <main ref={main} className="min-w-0 flex-1 overflow-y-auto">
                            <div key={`${id}:${step}`} className="mx-auto grid max-w-4xl gap-5 p-4 sm:p-7 xl:p-9">
                                <div className="row justify-between">
                                    <div className="min-w-0">
                                        <div className="kicker mb-2">
                                            {step > 0
                                                ? `Step ${step} of 10${step === 9 ? ' · Optional' : ''}`
                                                : step === 0
                                                  ? 'Project overview'
                                                  : 'Project settings'}
                                            {saved?.archived ? ' · Archived' : ''}
                                        </div>
                                        <h1>{step > 0 ? steps[step - 1] : p.title}</h1>
                                    </div>
                                    {step > 0 && <Progress {...props} />}
                                </div>
                                {((step >= 4 && step < 10) || entry.draft) && (
                                    <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                                        Character names autosave. Plot expansions, narratives, profiles, scenes and
                                        plans are temporary. Reloading or closing this tab will erase them.
                                    </p>
                                )}
                                <CharacterCopies p={p} update={update} refreshing={!!entry.refresh} />
                                {group && group.length > 1 && (
                                    <div className="row">
                                        {group.map((n) => (
                                            <button
                                                className="tab"
                                                key={n}
                                                aria-current={step === n}
                                                onClick={() => go(n)}
                                            >
                                                {n}.{' '}
                                                {steps[n - 1].replace(/^Character (.)/, (_, c: string) =>
                                                    c.toUpperCase(),
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                )}
                                {step === 0 && <Overview {...props} />}
                                {step === -1 && (
                                    <fieldset
                                        className="paper grid gap-4"
                                        disabled={deleteStatus === 404 || entry.missing}
                                    >
                                        <label>
                                            Working title
                                            <input
                                                value={p.title}
                                                required
                                                aria-invalid={blankName(p.title)}
                                                onChange={(e) => edit({ title: e.target.value })}
                                            />
                                        </label>
                                        {['Author', 'Genre', 'Target words', 'Notes'].map((name) => (
                                            <label key={name}>
                                                {name}
                                                {name === 'Notes' ? (
                                                    <textarea
                                                        rows={5}
                                                        value={p.metadata[name] ?? ''}
                                                        onChange={(e) =>
                                                            edit({
                                                                metadata: { ...p.metadata, [name]: e.target.value },
                                                            })
                                                        }
                                                    />
                                                ) : (
                                                    <input
                                                        inputMode={name === 'Target words' ? 'numeric' : undefined}
                                                        value={p.metadata[name] ?? ''}
                                                        onChange={(e) => {
                                                            edit({
                                                                metadata: { ...p.metadata, [name]: e.target.value },
                                                            });
                                                        }}
                                                    />
                                                )}
                                            </label>
                                        ))}
                                        {saved && (
                                            <p className="muted">
                                                Created {new Date(saved.created_at).toLocaleDateString()} · Modified{' '}
                                                {new Date(saved.updated_at).toLocaleString()}
                                            </p>
                                        )}
                                        <fieldset
                                            className="row justify-between"
                                            disabled={!!entry.pending || refreshing}
                                        >
                                            <button
                                                className="outline-btn"
                                                onClick={() => edit({ archived: !saved?.archived })}
                                            >
                                                {saved?.archived ? 'Restore' : 'Archive'} project
                                            </button>
                                            <DeleteButton
                                                key={saved?.version}
                                                label="Delete project"
                                                message={`Delete project #${id} “${p.title}” and all its planning material?`}
                                                remove={() => void remove()}
                                            />
                                        </fieldset>
                                    </fieldset>
                                )}
                                {group === subjects.Plot && <Plot {...props} />}
                                {group === subjects.Characters && (
                                    <Characters
                                        {...props}
                                        character={character}
                                        select={selectPerson}
                                        remove={removeCharacter}
                                        revision={
                                            entry.pending || entry.refresh || entry.missing ? undefined : saved?.version
                                        }
                                    />
                                )}
                                {group === subjects.Scenes && (
                                    <Scenes {...props} current={current} select={selectScene} />
                                )}
                                {step === 10 && <Handoff {...props} />}
                            </div>
                        </main>
                        <aside className="right-pane border-l">
                            <Reference {...props} character={character} current={current} />
                        </aside>
                    </div>
                </>
            ) : (
                <main className="mx-auto w-full max-w-3xl overflow-auto px-5 py-10">
                    <h1>Projects</h1>
                    {refreshing && <p role="status">Refreshing projects…</p>}
                    <LocalCopies projects={projects} />
                    <div className="row my-5">
                        <button className="tab" aria-current={!showArchive} onClick={() => setShowArchive(false)}>
                            Active ({active.length})
                        </button>
                        <button className="tab" aria-current={showArchive} onClick={() => setShowArchive(true)}>
                            Archived ({archived.length})
                        </button>
                    </div>
                    <section className="paper grid divide-y empty:hidden">
                        {(showArchive ? archived : active).map((item) => (
                            <div className="row justify-between py-3" key={item.id}>
                                <Link
                                    className="flex-1 font-serif text-xl text-teal-950 hover:underline"
                                    href={`/projects/${item.id}`}
                                >
                                    {projectLabel(item)}
                                </Link>
                                {entries[item.id]?.pending && <span className="text-amber-800">Unsaved changes</span>}
                                <Link className="link" href={`/projects/${item.id}/settings`}>
                                    Settings ↗
                                </Link>
                            </div>
                        ))}
                        {!entry.refresh && showArchive && !archived.length && <p>No archived projects.</p>}
                        {!entry.refresh && !showArchive && !active.length && (
                            <p>
                                {archived.length
                                    ? 'No active projects. Open Archived to restore one, or create a new project.'
                                    : 'Choose New project to start your first novel. All you need is a working title.'}
                            </p>
                        )}
                    </section>
                </main>
            )}
        </div>
    );
}

Glork.layout = WorkspaceLayout;
