import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import AccountTreeOutlined from '@mui/icons-material/AccountTreeOutlined';
import HowToRegOutlined from '@mui/icons-material/HowToRegOutlined';
import LinkOutlined from '@mui/icons-material/LinkOutlined';
import LockOutlined from '@mui/icons-material/LockOutlined';
import { allLinksOf, linkPath, type Journey, type JourneyTopic } from '../Journeys/journey';
import { linksOfMail, processOfLink, processesOf, topicNames } from './registration';
import { pagesOf } from './registrationPages';
import { processLabel } from './useRegistration';
import styles from './styles.module.scss';

interface Edge {
    from: string;
    to: string;
    label?: string;
}

interface Line {
    key: string;
    d: string;
    label?: { x: number; y: number; text: string };
}

const SHOWN_TOPICS = 3;

const summary = (names: string[], more: (count: number) => string) =>
    names.length > SHOWN_TOPICS
        ? `${names.slice(0, SHOWN_TOPICS).join(', ')} ${more(names.length - SHOWN_TOPICS)}`
        : names.join(', ');

/** Measures the boxes and draws a curve from the right edge of one to the left edge of the next. */
const useLines = (edges: Edge[], deps: unknown[]) => {
    const root = useRef<HTMLDivElement>(null);
    const [lines, setLines] = useState<Line[]>([]);

    useLayoutEffect(() => {
        const element = root.current;
        if (!element) return undefined;
        const measure = () => {
            const box = element.getBoundingClientRect();
            const rect = (id: string) =>
                element.querySelector<HTMLElement>(`[data-node="${id}"]`)?.getBoundingClientRect();
            setLines(
                edges.flatMap((edge) => {
                    const from = rect(edge.from);
                    const to = rect(edge.to);
                    if (!from || !to || from.right > to.left) return [];
                    const x1 = from.right - box.left;
                    const y1 = from.top + from.height / 2 - box.top;
                    const x2 = to.left - box.left;
                    const y2 = to.top + to.height / 2 - box.top;
                    const mid = (x1 + x2) / 2;
                    return [
                        {
                            key: `${edge.from}->${edge.to}`,
                            d: `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`,
                            label: edge.label ? { x: mid, y: (y1 + y2) / 2 - 6, text: edge.label } : undefined,
                        },
                    ];
                }),
            );
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- the nodes change only with these
    }, deps);

    return { root, lines };
};

interface ProcessFlowProps {
    journeys: Journey[];
    topics: JourneyTopic[];
    onOpen: (processId: string) => void;
}

export const ProcessFlow = ({ journeys, topics, onOpen }: ProcessFlowProps) => {
    const { t } = useTranslation();
    const processes = processesOf(journeys);
    const links = linksOfMail(journeys);
    const edges: Edge[] = [
        ...processes
            .filter((process) => process.routes.registration.length > 0)
            .map((process) => ({
                from: 'topics',
                to: process.id,
                label: t('registration.flow.topicCount', { count: process.routes.registration.length }),
            })),
        ...links.flatMap((link) => {
            const process = processOfLink(journeys, link.id);
            return process ? [{ from: `link:${link.id}`, to: process.id }] : [];
        }),
        ...processes.map((process) => ({ from: process.id, to: 'access' })),
    ];
    const { root, lines } = useLines(edges, [journeys, topics]);
    const more = (count: number) => t('registration.flow.more', { count });

    return (
        <div ref={root} className={styles.flow} data-testid="registration-flow">
            <svg className={styles.flowLines} aria-hidden>
                {lines.map((line) => (
                    <g key={line.key}>
                        <path d={line.d} />
                        {line.label && (
                            <text x={line.label.x} y={line.label.y} textAnchor="middle">
                                {line.label.text}
                            </text>
                        )}
                    </g>
                ))}
            </svg>

            <div className={styles.flowColumn}>
                <div className={`${styles.flowNode} ${styles.flowFixed}`} data-node="topics">
                    <span className={styles.flowNodeHead}>
                        <HowToRegOutlined aria-hidden />
                        <strong>{t('registration.flow.topics')}</strong>
                    </span>
                    <span className={styles.help}>{t('registration.flow.topicsHelp')}</span>
                </div>
                {links.map((link) => (
                    <div key={link.id} className={styles.flowNode} data-node={`link:${link.id}`}>
                        <span className={styles.flowNodeHead}>
                            <LinkOutlined aria-hidden />
                            <strong>{link.name || t('registration.link.unnamed')}</strong>
                        </span>
                        <span className={styles.help}>{linkPath(link, allLinksOf(journeys))}</span>
                    </div>
                ))}
            </div>

            <div className={styles.flowColumn}>
                {processes.map((process) => {
                    const names = topicNames(topics, process.routes.registration);
                    return (
                        <button
                            key={process.id}
                            type="button"
                            className={`${styles.flowNode} ${styles.flowProcess}`}
                            data-node={process.id}
                            data-testid={`registration-process-${process.id}`}
                            onClick={() => onOpen(process.id)}
                        >
                            <span className={styles.flowNodeHead}>
                                <AccountTreeOutlined aria-hidden />
                                <strong>{processLabel(process, t)}</strong>
                            </span>
                            <span className={styles.help}>
                                {t('registration.flow.pages', { count: pagesOf(process).length })}
                            </span>
                            <span className={styles.help}>
                                {names.length > 0 ? summary(names, more) : t('registration.flow.noTopics')}
                            </span>
                        </button>
                    );
                })}
            </div>

            <div className={styles.flowColumn}>
                <div className={`${styles.flowNode} ${styles.flowFixed}`} data-node="access">
                    <span className={styles.flowNodeHead}>
                        <LockOutlined aria-hidden />
                        <strong>{t('registration.flow.access')}</strong>
                    </span>
                    <span className={styles.help}>{t('registration.flow.accessHelp')}</span>
                </div>
            </div>
        </div>
    );
};
