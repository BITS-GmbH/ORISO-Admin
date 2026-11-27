import { useTranslation } from 'react-i18next';
import LockOutlined from '@mui/icons-material/LockOutlined';
import { isMustStep, type JourneyStep } from '../Journeys/journey';
import styles from './styles.module.scss';

const statusKey = (step: JourneyStep) => {
    if (isMustStep(step)) return 'registration.badge.required';
    return step.kind === 'question' ? 'registration.badge.question' : 'registration.badge.platform';
};

export const StepStatus = ({ step }: { step: JourneyStep }) => {
    const { t } = useTranslation();
    return (
        <span className={styles.stepBadge}>
            {isMustStep(step) && <LockOutlined fontSize="inherit" aria-hidden />}
            {t(statusKey(step))}
        </span>
    );
};
