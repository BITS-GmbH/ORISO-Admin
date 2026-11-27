import { useParams } from 'react-router-dom';
import { RegistrationSettings } from '../../../components/Registration/RegistrationSettings';
import { RegistrationProcess } from '../../../components/Registration/RegistrationProcess';

export const RegistrationSettingsPage = () => <RegistrationSettings />;

export const RegistrationProcessPage = () => {
    const { processId = '' } = useParams();
    return <RegistrationProcess processId={processId} />;
};
