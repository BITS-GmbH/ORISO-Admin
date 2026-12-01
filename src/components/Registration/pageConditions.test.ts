import { describe, expect, it } from 'vite-plus/test';
import { shippedJourneys, type Journey } from '../Journeys/journey';
import {
    addBlock,
    addPage,
    movePage,
    pagesOf,
    removeBlock,
    setAgencyRules,
    setPageCondition,
    withPages,
    type PageResult,
} from './registrationPages';
import { conditionSources } from './pageConditions';
import { createProcess } from './registration';

const ok = (result: PageResult) => {
    if (!result.ok) throw new Error(`refused: ${result.reason}`);
    return result.journey;
};

/** Topic, a page with a question, an empty page for a branch, then postcode, centre and access. */
const branching = () => {
    const standard = shippedJourneys([{ id: 1, name: 'Alkohol' }]).find(
        (j) => j.conversationType === 'AGENCY_COUNSELLING',
    )!;
    const withQuestionPage = ok(addPage(standard, 'new:page-q', {}, pagesOf(standard)[0].id));
    const withQuestion = ok(addBlock(withQuestionPage, 'new:page-q', { kind: 'question' }, 'new:step-q'));
    const withBranch = ok(addPage(withQuestion, 'new:page-b', { de: 'Für Angehörige' }, 'new:page-q'));
    return ok(addBlock(withBranch, 'new:page-b', { kind: 'question' }, 'new:step-b'));
};

const questionOf = (journey: Journey, stepId: string) =>
    journey.phases.departure.find((step) => step.id === stepId)!.questions![0];

describe('page conditions', () => {
    it('offers the topic and the choice questions of earlier pages', () => {
        const journey = branching();
        const sources = conditionSources(journey, pagesOf(journey), 'new:page-b');
        expect(sources.map((source) => source.kind)).toEqual(['topic', 'answer']);
        expect(conditionSources(journey, pagesOf(journey), 'new:page-q').map((source) => source.kind)).toEqual([
            'topic',
        ]);
    });

    it('keeps a condition on an earlier answer and refuses moving the page before it', () => {
        const journey = branching();
        const question = questionOf(journey, 'new:step-q');
        const when = {
            match: 'all' as const,
            rules: [
                {
                    kind: 'answer' as const,
                    stepId: 'new:step-q',
                    questionId: question.id,
                    optionIds: [question.options[0].id],
                },
            ],
        };
        const conditional = ok(setPageCondition(journey, 'new:page-b', when));
        expect(pagesOf(conditional).find((page) => page.id === 'new:page-b')?.when).toEqual(when);
        expect(movePage(conditional, 'new:page-b', -1)).toEqual({ ok: false, reason: 'condition' });
        expect(removeBlock(conditional, 'new:step-q')).toEqual({ ok: false, reason: 'condition' });
    });

    it('refuses a condition on a page the registration needs', () => {
        const journey = branching();
        const postcodePage = pagesOf(journey).find((page) =>
            page.stepIds.some((id) => journey.phases.departure.find((step) => step.id === id)?.core === 'postcode'),
        )!;
        expect(
            setPageCondition(journey, postcodePage.id, {
                match: 'all',
                rules: [{ kind: 'topic', topicIds: [1] }],
            }),
        ).toEqual({ ok: false, reason: 'condition' });
    });

    it('drops choices deleted from the question, and the rule once none is left', () => {
        const journey = branching();
        const question = questionOf(journey, 'new:step-q');
        const conditional = ok(
            setPageCondition(journey, 'new:page-b', {
                match: 'all',
                rules: [{ kind: 'answer', stepId: 'new:step-q', questionId: question.id, optionIds: ['gone'] }],
            }),
        );
        expect(pagesOf(conditional).find((page) => page.id === 'new:page-b')?.when).toBeUndefined();
    });

    it('keeps a branch working in a copy of the process', () => {
        const journey = branching();
        const question = questionOf(journey, 'new:step-q');
        const conditional = ok(
            setPageCondition(journey, 'new:page-b', {
                match: 'all',
                rules: [
                    {
                        kind: 'answer',
                        stepId: 'new:step-q',
                        questionId: question.id,
                        optionIds: [question.options[0].id],
                    },
                ],
            }),
        );
        const copies = createProcess([{ ...conditional, id: 'p1' }], 'p1', 'new:copy', 'Kopie');
        const copy = copies.find((candidate) => candidate.id === 'new:copy')!;
        const branch = pagesOf(copy).find((page) => page.when);
        expect(branch).toBeDefined();
        const rule = branch!.when!.rules[0];
        expect(rule.kind === 'answer' && copy.phases.departure.some((step) => step.id === rule.stepId)).toBe(true);
        expect(withPages(copy, pagesOf(copy)).ok).toBe(true);
    });

    it('keeps routing rules on what is asked before the centre, and refuses others', () => {
        const journey = branching();
        const question = questionOf(journey, 'new:step-q');
        const rule = (stepId: string, agencyIds: number[]) => ({
            id: 'new:rule-1',
            when: {
                match: 'all' as const,
                rules: [
                    { kind: 'answer' as const, stepId, questionId: question.id, optionIds: [question.options[0].id] },
                ],
            },
            agencyIds,
        });
        expect(ok(setAgencyRules(journey, [rule('new:step-q', [4])])).agencyRules).toHaveLength(1);
        expect(setAgencyRules(journey, [rule('new:step-q', [])])).toEqual({ ok: false, reason: 'condition' });
        expect(setAgencyRules(journey, [rule('gone', [4])])).toEqual({ ok: false, reason: 'condition' });
        const routed = ok(setAgencyRules(journey, [rule('new:step-q', [4])]));
        expect(removeBlock(routed, 'new:step-q')).toEqual({ ok: false, reason: 'condition' });
    });
});
