import type { PageCondition } from './pageConditions';
import {
    addonChoices,
    assignRegistrationTopic,
    coreChoices,
    duplicateJourney,
    fixLinkSlugs,
    journeysOf,
    prepareJourneyForPublish,
    registrationJourneyOf,
    setRoutes,
    unassignRegistrationTopic,
    type Journey,
    type JourneyLink,
    type JourneyStep,
    type JourneyTopic,
    type NewStep,
} from '../Journeys/journey';
import { nextId } from '../Journeys/ids';
import { copiedIdsOf, pagesForCopy } from './registrationPages';

/**
 * The registration view over Frank's journeys (ADR-036 part E). A process ("Ablauf") is the
 * check-in of one Mailberatung journey; topics of /registrierung and links of their own each run
 * one process, and most share the default one.
 */

const TYPE = 'AGENCY_COUNSELLING';

export const processesOf = (journeys: Journey[]) => [...journeysOf(journeys, TYPE)].sort((a, b) => a.number - b.number);

export const defaultProcessOf = (journeys: Journey[]): Journey | undefined => processesOf(journeys)[0];

export const findProcess = (journeys: Journey[], id: string) =>
    processesOf(journeys).find((journey) => journey.id === id);

export const linksOfMail = (journeys: Journey[]): JourneyLink[] =>
    processesOf(journeys).flatMap((journey) => journey.routes.links);

export const findLink = (journeys: Journey[], linkId: string) =>
    linksOfMail(journeys).find((link) => link.id === linkId);

export const processOfTopic = (journeys: Journey[], topicId: number) => registrationJourneyOf(journeys, TYPE, topicId);

export const processOfLink = (journeys: Journey[], linkId: string) =>
    processesOf(journeys).find((journey) => journey.routes.links.some((link) => link.id === linkId));

export const isUsed = (process: Journey) => process.routes.registration.length > 0 || process.routes.links.length > 0;

export const canDeleteProcess = (journeys: Journey[], process: Journey) =>
    !isUsed(process) && process.id !== defaultProcessOf(journeys)?.id;

export const replaceJourney = (journeys: Journey[], next: Journey): Journey[] =>
    journeys.map((journey) => (journey.id === next.id ? next : journey));

export const setTopicOffered = (journeys: Journey[], topicId: number, offered: boolean): Journey[] => {
    const current = processOfTopic(journeys, topicId);
    if (offered) {
        const target = current ?? defaultProcessOf(journeys);
        return target && !current ? assignRegistrationTopic(journeys, target.id, topicId) : journeys;
    }
    return current ? unassignRegistrationTopic(journeys, current.id, topicId) : journeys;
};

export const setTopicProcess = (journeys: Journey[], topicId: number, processId: string): Journey[] =>
    assignRegistrationTopic(journeys, processId, topicId);

const withoutLink = (journeys: Journey[], linkId: string): Journey[] =>
    journeys.map((journey) =>
        journey.routes.links.some((link) => link.id === linkId)
            ? setRoutes(journey, {
                  ...journey.routes,
                  links: journey.routes.links.filter((link) => link.id !== linkId),
              })
            : journey,
    );

export const removeLink = withoutLink;

/** Stores a link on the given process. Once saved, its slug never changes: it may be printed. */
export const saveLink = (journeys: Journey[], link: JourneyLink, processId: string): Journey[] => {
    const stored = findLink(journeys, link.id);
    const kept = { ...link, slug: stored?.slug ?? link.slug };
    return withoutLink(journeys, link.id).map((journey) =>
        journey.id === processId
            ? setRoutes(journey, { ...journey.routes, links: [...journey.routes.links, kept] })
            : journey,
    );
};

/**
 * A copy names its parts `<copy id>:<old id>`, which can outgrow the 64 characters the server
 * allows for an id. Fresh draft ids keep every reference intact and short.
 */
