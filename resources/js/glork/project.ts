export const steps = [
    'Story premise',
    'Brief synopsis',
    'Character foundations',
    'Short synopsis',
    'Character narratives',
    'Extended synopsis',
    'Character profiles',
    'Scene outline',
    'Detailed scene plans',
    'Manuscript handoff',
];
export const subjects = { Overview: [0], Plot: [1, 2, 4, 6], Characters: [3, 5, 7], Scenes: [8, 9], Handoff: [10] };
export const sections = [
    'Initial situation',
    'First turning point',
    'Second turning point',
    'Third turning point',
    'Resolution',
];
export const statuses = ['Not started', 'In progress', 'Complete', 'Skipped'];
export const worksheet = [
    'Role',
    'Arc summary',
    'Motivation',
    'Objective',
    'Opposition',
    'Transformation',
    'Personal synopsis',
];
export const profile = [
    'Aliases',
    'Age or birth date',
    'Appearance',
    'History',
    'Family and relationships',
    'Occupation and abilities',
    'Personality',
    'Beliefs and values',
    'Strengths and weaknesses',
    'Fears',
    'Habits',
    'Internal and external objectives',
    'Personal development',
    'Notes',
];
export const details = ['Scene plan', 'Objective', 'Opposition', 'Outcome', 'Dialogue ideas', 'Notes'];
export type Notes = Record<string, string>;
export type Character = { id: string; name: string; notes: Notes };
export function scene(id: string) {
    return { id, title: '', summary: '', chapter: '', pov: '', target: '', notes: {} as Notes };
}
export type Scene = ReturnType<typeof scene>;
export type Summary = { id: number; title: string; archived: boolean; version: number };
export type SavedProject = Summary & {
    author: string;
    genre: string;
    target_words: number | null;
    notes: string;
    progress: string[];
    created_at: string;
    updated_at: string;
};
export function fields(p: SavedProject) {
    return {
        title: p.title,
        archived: p.archived,
        progress: p.progress,
        metadata: {
            Author: p.author,
            Genre: p.genre,
            'Target words': p.target_words?.toString() ?? '',
            Notes: p.notes,
        } as Notes,
    };
}
export type Fields = ReturnType<typeof fields>;
export function draft() {
    return {
        premise: '',
        plot: { 2: sections.map(() => ''), 4: sections.map(() => ''), 6: sections.map(() => '') } as Record<
            number,
            string[]
        >,
        characters: [] as Character[],
        scenes: [] as Scene[],
    };
}
export type Draft = ReturnType<typeof draft>;
export type Project = Fields & Draft;
export type EditorProps = {
    p: Project;
    update: (change: Partial<Draft>) => void;
    edit: (change: Partial<Fields>) => void;
    step: number;
    go: (step: number) => void;
};
