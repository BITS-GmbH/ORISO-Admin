import { describe, expect, it } from 'vite-plus/test';
import { shippedJourneys, type Journey } from '../Journeys/journey';
import { fakeTranslator } from '../Journeys/journeyFakes';
import { completeLanguages, isTranslated, translateProcess } from './processTranslation';
import { addPage, pagesOf, renamePage, type PageResult } from './registrationPages';

const ok = (result: PageResult) => {
    if (!result.ok) throw new Error(result.reason);
    return result.journey;
};
const standard = (): Journey =>
    shippedJourneys([{ id: 1, name: 'Sucht' }]).find((journey) => journey.conversationType === 'AGENCY_COUNSELLING')!;

describe('translating a registration process', () => {
    it('fills every missing language of blocks and page headings, and keeps what a person wrote', async () => {
        const withPage = ok(addPage(standard(), 'new:page-1', { de: 'Über dich', en: 'About you (own)' }));
        expect(isTranslated(withPage)).toBe(false);
        const translated = await translateProcess(withPage, fakeTranslator);
        expect(completeLanguages(translated)).toContain('fr');
        const page = pagesOf(translated).find((candidate) => candidate.id === 'new:page-1')!;
        expect(page.title.en).toBe('About you (own)');
        expect(page.title.fr).toBe('Über dich (fr)');
        expect(isTranslated(translated)).toBe(true);
    });

    it('counts a page heading only once it has an original', () => {
        const unnamed = ok(addPage(standard(), 'new:page-1', {}));
        const named = ok(renamePage(unnamed, 'new:page-1', { de: 'Über dich' }));
        expect(completeLanguages(named)).not.toContain('fr');
    });
});
