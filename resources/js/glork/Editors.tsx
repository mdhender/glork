import { useState, type ReactNode } from 'react';
import { CreateButton, DeleteButton } from './Dialogs';
import {
    sections,
    plotParts,
    synopsis,
    steps,
    worksheet,
    worksheetKeys,
    blankName,
    profile,
    scene,
    details,
    type Notes,
    type Character,
    type Scene,
    type EditorProps,
} from './project';

// Native selects keep keyboard and mobile picker behavior, but their closed text cannot wrap.
export function IdentitySelect({ label, children }: { label: string; children: ReactNode }) {
    return (
        <span className="identity-select">
            <span aria-hidden="true">{label}</span>
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14">
                <path d="M3 5l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
            </svg>
            {children}
        </span>
    );
}

function wordCount(text: string) {
    const count = text.match(/\S+/g)?.length ?? 0;
    return `${count} ${count === 1 ? 'word' : 'words'}`;
}

function Writing({
    label,
    text,
    change,
    rows = 3,
}: {
    label: string;
    text: string;
    change: (text: string) => void;
    rows?: number;
}) {
    return (
        <div>
            <label>
                {label}
                <textarea rows={rows} value={text} onChange={(e) => change(e.target.value)} />
            </label>
            <div className="muted text-right">{wordCount(text)}</div>
        </div>
    );
}

export function Plot({ p, step, update, edit }: EditorProps) {
    const [reading, read] = useState(false);
    if (step === 1)
        return (
            <section className="paper">
                <Writing
                    label="One-sentence premise"
                    text={p.premise}
                    change={(premise) => edit({ premise })}
                    rows={5}
                />
                <p className="muted">Aim for about 15 words. Keep the central conflict and stakes in view.</p>
            </section>
        );
    const parts = plotParts(p, step);
    const continuous = step === 2 ? synopsis(parts) : parts.filter(Boolean).join('\n\n');
    return (
        <>
            <div className="row justify-between">
                <span className="muted">
                    {wordCount(continuous)} ·{' '}
                    {step === 2
                        ? 'Aim for a sentence per section, including the ending.'
                        : step === 4
                          ? 'Aim for about one page.'
                          : 'Aim for about four pages.'}
                </span>
                <button className="outline-btn" onClick={() => read(!reading)}>
                    {reading ? 'Edit sections' : 'Read continuously'}
                </button>
            </div>
            {reading ? (
                <p className="paper whitespace-pre-wrap font-serif text-lg leading-loose">
                    {continuous || 'No sections written yet.'}
                </p>
            ) : (
                sections.map((label, i) => (
                    <section key={label} className="paper">
                        {step > 2 && (
                            <p className="muted mb-3 whitespace-pre-wrap border-l-2 border-teal-600 pl-3">
                                {steps[step - 3]} · {plotParts(p, step - 2)[i] || 'No text yet'}
                            </p>
                        )}
                        <Writing
                            label={label}
                            rows={step === 2 ? 2 : 6}
                            text={parts[i]}
                            change={(text) => {
                                const next = parts.with(i, text);
                                if (step === 2) edit({ brief: next });
                                else update({ plot: { ...p.plot, [step]: next } });
                            }}
                        />
                    </section>
                ))
            )}
        </>
    );
}

function Fields({ labels, notes, change }: { labels: string[]; notes: Notes; change: (notes: Notes) => void }) {
    return labels.map((label) => (
        <Writing
            key={label}
            label={label}
            rows={label === 'Narrative' || label === 'Scene plan' ? 12 : 2}
            text={notes[label] ?? ''}
            change={(text) => change({ ...notes, [label]: text })}
        />
    ));
}

