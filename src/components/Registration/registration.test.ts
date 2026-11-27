import { describe, expect, it } from 'vite-plus/test';
import { shippedJourneys, type Journey } from '../Journeys/journey';
import {
    addableSteps,
    backToDefaultQuestions,
    defaultJourneyOf,
    findLink,
    giveOwnQuestions,
    isOffered,
    journeyOfEntry,
    linksOfMail,
    removeLink,
    saveLink,
    setTopicOffered,
    sharingWith,
    unusedJourneys,
    withoutUnused,
} from './registration';

const topics = [
    { id: 1, name: 'Alkohol' },
    { id: 2, name: 'Cannabis' },
    { id: 3, name: 'Glücksspiel' },
];

const shipped = (): Journey[] => shippedJourneys(topics);
const standardId = 'standard-AGENCY_COUNSELLING';

describe('registration entry points', () => {
    it('runs every topic through the standard journey at first', () => {
        const journeys = shipped();
        expect(defaultJourneyOf(journeys)?.id).toBe(standardId);
        expect(topics.every((topic) => isOffered(journeys, topic.id))).toBe(true);
        expect(sharingWith(journeys, { kind: 'topic', topicId: 1 })).toEqual([
            { kind: 'topic', topicId: 2 },
            { kind: 'topic', topicId: 3 },
        ]);
    });

    it('takes a topic out of the registration and back in', () => {
        const without = setTopicOffered(shipped(), 2, false);
        expect(isOffered(without, 2)).toBe(false);
        expect(isOffered(setTopicOffered(without, 2, true), 2)).toBe(true);
    });

    it('gives a topic questions of its own without touching the others', () => {
        const journeys = giveOwnQuestions(shipped(), { kind: 'topic', topicId: 3 }, 'own-3', 'Glücksspiel');
        const own = journeyOfEntry(journeys, { kind: 'topic', topicId: 3 });
        expect(own?.id).toBe('own-3');
        expect(own?.phases.departure).toHaveLength(defaultJourneyOf(journeys)!.phases.departure.length);
        expect(own?.phases.departure.every((step) => step.id.startsWith('own-3:'))).toBe(true);
        expect(sharingWith(journeys, { kind: 'topic', topicId: 3 })).toEqual([]);
        expect(journeyOfEntry(journeys, { kind: 'topic', topicId: 1 })?.id).toBe(standardId);
    });

    it('drops a copy once its entry point asks the default questions again', () => {
        const own = giveOwnQuestions(shipped(), { kind: 'topic', topicId: 3 }, 'own-3', 'Glücksspiel');
        const back = backToDefaultQuestions(own, { kind: 'topic', topicId: 3 });
        expect(unusedJourneys(back).map((journey) => journey.id)).toEqual(['own-3']);
        expect(withoutUnused(back).some((journey) => journey.id === 'own-3')).toBe(false);
        expect(unusedJourneys(shipped())).toEqual([]);
    });

    it('adds, edits and removes a link, keeping its slug', () => {
        const added = saveLink(shipped(), { id: 'l1', name: 'Gryffindor', topicIds: [1] });
        expect(journeyOfEntry(added, { kind: 'link', linkId: 'l1' })?.id).toBe(standardId);
        const slugged = added.map((journey) => ({
            ...journey,
            routes: {
                ...journey.routes,
                links: journey.routes.links.map((link) => ({ ...link, slug: 'gryffindor' })),
            },
        }));
        const renamed = saveLink(slugged, { id: 'l1', name: 'Gryffindor-Turm', topicIds: [1, 2], agencyId: 4 });
        expect(findLink(renamed, 'l1')).toEqual({
            id: 'l1',
            name: 'Gryffindor-Turm',
            topicIds: [1, 2],
            agencyId: 4,
            slug: 'gryffindor',
        });
        expect(linksOfMail(removeLink(renamed, 'l1'))).toEqual([]);
    });

    it('moves a link to a copy of its own', () => {
        const added = saveLink(shipped(), { id: 'l1', name: 'U25', topicIds: [1] });
        const own = giveOwnQuestions(added, { kind: 'link', linkId: 'l1' }, 'own-l1', 'U25');
        expect(journeyOfEntry(own, { kind: 'link', linkId: 'l1' })?.id).toBe('own-l1');
        expect(defaultJourneyOf(own)?.routes.links).toEqual([]);
    });

    it('offers a question and the platform steps taken out before', () => {
        const journey = defaultJourneyOf(shipped())!;
        const withoutPostcode = {
            ...journey,
            phases: {
                ...journey.phases,
                departure: journey.phases.departure.filter((step) => step.core !== 'postcode'),
            },
        };
        expect(addableSteps(journey)).toContainEqual({ kind: 'question' });
        expect(addableSteps(journey)).not.toContainEqual({ kind: 'core', core: 'postcode' });
        expect(addableSteps(withoutPostcode)).toContainEqual({ kind: 'core', core: 'postcode' });
    });
});
