import { useMemo, useState, type DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import classNames from 'classnames';
import Add from '@mui/icons-material/Add';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import CallSplit from '@mui/icons-material/CallSplit';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';
import DragIndicator from '@mui/icons-material/DragIndicator';
import EditOutlined from '@mui/icons-material/EditOutlined';
import KeyboardArrowDown from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUp from '@mui/icons-material/KeyboardArrowUp';
import LockOutlined from '@mui/icons-material/LockOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import type { TFunction } from 'i18next';
import { M3Select } from '../M3Select';
import { IconButton } from '../IconButton';
import { FloatingLabelInput } from '../FloatingLabelInput';
import {
    canRemoveStep,
    updateStep,
    type Journey,
    type JourneyPage,
    type JourneyStep,
    type JourneyTopic,
    type NewStep,
} from '../Journeys/journey';
import { conditionSources, mustShow, type PageCondition } from './pageConditions';
import { ConditionEditor } from './ConditionEditor';
import { AgencyRules, type AgencyChoice } from './AgencyRules';
import { conditionText } from './conditionText';
import { nextId } from '../Journeys/ids';
import { stepTitle } from '../Journeys/stepText';
import { addableSteps } from './registration';
import {
    addBlock,
    addPage,
    canNudge,
    isAccountPage,
    isTopicPage,
    moveBlock,
    movePage,
    nudgeBlock,
    pagesOf,
    removeBlock,
    removePage,
    renamePage,
    setPageCondition,
    stepsOfPage,
    type PageRefusal,
    type PageResult,
} from './registrationPages';
import { StepEditor } from './StepEditor';
import { StepStatus } from './StepStatus';
import styles from './styles.module.scss';

/** The topic asked after what the next page asks, so something comes before it. */
const askTopicLater = (journey: Journey, topicId: string, next: JourneyPage | undefined): PageResult =>
    next && !isAccountPage(journey, next)
        ? moveBlock(journey, topicId, next.id, next.stepIds.length)
        : { ok: false, reason: 'topicPage' };

const popupContainer = (node: HTMLElement) => node.parentElement ?? document.body;

/** What the editor reads on a block: its heading, or for a question block its first question. */
const blockName = (step: JourneyStep, language: string, t: TFunction) =>
    step.title[language] ||
    step.questions?.[0]?.label[language] ||
    step.title.de ||
    step.questions?.[0]?.label.de ||
    stepTitle(step, language, t);

const newStepLabelKey = (draft: NewStep) => {
    if (draft.kind === 'core') return `journeys.core.${draft.core}`;
    if (draft.kind === 'addon') return `journeys.addon.${draft.addon}`;
    return 'registration.add.question';
};

const newStepKey = (draft: NewStep) => {
    if (draft.kind === 'core') return `core:${draft.core}`;
    if (draft.kind === 'addon') return `addon:${draft.addon}`;
    return draft.kind;
};

interface PageBuilderProps {
    journey: Journey;
    topics: JourneyTopic[];
    agencies: AgencyChoice[];
    onChange: (journey: Journey) => void;
    onSelectPage: (index: number) => void;
    selectedPage: number;
    onEditing: (editing: boolean) => void;
    language: string;
}

export const PageBuilder = ({
    journey,
    topics,
    agencies,
    onChange,
    onSelectPage,
    selectedPage,
    onEditing,
    language,
}: PageBuilderProps) => {
    const { t } = useTranslation();
    const [editing, setEditingState] = useState<string>();
    const [refusal, setRefusal] = useState<PageRefusal>();
    const [conditionFor, setConditionFor] = useState<string>();
    const [dragged, setDragged] = useState<string>();
    const [dropAt, setDropAt] = useState<{ pageId: string; index: number }>();
    const pages = pagesOf(journey);
    const addOptions = useMemo(
        () =>
            addableSteps(journey).map((choice) => ({
                value: newStepKey(choice),
                label: t(newStepLabelKey(choice)),
                choice,
            })),
        [journey, t],
    );

    const setEditing = (id?: string) => {
        setEditingState(id);
        onEditing(id !== undefined);
    };
    const apply = (result: PageResult) => {
        if (result.ok === false) {
            setRefusal(result.reason);
            return false;
        }
        setRefusal(undefined);
        onChange(result.journey);
        return true;
    };

    const onDragOver = (event: DragEvent, pageId: string, index: number) => {
        if (!dragged) return;
        event.preventDefault();
        setDropAt({ pageId, index });
    };
    const onDrop = (event: DragEvent) => {
        event.preventDefault();
        if (dragged && dropAt) {
            const page = pages.find((candidate) => candidate.id === dropAt.pageId);
            const from = page?.stepIds.indexOf(dragged) ?? -1;
            const index = from >= 0 && from < dropAt.index ? dropAt.index - 1 : dropAt.index;
            apply(moveBlock(journey, dragged, dropAt.pageId, index));
        }
        setDragged(undefined);
        setDropAt(undefined);
    };

    const insertAfter = (pageId: string, pageIndex: number, conditional: boolean) => {
        const id = nextId('page');
        const title = conditional ? { [language]: t('registration.flow.newPage') } : {};
        if (apply(addPage(journey, id, title, pageId))) {
            onSelectPage(pageIndex + 1);
            if (conditional) setConditionFor(id);
        }
    };

    /** The connector above a page: its condition, which the person must meet to see it. */
    const conditionBar = (page: JourneyPage) => {
        if (mustShow(journey, page)) return null;
        const sources = conditionSources(journey, pages, page.id);
        if (conditionFor === page.id) {
            return (
                <ConditionEditor
                    when={page.when}
                    sources={sources}
                    topics={topics}
                    language={language}
                    onApply={(when: PageCondition | undefined) => {
                        if (apply(setPageCondition(journey, page.id, when))) setConditionFor(undefined);
                    }}
                    onCancel={() => setConditionFor(undefined)}
                />
            );
        }
        return page.when ? (
            <button
                type="button"
                className={styles.flowCondition}
                onClick={() => setConditionFor(page.id)}
                aria-label={t('registration.condition.edit')}
            >
                <CallSplit aria-hidden />
                {conditionText(page.when, sources, topics, language, t)}
                <EditOutlined aria-hidden className={styles.flowConditionEdit} />
            </button>
        ) : (
            <button type="button" className={styles.pageFlowEdit} onClick={() => setConditionFor(page.id)}>
                {t('registration.condition.add')}
            </button>
        );
    };

    const pageSection = (page: JourneyPage, pageIndex: number) => {
        const blocks = stepsOfPage(journey, page);
        if (isTopicPage(journey, page)) {
            return (
                <section
                    key={page.id}
                    className={classNames(styles.builderPage, styles.fixedPage, {
                        [styles.builderPageSelected]: pageIndex === selectedPage,
                    })}
                    aria-label={t('registration.page.topicTitle')}
                    data-testid="registration-page-1"
                >
                    <div className={styles.fixedPageHeader}>
                        <LockOutlined aria-hidden />
                        <span className={styles.stepText}>
                            <strong>{t('registration.page.topicTitle')}</strong>
                            <span className={styles.help}>{t('registration.page.topicHelp')}</span>
                        </span>
                        <span className={styles.rowActions}>
                            <IconButton
                                icon={<ArrowDownward />}
                                size={32}
                                ariaLabel={t('registration.page.askTopicLater')}
                                disabled={!askTopicLater(journey, page.stepIds[0], pages[pageIndex + 1]).ok}
                                onClick={() => apply(askTopicLater(journey, page.stepIds[0], pages[pageIndex + 1]))}
                            />
                            <IconButton
                                icon={<VisibilityOutlined />}
                                size={32}
                                ariaLabel={t('registration.page.preview', {
                                    name: t('registration.page.topicTitle'),
                                })}
                                onClick={() => onSelectPage(pageIndex)}
                            />
                        </span>
                    </div>
                </section>
            );
        }
        const pageName = page.title[language] || t('registration.page.number', { number: pageIndex + 1 });
        if (isAccountPage(journey, page)) {
            return (
                <section
                    key={page.id}
                    className={classNames(styles.builderPage, styles.fixedPage, {
                        [styles.builderPageSelected]: pageIndex === selectedPage,
                    })}
                    aria-label={t('registration.page.accountTitle')}
                    data-testid="registration-page-account"
                    onFocusCapture={() => onSelectPage(pageIndex)}
                >
                    <div className={styles.fixedPageHeader}>
                        <LockOutlined aria-hidden />
                        <span className={styles.stepText}>
                            <strong>{t('registration.page.accountTitle', { number: pageIndex + 1 })}</strong>
                            <span className={styles.help}>{t('registration.page.accountHelp')}</span>
                        </span>
                        <IconButton
                            icon={<VisibilityOutlined />}
                            size={32}
                            ariaLabel={t('registration.page.preview', { name: pageName })}
                            onClick={() => onSelectPage(pageIndex)}
                        />
                    </div>
                    <ol className={styles.steps}>
                        {blocks.map((step) => {
                            const name = blockName(step, language, t);
                            const open = editing === step.id;
                            return (
                                <li key={step.id} className={styles.stepItem}>
                                    <div className={styles.step}>
                                        <span className={styles.stepText}>
                                            <strong>{name}</strong>
                                            <span className={styles.help}>
                                                {step.description[language] || step.description.de}
                                            </span>
                                        </span>
                                        <StepStatus step={step} />
                                        <span className={styles.rowActions}>
                                            <IconButton
                                                icon={<EditOutlined />}
                                                size={32}
                                                ariaLabel={t('registration.step.edit', { name })}
                                                onClick={() => setEditing(open ? undefined : step.id)}
                                            />
                                            <IconButton
                                                icon={<DeleteOutline />}
                                                size={32}
                                                ariaLabel={t('registration.step.remove', { name })}
                                                disabled={!canRemoveStep(step)}
                                                onClick={() => apply(removeBlock(journey, step.id))}
                                            />
                                        </span>
                                    </div>
                                    {open && (
                                        <StepEditor
                                            step={step}
                                            language={language}
                                            onApply={({ id, ...patch }) => {
                                                onChange(updateStep(journey, 'departure', id, patch));
                                                setEditing(undefined);
                                            }}
                                            onCancel={() => setEditing(undefined)}
                                        />
                                    )}
                                </li>
                            );
                        })}
                    </ol>
                </section>
            );
        }
        return (
            <section
                key={page.id}
                className={classNames(styles.builderPage, {
                    [styles.builderPageSelected]: pageIndex === selectedPage,
                })}
                aria-label={pageName}
                data-testid={`registration-page-${pageIndex + 1}`}
                onFocusCapture={() => onSelectPage(pageIndex)}
                onDragOver={(event) => onDragOver(event, page.id, page.stepIds.length)}
                onDrop={onDrop}
            >
                <div className={styles.pageHeader}>
                    <span className={styles.pageNumber}>
                        {t('registration.page.number', { number: pageIndex + 1 })}
                    </span>
                    <FloatingLabelInput
                        label={t('registration.page.title')}
                        placeholder={blocks[0] ? blockName(blocks[0], language, t) : undefined}
                        value={page.title[language] ?? ''}
                        onChange={(event) =>
                            apply(renamePage(journey, page.id, { ...page.title, [language]: event.target.value }))
                        }
                    />
                    <span className={styles.rowActions}>
                        <IconButton
                            icon={<VisibilityOutlined />}
                            size={32}
                            ariaLabel={t('registration.page.preview', { name: pageName })}
                            onClick={() => onSelectPage(pageIndex)}
                        />
                        <IconButton
                            icon={<KeyboardArrowUp />}
                            size={32}
                            ariaLabel={t('registration.page.moveUp', { name: pageName })}
                            disabled={pageIndex === 0 || isTopicPage(journey, pages[pageIndex - 1])}
                            onClick={() => apply(movePage(journey, page.id, -1))}
                        />
                        <IconButton
                            icon={<KeyboardArrowDown />}
                            size={32}
                            ariaLabel={t('registration.page.moveDown', { name: pageName })}
                            disabled={pageIndex === pages.length - 1}
                            onClick={() => apply(movePage(journey, page.id, 1))}
                        />
                        <IconButton
                            icon={<DeleteOutline />}
                            size={32}
                            ariaLabel={t('registration.page.remove', { name: pageName })}
                            disabled={pages.filter((candidate) => !isTopicPage(journey, candidate)).length <= 1}
                            onClick={() => apply(removePage(journey, page.id))}
                        />
                    </span>
                </div>
                <ol className={styles.steps}>
                    {blocks.length === 0 && <li className={styles.emptyPage}>{t('registration.page.empty')}</li>}
                    {blocks.map((step, index) => {
                        const name = blockName(step, language, t);
                        const open = editing === step.id;
                        return (
                            <li
                                key={step.id}
                                className={classNames(styles.stepItem, {
                                    [styles.dropBefore]: dropAt?.pageId === page.id && dropAt.index === index,
                                })}
                                data-testid={`registration-block-${step.id}`}
                                draggable={!open}
                                onDragStart={(event) => {
                                    event.dataTransfer.setData('text/plain', step.id);
                                    setDragged(step.id);
                                }}
                                onDragEnd={() => {
                                    setDragged(undefined);
                                    setDropAt(undefined);
                                }}
                                onDragOver={(event) => {
                                    event.stopPropagation();
                                    onDragOver(event, page.id, index);
                                }}
                            >
                                <div
                                    className={classNames(styles.step, {
                                        [styles.stepDragging]: dragged === step.id,
                                    })}
                                >
                                    <span className={styles.dragHandle} aria-hidden>
                                        <DragIndicator />
                                    </span>
                                    <span className={styles.stepText}>
                                        <strong>{name}</strong>
                                        <span className={styles.help}>
                                            {step.description[language] || step.description.de}
                                        </span>
                                    </span>
                                    <StepStatus step={step} />
                                    <span className={styles.rowActions}>
                                        <IconButton
                                            icon={<ArrowUpward />}
                                            size={32}
                                            ariaLabel={t('registration.step.moveUp', { name })}
                                            disabled={!canNudge(journey, step.id, -1)}
                                            onClick={() => apply(nudgeBlock(journey, step.id, -1))}
                                        />
                                        <IconButton
                                            icon={<ArrowDownward />}
                                            size={32}
                                            ariaLabel={t('registration.step.moveDown', { name })}
                                            disabled={!canNudge(journey, step.id, 1)}
                                            onClick={() => apply(nudgeBlock(journey, step.id, 1))}
                                        />
                                        <IconButton
                                            icon={<EditOutlined />}
                                            size={32}
                                            ariaLabel={t('registration.step.edit', { name })}
                                            onClick={() => setEditing(open ? undefined : step.id)}
                                        />
                                        <IconButton
                                            icon={<DeleteOutline />}
                                            size={32}
                                            ariaLabel={t('registration.step.remove', { name })}
                                            disabled={!canRemoveStep(step)}
                                            onClick={() => apply(removeBlock(journey, step.id))}
                                        />
                                    </span>
                                </div>
                                {open && (
                                    <StepEditor
                                        step={step}
                                        language={language}
                                        onApply={({ id, ...patch }) => {
                                            onChange(updateStep(journey, 'departure', id, patch));
                                            setEditing(undefined);
                                        }}
                                        onCancel={() => setEditing(undefined)}
                                    />
                                )}
                            </li>
                        );
                    })}
                </ol>

                {addOptions.length > 0 && (
                    <M3Select<string>
                        aria-label={t('registration.add.toPage', { name: pageName })}
                        placeholder={t('registration.add.label')}
                        value={null as unknown as string}
                        options={addOptions.map(({ value, label }) => ({ value, label }))}
                        onChange={(value: string) => {
                            const picked = addOptions.find((option) => option.value === value);
                            if (!picked) return;
                            const id = nextId('step');
                            if (
                                apply(addBlock(journey, page.id, picked.choice, id)) &&
                                picked.choice.kind === 'question'
                            ) {
                                setEditing(id);
                            }
                        }}
                        getPopupContainer={popupContainer}
                    />
                )}
            </section>
        );
    };

    return (
        <div className={styles.builder}>
            {refusal && (
                <div className={styles.warning} role="alert">
                    <p>{t(`registration.refusal.${refusal}`)}</p>
                </div>
            )}
            <ol className={styles.flowList} aria-label={t('registration.flow.pagesTitle')}>
                {pages.map((page, pageIndex) => (
                    <li
                        key={page.id}
                        className={classNames(styles.flowItem, { [styles.flowItemBranch]: Boolean(page.when) })}
                        data-testid={`registration-flow-item-${pageIndex + 1}`}
                    >
                        {conditionBar(page)}
                        {pageSection(page, pageIndex)}
                        {!isAccountPage(journey, page) && (
                            <div className={styles.flowInsert}>
                                <button type="button" onClick={() => insertAfter(page.id, pageIndex, false)}>
                                    <Add aria-hidden />
                                    {t('registration.flow.insertPage')}
                                </button>
                                <button type="button" onClick={() => insertAfter(page.id, pageIndex, true)}>
                                    <CallSplit aria-hidden />
                                    {t('registration.flow.insertBranch')}
                                </button>
                            </div>
                        )}
                    </li>
                ))}
            </ol>
            <AgencyRules journey={journey} topics={topics} agencies={agencies} language={language} onChange={apply} />
        </div>
    );
};
