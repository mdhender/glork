import { Link } from '@inertiajs/react';
import { WorkspaceLayout } from '../glork/Workspace';

interface Props {
    error: {
        status: number;
        message: string;
    };
}

export default function Error({ error }: Props) {
    return (
        <>
            <div className="flex min-h-screen items-center justify-center bg-white px-6 text-[#1b1b18]">
                <main className="flex flex-wrap items-center justify-center gap-4 text-[#706f6c]">
                    <span className="border-r border-[#1b1b18]/10 pr-4 text-lg font-medium text-[#1b1b18]">
                        {error.status}
                    </span>
                    <p className="text-sm">{error.message}</p>
                    <Link href="/" className="w-full text-center text-sm font-semibold text-teal-800 hover:underline">
                        Projects
                    </Link>
                </main>
            </div>
        </>
    );
}

Error.layout = WorkspaceLayout;
