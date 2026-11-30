import {
    addStep,
    canRemoveStep,
    hasValidOrder,
    removeStep,
    type Journey,
    type JourneyPage,
    type JourneyStep,
    type NewStep,
} from '../Journeys/journey';
import type { LangMap } from '../ConversationModules/conversationModule';
import {
    agencyRulesValid,
    conditionsValid,
    withoutStaleChoices,
    type AgencyRule,
    type PageCondition,
} from './pageConditions';

/**
 * The check-in as pages of blocks. Pages are stored beside Frank's steps; the order of the
 * check-in steps always follows the pages, so the step rules (topic first, postcode before the
 * Beratungsstelle) keep holding and the server checks them as before.
 */

export type PageRefusal = 'order' | 'topicPage' | 'accountLast' | 'condition';

export type PageResult = { ok: true; journey: Journey } | { ok: false; reason: PageRefusal };

const steps = (journey: Journey) => journey.phases.departure;

const stepPage = (step: JourneyStep): JourneyPage => ({ id: `page:${step.id}`, title: {}, stepIds: [step.id] });

const ACCOUNT_CORES = ['username', 'consent', 'email'];

/** The registration's access screen shows username, password, consent and e-mail together. */
export const accountStepsOf = (journey: Journey) =>
    ACCOUNT_CORES.map((core) => steps(journey).find((step) => step.core === core)).filter(
        (step): step is JourneyStep => step !== undefined,
    );

export const isAccountStep = (step: JourneyStep) => ACCOUNT_CORES.includes(step.core ?? '');

const topicOf = (journey: Journey) => steps(journey).find((step) => step.core === 'topic');

const asksTopicFirst = (journey: Journey, pages: JourneyPage[]) => {
    const topic = topicOf(journey);
    const first = pages.find((page) => page.stepIds.length > 0);
    return topic !== undefined && (first === undefined || first.stepIds[0] === topic.id);
};

/**
 * Asked first, the topic choice is page 1 and nothing else: there the topic decides which process
 * runs. Asked later (ADR-039) it is a block like any other.
 */
const withTopicPageFirst = (journey: Journey, pages: JourneyPage[]): JourneyPage[] => {
    const topic = topicOf(journey);
    if (!topic || !asksTopicFirst(journey, pages)) return pages;
    const home = pages.find((page) => page.stepIds.includes(topic.id));
    const rest = pages
        .map((page) => ({ ...page, stepIds: page.stepIds.filter((id) => id !== topic.id) }))
        .filter((page) => page.id !== home?.id || page.stepIds.length > 0)
        .map((page) => (page.id === home?.id ? { ...page, id: `${page.id}:rest`, title: {} } : page));
    return [{ id: home?.id ?? stepPage(topic).id, title: home?.title ?? {}, stepIds: [topic.id] }, ...rest];
};

const withAccountPageLast = (journey: Journey, pages: JourneyPage[]): JourneyPage[] => {
    const account = accountStepsOf(journey).map((step) => step.id);
    if (account.length === 0) return pages;
    const home =
        pages.find((page) => page.stepIds.includes(account[0])) ??
        pages.find((page) => page.stepIds.some((id) => account.includes(id)));
    const rest = pages
        .map((page) => ({
            ...page,
            id: page.id === home?.id ? `${page.id}:rest` : page.id,
            title: page.id === home?.id ? {} : page.title,
            stepIds: page.stepIds.filter((id) => !account.includes(id)),
            wasEmpty: page.stepIds.length === 0,
        }))
        .filter((page) => page.stepIds.length > 0 || page.wasEmpty)
        .map(({ wasEmpty, ...page }) => page);
    return [...rest, { id: home?.id ?? 'page:account', title: home?.title ?? {}, stepIds: account }];
};

export const isAccountPage = (journey: Journey, page: JourneyPage) =>
    page.stepIds.length > 0 && page.stepIds.every((id) => accountStepsOf(journey).some((step) => step.id === id));

