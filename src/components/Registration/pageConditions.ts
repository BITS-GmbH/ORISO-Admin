import type { LangMap } from '../ConversationModules/conversationModule';
import type { Journey, JourneyPage, JourneyStep } from '../Journeys/journey';

/** One test on something asked on an earlier page (ADR-040). */
export type ConditionRule =
    | { kind: 'topic'; topicIds: number[] }
    | { kind: 'topics'; topicIds: number[] }
    | { kind: 'answer'; stepId: string; questionId: string; optionIds: string[] };

/** A page shows when all or any of its rules hold; without a condition it always does. */
export interface PageCondition {
    match: 'all' | 'any';
    rules: ConditionRule[];
}

/** What a rule may read on a page: something an earlier page asks. */
export type ConditionSource =
    | { kind: 'topic' }
    | { kind: 'topics' }
    | {
          kind: 'answer';
          stepId: string;
          questionId: string;
          label: LangMap;
          options: { id: string; label: LangMap }[];
      };

/** Pages a registration cannot do without: they always show. */
const ALWAYS_SHOWN = ['topic', 'postcode', 'agency', 'agencyList', 'username', 'consent', 'email'];

const stepById = (journey: Journey) => new Map(journey.phases.departure.map((step) => [step.id, step]));

export const mustShow = (journey: Journey, page: JourneyPage) => {
    const byId = stepById(journey);
    return page.stepIds.some((id) => ALWAYS_SHOWN.includes(byId.get(id)?.core ?? ''));
};

const sourcesOf = (step: JourneyStep): ConditionSource[] => {
    if (step.core === 'topic') return [{ kind: 'topic' }];
    if (step.core === 'topics') return [{ kind: 'topics' }];
    if (step.kind !== 'question') return [];
    return (step.questions ?? [])
        .filter((question) => question.type === 'single' || question.type === 'multi')
        .map((question) => ({
            kind: 'answer' as const,
            stepId: step.id,
            questionId: question.id,
            label: question.label,
            options: question.options.map((option) => ({ id: option.id, label: option.label })),
        }));
};

/** What a page's rules may read: the topic, the ticked topics and choice questions of the pages before it. */
export const conditionSources = (journey: Journey, pages: JourneyPage[], pageId: string): ConditionSource[] => {
    const at = pages.findIndex((page) => page.id === pageId);
    const byId = stepById(journey);
    return pages
        .slice(0, Math.max(at, 0))
        .flatMap((page) => page.stepIds)
        .map((id) => byId.get(id))
        .filter((step): step is JourneyStep => step !== undefined)
        .flatMap(sourcesOf);
};

export const sameSource = (source: ConditionSource, rule: ConditionRule) =>
    source.kind === rule.kind &&
    (source.kind !== 'answer' ||
        (rule.kind === 'answer' && source.stepId === rule.stepId && source.questionId === rule.questionId));

/** Whether every rule reads something an earlier page asks, and the page may be hidden at all. */
export const conditionsValid = (journey: Journey, pages: JourneyPage[]) =>
    pages.every((page) => {
        if (!page.when) return true;
        if (mustShow(journey, page)) return false;
        const sources = conditionSources(journey, pages, page.id);
        return page.when.rules.every((rule) => sources.some((source) => sameSource(source, rule)));
    });

/** A rule's choice that is no longer there (an option deleted) is dropped; an empty rule goes. */
export const withoutStaleChoices = (journey: Journey, pages: JourneyPage[]): JourneyPage[] =>
    pages.map((page) => {
        if (!page.when) return page;
        const sources = conditionSources(journey, pages, page.id);
        const rules = page.when.rules
            .map((rule) => {
                if (rule.kind !== 'answer') return rule;
                const source = sources.find((candidate) => sameSource(candidate, rule));
                if (!source || source.kind !== 'answer') return rule;
                const known = new Set(source.options.map((option) => option.id));
                return { ...rule, optionIds: rule.optionIds.filter((id) => known.has(id)) };
            })
            .filter((rule) => (rule.kind === 'answer' ? rule.optionIds.length > 0 : rule.topicIds.length > 0));
        return rules.length > 0 ? { ...page, when: { ...page.when, rules } } : { ...page, when: undefined };
    });

/** While its condition holds, the registration offers only these centres (ADR-040). */
export interface AgencyRule {
    id: string;
    when: PageCondition;
    agencyIds: number[];
}

/** What a routing rule may read: what the pages ask before the centre is chosen. */
export const agencyRuleSources = (journey: Journey, pages: JourneyPage[]): ConditionSource[] => {
    const byId = stepById(journey);
    const ordered = pages.flatMap((page) => page.stepIds).map((id) => byId.get(id));
    const agencyAt = ordered.findIndex((step) => step?.core === 'agency' || step?.core === 'agencyList');
    return (agencyAt < 0 ? ordered : ordered.slice(0, agencyAt))
        .filter((step): step is JourneyStep => step !== undefined)
        .flatMap(sourcesOf);
};

export const agencyRulesValid = (journey: Journey, pages: JourneyPage[]) => {
    const sources = agencyRuleSources(journey, pages);
    return (journey.agencyRules ?? []).every(
        (rule) =>
            rule.agencyIds.length > 0 &&
            rule.when.rules.length > 0 &&
            rule.when.rules.every((condition) => sources.some((source) => sameSource(source, condition))),
    );
};
