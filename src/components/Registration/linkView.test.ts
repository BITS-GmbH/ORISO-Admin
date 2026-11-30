import { describe, expect, it } from 'vite-plus/test';
import { shippedJourneys, type Journey, type JourneyLink } from '../Journeys/journey';
import { withFinder } from './registration';
import { pagesOf } from './registrationPages';
import { linkView } from './linkView';

const topics = [
    { id: 1, name: 'Alkohol' },
    { id: 2, name: 'Glücksspiel' },
];
const stepOf = (journey: Journey, core: string) => journey.phases.departure.find((step) => step.core === core)!;

const withBranch = (): Journey => {
    const journey = withFinder(shippedJourneys(topics).find((j) => j.conversationType === 'AGENCY_COUNSELLING')!);
    const pages = pagesOf(journey);
    const branch = {
        id: 'gambling',
        title: { de: 'Glücksspiel' },
        stepIds: [],
        when: { match: 'all' as const, rules: [{ kind: 'topic' as const, topicIds: [2] }] },
    };
    return { ...journey, pages: [pages[0], branch, ...pages.slice(1)] } as Journey;
};

const link = (fields: Partial<JourneyLink>): JourneyLink => ({ id: 'l', name: 'Flyer', topicIds: [], ...fields });
const pageOf = (journey: Journey, core: string) =>
    pagesOf(journey).find((page) => page.stepIds.includes(stepOf(journey, core).id))!.id;

describe('link view', () => {
    it('skips the topic page and the branches of other topics on a link with one topic', () => {
        const journey = withBranch();
        const view = linkView(journey, link({ topicIds: [1] }));
        expect(view.skippedPages).toEqual(new Set([pageOf(journey, 'topic'), 'gambling']));
        expect(view.addsStatsPostcode).toBe(false);
    });

    it('keeps the topic choice and every branch on a link with several topics', () => {
        const view = linkView(withBranch(), link({ topicIds: [1, 2] }));
        expect(view.skippedPages.size).toBe(0);
    });

    it('leaves out the centre finder and asks the postcode before the account on a centre link', () => {
        const journey = withBranch();
        const view = linkView(journey, link({ topicIds: [2], agencyId: 4 }));
        expect(view.droppedSteps.has(stepOf(journey, 'agency').id)).toBe(true);
        expect(view.skippedPages.has(pageOf(journey, 'agency'))).toBe(true);
        expect(view.skippedPages.has('gambling')).toBe(false);
        expect(view.addsStatsPostcode).toBe(true);
        expect(view.statsPostcodeBefore).toBe(pagesOf(journey).at(-1)!.id);
    });
});
