import React from 'react';
import { Layout } from 'antd';

import Sider from '@/components/Sider';
import Header from '@/components/Header';
import Content from '@/components/Content';
import Footer from '@/components/Footer';
import { LogoutGuardContext, type ConfirmLogout } from './logoutGuard';

const Main: React.FC = () => {
  const logoutGuard = React.useRef<ConfirmLogout | null>(null);
  const [loggingOut, setLoggingOut] = React.useState(false);
  return (
    <LogoutGuardContext.Provider value={logoutGuard}>
      <div className="admin-app">
        <Layout className="admin-shell">
          <Sider disabled={loggingOut} />
          <Layout className="admin-main-layout">
            <Header loggingOut={loggingOut} setLoggingOut={setLoggingOut} />
            <Content inert={loggingOut} />
            <Footer />
          </Layout>
        </Layout>
      </div>
    </LogoutGuardContext.Provider>
  );
};

export default Main;