/** The stored pages, cleaned: unknown steps dropped, steps on no page appended one page each. */
export const pagesOf = (journey: Journey): JourneyPage[] => {
    const known = new Set(steps(journey).map((step) => step.id));
    const seen = new Set<string>();
    const stored = (journey.pages ?? []).map((page) => ({
        ...page,
        stepIds: page.stepIds.filter((id) => {
            if (!known.has(id) || seen.has(id)) return false;
            seen.add(id);
            return true;
        }),
    }));
    const loose = steps(journey).filter((step) => !seen.has(step.id));
    return withoutStaleChoices(
        journey,
        withTopicPageFirst(journey, withAccountPageLast(journey, [...stored, ...loose.map(stepPage)])),
    );
};

/** Whether the process asks something before the topic; it then has to run every topic. */
export const asksTopicLater = (journey: Journey) => {
    const topic = topicOf(journey);
    return topic !== undefined && !asksTopicFirst(journey, pagesOf(journey));
};

/** The page 1 that asks the topic first, alone. */
export const isTopicPage = (journey: Journey, page: JourneyPage) =>
    page.stepIds.length === 1 &&
    page.stepIds[0] === topicOf(journey)?.id &&
    pagesOf(journey).find((candidate) => candidate.stepIds.length > 0)?.id === page.id;

export const stepsOfPage = (journey: Journey, page: JourneyPage): JourneyStep[] =>
    page.stepIds
        .map((id) => steps(journey).find((step) => step.id === id))
        .filter((step): step is JourneyStep => step !== undefined);

/** Sets the pages and puts the check-in steps in their order, or says why that order is refused. */
export const withPages = (journey: Journey, pages: JourneyPage[]): PageResult => {
    const byId = new Map(steps(journey).map((step) => [step.id, step]));
    const ordered = pages
        .flatMap((page) => page.stepIds)
        .map((id) => byId.get(id))
        .filter((step): step is JourneyStep => step !== undefined);
    if (ordered.length !== byId.size) return { ok: false, reason: 'order' };
    const topic = topicOf(journey);
    if (topic && ordered[0]?.id === topic.id && (pages[0]?.stepIds.length !== 1 || pages[0].stepIds[0] !== topic.id)) {
        return { ok: false, reason: 'topicPage' };
    }
    if (!hasValidOrder(ordered, true)) return { ok: false, reason: 'order' };
    const accountIds = accountStepsOf(journey).map((step) => step.id);
    if (accountIds.length > 0) {
        const last = pages[pages.length - 1];
        const onLast = last?.stepIds.join() === accountIds.join();
        const elsewhere = pages.slice(0, -1).some((page) => page.stepIds.some((id) => accountIds.includes(id)));
        if (!onLast || elsewhere) return { ok: false, reason: 'accountLast' };
    }
    if (!conditionsValid(journey, pages) || !agencyRulesValid(journey, pages)) {
        return { ok: false, reason: 'condition' };
    }
    return { ok: true, journey: { ...journey, pages, phases: { ...journey.phases, departure: ordered } } };
};

const update = (journey: Journey, change: (pages: JourneyPage[]) => JourneyPage[]) =>
    withPages(journey, withTopicPageFirst(journey, change(pagesOf(journey))));

const hasTitle = (page: JourneyPage) => Object.values(page.title).some((value) => value?.trim());

/** A page the admin never named goes once its last block moves away; a named one stays. */
const withoutEmptied = (before: JourneyPage[], after: JourneyPage[]) => {
    const wasFilled = new Set(before.filter((page) => page.stepIds.length > 0).map((page) => page.id));
    return after.filter((page) => page.stepIds.length > 0 || hasTitle(page) || !wasFilled.has(page.id));
};

/**
 * Puts a block at `index` of a page, taken out of wherever it was. The topic choice moved to the
 * very front becomes page 1 of its own again.
 */
