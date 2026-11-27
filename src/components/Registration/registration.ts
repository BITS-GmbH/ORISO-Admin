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

/**
 * The registration view over Frank's journeys (ADR-036 part E): what an admin builds are entry
 * points, the registration of a topic or a link of its own. Each entry point runs the check-in of
 * one Mailberatung journey; the journey itself stays out of sight. Entry points that should ask
 * something else get a copy of the journey of their own.
 */

const TYPE = 'AGENCY_COUNSELLING';

export type EntryPoint = { kind: 'topic'; topicId: number } | { kind: 'link'; linkId: string };

export const entryKey = (entry: EntryPoint) =>
    entry.kind === 'topic' ? `topic:${entry.topicId}` : `link:${entry.linkId}`;

export const sameEntry = (a: EntryPoint, b: EntryPoint) => entryKey(a) === entryKey(b);

export const mailJourneys = (journeys: Journey[]) => journeysOf(journeys, TYPE);

/** The journey every new entry point starts with: the oldest Mailberatung journey. */
export const defaultJourneyOf = (journeys: Journey[]): Journey | undefined =>
    [...mailJourneys(journeys)].sort((a, b) => a.number - b.number)[0];

export const linksOfMail = (journeys: Journey[]): JourneyLink[] =>
    mailJourneys(journeys).flatMap((journey) => journey.routes.links);

export const findLink = (journeys: Journey[], linkId: string) =>
    linksOfMail(journeys).find((link) => link.id === linkId);

export const journeyOfEntry = (journeys: Journey[], entry: EntryPoint): Journey | undefined =>
    entry.kind === 'topic'
        ? registrationJourneyOf(journeys, TYPE, entry.topicId)
        : mailJourneys(journeys).find((journey) => journey.routes.links.some((link) => link.id === entry.linkId));

export const isOffered = (journeys: Journey[], topicId: number) =>
    registrationJourneyOf(journeys, TYPE, topicId) !== undefined;

/** Every entry point that runs this journey. */
export const entriesOfJourney = (journey: Journey): EntryPoint[] => [
    ...journey.routes.registration.map((topicId): EntryPoint => ({ kind: 'topic', topicId })),
    ...journey.routes.links.map((link): EntryPoint => ({ kind: 'link', linkId: link.id })),
];

/** The other entry points whose questions change along with this one's. */
export const sharingWith = (journeys: Journey[], entry: EntryPoint): EntryPoint[] => {
    const journey = journeyOfEntry(journeys, entry);
    return journey ? entriesOfJourney(journey).filter((other) => !sameEntry(other, entry)) : [];
};

export const replaceJourney = (journeys: Journey[], next: Journey): Journey[] =>
    journeys.map((journey) => (journey.id === next.id ? next : journey));

export const setTopicOffered = (journeys: Journey[], topicId: number, offered: boolean): Journey[] => {
    const current = registrationJourneyOf(journeys, TYPE, topicId);
    if (offered) {
        const target = current ?? defaultJourneyOf(journeys);
        return target && !current ? assignRegistrationTopic(journeys, target.id, topicId) : journeys;
    }
    return current ? unassignRegistrationTopic(journeys, current.id, topicId) : journeys;
};

const withoutLink = (journeys: Journey[], linkId: string): Journey[] =>
    journeys.map((journey) =>
        journey.routes.links.some((link) => link.id === linkId)
            ? setRoutes(journey, {
                  ...journey.routes,
                  links: journey.routes.links.filter((link) => link.id !== linkId),
              })
            : journey,
    );

/** Stores a link on its journey, a new one on the default journey. The slug stays as it was. */
export const saveLink = (journeys: Journey[], link: JourneyLink): Journey[] => {
    const current = journeyOfEntry(journeys, { kind: 'link', linkId: link.id });
    const target = current ?? defaultJourneyOf(journeys);
    if (!target) return journeys;
    const stored = findLink(journeys, link.id);
    const kept = { ...link, slug: stored?.slug ?? link.slug };
    return journeys.map((journey) =>
        journey.id === target.id
            ? setRoutes(journey, {
                  ...journey.routes,
                  links: stored
                      ? journey.routes.links.map((other) => (other.id === link.id ? kept : other))
                      : [...journey.routes.links, kept],
              })
            : journey,
    );
};

export const removeLink = withoutLink;

const moveEntryTo = (journeys: Journey[], entry: EntryPoint, journeyId: string): Journey[] => {
    if (entry.kind === 'topic') return assignRegistrationTopic(journeys, journeyId, entry.topicId);
    const link = findLink(journeys, entry.linkId);
    if (!link) return journeys;
    return withoutLink(journeys, entry.linkId).map((journey) =>
        journey.id === journeyId
            ? setRoutes(journey, { ...journey.routes, links: [...journey.routes.links, link] })
            : journey,
    );
};

/** Gives an entry point a copy of its questions, so changing them leaves the others alone. */
export const giveOwnQuestions = (journeys: Journey[], entry: EntryPoint, newJourneyId: string, name: string) => {
    const source = journeyOfEntry(journeys, entry);
    if (!source) return journeys;
    const copy = duplicateJourney(journeys, source.id, newJourneyId, name);
    return copy ? moveEntryTo([...journeys, copy], entry, copy.id) : journeys;
};

/** Lets an entry point ask the default questions again. */
export const backToDefaultQuestions = (journeys: Journey[], entry: EntryPoint) => {
    const target = defaultJourneyOf(journeys);
    return target ? moveEntryTo(journeys, entry, target.id) : journeys;
};

/**
 * Mailberatung journeys no entry point leads to any more, except the default one. They were copies
 * made here, and nothing else can reach them, so saving drops them.
 */
export const unusedJourneys = (journeys: Journey[]): Journey[] => {
    const fallback = defaultJourneyOf(journeys);
    return mailJourneys(journeys).filter(
        (journey) =>
            journey.id !== fallback?.id &&
            journey.routes.registration.length === 0 &&
            journey.routes.links.length === 0,
    );
};

export const withoutUnused = (journeys: Journey[]): Journey[] => {
    const unused = new Set(unusedJourneys(journeys).map((journey) => journey.id));
    return journeys.filter((journey) => !unused.has(journey.id));
};

export const registrationSteps = (journey: Journey): JourneyStep[] => journey.phases.departure;

/** What can be added to the registration: an own question, or a platform step taken out before. */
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

/** What goes to the store: copies nobody uses dropped, new links given a slug, changed questions versioned. */
export const prepareForSave = (next: Journey[], stored: Journey[]): Journey[] =>
    fixLinkSlugs(withoutUnused(next)).map((journey) => {
        const before = stored.find((candidate) => candidate.id === journey.id);
        return before ? prepareJourneyForPublish(journey, before) : journey;
    });