export function Characters({
    p,
    character,
    step,
    select,
    update,
    edit,
    remove,
    revision,
}: EditorProps & {
    character?: Character;
    select: (id: string) => void;
    remove: (id: string) => void;
    revision?: number;
}) {
    function add(name: string, id: string) {
        const next = {
            id,
            name,
            role: '',
            arc_summary: '',
            motivation: '',
            objective: '',
            opposition: '',
            transformation: '',
            personal_synopsis: '',
        };
        edit({ characters: [...p.characters, next] });
        select(id);
    }
    function revise(change: Partial<Character>) {
        edit({ characters: p.characters.map((item) => (item === character ? { ...item, ...change } : item)) });
    }
    return (
        <>
            <div className="row">
                {p.characters.map((c) => (
                    <button
                        className="outline-btn"
                        key={c.id}
                        aria-current={c === character}
                        onClick={() => select(c.id)}
                    >
                        {p.labels.get(c.id)}
                    </button>
                ))}
                <CreateButton title="Add character" label="Character name" create={add} />
            </div>
            {character ? (
                <section className="paper grid gap-3" key={character.id}>
                    <label>
                        Name
                        <input
                            required
                            aria-invalid={blankName(character.name)}
                            value={character.name}
                            onChange={(e) => revise({ name: e.target.value })}
                        />
                    </label>
                    {step === 3 ? (
                        worksheetKeys.map((key) => (
                            <Writing
                                key={key}
                                label={worksheet[key]}
                                rows={key === 'personal_synopsis' ? 5 : 2}
                                text={character[key]}
                                change={(value) => revise({ [key]: value })}
                            />
                        ))
                    ) : (
                        <Fields
                            labels={step === 5 ? ['Narrative'] : profile}
                            notes={p.writing[character.id]?.notes ?? {}}
                            change={(notes) => {
                                const writing = { ...p.writing };
                                if (Object.values(notes).some(Boolean))
                                    writing[character.id] = { label: p.labels.get(character.id)!, notes };
                                else delete writing[character.id];
                                update({ writing });
                            }}
                        />
                    )}
                    <fieldset disabled={!revision}>
                        <DeleteButton
                            key={revision}
                            label="Delete character"
                            message={`Delete ${p.labels.get(character.id)} and their saved worksheet? This also removes their temporary narrative and profile and clears their viewpoint assignments. All scenes and plans will stay.`}
                            remove={() => remove(character.id)}
                        />
                    </fieldset>
                </section>
            ) : (
                <p className="paper">Add a character to start a worksheet, narrative or profile.</p>
            )}
        </>
    );
}

