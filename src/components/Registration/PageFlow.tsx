import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import classNames from 'classnames';
import CallSplit from '@mui/icons-material/CallSplit';
import LockOutlined from '@mui/icons-material/LockOutlined';
import type { Journey, JourneyTopic, JourneyStep } from '../Journeys/journey';
import { stepTitle } from '../Journeys/stepText';
import { pagesOf, setPageCondition, stepsOfPage, type PageResult } from './registrationPages';
import { conditionSources, mustShow, type PageCondition } from './pageConditions';
import { conditionText } from './conditionText';
import { ConditionEditor } from './ConditionEditor';
import styles from './styles.module.scss';

/** A question block by its first question, like the page list does. */
const blockName = (step: JourneyStep, language: string, t: Parameters<typeof stepTitle>[2]) =>
    step.title[language] ||
    step.questions?.[0]?.label[language] ||
    step.title.de ||
    step.questions?.[0]?.label.de ||
    stepTitle(step, language, t);

interface PageFlowProps {
    journey: Journey;
    topics: JourneyTopic[];
    language: string;
    selectedPage: number;
    onSelectPage: (index: number) => void;
    onChange: (result: PageResult) => boolean;
}

/**
 * The pages as a flowchart: every page on the main line, a page shown only on a condition to the
 * side of it, with the condition on the branch. The person skips a branch whose condition fails and
 * goes on with the next page.
 */
export const PageFlow = ({ journey, topics, language, selectedPage, onSelectPage, onChange }: PageFlowProps) => {
    const { t } = useTranslation();
    const [editing, setEditing] = useState<string>();
    const pages = pagesOf(journey);

    return (
        <section className={styles.pageFlow} aria-label={t('registration.condition.flowTitle')}>
            <ol className={styles.pageFlowList}>
                {pages.map((page, index) => {
                    const sources = conditionSources(journey, pages, page.id);
                    const fixed = mustShow(journey, page);
                    const steps = stepsOfPage(journey, page);
                    const name =
                        page.title[language] ||
                        page.title.de ||
                        (steps[0] ? blockName(steps[0], language, t) : '') ||
                        t('registration.page.number', { number: index + 1 });
                    const branch = Boolean(page.when);
                    const node = (
                        <button
                            type="button"
                            className={classNames(styles.flowNode, styles.flowProcess, styles.pageFlowNode, {
                                [styles.builderPageSelected]: index === selectedPage,
                            })}
                            onClick={() => onSelectPage(index)}
                        >
                            <span className={styles.flowNodeHead}>
                                {fixed && <LockOutlined aria-hidden />}
                                <strong>{name}</strong>
                            </span>
                            <span className={styles.help}>
                                {t('registration.page.number', { number: index + 1 })}
                                {steps.length > 0 &&
                                    `: ${steps.map((step) => blockName(step, language, t)).join(', ')}`}
                            </span>
                        </button>
                    );
                    return (
                        <li
                            key={page.id}
                            className={classNames(styles.pageFlowRow, { [styles.pageFlowBranch]: branch })}
                            data-testid={`registration-flow-page-${index + 1}`}
                        >
                            <div className={styles.pageFlowSpine}>
                                {branch ? (
                                    <span className={styles.pageFlowSkip}>{t('registration.condition.otherwise')}</span>
                                ) : (
                                    node
                                )}
                            </div>
                            <div className={styles.pageFlowSide}>
                                {branch && (
                                    <>
                                        <span className={styles.pageFlowDiamond}>
                                            <CallSplit aria-hidden />
                                            {conditionText(page.when, sources, topics, language, t)}
                                        </span>
                                        {node}
                                    </>
                                )}
                                {!fixed && editing !== page.id && (
                                    <button
                                        type="button"
                                        className={styles.pageFlowEdit}
                                        onClick={() => setEditing(page.id)}
                                    >
                                        {branch ? t('registration.condition.edit') : t('registration.condition.add')}
                                    </button>
                                )}
                                {editing === page.id && (
                                    <ConditionEditor
                                        when={page.when}
                                        sources={sources}
                                        topics={topics}
                                        language={language}
                                        onApply={(when: PageCondition | undefined) => {
                                            if (onChange(setPageCondition(journey, page.id, when)))
                                                setEditing(undefined);
                                        }}
                                        onCancel={() => setEditing(undefined)}
                                    />
                                )}
                            </div>
                        </li>
                    );
                })}
            </ol>
        </section>
    );
};
