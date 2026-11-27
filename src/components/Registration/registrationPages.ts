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

/**
 * The check-in as pages of blocks. Pages are stored beside Frank's steps; the order of the
 * check-in steps always follows the pages, so the step rules (topic first, postcode before the
 * Beratungsstelle) keep holding and the server checks them as before.
 */

export type PageRefusal = 'order' | 'topicFirst';

export type PageResult = { ok: true; journey: Journey } | { ok: false; reason: PageRefusal };

const steps = (journey: Journey) => journey.phases.departure;

const stepPage = (step: JourneyStep): JourneyPage => ({ id: `page:${step.id}`, title: {}, stepIds: [step.id] });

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
    return [...stored, ...loose.map(stepPage)];
};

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
    const topicPage = pages.findIndex((page) => page.stepIds.some((id) => byId.get(id)?.core === 'topic'));
    if (topicPage > 0 || (topicPage === 0 && byId.get(pages[0].stepIds[0])?.core !== 'topic')) {
        return { ok: false, reason: 'topicFirst' };
    }
    if (!hasValidOrder(ordered)) return { ok: false, reason: 'order' };
    return { ok: true, journey: { ...journey, pages, phases: { ...journey.phases, departure: ordered } } };
};

const update = (journey: Journey, change: (pages: JourneyPage[]) => JourneyPage[]) =>
    withPages(journey, change(pagesOf(journey)));

const hasTitle = (page: JourneyPage) => Object.values(page.title).some((value) => value?.trim());

/** A page the admin never named goes once its last block moves away; a named one stays. */
const withoutEmptied = (before: JourneyPage[], after: JourneyPage[]) => {
    const wasFilled = new Set(before.filter((page) => page.stepIds.length > 0).map((page) => page.id));
    return after.filter((page) => page.stepIds.length > 0 || hasTitle(page) || !wasFilled.has(page.id));
};

/** Puts a block at `index` of a page, taken out of wherever it was. Only the topic choice stays put. */
export const moveBlock = (journey: Journey, stepId: string, toPageId: string, index: number): PageResult => {
    const step = steps(journey).find((candidate) => candidate.id === stepId);
    if (!step || step.core === 'topic') return { ok: false, reason: 'topicFirst' };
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
        const at = afterPageId ? pages.findIndex((page) => page.id === afterPageId) + 1 : pages.length;
        const next = [...pages];
        next.splice(at > 0 ? at : pages.length, 0, { id, title, stepIds: [] });
        return next;
    });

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
export const removePage = (journey: Journey, pageId: string): PageResult =>
    update(journey, (pages) => {
        const index = pages.findIndex((page) => page.id === pageId);
        if (index < 0 || pages.length === 1) return pages;
        const heir = index > 0 ? index - 1 : 1;
        return pages
            .map((page, i) => {
                if (i !== heir) return page;
                const moved = pages[index].stepIds;
                return { ...page, stepIds: heir < index ? [...page.stepIds, ...moved] : [...moved, ...page.stepIds] };
            })
            .filter((page) => page.id !== pageId);
    });

/** Adds a block at the end of a page, if the rules allow it there. */
export const addBlock = (journey: Journey, pageId: string, draft: NewStep, id: string): PageResult => {
    const pages = pagesOf(journey);
    const added = addStep(journey, 'departure', draft, id);
    if (added === journey) return { ok: false, reason: 'order' };
    return withPages(
        added,
        pages.map((page) => (page.id === pageId ? { ...page, stepIds: [...page.stepIds, id] } : page)),
    );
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
export const pagesForCopy = (source: Journey, copyId: string): JourneyPage[] =>
    pagesOf(source).map((page) => ({
        ...page,
        id: `${copyId}:${page.id}`,
        stepIds: page.stepIds.map((stepId) => `${copyId}:${stepId}`),
    }));
