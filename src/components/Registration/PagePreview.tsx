import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import { IconButton } from '../IconButton';
import type { Journey } from '../Journeys/journey';
import { pagesOf } from './registrationPages';
import styles from './styles.module.scss';

const PREVIEW_PATH = '/registration-preview';

interface PagePreviewProps {
    journey: Journey;
    pageIndex: number;
    onPageIndex: (index: number) => void;
}

/**
 * The registration itself, in a frame: the Frontend's preview route renders the draft with the
 * screens advice seekers get. Both run on the same host, so messages stay on this origin.
 */
export const PagePreview = ({ journey, pageIndex, onPageIndex }: PagePreviewProps) => {
    const { t } = useTranslation();
    const frame = useRef<HTMLIFrameElement>(null);
    const [ready, setReady] = useState(false);
    const pages = pagesOf(journey);
    const index = Math.max(0, Math.min(pageIndex, pages.length - 1));

    useEffect(() => {
        const receive = (event: MessageEvent) => {
            if (event.origin === window.location.origin && event.data?.type === 'oriso:process-preview-ready') {
                setReady(true);
            }
        };
        window.addEventListener('message', receive);
        return () => window.removeEventListener('message', receive);
    }, []);

    useEffect(() => {
        if (!ready) return;
        frame.current?.contentWindow?.postMessage(
            { type: 'oriso:process-preview', journey: { ...journey, pages }, page: index },
            window.location.origin,
        );
    }, [ready, journey, pages, index]);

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
                    ariaLabel={t('registration.preview.nextPage')}
                    disabled={index >= pages.length - 1}
                    onClick={() => onPageIndex(index + 1)}
                />
            </div>
            <div className={styles.phone}>
                <iframe
                    ref={frame}
                    className={styles.previewFrame}
                    src={PREVIEW_PATH}
                    title={t('registration.preview.label')}
                    data-testid="registration-preview"
                />
            </div>
            <p className={styles.help}>{t('registration.preview.hint')}</p>
        </aside>
    );
};
