import type { TFunction } from 'i18next';
import type { LangMap } from '../ConversationModules/conversationModule';
import type { JourneyTopic } from '../Journeys/journey';
import { sameSource, type ConditionRule, type ConditionSource, type PageCondition } from './pageConditions';

const textOf = (text: LangMap | undefined, language: string) => text?.[language] || text?.de || '';

const topicNames = (ids: number[], topics: JourneyTopic[]) =>
    ids.map((id) => topics.find((topic) => topic.id === id)?.name ?? `#${id}`);

/** The source a rule reads, in the editor's words: "Thema", "Angekreuzte Themen" or the question. */
export const sourceLabel = (source: ConditionSource, language: string, t: TFunction) => {
    if (source.kind === 'topic') return t('registration.condition.source.topic');
    if (source.kind === 'topics') return t('registration.condition.source.topics');
    return textOf(source.label, language) || t('registration.condition.source.question');
};

const ruleText = (
    rule: ConditionRule,
    sources: ConditionSource[],
    topics: JourneyTopic[],
    language: string,
    t: TFunction,
) => {
    if (rule.kind !== 'answer') {
        return t(`registration.condition.rule.${rule.kind}`, {
            values: topicNames(rule.topicIds, topics).join(t('registration.condition.or')),
        });
    }
    const source = sources.find((candidate) => sameSource(candidate, rule));
    const options = source?.kind === 'answer' ? source.options : [];
    return t('registration.condition.rule.answer', {
        question: source ? sourceLabel(source, language, t) : '?',
        values: rule.optionIds
            .map((id) => `„${textOf(options.find((option) => option.id === id)?.label, language) || id}“`)
            .join(t('registration.condition.or')),
    });
};

/** "Nur wenn Thema ist Alkohol und „Grund“ ist Angehörige/r", or "Immer". */
export const conditionText = (
    when: PageCondition | undefined,
    sources: ConditionSource[],
    topics: JourneyTopic[],
    language: string,
    t: TFunction,
) => {
    if (!when || when.rules.length === 0) return t('registration.condition.always');
    const joiner = when.match === 'any' ? t('registration.condition.anyJoin') : t('registration.condition.allJoin');
    return t('registration.condition.only', {
        rules: when.rules.map((rule) => ruleText(rule, sources, topics, language, t)).join(joiner),
    });
};
