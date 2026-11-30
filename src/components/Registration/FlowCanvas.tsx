import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import classNames from 'classnames';
import Add from '@mui/icons-material/Add';
import CallSplit from '@mui/icons-material/CallSplit';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import KeyboardArrowDown from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUp from '@mui/icons-material/KeyboardArrowUp';
import LockOutlined from '@mui/icons-material/LockOutlined';
import PinDropOutlined from '@mui/icons-material/PinDropOutlined';
import type { TFunction } from 'i18next';
import { M3Button } from '../M3Button';
import { IconButton } from '../IconButton';
import { Modal } from '../Modal';
import type { Journey, JourneyPage, JourneyStep, JourneyTopic } from '../Journeys/journey';
import { nextId } from '../Journeys/ids';
import { stepTitle } from '../Journeys/stepText';
import {
    addPage,
    isAccountPage,
    isTopicPage,
    movePage,
    pagesOf,
    removePage,
    setPageCondition,
    stepsOfPage,
    type PageRefusal,
    type PageResult,
} from './registrationPages';
import { conditionSources, mustShow, type PageCondition } from './pageConditions';
import { conditionText } from './conditionText';
import { ConditionEditor } from './ConditionEditor';
import { PageBuilder } from './PageBuilder';
import { AgencyRules, type AgencyChoice } from './AgencyRules';
import { STATS_POSTCODE_NODE, type LinkView } from './linkView';
import styles from './styles.module.scss';

const blockName = (step: JourneyStep, language: string, t: TFunction) =>
    step.title[language] ||
    step.questions?.[0]?.label[language] ||
    step.title.de ||
    step.questions?.[0]?.label.de ||
    stepTitle(step, language, t);

interface Edge {
    from: string;
    to: string;
    kind: 'next' | 'branch' | 'rejoin';
    label?: string;
}

/**
 * The flow between pages: each page goes on to the next page on the main line; a page with a
 * condition hangs off the main page before it and rejoins at the main page after it.
 */
export const flowEdges = (pages: JourneyPage[]): Edge[] => {
    const edges: Edge[] = [];
    const mains = pages.filter((page) => !page.when);
    mains.forEach((page, index) => {
        const next = mains[index + 1];
        if (!next) return;
        const between = pages.slice(pages.indexOf(page) + 1, pages.indexOf(next));
        edges.push({ from: page.id, to: next.id, kind: 'next', label: between.length > 0 ? 'otherwise' : undefined });
        between.forEach((branch) => {
            edges.push({ from: page.id, to: branch.id, kind: 'branch' });
            edges.push({ from: branch.id, to: next.id, kind: 'rejoin' });
        });
    });
    return edges;
};

interface Line {
    key: string;
    d: string;
    kind: Edge['kind'];
    label?: { x: number; y: number; text: string };
}

