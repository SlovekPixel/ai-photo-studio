import { MainLayout } from '~/layouts/MainLayout/MainLayout';
import { AuthGate } from '~/pages/(auth)/_components/AuthGate';
import { SessionActivity } from '~/pages/(auth)/_components/SessionActivity';

const RootLayout = () => (
  <AuthGate>
    <SessionActivity />
    <MainLayout />
  </AuthGate>
);

export default RootLayout;
