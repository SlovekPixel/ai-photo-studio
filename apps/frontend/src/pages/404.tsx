import { Button, Result } from 'antd';
import { Link } from '~/router/router';

const NotFound = () => (
  <Result
    status="404"
    title="404"
    subTitle="Такой страницы нет"
    extra={
      <Link to="/">
        <Button type="primary">На главную</Button>
      </Link>
    }
  />
);

export default NotFound;