const withShortIds = (journey: Journey, copyId: string, copiedIds: Map<string, string>): Journey => {
    const fresh = new Map<string, string>();
    const short = (old: string, kind: string) => {
        if (!old.startsWith(`${copyId}:`)) return old;
        if (!fresh.has(old)) fresh.set(old, nextId(kind));
        return fresh.get(old) as string;
    };
    const step = (entry: JourneyStep): JourneyStep => ({
        ...entry,
        id: short(entry.id, 'step'),
        questions: entry.questions?.map((question) => ({ ...question, id: short(question.id, 'question') })),
        ratings: entry.ratings?.map((rating) => ({ ...rating, id: short(rating.id, 'rating') })),
        aspects: entry.aspects?.map((aspect) => ({ ...aspect, id: short(aspect.id, 'aspect') })),
    });
    const phases = {
        departure: journey.phases.departure.map(step),
        flight: journey.phases.flight.map(step),
        arrival: journey.phases.arrival.map(step),
    };
    // A condition of the copy reads the copy's steps and questions, issued just above.
    const copiedCondition = (when: PageCondition): PageCondition => ({
        ...when,
        rules: when.rules.map((rule) =>
            rule.kind === 'answer'
                ? {
                      ...rule,
                      stepId: fresh.get(copiedIds.get(rule.stepId) ?? '') ?? rule.stepId,
                      questionId: fresh.get(copiedIds.get(rule.questionId) ?? '') ?? rule.questionId,
                  }
                : rule,
        ),
    });
    const pages = journey.pages?.map((page) => ({
        ...page,
        id: short(page.id, 'page'),
        stepIds: page.stepIds.map((stepId) => fresh.get(stepId) ?? stepId),
        when: page.when && copiedCondition(page.when),
    }));
    const agencyRules = journey.agencyRules?.map((rule) => ({
        ...rule,
        id: nextId('rule'),
        when: copiedCondition(rule.when),
    }));
    return { ...journey, phases, pages, ...(agencyRules ? { agencyRules } : {}) };
};

export const createProcess = (journeys: Journey[], sourceId: string, id: string, name: string): Journey[] => {
    const source = findProcess(journeys, sourceId);
    const copy = source && duplicateJourney(journeys, sourceId, id, name);
    return copy
        ? [
              ...journeys,
              withShortIds(
                  {
                      ...copy,
                      pages: pagesForCopy(source, id, copiedIdsOf(source, copy)),
                      agencyRules: source.agencyRules,
                  },
                  id,
                  copiedIdsOf(source, copy),
              ),
          ]
        : journeys;
};

export const deleteProcess = (journeys: Journey[], id: string): Journey[] => {
    const process = findProcess(journeys, id);
    return process && canDeleteProcess(journeys, process) ? journeys.filter((journey) => journey.id !== id) : journeys;
};

export const registrationSteps = (journey: Journey): JourneyStep[] => journey.phases.departure;

/** What can be added: an own question, or a platform step taken out before. */
export const addableSteps = (journey: Journey): NewStep[] => [
    { kind: 'question' },
    ...coreChoices(journey, 'departure')
        .filter((choice) => !choice.used && choice.allowed && choice.id !== 'postcode')
        .map((choice): NewStep => ({ kind: 'core', core: choice.id })),
    ...addonChoices(journey, 'departure')
        .filter((choice) => !choice.used && choice.allowed)
        .map((choice): NewStep => ({ kind: 'addon', addon: choice.id })),
];

export const topicNames = (topics: JourneyTopic[], ids: number[]) =>
    ids.map((id) => topics.find((topic) => topic.id === id)?.name ?? `#${id}`);

/** A journey that lets go of a topic or a link: the server refuses either while another still holds it. */
const givesUpRoutes = (journey: Journey, stored: Journey[]) => {
    const before = stored.find((candidate) => candidate.id === journey.id);
    if (!before) return false;
    const links = new Set(journey.routes.links.map((link) => link.id));
    return (
        before.routes.registration.some((topicId) => !journey.routes.registration.includes(topicId)) ||
        before.routes.links.some((link) => !links.has(link.id))
    );
};