export const moveBlock = (journey: Journey, stepId: string, toPageId: string, index: number): PageResult => {
    const step = steps(journey).find((candidate) => candidate.id === stepId);
    if (!step) return { ok: false, reason: 'order' };
    if (isAccountStep(step)) return { ok: false, reason: 'accountLast' };
    return update(journey, (pages) => {
        const without = pages.map((page) => ({ ...page, stepIds: page.stepIds.filter((id) => id !== stepId) }));
        const moved = without.map((page) => {
            if (page.id !== toPageId) return page;
            const stepIds = [...page.stepIds];
            stepIds.splice(Math.max(0, Math.min(index, stepIds.length)), 0, stepId);
            return { ...page, stepIds };
        });
        return withoutEmptied(pages, moved);
    });
};

/** One place up or down, across the page border when it is at the edge of its page. */
export const nudgeBlock = (journey: Journey, stepId: string, direction: -1 | 1): PageResult => {
    const pages = pagesOf(journey);
    const pageIndex = pages.findIndex((page) => page.stepIds.includes(stepId));
    if (pageIndex < 0) return { ok: false, reason: 'order' };
    const page = pages[pageIndex];
    const index = page.stepIds.indexOf(stepId);
    const target = index + direction;
    if (target >= 0 && target < page.stepIds.length) return moveBlock(journey, stepId, page.id, target);
    const neighbour = pages[pageIndex + direction];
    if (!neighbour) return { ok: false, reason: 'order' };
    return moveBlock(journey, stepId, neighbour.id, direction === -1 ? neighbour.stepIds.length : 0);
};

export const canNudge = (journey: Journey, stepId: string, direction: -1 | 1) =>
    nudgeBlock(journey, stepId, direction).ok;

export const addPage = (journey: Journey, id: string, title: LangMap, afterPageId?: string): PageResult =>
    update(journey, (pages) => {
        const end = accountStepsOf(journey).length > 0 ? pages.length - 1 : pages.length;
        const at = afterPageId ? pages.findIndex((page) => page.id === afterPageId) + 1 : end;
        const next = [...pages];
        next.splice(at > 0 ? at : pages.length, 0, { id, title, stepIds: [] });
        return next;
    });

/** Sets the rules that narrow the centres by answers. */
export const setAgencyRules = (journey: Journey, agencyRules: AgencyRule[]): PageResult =>
    withPages({ ...journey, agencyRules }, pagesOf(journey));

/** Sets when a page shows; `undefined` shows it always. */
export const setPageCondition = (journey: Journey, pageId: string, when: PageCondition | undefined): PageResult =>
    update(journey, (pages) =>
        pages.map((page) => {
            if (page.id !== pageId) return page;
            const always = { ...page };
            delete always.when;
            return when && when.rules.length > 0 ? { ...always, when } : always;
        }),
    );

export const renamePage = (journey: Journey, pageId: string, title: LangMap): PageResult =>
    update(journey, (pages) => pages.map((page) => (page.id === pageId ? { ...page, title } : page)));

/** Moves a whole page; the first page keeps the topic choice in front. */
export const movePage = (journey: Journey, pageId: string, direction: -1 | 1): PageResult =>
    update(journey, (pages) => {
        const index = pages.findIndex((page) => page.id === pageId);
        const target = index + direction;
        if (index < 0 || target < 0 || target >= pages.length) return pages;
        const next = [...pages];
        [next[index], next[target]] = [next[target], next[index]];
        return next;
    });

/** A page goes; its blocks join the page before it (or after it, for the first page). */
const removeAnyPage = (journey: Journey, pageId: string): PageResult =>
    update(journey, (pages) => {
        const index = pages.findIndex((page) => page.id === pageId);
        if (index < 0 || pages.length === 1) return pages;
        const previousIsTopic = index > 0 && isTopicPage(journey, pages[index - 1]);
        const heir = index > 0 && !previousIsTopic ? index - 1 : index + 1;
        if (heir >= pages.length) return pages;
        return pages
            .map((page, i) => {
                if (i !== heir) return page;
                const moved = pages[index].stepIds;
                return { ...page, stepIds: heir < index ? [...page.stepIds, ...moved] : [...moved, ...page.stepIds] };
            })
            .filter((page) => page.id !== pageId);
    });

