import { describe, expect, it } from 'vite-plus/test';
import { shippedJourneys, type Journey } from '../Journeys/journey';
import { createProcess, findProcess } from './registration';
import {
    addBlock,
    asksTopicLater,
    addPage,
    moveBlock,
    movePage,
    nudgeBlock,
    pagesOf,
    removeBlock,
    removePage,
    renamePage,
    stepsOfPage,
    withPages,
    type PageResult,
} from './registrationPages';

const topics = [{ id: 1, name: 'Alkohol' }];
const standard = (): Journey => shippedJourneys(topics).find((j) => j.conversationType === 'AGENCY_COUNSELLING')!;
const cores = (journey: Journey) => journey.phases.departure.map((step) => step.core ?? step.kind);
const withPagesOf = (journey: Journey) => withPages(journey, pagesOf(journey));
const ok = (result: PageResult) => {
    if (!result.ok) throw new Error(`refused: ${result.reason}`);
    return result.journey;
};
const stepId = (journey: Journey, core: string) => journey.phases.departure.find((step) => step.core === core)!.id;
const postcodePageOf = (journey: Journey) =>
    pagesOf(journey).find((page) => page.stepIds.includes(stepId(journey, 'postcode')))!;

describe('registration pages', () => {
    it('shows every step as its own page while nothing is grouped', () => {
        const journey = standard();
        expect(pagesOf(journey)).toHaveLength(4);
    });

    it('puts username, consent and e-mail together on a fixed last page', () => {
        const journey = standard();
        const last = pagesOf(journey).at(-1)!;
        expect(stepsOfPage(journey, last).map((step) => step.core)).toEqual(['username', 'consent', 'email']);
        expect(cores(ok(withPagesOf(journey)))).toEqual([
            'topic',
            'postcode',
            'agency',
            'username',
            'consent',
            'email',
        ]);
        expect(moveBlock(journey, stepId(journey, 'email'), pagesOf(journey)[1].id, 0)).toEqual({
            ok: false,
            reason: 'accountLast',
        });
    });

    it('keeps the topic choice first and the postcode before the centre', () => {
        const journey = standard();
        const pages = pagesOf(journey);
        const later = moveBlock(journey, stepId(journey, 'topic'), pages[2].id, 0);
        expect(later.ok && asksTopicLater(later.journey)).toBe(true);
        expect(asksTopicLater(journey)).toBe(false);
        const agencyPage = pages.find((page) => page.stepIds.includes(stepId(journey, 'agency')))!;
        expect(moveBlock(journey, stepId(journey, 'postcode'), agencyPage.id, 1).ok).toBe(false);
        expect(moveBlock(journey, stepId(journey, 'postcode'), agencyPage.id, 0).ok).toBe(true);
        const pageFirst = movePage(journey, pages[1].id, -1);
        expect(pageFirst.ok && asksTopicLater(pageFirst.journey)).toBe(true);
    });

    it('nudges a block across the page border', () => {
        const journey = standard();
        const agency = stepId(journey, 'agency');
        const moved = ok(nudgeBlock(journey, agency, -1));
        const page = pagesOf(moved).find((candidate) => candidate.stepIds.includes(agency))!;
        expect(page.stepIds).toEqual([stepId(journey, 'postcode'), agency]);
    });

    it('adds pages and questions, and a removed page hands its blocks on', () => {
        let journey = ok(addPage(standard(), 'new:page-1', { de: 'Über dich' }));
        journey = ok(addBlock(journey, 'new:page-1', { kind: 'question' }, 'new:step-q'));
        const last = pagesOf(journey).at(-2)!;
        expect(last.title.de).toBe('Über dich');
        expect(last.stepIds).toEqual(['new:step-q']);
        const removed = ok(removePage(journey, 'new:page-1'));
        expect(pagesOf(removed).at(-2)!.stepIds.at(-1)).toBe('new:step-q');
        expect(ok(removeBlock(removed, 'new:step-q')).phases.departure.some((step) => step.id === 'new:step-q')).toBe(
            false,
        );
    });

    it('copies pages with a process', () => {
        const source = standard();
        const grouped = ok(addPage(source, 'p-account', { de: 'Zugang' }));
        const created = createProcess([grouped], grouped.id, 'copy', 'Kopie');
        const copy = findProcess(created, 'copy')!;
        const copyStepIds = new Set(copy.phases.departure.map((step) => step.id));
        expect(
            pagesOf(copy)
                .flatMap((page) => page.stepIds)
                .every((id) => copyStepIds.has(id)),
        ).toBe(true);
        expect(pagesOf(copy).at(-2)!.title.de).toBe('Zugang');
    });

    it('drops a page nobody named once its last block moves away, and keeps a named one', () => {
        const journey = standard();
        const agency = stepId(journey, 'agency');
        const postcodePage = pagesOf(journey).find((page) => page.stepIds.includes(stepId(journey, 'postcode')))!;
        const count = pagesOf(journey).length;
        expect(pagesOf(ok(moveBlock(journey, agency, postcodePage.id, 1)))).toHaveLength(count - 1);
        const agencyPage = pagesOf(journey).find((page) => page.stepIds.includes(agency))!;
        const named = ok(renamePage(journey, agencyPage.id, { de: 'Beratungsstelle' }));
        expect(pagesOf(ok(moveBlock(named, agency, postcodePage.id, 1)))).toHaveLength(count);
    });

    it('keeps the topic choice alone on page 1', () => {
        const journey = standard();
        const [topicPage, postcodePage] = pagesOf(journey);
        const grouped = {
            ...journey,
            pages: [{ ...topicPage, stepIds: [...topicPage.stepIds, ...postcodePage.stepIds] }],
        };
        expect(pagesOf(grouped)[0].stepIds).toEqual([stepId(journey, 'topic')]);
        expect(pagesOf(grouped)[1].stepIds).toEqual([stepId(journey, 'postcode')]);
        const joined = moveBlock(journey, stepId(journey, 'postcode'), topicPage.id, 1);
        expect(joined.ok && pagesOf(joined.journey)[0].stepIds).toEqual([stepId(journey, 'topic')]);
        expect(addBlock(journey, topicPage.id, { kind: 'question' }, 'new:step-q').ok).toBe(false);
        expect(removePage(journey, topicPage.id)).toEqual({ ok: false, reason: 'topicPage' });
    });

    it('adds new pages before the access page and takes e-mail back onto it', () => {
        const journey = standard();
        const access = pagesOf(journey).at(-1)!;
        const added = ok(addPage(journey, 'new:page-x', {}));
        expect(pagesOf(added)).toHaveLength(pagesOf(journey).length + 1);
        expect(pagesOf(added).at(-2)!.id).toBe('new:page-x');
        expect(pagesOf(added).at(-1)!.id).toBe(access.id);
        const withoutEmail = ok(removeBlock(journey, stepId(journey, 'email')));
        const back = ok(
            addBlock(withoutEmail, pagesOf(withoutEmail)[1].id, { kind: 'core', core: 'email' }, 'new:step-mail'),
        );
        expect(stepsOfPage(back, pagesOf(back).at(-1)!).map((step) => step.core)).toEqual([
            'username',
            'consent',
            'email',
        ]);
    });

    it('keeps other blocks that were stored on the access page', () => {
        const journey = ok(addBlock(standard(), pagesOf(standard())[1].id, { kind: 'question' }, 'new:step-q'));
        const accessId = pagesOf(journey).at(-1)!.id;
        const stored = {
            ...journey,
            pages: pagesOf(journey).map((page) =>
                page.id === accessId ? { ...page, stepIds: ['new:step-q', ...page.stepIds] } : page,
            ),
        };
        expect(pagesOf(stored).flatMap((page) => page.stepIds)).toContain('new:step-q');
    });

    it('gives a new question German placeholder words only', () => {
        const journey = ok(addBlock(standard(), pagesOf(standard())[1].id, { kind: 'question' }, 'new:step-q'));
        const question = journey.phases.departure.find((step) => step.id === 'new:step-q')!.questions![0];
        expect(Object.keys(question.label)).toEqual(['de']);
        expect(question.options?.every((option) => Object.keys(option.label).join() === 'de')).toBe(true);
    });

    it('keeps the language before the centre it narrows', () => {
        const journey = standard();
        const agencyPage = pagesOf(journey).find((page) => page.stepIds.includes(stepId(journey, 'agency')))!;
        const postcodePage = pagesOf(journey).find((page) => page.stepIds.includes(stepId(journey, 'postcode')))!;
        const sharedPage = ok(moveBlock(journey, stepId(journey, 'agency'), postcodePageOf(journey).id, 1));
        const withLanguage = ok(
            addBlock(sharedPage, postcodePageOf(journey).id, { kind: 'core', core: 'language' }, 'new:step-l'),
        );
        expect(pagesOf(withLanguage).find((page) => page.stepIds.includes('new:step-l'))!.stepIds).toEqual([
            stepId(journey, 'postcode'),
            'new:step-l',
            stepId(journey, 'agency'),
        ]);
        const onAgencyPage = ok(addBlock(journey, agencyPage.id, { kind: 'core', core: 'language' }, 'new:step-l'));
        expect(pagesOf(onAgencyPage).find((page) => page.id === agencyPage.id)!.stepIds).toEqual([
            'new:step-l',
            stepId(journey, 'agency'),
        ]);
        expect(addBlock(journey, postcodePage.id, { kind: 'core', core: 'language' }, 'new:step-l').ok).toBe(true);
    });
});
