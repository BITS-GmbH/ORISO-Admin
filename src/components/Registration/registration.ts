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
import { pagesForCopy } from './registrationPages';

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

export const createProcess = (journeys: Journey[], sourceId: string, id: string, name: string): Journey[] => {
    const source = findProcess(journeys, sourceId);
    const copy = source && duplicateJourney(journeys, sourceId, id, name);
    return copy ? [...journeys, { ...copy, pages: pagesForCopy(source, id) }] : journeys;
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
        .filter((choice) => !choice.used && choice.allowed)
        .map((choice): NewStep => ({ kind: 'core', core: choice.id })),
    ...addonChoices(journey, 'departure')
        .filter((choice) => !choice.used && choice.allowed)
        .map((choice): NewStep => ({ kind: 'addon', addon: choice.id })),
];

export const topicNames = (topics: JourneyTopic[], ids: number[]) =>
    ids.map((id) => topics.find((topic) => topic.id === id)?.name ?? `#${id}`);

/** What goes to the store: new links get their slug, changed questions a new version. */
export const prepareForSave = (next: Journey[], stored: Journey[]): Journey[] =>
    fixLinkSlugs(next).map((journey) => {
        const before = stored.find((candidate) => candidate.id === journey.id);
        return before ? prepareJourneyForPublish(journey, before) : journey;
    });
