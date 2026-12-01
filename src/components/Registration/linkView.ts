import type { Journey, JourneyLink, JourneyPage, JourneyStep } from '../Journeys/journey';
import type { ConditionRule, PageCondition } from './pageConditions';
import { isAccountPage, pagesOf, stepsOfPage } from './registrationPages';

export const STATS_POSTCODE_NODE = 'link:stats-postcode';

const CENTRE_BLOCKS = new Set(['agency', 'agencyList', 'postcode']);

/** What a person who enters through a link sees of the registration (mirrors the Frontend's link entry). */
export interface LinkView {
    skippedPages: Set<string>;
    droppedSteps: Set<string>;
    /** The link fixes a centre and nothing asks the person's postcode, so "Wo wohnen Sie?" is added. */
    addsStatsPostcode: boolean;
    /** Where the added page goes: before this page, or at the end. */
    statsPostcodeBefore?: string;
}

/** Only a link with exactly one topic presets it; with several the topic is still chosen. */
const fixedTopicOf = (link: JourneyLink) => (link.topicIds.length === 1 ? link.topicIds[0] : undefined);

const ruleHolds = (rule: ConditionRule, topic: number | undefined): boolean | undefined =>
    rule.kind === 'topic' && topic !== undefined ? rule.topicIds.includes(topic) : undefined;

/** False only when the link's own topic rules the page out; answers are still open. */
const mayShow = (when: PageCondition | undefined, topic: number | undefined) => {
    if (!when || when.rules.length === 0) return true;
    const results = when.rules.map((rule) => ruleHolds(rule, topic));
    return when.match === 'all' ? !results.includes(false) : !results.every((result) => result === false);
};

const isDropped = (step: JourneyStep, topicFixed: boolean, centreFixed: boolean) =>
    (topicFixed && step.core === 'topic') || (centreFixed && CENTRE_BLOCKS.has(step.core ?? ''));

export const linkView = (journey: Journey, link: JourneyLink): LinkView => {
    const topic = fixedTopicOf(link);
    const centreFixed = Boolean(link.agencyId);
    const pages = pagesOf(journey);
    const droppedSteps = new Set<string>();
    const skippedPages = new Set<string>();
    pages.forEach((page: JourneyPage) => {
        const steps = stepsOfPage(journey, page);
        const dropped = steps.filter((step) => isDropped(step, topic !== undefined, centreFixed));
        dropped.forEach((step) => droppedSteps.add(step.id));
        const emptied = steps.length > 0 && dropped.length === steps.length;
        if (emptied || !mayShow(page.when, topic)) skippedPages.add(page.id);
    });
    const asksPostcode = journey.phases.departure.some((step) => step.core === 'postcodeStats');
    const addsStatsPostcode = centreFixed && !asksPostcode;
    const account = pages.find((page) => isAccountPage(journey, page));
    return {
        skippedPages,
        droppedSteps,
        addsStatsPostcode,
        statsPostcodeBefore: addsStatsPostcode ? account?.id : undefined,
    };
};
