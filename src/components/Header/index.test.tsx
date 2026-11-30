import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LogoutGuardContext, type ConfirmLogout } from '@/components/Main/logoutGuard';
import Myheader from './index';

const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate,
}));
jest.mock('@/utils/apis/user', () => ({
  UserApi: { logout: jest.fn() },
}));
const { UserApi: mockUserApi } = jest.requireMock('@/utils/apis/user');

const renderHeader = (guard: ConfirmLogout | null = null) => {
  const Shell = () => {
    const [loggingOut, setLoggingOut] = React.useState(false);
    return (
      <LogoutGuardContext.Provider value={{ current: guard }}>
        <Myheader loggingOut={loggingOut} setLoggingOut={setLoggingOut} />
      </LogoutGuardContext.Provider>
    );
  };
  return render(<Shell />);
};

const openUserMenu = () => {
  const button = screen.getByRole('button', { name: 'Admin，打开用户菜单' });
  fireEvent.click(button);
  expect(button).toHaveAttribute('aria-expanded', 'true');
  return button;
};

describe('Myheader', () => {
  beforeEach(() => {
    localStorage.setItem('user', JSON.stringify({ token: 'abc', nick_name: 'Admin' }));
    mockNavigate.mockClear();
    mockUserApi.logout.mockReset();
  });

  test('opens the profile page from the entire menu item', async () => {
    renderHeader();
    openUserMenu();
    fireEvent.click(await screen.findByRole('menuitem', { name: '个人资料' }));
    expect(mockNavigate).toHaveBeenCalledWith('/admin/profile');
  });

  test('restores focus to the appearance button on Escape', async () => {
    renderHeader();
    const button = screen.getByRole('button', { name: '当前外观：跟随系统，切换外观' });
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(await screen.findByRole('menu'), { key: 'Escape', keyCode: 27 });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveFocus();
  });

  test('waits for both leave approval and server revocation before removing the session', async () => {
    let approve!: (decision: boolean) => void;
    let revoked!: () => void;
    const guard = jest.fn(() => new Promise<boolean>((resolve) => { approve = resolve; }));
    mockUserApi.logout.mockImplementation(() => new Promise<void>((resolve) => { revoked = resolve; }));
    renderHeader(guard);
    openUserMenu();
    fireEvent.click(await screen.findByRole('menuitem', { name: '退出' }));
    expect(guard).toHaveBeenCalledTimes(1);
    expect(mockUserApi.logout).not.toHaveBeenCalled();

    await act(async () => approve(true));
    expect(screen.getByRole('button', { name: '正在退出' })).toBeDisabled();
    expect(mockUserApi.logout).toHaveBeenCalledWith('abc');
    expect(localStorage.getItem('user')).toContain('"token":"abc"');
    expect(mockNavigate).not.toHaveBeenCalled();

    await act(async () => revoked());
    expect(localStorage.getItem('user')).toBeNull();
    expect(mockNavigate).toHaveBeenCalledWith('/admin/login', { replace: true, state: { loggedOut: true } });
  });

  test('keeps the session when the editor stays open', async () => {
    renderHeader(() => false);
    openUserMenu();
    await act(async () => fireEvent.click(screen.getByRole('menuitem', { name: '退出' })));
    expect(mockUserApi.logout).not.toHaveBeenCalled();
    expect(localStorage.getItem('user')).toContain('"token":"abc"');
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test('keeps edits and the local session available when revocation fails', async () => {
    mockUserApi.logout.mockRejectedValueOnce(new Error('network error'));
    renderHeader();
    const button = openUserMenu();
    fireEvent.click(await screen.findByRole('menuitem', { name: '退出' }));
    await waitFor(() => expect(mockUserApi.logout).toHaveBeenCalledWith('abc'));
    expect(button).toBeEnabled();
    expect(localStorage.getItem('user')).toContain('"token":"abc"');
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