type SceneProps = EditorProps & { current?: Scene; select: (id: string) => void };
export function Scenes({ p, step, current, select, update, go }: SceneProps) {
    const { scenes } = p;
    const [editing, setEditing] = useState('');
    const [compact, setCompact] = useState(false);
    function insert(index: number, copy?: Scene) {
        const id = crypto.randomUUID();
        const next = copy ? { ...copy, id } : scene(id);
        update({ scenes: scenes.toSpliced(index, 0, next) });
        select(id);
        setEditing(id);
    }
    function move(from: number, to: number) {
        if (current) select(current.id);
        update({ scenes: scenes.toSpliced(from, 1).toSpliced(to, 0, scenes[from]) });
    }
    function edit(s: Scene, change: Partial<Scene>) {
        update({ scenes: scenes.map((item) => (item === s ? { ...item, ...change } : item)) });
    }
    if (step === 9)
        return current ? (
            <>
                <label>
                    Scene
                    <select value={current.id} onChange={(e) => select(e.target.value)}>
                        {scenes.map((s, i) => (
                            <option key={s.id} value={s.id}>
                                {i + 1}. {s.title || 'Untitled scene'}
                            </option>
                        ))}
                    </select>
                </label>
                <section className="paper grid gap-3" key={current.id}>
                    <p className="muted">
                        Chapter: {current.chapter || 'Unassigned'} · Viewpoint:{' '}
                        {current.pov ? (p.labels.get(current.pov) ?? 'Unavailable') : 'Unassigned'}
                    </p>
                    <p className="whitespace-pre-wrap">{current.summary || 'No summary yet.'}</p>
                    <Fields labels={details} notes={current.notes} change={(notes) => edit(current, { notes })} />
                </section>
            </>
        ) : (
            <div className="paper">
                No scenes yet.{' '}
                <button className="link" onClick={() => go(8)}>
                    Open scene outline
                </button>
            </div>
        );
    return (
        <>
            <div className="row justify-between">
                <p className="muted">
                    {scenes.length} scenes · {scenes.reduce((total, s) => total + Number(s.target), 0).toLocaleString()}{' '}
                    target words
                </p>
                <div className="row">
                    {scenes.length > 0 && (
                        <button className="outline-btn" onClick={() => setCompact(!compact)}>
                            {compact ? 'Expanded cards' : 'Compact list'}
                        </button>
                    )}
                    <button className="primary" onClick={() => insert(scenes.length)}>
                        + Add scene
                    </button>
                </div>
            </div>
            {scenes.map((s, i) => (
                <section
                    className={compact && editing !== s.id ? 'paper grid gap-1.5 py-2.5 sm:py-3' : 'paper grid gap-4'}
                    key={s.id}
                >
                    <div className="row justify-between">
                        <h2>
                            {i + 1}. {s.title || 'Untitled scene'}
                        </h2>
                        <div className="row">
                            <button
                                className="outline-btn"
                                aria-expanded={editing === s.id}
                                onClick={() => {
                                    select(s.id);
                                    setEditing(editing === s.id ? '' : s.id);
                                }}
                            >
                                {editing === s.id ? 'Done' : 'Edit'}
                            </button>
                            <button
                                className="outline-btn"
                                disabled={!i}
                                aria-label="Move up"
                                onClick={() => move(i, i - 1)}
                            >
                                ↑
                            </button>
                            <button
                                className="outline-btn"
                                disabled={i === scenes.length - 1}
                                aria-label="Move down"
                                onClick={() => move(i, i + 1)}
                            >
                                ↓
                            </button>
                            <button
                                className="link"
                                onClick={() => {
                                    select(s.id);
                                    go(9);
                                }}
                            >
                                Open plan ↗
                            </button>
                        </div>
                    </div>
                    {editing !== s.id ? (
                        <div className="grid gap-2">
                            <p className="muted">
                                Chapter {s.chapter || 'unassigned'} ·{' '}
                                {s.pov ? (p.labels.get(s.pov) ?? 'Viewpoint unavailable') : 'No viewpoint'} ·{' '}
                                {s.target ? `${s.target} words` : 'No target'}
                            </p>
                            {!compact && <p className="whitespace-pre-wrap">{s.summary || 'No summary yet.'}</p>}
                        </div>
                    ) : (
                        <>
                            <label>
                                Title
                                <input autoFocus value={s.title} onChange={(e) => edit(s, { title: e.target.value })} />
                            </label>
                            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                                <label className="max-sm:col-span-2">
                                    Position
                                    <select value={i + 1} onChange={(e) => move(i, Number(e.target.value) - 1)}>
                                        {scenes.map((item, pos) => (
                                            <option key={item.id} value={pos + 1}>
                                                {pos + 1} of {scenes.length}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <label className="max-sm:col-span-2">
                                    Viewpoint
                                    <IdentitySelect
                                        label={s.pov ? (p.labels.get(s.pov) ?? 'Unavailable') : 'Unassigned'}
                                    >
                                        <select value={s.pov} onChange={(e) => edit(s, { pov: e.target.value })}>
                                            <option value="">Unassigned</option>
                                            {s.pov && !p.labels.has(s.pov) && (
                                                <option disabled value={s.pov}>
                                                    Unavailable
                                                </option>
                                            )}
                                            {p.characters.map((c) => (
                                                <option key={c.id} value={c.id}>
                                                    {p.labels.get(c.id)}
                                                </option>
                                            ))}
                                        </select>
                                    </IdentitySelect>
                                </label>
                                <label>
                                    Chapter
                                    <input value={s.chapter} onChange={(e) => edit(s, { chapter: e.target.value })} />
                                </label>
                                <label>
                                    Target words
                                    <input
                                        inputMode="numeric"
                                        value={s.target}
                                        onChange={(e) => {
                                            if (/^\d*$/.test(e.target.value)) edit(s, { target: e.target.value });
                                        }}
                                    />
                                </label>
                            </div>
                            <label>
                                Summary
                                <textarea
                                    rows={2}
                                    value={s.summary}
                                    onChange={(e) => edit(s, { summary: e.target.value })}
                                />
                            </label>
                            <div className="row">
                                <button className="link" onClick={() => insert(i + 1)}>
                                    Insert after
                                </button>
                                <button className="link" onClick={() => insert(i + 1, s)}>
                                    Duplicate
                                </button>
                                <DeleteButton
                                    label="Delete"
                                    message="Delete this scene and its plan?"
                                    remove={() => update({ scenes: scenes.filter((item) => item !== s) })}
                                />
                            </div>
                        </>
                    )}
                </section>
            ))}
        </>
    );
}

export function Reference({
    p,
    step,
    go,
    character,
    current,
}: EditorProps & { character?: Character; current?: Scene }) {
    const source = step === 3 ? 2 : step - 2;
    return (
        <div className="grid gap-5">
            <h2 className="kicker">{step <= 0 ? 'Project details' : 'Reference'}</h2>
            {step <= 0 && (
                <>
                    {['Author', 'Genre', 'Target words', 'Notes'].map((key) => (
                        <div key={key}>
                            <div className="muted mb-1">{key}</div>
                            <p className="whitespace-pre-wrap">{p.metadata[key] || 'Not set'}</p>
                        </div>
                    ))}
                    <button className="link text-left" onClick={() => go(step === 0 ? -1 : 0)}>
                        {step === 0 ? 'Edit project settings' : 'Back to overview'} ↗
                    </button>
                </>
            )}
            {step === 1 && (
                <>
                    <h2>Find the stakes</h2>
                    <p>Who has to act? What do they risk if they fail? Try reading your sentence aloud.</p>
                </>
            )}
            {(step === 2 || step === 3) && (
                <>
                    <button className="link text-left" onClick={() => go(1)}>
                        Story premise ↗
                    </button>
                    <p className="whitespace-pre-wrap">{p.premise || 'No premise yet.'}</p>
                </>
            )}
            {[3, 4, 6, 8].includes(step) && (
                <>
                    <button className="link text-left" onClick={() => go(source)}>
                        {steps[source - 1]} ↗
                    </button>
                    {sections.map((label, i) => (
                        <div key={label}>
                            <strong>{label}</strong>
                            <p className="mt-1 whitespace-pre-wrap">{plotParts(p, source)[i] || 'No text yet.'}</p>
                        </div>
                    ))}
                </>
            )}
            {(step === 5 || step === 7) && character && (
                <>
                    <h2>{p.labels.get(character.id)}</h2>
                    {worksheetKeys.map((key) => (
                        <div key={key}>
                            <strong>{worksheet[key]}</strong>
                            <p className="whitespace-pre-wrap">{character[key] || 'Not set'}</p>
                        </div>
                    ))}
                    {step === 7 && (
                        <div>
                            <strong>Narrative</strong>
                            <p className="whitespace-pre-wrap">
                                {p.writing[character.id]?.notes.Narrative || 'Not set'}
                            </p>
                        </div>
                    )}
                </>
            )}
            {step === 9 && current && (
                <>
                    <h2>{current.title || 'Untitled scene'}</h2>
                    <p className="whitespace-pre-wrap">{current.summary || 'No summary yet.'}</p>
                    <button className="link text-left" onClick={() => go(8)}>
                        Edit outline ↗
                    </button>
                </>
            )}
            {(step <= 0 || step === 10) && (
                <div className="grid gap-3 border-t pt-5">
                    <h2 className="kicker">In this project</h2>
                    <button className="link text-left" onClick={() => go(3)}>
                        {p.characters.length} characters ↗
                    </button>
                    <button className="link text-left" onClick={() => go(8)}>
                        {p.scenes.length} scenes ↗
                    </button>
                </div>
            )}
        </div>
    );
}

export function Handoff({ p, go }: EditorProps) {
    return (
        <>
            <section className="paper grid gap-3">
                <h2>{p.title}</h2>
                <p>Use whatever you have, even if some steps are unfinished or skipped.</p>
                {steps.slice(0, 9).map((label, i) => (
                    <button key={label} className="row justify-between text-left" onClick={() => go(i + 1)}>
                        {label}
                        <span className="muted">{p.progress[i]} ↗</span>
                    </button>
                ))}
            </section>
            <section className="paper grid gap-3">
                <h2>Export and restore</h2>
                <p className="muted">Format preview only. Downloads and import are unavailable in this demo.</p>
                {[
                    'JSON · Complete project backup',
                    'Markdown · Full plan or selected material',
                    'CSV · Ordered scene outline',
                    'Import JSON as a new project',
                ].map((label) => (
                    <button key={label} className="outline-btn text-left" disabled>
                        {label}
                    </button>
                ))}
            </section>
        </>
    );
}
