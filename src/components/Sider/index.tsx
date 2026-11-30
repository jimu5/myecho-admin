import React, { useEffect, useRef, useState } from 'react';
import { Drawer, Layout, Menu } from 'antd';
import { MenuOutlined } from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';

import { useAdminTheme } from '@/themeContext';
import menuConfig from './menuConfig';

const { Sider } = Layout;
const focusContent = () => document.getElementById('admin-content')?.focus({ preventScroll: true });
const adminRoute = (key: string) => key.startsWith('/admin') ? key : `/admin/${key}`;
const selectedMenuKey = (pathname: string) => {
  const path = pathname.replace(/^\/admin\/?/, '').replace(/\/$/, '');
  if (!path) return '/admin';
  if (path.startsWith('article/write/')) return 'article/write';
  return path;
};

const MySider: React.FC<{ disabled?: boolean }> = ({ disabled }) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { theme } = useAdminTheme();
  const selectedKey = selectedMenuKey(pathname);
  const parentKey = selectedKey !== '/admin' && selectedKey.includes('/')
    ? selectedKey.split('/')[0]
    : '';
  const [openKeys, setOpenKeys] = useState<string[]>(parentKey ? [parentKey] : []);
  const [isMobile, setIsMobile] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const previousPath = useRef(pathname);

  useEffect(() => {
    setOpenKeys(parentKey ? [parentKey] : []);
  }, [parentKey]);

  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    setDrawerOpen(false);
    if (isMobile) focusContent();
  }, [isMobile, pathname]);

  const settleDrawerFocus = (open: boolean) => {
    const focused = document.activeElement;
    if (!(focused instanceof HTMLElement)) return;
    if (open && focused.classList.contains('admin-nav-drawer')) {
      const drawer = document.getElementById('admin-mobile-navigation');
      const target = drawer?.querySelector<HTMLElement>('.ant-menu-item-selected')
        ?? drawer?.querySelector<HTMLElement>('button');
      target?.focus({ preventScroll: true });
    } else if (!open && focused !== document.body && focused !== toggle.current && !focused.closest('.admin-nav-drawer')) {
      // Ant restores the opener after this callback, including when a page or leave dialog already took focus.
      queueMicrotask(() => {
        if (focused.isConnected && document.activeElement === toggle.current) {
          focused.focus({ preventScroll: true });
        }
      });
    }
  };

  const menu = (
    <Menu
      className="admin-nav-menu"
      aria-label="后台导航"
      mode="inline"
      disabled={disabled}
      openKeys={openKeys}
      selectedKeys={[selectedKey]}
      items={menuConfig}
      onOpenChange={setOpenKeys}
      onClick={({ key }) => {
        setDrawerOpen(false);
        if (key === 'site') {
          window.location.href = '/';
          return;
        }
        navigate(adminRoute(key));
      }}
    />
  );

  return (
    <>
      <Sider
        className="admin-sider"
        theme={theme}
        breakpoint="lg"
        collapsedWidth={0}
        width={224}
        trigger={null}
        onBreakpoint={(mobile) => {
          setIsMobile(mobile);
          setDrawerOpen(false);
        }}
      >
        {!isMobile && (
          <>
            <div className="admin-brand">
              <span className="admin-brand-mark" aria-hidden="true" />
              <span>
                <span className="admin-brand-title">Myecho</span>
                <span className="admin-brand-subtitle">Blog Admin</span>
              </span>
            </div>
            {menu}
          </>
        )}
      </Sider>
      {isMobile && (
        <>
          <button
            ref={toggle}
            type="button"
            disabled={disabled}
            className="admin-sider-toggle"
            aria-label="打开后台导航"
            aria-haspopup="dialog"
            aria-expanded={drawerOpen}
            aria-controls={drawerOpen ? 'admin-mobile-navigation' : undefined}
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              setDrawerOpen(true);
            }}
          >
            <MenuOutlined aria-hidden="true" />
          </button>
          <Drawer
            id="admin-mobile-navigation"
            rootClassName="admin-nav-drawer"
            title="后台导航"
            placement="left"
            width={264}
            open={drawerOpen}
            closable={{ placement: 'end', 'aria-label': '关闭后台导航' }}
            afterOpenChange={settleDrawerFocus}
            onClose={() => setDrawerOpen(false)}
          >
            {menu}
          </Drawer>
        </>
      )}
    </>
  );
};

export default MySider;
