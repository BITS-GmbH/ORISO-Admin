import { Navigate } from 'react-router-dom';
import routePathNames from '../../../appConfig';
import { RegistrationSettings } from '../../../components/Registration/RegistrationSettings';

export const RegistrationSettingsPage = () => <RegistrationSettings />;

/** The registration is one flowchart now; an old process address leads there. */
export const RegistrationProcessPage = () => <Navigate to={`${routePathNames.themeSettings}/registration`} replace />;
