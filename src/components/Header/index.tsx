import React from 'react';
import { useLocalStorageState } from 'ahooks';
import { Layout, Dropdown, Space } from 'antd';
import {
  DesktopOutlined,
  DownOutlined,
  LoadingOutlined,
  MoonOutlined,
  SunOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';

import { type AdminThemeMode, useAdminTheme } from '@/themeContext';
import { useLogoutGuard } from '@/components/Main/logoutGuard';
import { loginResponse, UserApi } from '@/utils/apis/user';

const { Header } = Layout;
const themeModeLabels: Record<AdminThemeMode, string> = {
  light: '浅色',
  dark: '深色',
  system: '跟随系统',
};

interface HeaderProps {
  loggingOut: boolean;
  setLoggingOut: (busy: boolean) => void;
}

const Myheader: React.FC<HeaderProps> = ({ loggingOut, setLoggingOut }) => {
  const navigate = useNavigate();
  const [user] = useLocalStorageState<loginResponse>('user');
  const logoutPending = React.useRef(false);
  const logoutGuard = useLogoutGuard();
  const [themeMenuOpen, setThemeMenuOpen] = React.useState(false);
  const [userMenuOpen, setUserMenuOpen] = React.useState(false);
  const themeButton = React.useRef<HTMLButtonElement>(null);
  const { theme, themeMode, setThemeMode } = useAdminTheme();
  const displayName = user?.nick_name || '管理员';
  const ThemeIcon = themeMode === 'system'
    ? DesktopOutlined
    : theme === 'dark' ? MoonOutlined : SunOutlined;
  const themeMenu = {
    items: [
      { key: 'light', icon: <SunOutlined />, label: '浅色' },
      { key: 'dark', icon: <MoonOutlined />, label: '深色' },
      { key: 'system', icon: <DesktopOutlined />, label: '跟随系统' },
    ],
    selectable: true,
    selectedKeys: [themeMode],
    onClick: ({ key }: { key: string }) => {
      setThemeMode(key as AdminThemeMode);
      themeButton.current?.focus({ preventScroll: true });
    },
  };
  const logout = async () => {
    if (logoutPending.current) return;
    logoutPending.current = true;
    try {
      if (await logoutGuard?.current?.() === false) return;
      setLoggingOut(true);
      if (user?.token) {
        await UserApi.logout(user.token);
      }
      localStorage.removeItem('user');
      navigate('/admin/login', { replace: true, state: { loggedOut: true } });
    } catch {
      return;
    } finally {
      logoutPending.current = false;
      setLoggingOut(false);
    }
  };
  const userMenu = {
    items: [
      { key: 'profile', label: '个人资料', onClick: () => navigate('/admin/profile') },
      { key: 'logout', label: '退出', disabled: loggingOut, onClick: () => void logout() },
    ],
  };
  return (
    <Header className="admin-header">
      <div className="admin-header-title">
        <strong>内容工作台</strong>
        <span>写作、发布、评论和站点资产管理</span>
      </div>
      <div className="admin-header-actions">
        <Dropdown
          menu={themeMenu}
          trigger={['click']}
          placement="bottomRight"
          open={themeMenuOpen}
          onOpenChange={setThemeMenuOpen}
          autoFocus
        >
          <button
            ref={themeButton}
            type="button"
            className="admin-theme-menu"
            aria-haspopup="menu"
            aria-expanded={themeMenuOpen}
            aria-label={`当前外观：${themeModeLabels[themeMode]}，切换外观`}
          >
            <ThemeIcon aria-hidden="true" />
            <span className="admin-theme-label">{themeModeLabels[themeMode]}</span>
          </button>
        </Dropdown>
        <Dropdown
          menu={userMenu}
          trigger={['click']}
          placement="bottomRight"
          open={userMenuOpen}
          onOpenChange={setUserMenuOpen}
          disabled={loggingOut}
          autoFocus
        >
          <button
            type="button"
            className="admin-user-menu"
            aria-label={loggingOut ? '正在退出' : `${displayName}，打开用户菜单`}
            aria-haspopup="menu"
            aria-expanded={userMenuOpen}
            aria-busy={loggingOut}
            disabled={loggingOut}
          >
            <Space>
              <span className="admin-user-name">{loggingOut ? '正在退出' : displayName}</span>
              <UserOutlined aria-hidden="true" />
              {loggingOut
                ? <LoadingOutlined aria-hidden="true" />
                : <DownOutlined className="admin-user-chevron" aria-hidden="true" />}
            </Space>
          </button>
        </Dropdown>
      </div>
    </Header>
  );
};

export default Myheader;
