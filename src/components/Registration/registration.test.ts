import { describe, expect, it } from 'vite-plus/test';
import { shippedJourneys, type Journey } from '../Journeys/journey';
import {
    addableSteps,
    asOneFlow,
    registrationHints,
    withFinder,
    canDeleteProcess,
    createProcess,
    defaultProcessOf,
    deleteProcess,
    findLink,
    findProcess,
    linksOfMail,
    processOfLink,
    processOfTopic,
    prepareForSave,
    processesOf,
    removeLink,
    runEveryTopic,
    saveLink,
    setTopicOffered,
    setTopicProcess,
} from './registration';

const topics = [
    { id: 1, name: 'Alkohol' },
    { id: 2, name: 'Cannabis' },
    { id: 3, name: 'Glücksspiel' },
];

const shipped = (): Journey[] => shippedJourneys(topics);
const standardId = 'standard-AGENCY_COUNSELLING';

describe('registration processes', () => {
    it('runs every topic through the standard process at first', () => {
        const journeys = shipped();
        expect(processesOf(journeys).map((process) => process.id)).toEqual([standardId]);
        expect(topics.every((topic) => processOfTopic(journeys, topic.id)?.id === standardId)).toBe(true);
    });

    it('takes a topic out of the registration and back into the default process', () => {
        const without = setTopicOffered(shipped(), 2, false);
        expect(processOfTopic(without, 2)).toBeUndefined();
        expect(processOfTopic(setTopicOffered(without, 2, true), 2)?.id).toBe(standardId);
    });

    it('creates a process as a copy and moves a topic into it', () => {
        const created = createProcess(shipped(), standardId, 'u25', 'U25');
        const copy = findProcess(created, 'u25')!;
        expect(copy.name).toBe('U25');
        expect(copy.phases.departure).toHaveLength(defaultProcessOf(created)!.phases.departure.length);
        expect(copy.routes).toEqual({ registration: [], links: [] });
        const moved = setTopicProcess(created, 3, 'u25');
        expect(processOfTopic(moved, 3)?.id).toBe('u25');
        expect(processOfTopic(moved, 1)?.id).toBe(standardId);
    });

    it('deletes only unused processes other than the default', () => {
        const created = setTopicProcess(createProcess(shipped(), standardId, 'u25', 'U25'), 3, 'u25');
        expect(canDeleteProcess(created, findProcess(created, 'u25')!)).toBe(false);
        expect(deleteProcess(created, standardId)).toBe(created);
        const freed = setTopicProcess(created, 3, standardId);
        expect(findProcess(deleteProcess(freed, 'u25'), 'u25')).toBeUndefined();
    });

    it('adds, moves and removes a link, keeping its slug', () => {
        const created = createProcess(shipped(), standardId, 'u25', 'U25');
        const added = saveLink(
            created,
            { id: 'l1', name: 'Gryffindor', topicIds: [1], slug: 'gryffindor' },
            standardId,
        );
        const moved = saveLink(added, { id: 'l1', name: 'Gryffindor-Turm', topicIds: [1, 2], agencyId: 4 }, 'u25');
        expect(processOfLink(moved, 'l1')?.id).toBe('u25');
        expect(findLink(moved, 'l1')).toEqual({
            id: 'l1',
            name: 'Gryffindor-Turm',
            topicIds: [1, 2],
            agencyId: 4,
            slug: 'gryffindor',
        });
        expect(linksOfMail(removeLink(moved, 'l1'))).toEqual([]);
    });

    it('offers a question and the platform steps taken out before', () => {
        const process = defaultProcessOf(shipped())!;
        const withoutPostcode = {
            ...process,
            phases: {
                ...process.phases,
                departure: process.phases.departure.filter((step) => step.core !== 'postcode'),
            },
        };
        expect(addableSteps(process)).toContainEqual({ kind: 'question' });
        expect(addableSteps(process)).not.toContainEqual({ kind: 'core', core: 'postcode' });
        // The postcode is asked by "Beratungsstelle finden" or "Postleitzahl (Statistik)" now.
        expect(addableSteps(withoutPostcode)).not.toContainEqual({ kind: 'core', core: 'postcode' });
        expect(addableSteps(withoutPostcode)).toContainEqual({ kind: 'core', core: 'postcodeStats' });
    });
});

