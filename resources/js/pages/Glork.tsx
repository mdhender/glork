import { useEffect, useRef, useState } from 'react';
import { demoProjects, project, statuses, steps, subjects, type Project, type EditorProps } from '../glork/project';
import { Plot, Characters, Scenes, Reference, Handoff } from '../glork/Editors';
import { CreateButton, DeleteButton } from '../glork/Dialogs';
import '../../css/glork.css';

function Progress({ p, update, step }: EditorProps) {
    const status = p.progress[step - 1];
    return (
        <select
            className="status"
            aria-label={`${steps[step - 1]} status`}
            data-status={status}
            value={status}
            onChange={(e) => update({ progress: p.progress.with(step - 1, e.target.value) })}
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

export default function Glork() {
    const [projects, setProjects] = useState(demoProjects);
    const [id, setId] = useState(projects.find((item) => !item.archived)?.id ?? '');
    const [step, setStep] = useState(0);
    const [person, selectPerson] = useState('');
    const [scene, selectScene] = useState('');
    const [nav, setNav] = useState(false);
    const [reference, setReference] = useState(false);
    const [dirty, setDirty] = useState(false);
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
    useEffect(() => {
        if (!dirty) return;
        function warn(e: BeforeUnloadEvent) {
            e.preventDefault();
            e.returnValue = true;
        }
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);
    const p = projects.find((item) => item.id === id);
    function update(change: Partial<Project>) {
        setProjects(projects.map((item) => (item.id === id ? { ...item, ...change } : item)));
        setDirty(true);
    }
    function go(next: number) {
        setStep(next);
        if (window.matchMedia('(max-width: 1023px)').matches) {
            setNav(false);
            setReference(false);
        }
        main.current?.scrollTo(0, 0);
    }
    function open(next: string) {
        setId(next);
        selectPerson('');
        selectScene('');
        go(0);
    }
    const character = p?.characters.find((c) => c.id === person) ?? p?.characters[0];
    const current = p?.scenes.find((s) => s.id === scene) ?? p?.scenes[0];
    const props = p && { p, update, step, go };
    const group = Object.values(subjects).find((numbers) => numbers.includes(step));
    return (
        <div className="glork" data-nav={nav} data-reference={reference}>
            <header className="row border-b bg-white px-4 py-3 sm:px-6">
                <div className="mr-3 flex items-center gap-2 font-serif text-2xl font-semibold tracking-tight text-teal-900">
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
                    Glork
                </div>
                <select
                    aria-label="Current project"
                    className="min-w-0 max-w-56 flex-1 truncate font-semibold"
                    value={id}
                    onChange={(e) => open(e.target.value)}
                >
                    {!p && <option value="">Select project</option>}
                    {projects
                        .filter((item) => !item.archived)
                        .map((item) => (
                            <option key={item.id} value={item.id}>
                                {item.title}
                            </option>
                        ))}
                    {projects.some((item) => item.archived) && (
                        <optgroup label="Archived">
                            {projects
                                .filter((item) => item.archived)
                                .map((item) => (
                                    <option key={item.id} value={item.id}>
                                        {item.title}
                                    </option>
                                ))}
                        </optgroup>
                    )}
                </select>
                <span className="order-last w-full text-xs text-amber-800 sm:order-none sm:ml-auto sm:w-auto">
                    Demo only · Changes lost on reload
                </span>
                <CreateButton
                    title="New project"
                    label="Working title"
                    create={(title) => {
                        const created = project(crypto.randomUUID(), title);
                        setProjects([created, ...projects]);
                        open(created.id);
                        setDirty(true);
                    }}
                />
            </header>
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
                                            {p.archived ? ' · Archived' : ''}
                                        </div>
                                        <h1>{step > 0 ? steps[step - 1] : p.title}</h1>
                                    </div>
                                    {step > 0 && <Progress {...props} />}
                                </div>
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
                                    <section className="paper grid gap-4">
                                        <label>
                                            Working title
                                            <input
                                                value={p.title}
                                                onChange={(e) => update({ title: e.target.value })}
                                                onBlur={() => {
                                                    if (!p.title.trim()) update({ title: 'Untitled project' });
                                                }}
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
                                                            update({
                                                                metadata: { ...p.metadata, [name]: e.target.value },
                                                            })
                                                        }
                                                    />
                                                ) : (
                                                    <input
                                                        inputMode={name === 'Target words' ? 'numeric' : undefined}
                                                        value={p.metadata[name] ?? ''}
                                                        onChange={(e) => {
                                                            if (
                                                                name === 'Target words' &&
                                                                !/^\d*$/.test(e.target.value)
                                                            )
                                                                return;
                                                            update({
                                                                metadata: { ...p.metadata, [name]: e.target.value },
                                                            });
                                                        }}
                                                    />
                                                )}
                                            </label>
                                        ))}
                                        <div className="row justify-between">
                                            <button
                                                className="outline-btn"
                                                onClick={() => update({ archived: !p.archived })}
                                            >
                                                {p.archived ? 'Restore' : 'Archive'} project
                                            </button>
                                            <DeleteButton
                                                label="Delete project"
                                                message={`Delete ${p.title} and all its planning material?`}
                                                remove={() => {
                                                    const rest = projects.filter((item) => item !== p);
                                                    setProjects(rest);
                                                    open(rest.find((item) => !item.archived)?.id ?? '');
                                                    setDirty(true);
                                                }}
                                            />
                                        </div>
                                    </section>
                                )}
                                {group === subjects.Plot && <Plot {...props} />}
                                {group === subjects.Characters && (
                                    <Characters {...props} character={character} select={selectPerson} />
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
                <p className="m-auto">Create a project or choose one above.</p>
            )}
        </div>
    );
}
