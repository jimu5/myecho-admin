import React from 'react';
import { Content } from 'antd/lib/layout/layout';
import { useRoutes } from 'react-router-dom';

import routes from './routes';
import RouteBoundary from './RouteBoundary';

const MyContent: React.FC<{ inert?: boolean }> = ({ inert }) => {
  const page = useRoutes(routes);
  return (
    <Content id="admin-content" className="admin-content" tabIndex={-1} aria-label="管理内容" inert={inert}>
      <div className="admin-content-inner">
        <RouteBoundary>
          {page}
        </RouteBoundary>
      </div>
    </Content>
  );
};

export default MyContent;