/**
 * What goes to the store: new links get their slug, changed questions a new version. Journeys are
 * saved one by one and the server refuses a topic or link another journey still holds, so a
 * journey that gives them up goes before the one that takes them.
 */
export const prepareForSave = (next: Journey[], stored: Journey[]): Journey[] => {
    const prepared = fixLinkSlugs(next).map((journey) => {
        const before = stored.find((candidate) => candidate.id === journey.id);
        return before ? prepareJourneyForPublish(journey, before) : journey;
    });
    return [
        ...prepared.filter((journey) => givesUpRoutes(journey, stored)),
        ...prepared.filter((journey) => !givesUpRoutes(journey, stored)),
    ];
};

/**
 * Makes `processId` the one process of the registration: it takes every given topic, and the others
 * let go of theirs, also of topics no longer offered, which the editor cannot see any more.
 */
export const runEveryTopic = (journeys: Journey[], processId: string, topicIds: number[]): Journey[] => {
    const released = journeys.map((journey) =>
        journey.id === processId || journey.routes.registration.length === 0
            ? journey
            : { ...journey, routes: { ...journey.routes, registration: [] } },
    );
    return replaceJourney(released, {
        ...(findProcess(released, processId) as Journey),
        routes: { ...(findProcess(released, processId) as Journey).routes, registration: [...topicIds] },
    });
};

/**
 * "Beratungsstelle finden" asks the postcode itself now (ORISO-Frontend#2526): the postcode step
 * stored before it goes, and so does the page it leaves empty.
 */
export const withFinder = (journey: Journey): Journey => {
    const steps = journey.phases.departure;
    const postcode = steps.find((step) => step.core === 'postcode');
    if (!postcode || !steps.some((step) => step.core === 'agency')) return journey;
    return {
        ...journey,
        phases: { ...journey.phases, departure: steps.filter((step) => step.id !== postcode.id) },
        pages: journey.pages
            ?.map((page) => ({ ...page, stepIds: page.stepIds.filter((id) => id !== postcode.id) }))
            .filter((page) => page.stepIds.length > 0),
    };
};

export type RegistrationHint = 'noCentre' | 'finderAndList' | 'noStatsPostcode';

/** What the registration may lack, said when it is saved; none of it refuses the save. */
export const registrationHints = (journey: Journey): RegistrationHint[] => {
    const has = (core: string) => journey.phases.departure.some((step) => step.core === core);
    const hints: RegistrationHint[] = [];
    if (!has('agency') && !has('agencyList')) hints.push('noCentre');
    if (has('agency') && has('agencyList')) hints.push('finderAndList');
    if (!has('postcodeStats')) hints.push('noStatsPostcode');
    return hints;
};

/**
 * The registration is one flowchart (ADR-039): `flowId` runs every offered topic and holds every
 * link; other stored processes let go of theirs, so older data folds in on the next save.
 */
export const asOneFlow = (journeys: Journey[], flowId: string, topicIds: number[]): Journey[] => {
    const stored = findProcess(journeys, flowId);
    if (!stored) return journeys;
    const flow = withFinder(stored);
    const others = processesOf(journeys).filter((journey) => journey.id !== flowId);
    const ownLinks = new Set(flow.routes.links.map((link) => link.id));
    const movedLinks = others.flatMap((journey) => journey.routes.links).filter((link) => !ownLinks.has(link.id));
    const otherIds = new Set(others.map((journey) => journey.id));
    const released = journeys.map((journey) =>
        otherIds.has(journey.id) && (journey.routes.registration.length > 0 || journey.routes.links.length > 0)
            ? { ...journey, routes: { registration: [], links: [] } }
            : journey,
    );
    const sameTopics =
        flow.routes.registration.length === topicIds.length &&
        topicIds.every((id) => flow.routes.registration.includes(id));
    if (sameTopics && movedLinks.length === 0 && flow === stored) return released;
    return replaceJourney(released, {
        ...flow,
        routes: { registration: [...topicIds], links: [...flow.routes.links, ...movedLinks] },
    });
};
