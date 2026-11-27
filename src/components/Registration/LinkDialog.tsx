import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import LinkOutlined from '@mui/icons-material/LinkOutlined';
import { Modal } from '../Modal';
import { M3Button } from '../M3Button';
import { M3Select } from '../M3Select';
import { FloatingLabelInput } from '../FloatingLabelInput';
import { InputChipPicker } from '../InputChipPicker';
import { allLinksOf, linkPath, type Journey, type JourneyLink, type JourneyTopic } from '../Journeys/journey';
import { useDiscardGuard } from '../Journeys/useDiscardGuard';
import { processesOf } from './registration';
import { processLabel, type AgencyChoice } from './useRegistration';
import styles from './styles.module.scss';

const popupContainer = (node: HTMLElement) => node.parentElement ?? document.body;

interface LinkDialogProps {
    link: JourneyLink;
    processId: string;
    journeys: Journey[];
    topics: JourneyTopic[];
    agencies: AgencyChoice[];
    isNew: boolean;
    saving: boolean;
    /** Why the last save did not go through, shown inside the dialog. */
    notice?: ReactNode;
    onSave: (link: JourneyLink, processId: string) => void;
    onClose: () => void;
}

export const LinkDialog = ({
    link: initial,
    processId: initialProcess,
    journeys,
    topics,
    agencies,
    isNew,
    saving,
    notice,
    onSave,
    onClose,
}: LinkDialogProps) => {
    const { t } = useTranslation();
    const [link, setLink] = useState(initial);
    const [processId, setProcessId] = useState(initialProcess);
    const guard = useDiscardGuard({ link, processId }, { link: initial, processId: initialProcess }, onClose);
    const others = allLinksOf(journeys).filter((other) => other.id !== link.id);

    return (
        <Modal
            icon={<LinkOutlined />}
            titleKey={isNew ? 'registration.link.new' : 'registration.link.edit'}
            descriptionKey="registration.entry.linkHelp"
            width={640}
            zIndex={1200}
            scrollableBody
            onClose={onClose}
            onDismiss={guard.onDismiss}
            wrapperTestId="registration-link-dialog"
            footer={
                <div className={styles.footer}>
                    <M3Button variant="text" onClick={onClose}>
                        {t('registration.action.cancel')}
                    </M3Button>
                    <M3Button
                        variant="filled"
                        loading={saving}
                        disabled={!link.name.trim() || (!isNew && !guard.dirty)}
                        onClick={() => onSave(link, processId)}
                    >
                        {t('registration.action.save')}
                    </M3Button>
                </div>
            }
        >
            <div className={styles.dialogBody}>
                {notice}
                <FloatingLabelInput
                    label={t('registration.link.name')}
                    supportingText={t('registration.link.nameHelp')}
                    value={link.name}
                    onChange={(event) => setLink({ ...link, name: event.target.value })}
                />
                <p className={styles.help}>
                    {t('registration.link.address', { path: linkPath(link, [...others, link]) })}
                </p>
                <M3Select<number>
                    aria-label={t('registration.link.agency')}
                    placeholder={t('registration.link.anyAgency')}
                    allowClear
                    showSearch
                    optionFilterProp="label"
                    value={link.agencyId}
                    options={agencies.map((agency) => ({ value: agency.id, label: agency.name }))}
                    onChange={(agencyId?: number) =>
                        setLink({
                            ...link,
                            agencyId,
                            agencyName: agencies.find((agency) => agency.id === agencyId)?.name,
                        })
                    }
                    getPopupContainer={popupContainer}
                />
                <p className={styles.help}>{t('registration.link.agencyHelp')}</p>
                <InputChipPicker
                    ariaLabel={t('registration.link.topics')}
                    options={topics.map((topic) => ({ value: topic.id, label: topic.name }))}
                    value={link.topicIds}
                    onChange={(topicIds) => setLink({ ...link, topicIds })}
                    addLabel={t('registration.link.addTopic')}
                    removeLabel={(label) => t('registration.link.removeTopic', { name: label })}
                />
                <p className={styles.help}>
                    {link.topicIds.length === 1 ? t('registration.link.oneTopic') : t('registration.link.topicsHelp')}
                </p>
                <M3Select<string>
                    aria-label={t('registration.link.process')}
                    value={processId}
                    options={processesOf(journeys).map((process) => ({
                        value: process.id,
                        label: processLabel(process, t),
                    }))}
                    onChange={(next: string) => setProcessId(next)}
                    getPopupContainer={popupContainer}
                />
                <p className={styles.help}>{t('registration.link.processHelp')}</p>
            </div>
            {guard.confirm}
        </Modal>
    );
};
