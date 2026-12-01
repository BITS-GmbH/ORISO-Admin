import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';
import { M3Button } from '../M3Button';
import { M3Select } from '../M3Select';
import { IconButton } from '../IconButton';
import { InputChipPicker } from '../InputChipPicker';
import type { JourneyTopic } from '../Journeys/journey';
import { sameSource, type ConditionRule, type ConditionSource, type PageCondition } from './pageConditions';
import { sourceLabel } from './conditionText';
import styles from './styles.module.scss';

const popupContainer = (node: HTMLElement) => node.parentElement ?? document.body;

const keyOf = (source: ConditionSource | ConditionRule) =>
    source.kind === 'answer' ? `answer:${source.stepId}:${source.questionId}` : source.kind;

const emptyRule = (source: ConditionSource): ConditionRule =>
    source.kind === 'answer'
        ? { kind: 'answer', stepId: source.stepId, questionId: source.questionId, optionIds: [] }
        : { kind: source.kind, topicIds: [] };

/** The chips a rule shows: topic ids, or the indices of the chosen options. */
const chosenOf = (rule: ConditionRule, source: ConditionSource | undefined): number[] => {
    if (rule.kind !== 'answer') return rule.topicIds;
    if (source?.kind !== 'answer') return [];
    return rule.optionIds.map((id) => source.options.findIndex((option) => option.id === id)).filter((i) => i >= 0);
};

const withChosen = (rule: ConditionRule, source: ConditionSource | undefined, next: number[]): ConditionRule => {
    if (rule.kind !== 'answer') return { ...rule, topicIds: next };
    if (source?.kind !== 'answer') return rule;
    return { ...rule, optionIds: next.map((i) => source.options[i].id) };
};

/** The question nearest above the page, else whatever was asked last: what a branch most often reads. */
const defaultSource = (sources: ConditionSource[]) =>
    [...sources].reverse().find((source) => source.kind === 'answer') ?? sources[sources.length - 1];

interface ConditionEditorProps {
    when: PageCondition | undefined;
    sources: ConditionSource[];
    topics: JourneyTopic[];
    language: string;
    onApply: (when: PageCondition | undefined) => void;
    onCancel: () => void;
    /** Shown above the rules, e.g. the centres a routing rule allows. */
    children?: ReactNode;
    /** Whether that extra part is filled in; apply waits for it. */
    extraComplete?: boolean;
    /** Offer "show always" (a page) or not (a routing rule always has rules). */
    allowAlways?: boolean;
}

/** When a page shows: rules on earlier answers, joined by "and" or "or". */
export const ConditionEditor = ({
    when,
    sources,
    topics,
    language,
    onApply,
    onCancel,
    children,
    extraComplete = true,
    allowAlways = true,
}: ConditionEditorProps) => {
    const { t } = useTranslation();
    const [match, setMatch] = useState<PageCondition['match']>(when?.match ?? 'all');
    const [rules, setRules] = useState<ConditionRule[]>(
        when?.rules ?? (sources.length > 0 ? [emptyRule(defaultSource(sources))] : []),
    );
    const setRule = (index: number, rule: ConditionRule) =>
        setRules((current) => current.map((candidate, i) => (i === index ? rule : candidate)));
    const complete =
        extraComplete &&
        rules.length > 0 &&
        rules.every((rule) => (rule.kind === 'answer' ? rule.optionIds : rule.topicIds).length > 0);

    if (sources.length === 0) {
        return (
            <div className={styles.conditionEditor} data-testid="registration-condition-editor">
                <p className={styles.help}>{t('registration.condition.noSources')}</p>
                <div className={styles.footer}>
                    <M3Button variant="text" onClick={onCancel}>
                        {t('registration.action.cancel')}
                    </M3Button>
                </div>
            </div>
        );
    }

    return (
        <div className={styles.conditionEditor} data-testid="registration-condition-editor">
            {children}
            <p className={styles.help}>
                {t(allowAlways ? 'registration.condition.help' : 'registration.routing.help')}
            </p>
            {rules.length > 1 && (
                <M3Select<PageCondition['match']>
                    aria-label={t('registration.condition.match')}
                    value={match}
                    options={[
                        { value: 'all', label: t('registration.condition.matchAll') },
                        { value: 'any', label: t('registration.condition.matchAny') },
                    ]}
                    onChange={(value: PageCondition['match']) => setMatch(value)}
                    getPopupContainer={popupContainer}
                />
            )}
            {rules.map((rule, index) => {
                const source = sources.find((candidate) => sameSource(candidate, rule));
                const options =
                    source?.kind === 'answer'
                        ? source.options.map((option, i) => ({
                              value: i,
                              label: option.label[language] || option.label.de || option.id,
                          }))
                        : topics.map((topic) => ({ value: topic.id, label: topic.name }));
                const value = chosenOf(rule, source);
                return (
                    // eslint-disable-next-line react/no-array-index-key -- rules have no identity of their own
                    <div key={index} className={styles.conditionRule}>
                        {index > 0 && (
                            <span className={styles.conditionJoin}>
                                {match === 'any' ? t('registration.condition.or') : t('registration.condition.and')}
                            </span>
                        )}
                        <div className={styles.conditionRuleHead}>
                            <M3Select<string>
                                aria-label={t('registration.condition.source.label')}
                                value={keyOf(rule)}
                                options={sources.map((candidate) => ({
                                    value: keyOf(candidate),
                                    label: sourceLabel(candidate, language, t),
                                }))}
                                onChange={(key: string) => {
                                    const picked = sources.find((candidate) => keyOf(candidate) === key);
                                    if (picked) setRule(index, emptyRule(picked));
                                }}
                                getPopupContainer={popupContainer}
                            />
                            <span className={styles.help}>{t('registration.condition.is')}</span>
                            <IconButton
                                icon={<DeleteOutline />}
                                size={32}
                                ariaLabel={t('registration.condition.removeRule')}
                                onClick={() => setRules((current) => current.filter((_, i) => i !== index))}
                            />
                        </div>
                        <InputChipPicker
                            ariaLabel={t('registration.condition.values')}
                            options={options}
                            value={value}
                            onChange={(next) => setRule(index, withChosen(rule, source, next))}
                            addLabel={t('registration.condition.addValue')}
                            removeLabel={(label) => t('registration.condition.removeValue', { name: label })}
                        />
                    </div>
                );
            })}
            <div>
                <M3Button
                    variant="text"
                    icon={<Add />}
                    onClick={() => setRules((current) => [...current, emptyRule(defaultSource(sources))])}
                >
                    {t('registration.condition.addRule')}
                </M3Button>
            </div>
            <div className={styles.footer}>
                <M3Button variant="text" onClick={onCancel}>
                    {t('registration.action.cancel')}
                </M3Button>
                {when && allowAlways && (
                    <M3Button variant="text" onClick={() => onApply(undefined)}>
                        {t('registration.condition.clear')}
                    </M3Button>
                )}
                <M3Button
                    variant="tonal"
                    disabled={!complete}
                    onClick={() => onApply(rules.length > 0 ? { match, rules } : undefined)}
                >
                    {t('registration.action.apply')}
                </M3Button>
            </div>
        </div>
    );
};