/** Draws the edges between the measured boxes; redrawn whenever the canvas changes size. */
const useLines = (edges: Edge[], deps: unknown[]) => {
    const root = useRef<HTMLDivElement>(null);
    const [lines, setLines] = useState<Line[]>([]);
    useLayoutEffect(() => {
        const element = root.current;
        if (!element) return undefined;
        const draw = () => {
            const box = element.getBoundingClientRect();
            const rectOf = (id: string) =>
                element.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`)?.getBoundingClientRect();
            setLines(
                edges.flatMap((edge): Line[] => {
                    const a = rectOf(edge.from);
                    const b = rectOf(edge.to);
                    if (!a || !b) return [];
                    const key = `${edge.kind}:${edge.from}:${edge.to}`;
                    if (edge.kind === 'next') {
                        const x = a.left + 32 - box.left;
                        const y1 = a.bottom - box.top;
                        const y2 = b.top - box.top;
                        return [
                            {
                                key,
                                kind: edge.kind,
                                d: `M ${x} ${y1} L ${x} ${y2 - 2}`,
                                label: edge.label ? { x: x + 8, y: (y1 + y2) / 2, text: edge.label } : undefined,
                            },
                        ];
                    }
                    if (edge.kind === 'branch') {
                        const x1 = a.right - box.left;
                        const y1 = a.top + Math.min(40, a.height / 2) - box.top;
                        const x2 = b.left - box.left;
                        const y2 = b.top + 24 - box.top;
                        const mid = (x1 + x2) / 2;
                        return [
                            { key, kind: edge.kind, d: `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2 - 2} ${y2}` },
                        ];
                    }
                    const x1 = b.left === a.left ? a.left + a.width / 2 - box.left : a.left + a.width / 2 - box.left;
                    const y1 = a.bottom - box.top;
                    const x2 = b.right - box.left;
                    const y2 = b.top + Math.min(40, b.height / 2) - box.top;
                    return [{ key, kind: edge.kind, d: `M ${x1} ${y1} C ${x1} ${y2}, ${x1} ${y2}, ${x2 + 2} ${y2}` }];
                }),
            );
        };
        draw();
        const observer = new ResizeObserver(draw);
        observer.observe(element);
        element.querySelectorAll('[data-node]').forEach((node) => observer.observe(node));
        return () => observer.disconnect();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- redrawn on the canvas' own changes
    }, deps);
    return { root, lines };
};

interface FlowCanvasProps {
    journey: Journey;
    topics: JourneyTopic[];
    agencies: AgencyChoice[];
    language: string;
    selectedPage: number;
    onSelectPage: (index: number) => void;
    onChange: (journey: Journey) => void;
    onEditing: (editing: boolean) => void;
    /** Shows the way through for one link: pages it skips greyed out, the page it adds drawn in. */
    linkView?: LinkView;
}

const withStatsPostcodeNode = (pages: JourneyPage[], view?: LinkView): JourneyPage[] => {
    if (!view?.addsStatsPostcode) return pages;
    const node: JourneyPage = { id: STATS_POSTCODE_NODE, title: {}, stepIds: [] };
    const at = pages.findIndex((page) => page.id === view.statsPostcodeBefore);
    return at < 0 ? [...pages, node] : [...pages.slice(0, at), node, ...pages.slice(at)];
};

/**
 * The registration as a canvas: one box per page with what it asks, arrows for the way through,
 * conditions on the branches. A page opens for editing; pages and branches are added between boxes.
 * The layout follows the page order, so the registration stays a wizard the person can walk back.
 */
export const FlowCanvas = ({
    journey,
    topics,
    agencies,
    language,
    selectedPage,
    onSelectPage,
    onChange,
    onEditing,
    linkView,
}: FlowCanvasProps) => {
    const { t } = useTranslation();
    const [refusal, setRefusal] = useState<PageRefusal>();
    const [openPage, setOpenPage] = useState<string>();
    const [conditionFor, setConditionFor] = useState<string>();
    const pages = pagesOf(journey);
    const drawn = withStatsPostcodeNode(pages, linkView);
    const rowOf = (page: JourneyPage) => drawn.indexOf(page) + 1;
    const edges = flowEdges(drawn);
    const { root, lines } = useLines(edges, [journey, language, openPage, linkView]);

    const apply = (result: PageResult) => {
        if (result.ok === false) {
            setRefusal(result.reason);
            return false;
        }
        setRefusal(undefined);
        onChange(result.journey);
        return true;
    };
    const insertAfter = (page: JourneyPage, index: number, branch: boolean) => {
        const id = nextId('page');
        const title = { [language]: branch ? t('registration.flow.newBranch') : t('registration.flow.newPage') };
        if (apply(addPage(journey, id, title, page.id))) {
            onSelectPage(index + 1);
            if (branch) setConditionFor(id);
        }
    };
    const pageName = (page: JourneyPage, index: number) => {
        const steps = stepsOfPage(journey, page);
        return (
            page.title[language] ||
            page.title.de ||
            (steps[0] ? blockName(steps[0], language, t) : '') ||
            t('registration.page.number', { number: index + 1 })
        );
    };
    const conditionPage = pages.find((page) => page.id === conditionFor);
    const editedPage = pages.find((page) => page.id === openPage);

    return (
        <section className={styles.canvasSection} aria-label={t('registration.flow.pagesTitle')}>
            {refusal && (
                <div className={styles.warning} role="alert">
                    <p>{t(`registration.refusal.${refusal}`)}</p>
                </div>
            )}
            <div ref={root} className={styles.canvas} data-testid="registration-canvas">
                <svg className={styles.canvasLines} aria-hidden>
                    <defs>
                        <marker
                            id="registration-arrow"
                            viewBox="0 0 10 10"
                            refX="9"
                            refY="5"
                            markerWidth="7"
                            markerHeight="7"
                            orient="auto-start-reverse"
                        >
                            <path d="M 0 0 L 10 5 L 0 10 z" />
                        </marker>
                    </defs>
                    {lines.map((line) => (
                        <g key={line.key} className={styles[`canvasLine_${line.kind}`]}>
                            <path d={line.d} markerEnd="url(#registration-arrow)" />
                            {line.label && (
                                <text x={line.label.x} y={line.label.y}>
                                    {t(`registration.flow.${line.label.text}`)}
                                </text>
                            )}
                        </g>
                    ))}
                </svg>
                {linkView?.addsStatsPostcode && (
                    <div
                        data-node={STATS_POSTCODE_NODE}
                        data-testid="registration-canvas-stats-postcode"
                        className={classNames(styles.canvasNode, styles.canvasNodeAdded)}
                        style={{
                            gridRow: drawn.findIndex((page) => page.id === STATS_POSTCODE_NODE) + 1,
                            gridColumn: 1,
                        }}
                    >
                        <span className={styles.canvasNodeHead}>
                            <PinDropOutlined aria-hidden />
                            <strong>{t('registration.linkView.statsPage')}</strong>
                        </span>
                        <p className={styles.help}>{t('registration.linkView.statsPageHelp')}</p>
                    </div>
                )}
                {pages.map((page, index) => {
                    const skipped = linkView?.skippedPages.has(page.id) ?? false;
                    const steps = stepsOfPage(journey, page);
                    const fixed = mustShow(journey, page);
                    const name = pageName(page, index);
                    const movable = !isTopicPage(journey, page) && !isAccountPage(journey, page);
                    const selected = index === selectedPage;
                    return (
                        <div
                            key={page.id}
                            data-node={page.id}
                            data-testid={`registration-canvas-page-${index + 1}`}
                            className={classNames(styles.canvasNode, {
                                [styles.canvasNodeBranch]: Boolean(page.when),
                                [styles.canvasNodeSelected]: selected,
                                [styles.canvasNodeSkipped]: skipped,
                            })}
                            style={{ gridRow: rowOf(page), gridColumn: page.when ? 2 : 1 }}
                            onClickCapture={() => !selected && onSelectPage(index)}
                        >
                            {page.when && (
                                <button
                                    type="button"
                                    className={styles.flowCondition}
                                    title={conditionText(
                                        page.when,
                                        conditionSources(journey, pages, page.id),
                                        topics,
                                        language,
                                        t,
                                    )}
                                    onClick={() => setConditionFor(page.id)}
                                >
                                    <CallSplit aria-hidden />
                                    {conditionText(
                                        page.when,
                                        conditionSources(journey, pages, page.id),
                                        topics,
                                        language,
                                        t,
                                    )}
                                </button>
                            )}
                            <button type="button" className={styles.canvasNodeHead} onClick={() => onSelectPage(index)}>
                                {fixed && <LockOutlined aria-hidden />}
                                <strong>{name}</strong>
                            </button>
                            {skipped && <p className={styles.help}>{t('registration.linkView.skipped')}</p>}
                            <ul className={styles.canvasBlocks}>
                                {steps.length === 0 && <li>{t('registration.page.empty')}</li>}
                                {steps.map((step) => (
                                    <li
                                        key={step.id}
                                        className={classNames({
                                            [styles.canvasBlockDropped]: linkView?.droppedSteps.has(step.id),
                                        })}
                                    >
                                        {blockName(step, language, t)}
                                    </li>
                                ))}
                            </ul>
                            <div className={styles.canvasNodeActions}>
                                <M3Button
                                    variant="tonal"
                                    icon={<EditOutlined />}
                                    onClick={() => {
                                        onSelectPage(index);
                                        setOpenPage(page.id);
                                    }}
                                >
                                    {t('registration.flow.openPage')}
                                </M3Button>
                                {selected && movable && (
                                    <span className={styles.rowActions}>
                                        <IconButton
                                            icon={<KeyboardArrowUp />}
                                            size={32}
                                            ariaLabel={t('registration.page.moveUp', { name })}
                                            disabled={index === 0 || isTopicPage(journey, pages[index - 1])}
                                            onClick={() => apply(movePage(journey, page.id, -1))}
                                        />
                                        <IconButton
                                            icon={<KeyboardArrowDown />}
                                            size={32}
                                            ariaLabel={t('registration.page.moveDown', { name })}
                                            disabled={
                                                index >= pages.length - 1 || isAccountPage(journey, pages[index + 1])
                                            }
                                            onClick={() => apply(movePage(journey, page.id, 1))}
                                        />
                                        {!fixed && (
                                            <IconButton
                                                icon={<DeleteOutline />}
                                                size={32}
                                                ariaLabel={t('registration.page.remove', { name })}
                                                onClick={() => apply(removePage(journey, page.id))}
                                            />
                                        )}
                                    </span>
                                )}
                            </div>
                            {selected && !isAccountPage(journey, page) && (
                                <div className={styles.flowInsert}>
                                    <button type="button" onClick={() => insertAfter(page, index, false)}>
                                        <Add aria-hidden />
                                        {t('registration.flow.insertPage')}
                                    </button>
                                    <button type="button" onClick={() => insertAfter(page, index, true)}>
                                        <CallSplit aria-hidden />
                                        {t('registration.flow.insertBranch')}
                                    </button>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            <AgencyRules journey={journey} topics={topics} agencies={agencies} language={language} onChange={apply} />

            {editedPage && (
                <Modal
                    title={pageName(editedPage, pages.indexOf(editedPage))}
                    width={760}
                    zIndex={1200}
                    scrollableBody
                    onClose={() => setOpenPage(undefined)}
                    wrapperTestId="registration-page-dialog"
                    footer={
                        <div className={styles.footer}>
                            <M3Button variant="filled" onClick={() => setOpenPage(undefined)}>
                                {t('registration.flow.done')}
                            </M3Button>
                        </div>
                    }
                >
                    <PageBuilder
                        journey={journey}
                        onChange={onChange}
                        selectedPage={selectedPage}
                        onSelectPage={onSelectPage}
                        onEditing={onEditing}
                        language={language}
                        onlyPageId={editedPage.id}
                    />
                </Modal>
            )}
            {conditionPage && (
                <Modal
                    title={t('registration.flow.conditionTitle', {
                        name: pageName(conditionPage, pages.indexOf(conditionPage)),
                    })}
                    width={640}
                    zIndex={1200}
                    scrollableBody
                    onClose={() => setConditionFor(undefined)}
                    wrapperTestId="registration-condition-dialog"
                >
                    <ConditionEditor
                        when={conditionPage.when}
                        sources={conditionSources(journey, pages, conditionPage.id)}
                        topics={topics}
                        language={language}
                        onApply={(when: PageCondition | undefined) => {
                            if (apply(setPageCondition(journey, conditionPage.id, when))) setConditionFor(undefined);
                        }}
                        onCancel={() => setConditionFor(undefined)}
                    />
                </Modal>
            )}
        </section>
    );
};
