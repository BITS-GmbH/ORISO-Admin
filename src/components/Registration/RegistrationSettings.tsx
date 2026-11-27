import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import Add from '@mui/icons-material/Add';
import AccountTreeOutlined from '@mui/icons-material/AccountTreeOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import LinkOutlined from '@mui/icons-material/LinkOutlined';
import Spinner from '../Spinner/Spinner';
import { Card } from '../Card';
import { M3Button } from '../M3Button';
import { IconButton } from '../IconButton';
import { Modal } from '../Modal';
import routePathNames from '../../appConfig';
import { allLinksOf, linkPath, type Journey, type JourneyLink } from '../Journeys/journey';
import { nextId } from '../Journeys/ids';
import type { JourneyStore } from '../Journeys/journeyStore';
import {
    createProcess,
    defaultProcessOf,
    linksOfMail,
    processOfLink,
    processOfTopic,
    removeLink,
    saveLink,
    topicNames,
} from './registration';
import { LinkDialog } from './LinkDialog';
import { ProcessFlow } from './ProcessFlow';
import { processLabel, useRegistration } from './useRegistration';
import styles from './styles.module.scss';

const processPath = (id: string) => `${routePathNames.themeSettings}/registration/${encodeURIComponent(id)}`;

interface OpenLink {
    link: JourneyLink;
    processId: string;
    isNew: boolean;
}

export const RegistrationSettings = ({ store }: { store?: JourneyStore }) => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { status, topics, agencies, workspace, save } = useRegistration(store);
    const [openLink, setOpenLink] = useState<OpenLink>();
    const [removing, setRemoving] = useState<JourneyLink>();

    if (status === 'loading') return <Spinner />;
    if (status !== 'ready') {
        return (
            <p className={styles.help} role="alert">
                {t(status === 'forbidden' ? 'registration.noAccess' : 'registration.notLoaded')}
            </p>
        );
    }

    const { journeys, base } = workspace;
    const fallback = defaultProcessOf(journeys);
    const links = linksOfMail(journeys);
    const notOffered = topics.filter((topic) => topic.active !== false && !processOfTopic(journeys, topic.id));
    const apply = (next: Journey[]) => save(next, base);

    const addProcess = async () => {
        if (!fallback) return;
        const id = nextId('journey');
        const result = await apply(createProcess(journeys, fallback.id, id, t('registration.process.newName')));
        const before = new Set(journeys.map((journey) => journey.id));
        const created = result.ok ? result.journeys?.find((journey) => !before.has(journey.id)) : undefined;
        if (created) navigate(processPath(created.id));
    };

    const failure = workspace.failure && (
        <div className={styles.warning} role="alert" data-testid="registration-save-failure">
            <p className={styles.noticeTitle}>{t(`registration.saveFailure.${workspace.failure}.title`)}</p>
            <p>{t(`registration.saveFailure.${workspace.failure}.text`)}</p>
        </div>
    );

    return (
        <div className={styles.page}>
            {workspace.failure && !openLink && (
                <div className={styles.warning} role="alert" data-testid="registration-save-failure">
                    <p className={styles.noticeTitle}>{t(`registration.saveFailure.${workspace.failure}.title`)}</p>
                    <p>{t(`registration.saveFailure.${workspace.failure}.text`)}</p>
                    {workspace.failure === 'conflict' && (
                        <div>
                            <M3Button variant="tonal" onClick={workspace.reload}>
                                {t('registration.saveFailure.conflict.reload')}
                            </M3Button>
                        </div>
                    )}
                </div>
            )}

            <Card
                headerIcon={<AccountTreeOutlined />}
                titleKey="registration.processes.title"
                variant="dialog"
                autoHeight
                dataTestId="registration-processes"
                footer={
                    <M3Button variant="tonal" icon={<Add />} loading={workspace.saving} onClick={addProcess}>
                        {t('registration.processes.add')}
                    </M3Button>
                }
            >
                <div className={styles.cardBody}>
                    <p className={styles.help}>{t('registration.processes.intro')}</p>
                    {notOffered.length > 0 && (
                        <p className={styles.help} data-testid="registration-not-offered">
                            {t('registration.processes.notOffered', {
                                names: notOffered.map((topic) => topic.name).join(', '),
                            })}
                        </p>
                    )}
                    <ProcessFlow journeys={journeys} topics={topics} onOpen={(id) => navigate(processPath(id))} />
                </div>
            </Card>

            <Card
                headerIcon={<LinkOutlined />}
                titleKey="registration.links.title"
                variant="dialog"
                autoHeight
                dataTestId="registration-links"
                footer={
                    <M3Button
                        variant="tonal"
                        icon={<Add />}
                        disabled={!fallback}
                        onClick={() =>
                            fallback &&
                            setOpenLink({
                                link: { id: nextId('link'), name: '', topicIds: [] },
                                processId: fallback.id,
                                isNew: true,
                            })
                        }
                    >
                        {t('registration.links.add')}
                    </M3Button>
                }
            >
                <div className={styles.cardBody}>
                    <p className={styles.help}>{t('registration.links.intro')}</p>
                    {links.length === 0 ? (
                        <p className={styles.help}>{t('registration.links.empty')}</p>
                    ) : (
                        <ul className={styles.rows}>
                            {links.map((link) => {
                                const process = processOfLink(journeys, link.id);
                                const details = [
                                    linkPath(link, allLinksOf(journeys)),
                                    link.agencyName ?? t('registration.link.anyAgency'),
                                    link.topicIds.length > 0
                                        ? topicNames(topics, link.topicIds).join(', ')
                                        : t('registration.link.noTopic'),
                                    process ? processLabel(process, t) : '',
                                ].filter(Boolean);
                                return (
                                    <li
                                        key={link.id}
                                        className={styles.row}
                                        data-testid={`registration-link-${link.id}`}
                                    >
                                        <span className={styles.rowText}>
                                            <strong>{link.name || t('registration.link.unnamed')}</strong>
                                            <span className={styles.help}>{details.join(', ')}</span>
                                        </span>
                                        <IconButton
                                            icon={<EditOutlined />}
                                            size={40}
                                            ariaLabel={t('registration.links.edit', { name: link.name })}
                                            onClick={() =>
                                                process && setOpenLink({ link, processId: process.id, isNew: false })
                                            }
                                        />
                                        <IconButton
                                            icon={<DeleteOutline />}
                                            size={40}
                                            ariaLabel={t('registration.links.remove', { name: link.name })}
                                            onClick={() => setRemoving(link)}
                                        />
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            </Card>

            {openLink && (
                <LinkDialog
                    link={openLink.link}
                    processId={openLink.processId}
                    isNew={openLink.isNew}
                    journeys={journeys}
                    topics={topics}
                    agencies={agencies}
                    saving={workspace.saving}
                    notice={failure}
                    onSave={async (link, processId) => {
                        if ((await apply(saveLink(journeys, link, processId))).ok) setOpenLink(undefined);
                    }}
                    onClose={() => {
                        workspace.dismissFailure();
                        setOpenLink(undefined);
                    }}
                />
            )}
            {removing && (
                <Modal
                    titleKey="registration.links.removeTitle"
                    contentKey="registration.links.removeText"
                    contentKeyOptions={{ name: removing.name, path: linkPath(removing, allLinksOf(journeys)) }}
                    okLabelKey="registration.links.removeConfirm"
                    cancelLabelKey="registration.action.cancel"
                    onConfirm={async () => {
                        await apply(removeLink(journeys, removing.id));
                        setRemoving(undefined);
                    }}
                    onClose={() => setRemoving(undefined)}
                />
            )}
        </div>
    );
};
