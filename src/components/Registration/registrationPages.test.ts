import { describe, expect, it } from 'vite-plus/test';
import { shippedJourneys, type Journey } from '../Journeys/journey';
import { createProcess, findProcess } from './registration';
import {
    addBlock,
    addPage,
    moveBlock,
    movePage,
    nudgeBlock,
    pagesOf,
    removeBlock,
    removePage,
    renamePage,
    stepsOfPage,
    type PageResult,
} from './registrationPages';

const topics = [{ id: 1, name: 'Alkohol' }];
const standard = (): Journey => shippedJourneys(topics).find((j) => j.conversationType === 'AGENCY_COUNSELLING')!;
const cores = (journey: Journey) => journey.phases.departure.map((step) => step.core ?? step.kind);
const ok = (result: PageResult) => {
    if (!result.ok) throw new Error(`refused: ${result.reason}`);
    return result.journey;
};
const stepId = (journey: Journey, core: string) => journey.phases.departure.find((step) => step.core === core)!.id;

describe('registration pages', () => {
    it('shows every step as its own page while nothing is grouped', () => {
        const journey = standard();
        expect(pagesOf(journey)).toHaveLength(journey.phases.departure.length);
    });

    it('groups account, e-mail and consent on one page and keeps the step order in line', () => {
        let journey = standard();
        const pages = pagesOf(journey);
        const accountPage = pages.find((page) => page.stepIds.includes(stepId(journey, 'username')))!;
        journey = ok(moveBlock(journey, stepId(journey, 'email'), accountPage.id, 1));
        journey = ok(moveBlock(journey, stepId(journey, 'consent'), accountPage.id, 2));
        const grouped = pagesOf(journey).find((page) => page.id === accountPage.id)!;
        expect(stepsOfPage(journey, grouped).map((step) => step.core)).toEqual(['username', 'email', 'consent']);
        expect(cores(journey)).toEqual(['topic', 'postcode', 'agency', 'username', 'email', 'consent']);
    });

    it('keeps the topic choice first and the postcode before the centre', () => {
        const journey = standard();
        const pages = pagesOf(journey);
        expect(moveBlock(journey, stepId(journey, 'topic'), pages[2].id, 0)).toEqual({
            ok: false,
            reason: 'topicPage',
        });
        const agencyPage = pages.find((page) => page.stepIds.includes(stepId(journey, 'agency')))!;
        expect(moveBlock(journey, stepId(journey, 'postcode'), agencyPage.id, 1).ok).toBe(false);
        expect(moveBlock(journey, stepId(journey, 'postcode'), agencyPage.id, 0).ok).toBe(true);
        expect(movePage(journey, pages[1].id, -1).ok).toBe(false);
    });

    it('nudges a block across the page border', () => {
        const journey = standard();
        const email = stepId(journey, 'email');
        const moved = ok(nudgeBlock(journey, email, -1));
        const page = pagesOf(moved).find((candidate) => candidate.stepIds.includes(email))!;
        expect(page.stepIds).toEqual([stepId(journey, 'consent'), email]);
    });

    it('adds pages and questions, and a removed page hands its blocks on', () => {
        let journey = ok(addPage(standard(), 'new:page-1', { de: 'Über dich' }));
        journey = ok(addBlock(journey, 'new:page-1', { kind: 'question' }, 'new:step-q'));
        const last = pagesOf(journey).at(-1)!;
        expect(last.title.de).toBe('Über dich');
        expect(last.stepIds).toEqual(['new:step-q']);
        const removed = ok(removePage(journey, 'new:page-1'));
        expect(pagesOf(removed).at(-1)!.stepIds.at(-1)).toBe('new:step-q');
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
        expect(pagesOf(copy).at(-1)!.title.de).toBe('Zugang');
    });

    it('drops a page nobody named once its last block moves away, and keeps a named one', () => {
        const journey = standard();
        const consent = stepId(journey, 'consent');
        const accountPage = pagesOf(journey).find((page) => page.stepIds.includes(stepId(journey, 'username')))!;
        const count = pagesOf(journey).length;
        expect(pagesOf(ok(moveBlock(journey, consent, accountPage.id, 1)))).toHaveLength(count - 1);
        const consentPage = pagesOf(journey).find((page) => page.stepIds.includes(consent))!;
        const named = ok(renamePage(journey, consentPage.id, { de: 'Einwilligung' }));
        expect(pagesOf(ok(moveBlock(named, consent, accountPage.id, 1)))).toHaveLength(count);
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
        expect(moveBlock(journey, stepId(journey, 'postcode'), topicPage.id, 1)).toEqual({
            ok: false,
            reason: 'topicPage',
        });
        expect(addBlock(journey, topicPage.id, { kind: 'question' }, 'new:step-q').ok).toBe(false);
        expect(removePage(journey, topicPage.id)).toEqual({ ok: false, reason: 'topicPage' });
    });
});
