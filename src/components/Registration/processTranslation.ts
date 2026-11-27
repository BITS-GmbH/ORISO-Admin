import { MODULE_LANGUAGES, MODULE_SOURCE_LANGUAGE } from '../ConversationModules/conversationModule';
import { hasText, translationStatus, type Journey, type JourneyPage } from '../Journeys/journey';
import { translateStepMissing, type Translator } from '../Journeys/journeyTranslation';
import { pagesOf } from './registrationPages';

const pageMissing = (page: JourneyPage) =>
    hasText(page.title[MODULE_SOURCE_LANGUAGE])
        ? MODULE_LANGUAGES.filter((language) => !hasText(page.title[language]))
        : [];

/** Languages in which every block and every page heading of the registration is written. */
export const completeLanguages = (journey: Journey): string[] => {
    const steps = journey.phases.departure.map(translationStatus);
    const pages = pagesOf(journey).map(pageMissing);
    return MODULE_LANGUAGES.filter(
        (language) =>
            steps.every((status) => status.translated.includes(language) || status.missing.length === 0) &&
            pages.every((missing) => !missing.includes(language)),
    );
};

export const isTranslated = (journey: Journey) => completeLanguages(journey).length === MODULE_LANGUAGES.length;

/**
 * Fills every missing language of the registration by machine: each block with one call, the page
 * headings with one more. What a person wrote is never replaced.
 */
export const translateProcess = async (journey: Journey, translator: Translator): Promise<Journey> => {
    const departure = [];
    // eslint-disable-next-line no-restricted-syntax -- one call after the other, the provider limits bursts
    for (const step of journey.phases.departure) {
        // eslint-disable-next-line no-await-in-loop -- see above
        departure.push(await translateStepMissing(step, translator));
    }
    const pages = pagesOf(journey);
    const targets = [...new Set(pages.flatMap(pageMissing))];
    const texts = Object.fromEntries(
        pages
            .filter((page) => pageMissing(page).length > 0)
            .map((page) => [page.id, page.title[MODULE_SOURCE_LANGUAGE] as string]),
    );
    const titles =
        targets.length > 0 && Object.keys(texts).length > 0
            ? (await translator({ sourceLang: MODULE_SOURCE_LANGUAGE, targetLangs: targets, texts })).translations
            : {};
    const translatedPages = pages.map((page) => {
        const title = { ...page.title };
        pageMissing(page).forEach((language) => {
            const text = titles[language]?.[page.id];
            if (hasText(text)) title[language] = text;
        });
        return { ...page, title };
    });
    return { ...journey, pages: translatedPages, phases: { ...journey.phases, departure } };
};
