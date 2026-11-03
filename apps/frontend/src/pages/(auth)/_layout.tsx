import { Outlet } from 'react-router';
import styled from 'styled-components';

const Page = styled.main`
  display: grid;
  place-items: center;
  min-height: 100vh;
  padding: 16px;
  background: radial-gradient(circle at top, #ede9fe 0%, #f5f5f7 60%);
`;

/** Страницы без сессии: вход и регистрация по ссылке. Кого куда пускать — решает сама страница. */
const AuthLayout = () => (
  <Page>
    <Outlet />
  </Page>
);

export default AuthLayout;
