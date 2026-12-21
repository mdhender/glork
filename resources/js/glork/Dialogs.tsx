import { useRef, useState } from 'react';

export function CreateButton({
    title,
    label,
    create,
}: {
    title: string;
    label: string;
    create: (name: string, id: string) => void | Promise<void>;
}) {
    const dialog = useRef<HTMLDialogElement>(null);
    const creationId = useRef<string | null>(null);
    const [value, setValue] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function submit() {
        if (!value.trim() || busy) return;
        setBusy(true);
        setError('');
        try {
            creationId.current ??= crypto.randomUUID();
            await create(value.trim(), creationId.current);
            dialog.current?.close();
        } catch {
            setError('Could not confirm creation. Check the name and connection, then try again.');
        } finally {
            setBusy(false);
        }
    }
    return (
        <>
            <button className="primary" onClick={() => dialog.current?.showModal()}>
                + {title}
            </button>
            <dialog
                ref={dialog}
                className="paper m-auto w-96 backdrop:bg-teal-950/30"
                aria-label={title}
                onCancel={(e) => {
                    if (busy) e.preventDefault();
                }}
                onClose={() => {
                    creationId.current = null;
                    setValue('');
                    setError('');
                }}
            >
                <h2>{title}</h2>
                <label className="my-4">
                    {label}
                    <input
                        disabled={busy}
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                            e.preventDefault();
                            void submit();
                        }}
                        autoFocus
                    />
                </label>
                {error && (
                    <p role="alert" className="mb-3 text-red-800">
                        {error}
                    </p>
                )}
                <div className="row justify-end">
                    <button disabled={busy} onClick={() => dialog.current?.close()}>
                        Cancel
                    </button>
                    <button className="primary" disabled={busy || !value.trim()} onClick={() => void submit()}>
                        {busy ? 'Creating…' : 'Create'}
                    </button>
                </div>
            </dialog>
        </>
    );
}

export function DeleteButton({ label, message, remove }: { label: string; message: string; remove: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    return (
        <>
            <button className="danger justify-self-start" onClick={() => dialog.current?.showModal()}>
                {label}
            </button>
            <dialog ref={dialog} className="paper m-auto w-96 backdrop:bg-teal-950/30" aria-label={label}>
                <h2>{label}</h2>
                <p className="my-4">{message}</p>
                <div className="row justify-end">
                    <button autoFocus className="outline-btn" onClick={() => dialog.current?.close()}>
                        Cancel
                    </button>
                    <button
                        className="danger"
                        onClick={() => {
                            dialog.current?.close();
                            remove();
                        }}
                    >
                        Confirm deletion
                    </button>
                </div>
            </dialog>
        </>
    );
}
