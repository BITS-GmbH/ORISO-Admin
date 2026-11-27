import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import DesktopWindowsOutlined from '@mui/icons-material/DesktopWindowsOutlined';
import SmartphoneOutlined from '@mui/icons-material/SmartphoneOutlined';
import { IconButton } from '../IconButton';
import type { Journey } from '../Journeys/journey';
import { pagesOf } from './registrationPages';
import styles from './styles.module.scss';

const PREVIEW_PATH = '/registration-preview';
const DESKTOP = { width: 1280, height: 800 };

export type PreviewDevice = 'phone' | 'desktop';

interface PagePreviewProps {
    journey: Journey;
    pageIndex: number;
    onPageIndex: (index: number) => void;
    device: PreviewDevice;
    onDevice: (device: PreviewDevice) => void;
    /** The language the admin edits in; the preview reads in it too. */
    language: string;
}

/** The width the frame has on screen, so the desktop page can be drawn at full size and scaled down. */
const useWidth = () => {
    const box = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(0);
    useLayoutEffect(() => {
        const element = box.current;
        if (!element) return undefined;
        const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
        observer.observe(element);
        return () => observer.disconnect();
    }, []);
    return { box, width };
};

/**
 * The registration itself, in a frame: the Frontend's preview route renders the draft with the
 * screens advice seekers get. Both run on the same host, so messages stay on this origin.
 */
export const PagePreview = ({ journey, pageIndex, onPageIndex, device, onDevice, language }: PagePreviewProps) => {
    const { t } = useTranslation();
    const frame = useRef<HTMLIFrameElement>(null);
    const [ready, setReady] = useState(false);
    const { box, width } = useWidth();
    const pages = pagesOf(journey);
    const index = Math.max(0, Math.min(pageIndex, pages.length - 1));
    const scale = device === 'desktop' && width > 0 ? Math.min(1, width / DESKTOP.width) : 1;

    useEffect(() => {
        const receive = (event: MessageEvent) => {
            if (event.origin !== window.location.origin) return;
            if (event.data?.type === 'oriso:process-preview-ready') setReady(true);
            if (event.data?.type === 'oriso:process-preview-page' && typeof event.data.page === 'number') {
                onPageIndex(event.data.page);
            }
        };
        window.addEventListener('message', receive);
        return () => window.removeEventListener('message', receive);
    }, [onPageIndex]);

    useEffect(() => {
        if (!ready) return;
        frame.current?.contentWindow?.postMessage(
            {
                type: 'oriso:process-preview',
                journey: { ...journey, pages },
                page: index,
                language,
            },
            window.location.origin,
        );
    }, [ready, journey, pages, index, language]);

    return (
        <aside
            className={device === 'desktop' ? styles.previewDesktop : styles.preview}
            aria-label={t('registration.preview.label')}
        >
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
                <span className={styles.previewDevices}>
                    <IconButton
                        icon={<SmartphoneOutlined />}
                        size={32}
                        ariaLabel={t('registration.preview.phone')}
                        disabled={device === 'phone'}
                        onClick={() => onDevice('phone')}
                    />
                    <IconButton
                        icon={<DesktopWindowsOutlined />}
                        size={32}
                        ariaLabel={t('registration.preview.desktop')}
                        disabled={device === 'desktop'}
                        onClick={() => onDevice('desktop')}
                    />
                </span>
            </div>
            <div
                ref={box}
                className={device === 'desktop' ? styles.desktop : styles.phone}
                style={device === 'desktop' ? { height: DESKTOP.height * scale } : undefined}
            >
                <iframe
                    ref={frame}
                    className={styles.previewFrame}
                    src={PREVIEW_PATH}
                    title={t('registration.preview.label')}
                    data-testid="registration-preview"
                    style={
                        device === 'desktop'
                            ? {
                                  width: DESKTOP.width,
                                  height: DESKTOP.height,
                                  transform: `scale(${scale})`,
                                  transformOrigin: 'top left',
                              }
                            : undefined
                    }
                />
            </div>
            <p className={styles.help}>{t('registration.preview.hint')}</p>
        </aside>
    );
};
