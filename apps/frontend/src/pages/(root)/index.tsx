import { Typography } from 'antd';
import { useAuthStore } from '~/pages/(auth)/_store';

const HomePage = () => {
  const login = useAuthStore((state) => state.user?.login);

  return (
    <>
      <Typography.Title level={2}>Главная</Typography.Title>
      <Typography.Paragraph>
        Добро пожаловать, {login}! Галерея и генерация изображений — в бургер-меню.
      </Typography.Paragraph>
    </>
  );
};

export default HomePage;
