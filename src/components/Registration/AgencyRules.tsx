import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import Hub from '@mui/icons-material/HubOutlined';
import type { Journey, JourneyTopic } from '../Journeys/journey';
import { nextId } from '../Journeys/ids';
import { M3Button } from '../M3Button';
import { IconButton } from '../IconButton';
import { InputChipPicker } from '../InputChipPicker';
import { pagesOf, setAgencyRules, type PageResult } from './registrationPages';
import { agencyRuleSources, type AgencyRule, type PageCondition } from './pageConditions';
import { conditionText } from './conditionText';
import { ConditionEditor } from './ConditionEditor';
import styles from './styles.module.scss';

export interface AgencyChoice {
    id: number;
    name: string;
}

interface AgencyRulesProps {
    journey: Journey;
    topics: JourneyTopic[];
    agencies: AgencyChoice[];
    language: string;
    onChange: (result: PageResult) => boolean;
}

const RuleEditor = ({
    rule,
    journey,
    topics,
    agencies,
    language,
    onApply,
    onCancel,
}: {
    rule: AgencyRule | undefined;
    journey: Journey;
    topics: JourneyTopic[];
    agencies: AgencyChoice[];
    language: string;
    onApply: (rule: AgencyRule) => void;
    onCancel: () => void;
}) => {
    const { t } = useTranslation();
    const [agencyIds, setAgencyIds] = useState<number[]>(rule?.agencyIds ?? []);
    return (
        <ConditionEditor
            when={rule?.when}
            sources={agencyRuleSources(journey, pagesOf(journey))}
            topics={topics}
            language={language}
            allowAlways={false}
            extraComplete={agencyIds.length > 0}
            onApply={(when: PageCondition | undefined) =>
                when && onApply({ id: rule?.id ?? nextId('rule'), when, agencyIds })
            }
            onCancel={onCancel}
        >
            <p className={styles.help}>{t('registration.routing.agencies')}</p>
            <InputChipPicker
                ariaLabel={t('registration.routing.agencies')}
                options={agencies.map((agency) => ({ value: agency.id, label: agency.name }))}
                value={agencyIds}
                onChange={setAgencyIds}
                addLabel={t('registration.routing.addAgency')}
                removeLabel={(label) => t('registration.condition.removeValue', { name: label })}
            />
        </ConditionEditor>
    );
};

/**
 * Routing by answers: while a rule's condition holds, the registration offers only its centres.
 * Several holding rules narrow together; nearby centres outside them are never left without one.
 */
export const AgencyRules = ({ journey, topics, agencies, language, onChange }: AgencyRulesProps) => {
    const { t } = useTranslation();
    const [editing, setEditing] = useState<string>();
    const rules = journey.agencyRules ?? [];
    const sources = agencyRuleSources(journey, pagesOf(journey));
    const save = (next: AgencyRule[]) => {
        if (onChange(setAgencyRules(journey, next))) setEditing(undefined);
    };
    const agencyNames = (ids: number[]) =>
        ids.map((id) => agencies.find((agency) => agency.id === id)?.name ?? `#${id}`).join(', ');

    return (
        <section className={styles.routing} aria-labelledby="registration-routing-title">
            <h4 className={styles.blockTitle} id="registration-routing-title">
                <Hub aria-hidden /> {t('registration.routing.title')}
            </h4>
            <p className={styles.help}>{t('registration.routing.intro')}</p>
            <ul className={styles.routingList}>
                {rules.map((rule) => (
                    <li key={rule.id} className={styles.routingRule} data-testid="registration-routing-rule">
                        {editing === rule.id ? (
                            <RuleEditor
                                rule={rule}
                                journey={journey}
                                topics={topics}
                                agencies={agencies}
                                language={language}
                                onApply={(next) =>
                                    save(rules.map((candidate) => (candidate.id === rule.id ? next : candidate)))
                                }
                                onCancel={() => setEditing(undefined)}
                            />
                        ) : (
                            <>
                                <span className={styles.stepText}>
                                    <strong>{conditionText(rule.when, sources, topics, language, t)}</strong>
                                    <span className={styles.help}>
                                        {t('registration.routing.only', { agencies: agencyNames(rule.agencyIds) })}
                                    </span>
                                </span>
                                <span className={styles.rowActions}>
                                    <IconButton
                                        icon={<EditOutlined />}
                                        size={32}
                                        ariaLabel={t('registration.routing.edit')}
                                        onClick={() => setEditing(rule.id)}
                                    />
                                    <IconButton
                                        icon={<DeleteOutline />}
                                        size={32}
                                        ariaLabel={t('registration.routing.remove')}
                                        onClick={() => save(rules.filter((candidate) => candidate.id !== rule.id))}
                                    />
                                </span>
                            </>
                        )}
                    </li>
                ))}
            </ul>
            {editing === 'new' ? (
                <RuleEditor
                    rule={undefined}
                    journey={journey}
                    topics={topics}
                    agencies={agencies}
                    language={language}
                    onApply={(next) => save([...rules, next])}
                    onCancel={() => setEditing(undefined)}
                />
            ) : (
                <div>
                    <M3Button variant="text" icon={<Add />} onClick={() => setEditing('new')}>
                        {t('registration.routing.add')}
                    </M3Button>
                </div>
            )}
        </section>
    );
};
