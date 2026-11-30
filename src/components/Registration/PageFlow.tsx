import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import classNames from 'classnames';
import AddCircleOutline from '@mui/icons-material/AddCircleOutlineOutlined';
import CallSplit from '@mui/icons-material/CallSplit';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';
import KeyboardArrowDown from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUp from '@mui/icons-material/KeyboardArrowUp';
import LockOutlined from '@mui/icons-material/LockOutlined';
import type { Journey, JourneyTopic, JourneyStep } from '../Journeys/journey';
import { nextId } from '../Journeys/ids';
import { stepTitle } from '../Journeys/stepText';
import { IconButton } from '../IconButton';
import {
    addPage,
    isAccountPage,
    isTopicPage,
    movePage,
    pagesOf,
    removePage,
    setPageCondition,
    stepsOfPage,
    type PageResult,
} from './registrationPages';
import { conditionSources, mustShow, type PageCondition } from './pageConditions';
import { conditionText } from './conditionText';
import { ConditionEditor } from './ConditionEditor';
import { AgencyRules, type AgencyChoice } from './AgencyRules';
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
    agencies: AgencyChoice[];
    language: string;
    selectedPage: number;
    onSelectPage: (index: number) => void;
    onChange: (result: PageResult) => boolean;
}

/**
 * The pages as a flowchart: every page on the main line, a page shown only on a condition to the
 * side of it, with the condition on the branch. The person skips a branch whose condition fails and
 * goes on with the next page. Pages move, branch off and go from here; their blocks are edited in
 * the page list.
 */
export const PageFlow = ({
    journey,
    topics,
    agencies,
    language,
    selectedPage,
    onSelectPage,
    onChange,
}: PageFlowProps) => {
    const { t } = useTranslation();
    const [editing, setEditing] = useState<string>();
    const pages = pagesOf(journey);

    const insertBranchAfter = (pageId: string, index: number) => {
        const id = nextId('page');
        if (onChange(addPage(journey, id, { de: t('registration.flow.newPage') }, pageId))) {
            onSelectPage(index + 1);
            setEditing(id);
        }
    };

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
                    const topicPage = isTopicPage(journey, page);
                    const accountPage = isAccountPage(journey, page);
                    const movable = !topicPage && !accountPage;
                    const node = (
                        <div
                            className={classNames(styles.flowNode, styles.pageFlowNode, {
                                [styles.builderPageSelected]: index === selectedPage,
                            })}
                        >
                            <button type="button" className={styles.pageFlowOpen} onClick={() => onSelectPage(index)}>
                                <span className={styles.flowNodeHead}>
                                    {fixed && <LockOutlined aria-hidden />}
                                    <strong>{name}</strong>
                                </span>
                                <span className={styles.help}>
                                    {t('registration.page.number', { number: index + 1 })}
                                    {steps.length > 0
                                        ? `: ${steps.map((step) => blockName(step, language, t)).join(', ')}`
                                        : `: ${t('registration.flow.emptyPage')}`}
                                </span>
                            </button>
                            {movable && (
                                <span className={styles.rowActions}>
                                    <IconButton
                                        icon={<KeyboardArrowUp />}
                                        size={32}
                                        ariaLabel={t('registration.page.moveUp', { name })}
                                        disabled={index === 0 || isTopicPage(journey, pages[index - 1])}
                                        onClick={() => onChange(movePage(journey, page.id, -1))}
                                    />
                                    <IconButton
                                        icon={<KeyboardArrowDown />}
                                        size={32}
                                        ariaLabel={t('registration.page.moveDown', { name })}
                                        disabled={index >= pages.length - 1 || isAccountPage(journey, pages[index + 1])}
                                        onClick={() => onChange(movePage(journey, page.id, 1))}
                                    />
                                    {!fixed && (
                                        <IconButton
                                            icon={<DeleteOutline />}
                                            size={32}
                                            ariaLabel={t('registration.page.remove', { name })}
                                            onClick={() => onChange(removePage(journey, page.id))}
                                        />
                                    )}
                                </span>
                            )}
                        </div>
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
                                {!accountPage && (
                                    <button
                                        type="button"
                                        className={styles.pageFlowInsert}
                                        onClick={() => insertBranchAfter(page.id, index)}
                                    >
                                        <AddCircleOutline aria-hidden />
                                        {t('registration.flow.insertBranch')}
                                    </button>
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
            <AgencyRules
                journey={journey}
                topics={topics}
                agencies={agencies}
                language={language}
                onChange={onChange}
            />
        </section>
    );
};
