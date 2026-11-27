import { useTranslation } from 'react-i18next';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import { IconButton } from '../IconButton';
import type { Journey, JourneyStep, JourneyTopic } from '../Journeys/journey';
import { lookOf } from '../Journeys/JourneyQuestionsEditor';
import { pagesOf, stepsOfPage } from './registrationPages';
import styles from './styles.module.scss';

const LANGUAGE = 'de';
const text = (value: Partial<Record<string, string>> | undefined) => value?.[LANGUAGE] ?? '';

const Field = ({ label }: { label: string }) => (
    <span className={styles.previewField} aria-hidden>
        {label}
    </span>
);

const CoreBlock = ({ step, topics }: { step: JourneyStep; topics: JourneyTopic[] }) => {
    const { t } = useTranslation();
    switch (step.core) {
        case 'topic':
            return (
                <span className={styles.previewChoices}>
                    {topics.slice(0, 4).map((topic) => (
                        <span key={topic.id} className={styles.previewChoice}>
                            {topic.name}
                        </span>
                    ))}
                    {topics.length > 4 && <span className={styles.previewMuted}>+{topics.length - 4}</span>}
                </span>
            );
        case 'username':
            return (
                <>
                    <Field label={t('registration.preview.username')} />
                    <Field label={t('registration.preview.password')} />
                </>
            );
        case 'consent':
            return <span className={styles.previewChoice}>☐ {text(step.description)}</span>;
        default:
            return <Field label={text(step.title)} />;
    }
};

const QuestionBlock = ({ step }: { step: JourneyStep }) => (
    <>
        {(step.questions ?? []).map((question) => {
            const look = lookOf(question);
            return (
                <span key={question.id} className={styles.previewQuestion}>
                    <strong>
                        {text(question.label)}
                        {question.required ? ' *' : ''}
                    </strong>
                    {look === 'text' && <Field label="" />}
                    {look === 'dropdown' && <Field label="▾" />}
                    {(look === 'radio' || look === 'multi') && (
                        <span className={styles.previewChoices}>
                            {(question.options ?? []).map((option) => (
                                <span key={option.id} className={styles.previewChoice}>
                                    {look === 'multi' ? '☐' : '○'} {text(option.label)}
                                </span>
                            ))}
                        </span>
                    )}
                </span>
            );
        })}
    </>
);

interface PagePreviewProps {
    journey: Journey;
    topics: JourneyTopic[];
    pageIndex: number;
    onPageIndex: (index: number) => void;
}

export const PagePreview = ({ journey, topics, pageIndex, onPageIndex }: PagePreviewProps) => {
    const { t } = useTranslation();
    const pages = pagesOf(journey);
    const index = Math.min(pageIndex, pages.length - 1);
    const page = pages[index];
    const blocks = page ? stepsOfPage(journey, page) : [];
    const ownTitle = text(page?.title);

    return (
        <aside className={styles.preview} aria-label={t('registration.preview.label')}>
            <div className={styles.previewNav}>
                <IconButton
                    icon={<ChevronLeft />}
                    size={32}
                    ariaLabel={t('registration.preview.previous')}
                    disabled={index <= 0}
                    onClick={() => onPageIndex(index - 1)}
                />
                <span>{t('registration.preview.page', { number: index + 1, total: pages.length })}</span>
                <IconButton
                    icon={<ChevronRight />}
                    size={32}
                    ariaLabel={t('registration.preview.next')}
                    disabled={index >= pages.length - 1}
                    onClick={() => onPageIndex(index + 1)}
                />
            </div>
            <div className={styles.phone} data-testid="registration-preview">
                <span className={styles.previewSteps} aria-hidden>
                    {pages.map((candidate, i) => (
                        <span key={candidate.id} className={i <= index ? styles.previewStepDone : styles.previewStep} />
                    ))}
                </span>
                <h4 className={styles.previewTitle}>{ownTitle || text(blocks[0]?.title)}</h4>
                {blocks.length === 0 && <span className={styles.previewMuted}>{t('registration.page.empty')}</span>}
                {blocks.map((step) => (
                    <span key={step.id} className={styles.previewBlock}>
                        {(ownTitle || step !== blocks[0]) && step.kind !== 'question' && (
                            <strong>{text(step.title)}</strong>
                        )}
                        {text(step.description) && step.core !== 'consent' && (
                            <span className={styles.previewMuted}>{text(step.description)}</span>
                        )}
                        {step.kind === 'question' ? (
                            <QuestionBlock step={step} />
                        ) : (
                            <CoreBlock step={step} topics={topics} />
                        )}
                    </span>
                ))}
                <span className={styles.previewButton}>
                    {index === pages.length - 1 ? t('registration.preview.finish') : t('registration.preview.next')}
                </span>
            </div>
        </aside>
    );
};
