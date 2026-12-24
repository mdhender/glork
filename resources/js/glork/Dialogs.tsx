import { useRef, useState } from 'react';
import { blankName } from './project';

export function CreateButton({
    title,
    label,
    create,
}: {
    title: string;
    label: string;
    create: (name: string, id: string) => void | Promise<string | undefined>;
}) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [retryId, setRetryId] = useState<string>();
    const [value, setValue] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function submit() {
        if (blankName(value) || busy) return;
        setBusy(true);
        setError('');
        let id = retryId;
        try {
            id ??= crypto.randomUUID();
            const validationError = await create(value.trim().normalize(), id);
            if (validationError) {
                setError(validationError);
                return;
            }
            dialog.current?.close();
        } catch {
            if (!id) {
                setError('Open Glork on localhost or over HTTPS to create an item.');
                return;
            }
            setRetryId(id);
            setError(
                'Could not confirm creation. Retry with the original title, or cancel and check Projects before starting another project.',
            );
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
                    setRetryId(undefined);
                    setValue('');
                    setError('');
                }}
            >
                <h2>{title}</h2>
                <label className="my-4">
                    {label}
                    <input
                        disabled={busy}
                        readOnly={!!retryId}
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
                    <button className="primary" disabled={busy || blankName(value)} onClick={() => void submit()}>
                        {busy ? 'Creating…' : retryId ? 'Retry' : 'Create'}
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