export const removePage = (journey: Journey, pageId: string): PageResult => {
    const page = pagesOf(journey).find((candidate) => candidate.id === pageId);
    if (page && isTopicPage(journey, page)) return { ok: false, reason: 'topicPage' };
    return removeAnyPage(journey, pageId);
};

const german = (text: LangMap | undefined): LangMap => (text?.de ? { de: text.de } : {});

/**
 * A new question starts with placeholder words in German and English. Only the German stays: an
 * English placeholder would outlive the question the editor then writes in German.
 */
const germanOnly = (journey: Journey, stepId: string): Journey => ({
    ...journey,
    phases: {
        ...journey.phases,
        departure: journey.phases.departure.map((step) =>
            step.id !== stepId
                ? step
                : {
                      ...step,
                      questions: step.questions?.map((question) => ({
                          ...question,
                          label: german(question.label),
                          options: question.options?.map((option) => ({ ...option, label: german(option.label) })),
                      })),
                  },
        ),
    },
});

/**
 * Adds a block to a page: at its end, or where the order rules first allow it on that page (the
 * language goes before the centre it narrows).
 */
export const addBlock = (journey: Journey, pageId: string, draft: NewStep, id: string): PageResult => {
    const pages = pagesOf(journey);
    const added = addStep(journey, 'departure', draft, id);
    if (added === journey) return { ok: false, reason: 'order' };
    const created = added.phases.departure.find((step) => step.id === id);
    if (created && isAccountStep(created)) {
        return withPages(added, pagesOf({ ...added, pages }));
    }
    const base = created?.kind === 'question' ? germanOnly(added, id) : added;
    const target = pages.find((page) => page.id === pageId);
    if (!target) return { ok: false, reason: 'order' };
    if (isTopicPage(journey, target)) return { ok: false, reason: 'topicPage' };
    const at = (index: number) =>
        withPages(
            base,
            pages.map((page) => {
                if (page.id !== pageId) return page;
                const stepIds = [...page.stepIds];
                stepIds.splice(index, 0, id);
                return { ...page, stepIds };
            }),
        );
    const atEnd = at(target.stepIds.length);
    if (atEnd.ok) return atEnd;
    for (let index = target.stepIds.length - 1; index >= 0; index -= 1) {
        const attempt = at(index);
        if (attempt.ok) return attempt;
    }
    return atEnd;
};

export const removeBlock = (journey: Journey, stepId: string): PageResult => {
    const step = steps(journey).find((candidate) => candidate.id === stepId);
    if (!step || !canRemoveStep(step)) return { ok: false, reason: 'order' };
    const before = pagesOf(journey);
    const pages = before.map((page) => ({
        ...page,
        stepIds: page.stepIds.filter((id) => id !== stepId),
    }));
    return withPages(removeStep(journey, 'departure', stepId), withoutEmptied(before, pages));
};

/** Pages of a copied journey point at the copy's step ids (see `duplicateJourney`). */
export const pagesForCopy = (source: Journey, copyId: string, copiedIds: Map<string, string>): JourneyPage[] =>
    pagesOf(source).map((page) => ({
        ...page,
        id: `${copyId}:${page.id}`,
        stepIds: page.stepIds.map((stepId) => copiedIds.get(stepId) ?? stepId),
    }));

/** Which id of the copy stands for which of the source: a copy keeps steps and questions in order. */
export const copiedIdsOf = (source: Journey, copy: Journey): Map<string, string> => {
    const ids = new Map<string, string>();
    (Object.keys(source.phases) as (keyof Journey['phases'])[]).forEach((phase) =>
        source.phases[phase].forEach((step, index) => {
            const copied = copy.phases[phase][index];
            if (!copied) return;
            ids.set(step.id, copied.id);
            step.questions?.forEach((question, at) => {
                const copiedQuestion = copied.questions?.[at];
                if (copiedQuestion) ids.set(question.id, copiedQuestion.id);
            });
        }),
    );
    return ids;
};
