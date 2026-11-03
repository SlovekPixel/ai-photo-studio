import { Spin } from 'antd';
import styled from 'styled-components';

const Wrapper = styled.div`
  display: grid;
  place-items: center;
  min-height: 100vh;
`;

export const FullscreenSpin = () => (
  <Wrapper>
    <Spin size="large" />
  </Wrapper>
);
