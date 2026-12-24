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
    'First major turning point',
    'Second major turning point',
    'Third major turning point',
    'Resolution',
];
export const statuses = ['Not started', 'In progress', 'Complete', 'Skipped'];
export const worksheet = {
    role: 'Role',
    arc_summary: 'Arc summary',
    motivation: 'Motivation',
    objective: 'Objective',
    opposition: 'Opposition',
    transformation: 'Transformation',
    personal_synopsis: 'Personal synopsis',
};
export const worksheetKeys = Object.keys(worksheet) as (keyof typeof worksheet)[];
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
export type Character = { id: string; name: string } & Record<keyof typeof worksheet, string>;
// Mirrors the server: an identifier needs a visible letter or digit.
export function blankName(name: string) {
    return !/[\p{L}\p{N}]/u.test(name.replace(/\p{Default_Ignorable_Code_Point}/gu, ''));
}
export function displayName(name: string) {
    return name
        .replace(/\p{White_Space}+/gu, ' ')
        .trim()
        .normalize();
}
// Ignore formatting for comparison only. Joiners can be meaningful in the displayed spelling.
export function nameKey(name: string) {
    return displayName(
        name.replace(/\p{White_Space}+/gu, ' ').replace(/[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]/gu, ''),
    );
}
const reservedLabels = new Set(['Unassigned', 'No viewpoint', 'Unavailable', 'Viewpoint unavailable']);
export function characterLabels(characters: Pick<Character, 'id' | 'name'>[]) {
    const groups = Map.groupBy(characters, (c) => nameKey(c.name) || 'Name required');
    const labels = new Map<string, string>();
    for (const [name, group] of groups) {
        let number = 0;
        for (const c of group) {
            const spelling = blankName(c.name) ? 'Name required' : displayName(c.name);
            let label = spelling;
            if (group.length > 1 || reservedLabels.has(name)) {
                // A writer can use a numbered label as a literal name.
                do {
                    label = `${spelling} (${++number})`;
                } while (groups.has(nameKey(label)));
            }
            labels.set(c.id, label);
        }
    }
    return labels;
}
export function scene(id: string) {
    return { id, title: '', summary: '', chapter: '', pov: '', target: '', notes: {} as Notes };
}
export type Scene = ReturnType<typeof scene>;
export type Summary = { id: number; title: string; archived: boolean; version: number };
export type SavedProject = Summary & {
    characters: Character[];
    premise: string;
    initial_situation: string;
    first_turn: string;
    second_turn: string;
    third_turn: string;
    resolution: string;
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
        characters: p.characters,
        title: p.title,
        premise: p.premise,
        brief: [p.initial_situation, p.first_turn, p.second_turn, p.third_turn, p.resolution],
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
        plot: { 4: sections.map(() => ''), 6: sections.map(() => '') } as Record<number, string[]>,
        writing: {} as Record<string, { label: string; notes: Notes }>,
        scenes: [] as Scene[],
    };
}
export type Draft = ReturnType<typeof draft>;
export type Project = Fields & Draft & { labels: Map<string, string> };
export function plotParts(p: Project, step: number) {
    return step === 2 ? p.brief : p.plot[step];
}
export function synopsis(parts: string[]) {
    return parts.filter(Boolean).join(' ');
}
export type EditorProps = {
    p: Project;
    update: (change: Partial<Draft>) => void;
    edit: (change: Partial<Fields>) => void;
    step: number;
    go: (step: number) => void;
};
