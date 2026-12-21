import { useRef, useState } from 'react';

export function CreateButton({
    title,
    label,
    create,
}: {
    title: string;
    label: string;
    create: (name: string) => void;
}) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [value, setValue] = useState('');
    function submit() {
        if (value.trim()) {
            dialog.current?.close();
            create(value.trim());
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
                onClose={() => setValue('')}
            >
                <h2>{title}</h2>
                <label className="my-4">
                    {label}
                    <input
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                            e.preventDefault();
                            submit();
                        }}
                        autoFocus
                    />
                </label>
                <div className="row justify-end">
                    <button onClick={() => dialog.current?.close()}>Cancel</button>
                    <button className="primary disabled:bg-stone-100" disabled={!value.trim()} onClick={submit}>
                        Create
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
