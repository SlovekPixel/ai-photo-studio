import { Navigate } from '~/router/router';

/** У раздела нет общей страницы: сценарии открываются из бургер-меню, по умолчанию — первый. */
const GenerationsIndex = () => <Navigate to="/generations/nbp-covers" replace />;

export default GenerationsIndex;
