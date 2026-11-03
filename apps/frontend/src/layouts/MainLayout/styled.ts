import { Layout } from 'antd';
import styled from 'styled-components';
import { Link } from '~/router/router';

export const Root = styled(Layout)`
  min-height: 100vh;
`;

export const Header = styled(Layout.Header)`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  border-bottom: 1px solid rgb(5 5 5 / 6%);
`;

export const HeaderStart = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

export const LogoLink = styled(Link)`
  font-size: 18px;
  font-weight: 600;
  color: inherit;

  &:hover {
    color: inherit;
  }
`;

/** Шкала места: узкая на телефоне, рядом с ником — на экране пошире. Шапка задаёт line-height 64px — свой. */
export const MeterLink = styled(Link)`
  display: block;
  width: 72px;
  line-height: normal;
  color: inherit;

  @media (min-width: 576px) {
    width: 150px;
  }
`;

export const Content = styled(Layout.Content)`
  min-width: 0;
  padding: 24px;
`;
