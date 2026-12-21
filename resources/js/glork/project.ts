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
export function project(id: string, title: string) {
    return {
        id,
        title,
        metadata: {} as Notes,
        premise: '',
        plot: { 2: sections.map(() => ''), 4: sections.map(() => ''), 6: sections.map(() => '') } as Record<
            number,
            string[]
        >,
        characters: [] as Character[],
        scenes: [] as Scene[],
        progress: steps.map(() => statuses[0]),
        archived: false,
    };
}
export type Project = ReturnType<typeof project>;
export type EditorProps = {
    p: Project;
    update: (change: Partial<Project>) => void;
    step: number;
    go: (step: number) => void;
};
export function demoProjects() {
    const harbor = project('harbor', 'Red Harbor');
    harbor.metadata = {
        Author: 'Alex Reed',
        Genre: 'Mystery',
        'Target words': '85000',
        Notes: 'A coastal mystery set during the last week of the fishing season.',
    };
    harbor.premise = 'A lighthouse keeper must prove her brother is alive before the town buries an empty coffin.';
    harbor.progress.splice(0, 4, 'Complete', 'Complete', 'In progress', 'In progress');
    harbor.plot[2] = [
        'Mara keeps the light at Red Harbor, where her brother vanished in a storm.',
        'His boat slips back into port with a fresh log entry in his hand.',
        'The harbor master admits he saw the boat leave after the search ended.',
        'Mara follows a signal to the old quarantine station and finds her brother trapped inside.',
        'She brings him home as the funeral bells begin to ring.',
    ];
    harbor.characters = [
        {
            id: 'mara',
            name: 'Mara Quinn',
            notes: {
                Role: 'Lighthouse keeper',
                Objective: 'Find her brother before the funeral.',
                Opposition: 'The harbor master has closed the channel.',
            },
        },
        { id: 'jonah', name: 'Jonah Quinn', notes: { Role: 'Missing sailor' } },
    ];
    harbor.scenes = [
        {
            ...scene('watch'),
            title: 'The last watch',
            summary: 'Mara sees a familiar hull in the fog.',
            pov: 'mara',
            chapter: '1',
            target: '1200',
        },
        {
            ...scene('log'),
            title: 'The logbook',
            summary: 'A fresh entry changes the search.',
            chapter: '1',
            pov: 'mara',
            target: '900',
        },
    ];
    return [harbor, project('orchard', 'Clockwork Orchard'), project('glass', 'Glass Saints')];
}