describe('copies the server accepts', () => {
    it('gives a copy only ids within the server pattern, its pages following its steps', () => {
        const id = 'new:journey-abcdefgh-12';
        const copy = findProcess(createProcess(shipped(), standardId, id, 'Kopie'), id)!;
        const ids = [
            ...(['departure', 'flight', 'arrival'] as const).flatMap((phase) =>
                copy.phases[phase].flatMap((step) => [
                    step.id,
                    ...(step.questions ?? []).map((entry) => entry.id),
                    ...(step.ratings ?? []).map((entry) => entry.id),
                    ...(step.aspects ?? []).map((entry) => entry.id),
                ]),
            ),
        ];
        expect(ids.every((entry) => /^[A-Za-z0-9:._@-]{1,64}$/.test(entry))).toBe(true);
        const stepIds = new Set(copy.phases.departure.map((step) => step.id));
        expect(copy.pages?.flatMap((page) => page.stepIds).every((stepId) => stepIds.has(stepId))).toBe(true);
    });
});

describe('saving a moved topic', () => {
    it('saves the process that gives the topic up before the one that takes it', () => {
        const stored = createProcess(shipped(), standardId, 'u25', 'U25');
        const moved = setTopicProcess(stored, 3, 'u25');
        const order = prepareForSave([...moved].reverse(), stored).map((journey) => journey.id);
        expect(order.indexOf(standardId)).toBeLessThan(order.indexOf('u25'));
    });

    it('saves the process that gives a link up before the one that takes it', () => {
        const stored = saveLink(
            createProcess(shipped(), standardId, 'u25', 'U25'),
            { id: 'l1', name: 'L', topicIds: [], slug: 'l' },
            standardId,
        );
        const moved = saveLink(stored, findLink(stored, 'l1')!, 'u25');
        const order = prepareForSave([...moved].reverse(), stored).map((journey) => journey.id);
        expect(order.indexOf(standardId)).toBeLessThan(order.indexOf('u25'));
    });

    it('makes one process run every topic, the others letting go even of topics no longer offered', () => {
        const [standard] = shippedJourneys([{ id: 1, name: 'a' }]);
        const other = { ...standard, id: 'other', routes: { registration: [18], links: [] } };
        const next = runEveryTopic(
            [{ ...standard, routes: { registration: [1, 2], links: [] } }, other],
            standard.id,
            [21, 22],
        );
        expect(findProcess(next, standard.id)?.routes.registration).toEqual([21, 22]);
        expect(findProcess(next, 'other')?.routes.registration).toEqual([]);
    });

    it('folds other processes into the one registration flow', () => {
        const [standard] = shippedJourneys([{ id: 1, name: 'a' }]);
        const link = { id: 'l1', name: 'Link', slug: 'link', topicIds: [18] };
        const other = { ...standard, id: 'other', number: 9, routes: { registration: [18], links: [link] } };
        const flow = { ...standard, routes: { registration: [1], links: [] } };
        const next = asOneFlow([flow, other], standard.id, [21, 22]);
        expect(findProcess(next, standard.id)?.routes).toEqual({ registration: [21, 22], links: [link] });
        expect(findProcess(next, 'other')?.routes).toEqual({ registration: [], links: [] });
        expect(asOneFlow(next, standard.id, [21, 22])).toEqual(next);
    });

    it('turns the stored postcode and centre pair into "Beratungsstelle finden"', () => {
        const process = defaultProcessOf(shipped())!;
        const found = withFinder(process);
        expect(found.phases.departure.map((step) => step.core)).not.toContain('postcode');
        expect(found.phases.departure.map((step) => step.core)).toContain('agency');
        expect(withFinder(found)).toBe(found);
    });

    it('says what the registration lacks without refusing it', () => {
        const process = withFinder(defaultProcessOf(shipped())!);
        expect(registrationHints(process)).toEqual(['noStatsPostcode']);
        const listOnly = {
            ...process,
            phases: {
                ...process.phases,
                departure: process.phases.departure.filter((step) => step.core !== 'agency'),
            },
        };
        expect(registrationHints(listOnly)).toEqual(['noCentre', 'noStatsPostcode']);
    });
});
