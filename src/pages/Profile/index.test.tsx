import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import Profile from './index';
import { UserApi } from '@/utils/apis/user';

jest.mock('antd/es/locale/zh_CN', () => jest.requireActual('antd/lib/locale/zh_CN'));
jest.mock('@/utils/apis/user', () => ({
  UserApi: {
    profile: jest.fn(),
    updateProfile: jest.fn(),
    updatePassword: jest.fn(),
  },
}));

jest.mock('antd', () => {
  const { default: FieldForm, Field } = jest.requireActual('rc-field-form');
  const Form: any = ({ form, children, onFinish, disabled }: any) => (
    <FieldForm form={form} onFinish={onFinish}><fieldset disabled={disabled}>{children}</fieldset></FieldForm>
  );
  Form.useForm = FieldForm.useForm;
  Form.Item = ({ children, label, name, rules, dependencies }: any) => (
    <label>{label}<Field name={name} rules={rules} dependencies={dependencies}>{children}</Field></label>
  );
  const Input: any = ({ value = '', ...props }: any) => <input value={value} {...props} />;
  Input.Password = (props: any) => <Input type="password" {...props} />;

  return {
    Button: ({ children, htmlType }: any) => <button type={htmlType}>{children}</button>,
    Col: ({ children }: any) => <div>{children}</div>,
    Form,
    Input,
    message: { success: jest.fn() },
    Row: ({ children }: any) => <div>{children}</div>,
  };
});

describe('Profile', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem('user', JSON.stringify({ token: 'current' }));
  });
  afterEach(() => localStorage.clear());
  test('loads and updates profile and password', async () => {
    const user = { name: 'admin', nick_name: 'Admin', email: 'admin@example.com', token: 'next' };
    (UserApi.profile as jest.Mock).mockResolvedValue(user);
    (UserApi.updateProfile as jest.Mock).mockResolvedValue(user);
    (UserApi.updatePassword as jest.Mock).mockResolvedValue(user);

    render(<Profile />);

    await waitFor(() => expect(screen.getByLabelText('显示昵称')).toHaveValue('Admin'));
    fireEvent.click(screen.getByRole('button', { name: '保存资料' }));
    await waitFor(() => expect(UserApi.updateProfile).toHaveBeenCalledWith({
      nick_name: 'Admin',
      email: 'admin@example.com',
    }));
    fireEvent.change(screen.getByLabelText('当前密码'), { target: { value: 'old-pass' } });
    fireEvent.change(screen.getByLabelText('新密码'), { target: { value: 'new-pass-123' } });
    fireEvent.change(screen.getByLabelText('确认新密码'), { target: { value: 'new-pass-123' } });
    fireEvent.click(screen.getByRole('button', { name: '更新密码' }));
    await waitFor(() => expect(UserApi.updatePassword).toHaveBeenCalledTimes(1));
    expect(UserApi.updatePassword).toHaveBeenCalledWith({
      old_password: 'old-pass',
      new_password: 'new-pass-123',
    });
    await waitFor(() => expect(screen.getByLabelText('当前密码')).toHaveValue(''));
  });

  test('blocks a password update until profile loading finishes and keeps rejected credentials editable', async () => {
    let finish!: (user: any) => void;
    (UserApi.profile as jest.Mock).mockReturnValueOnce(new Promise((done) => { finish = done; }));
    (UserApi.updatePassword as jest.Mock).mockRejectedValueOnce(new Error('old password mismatch'));
    render(<Profile />);
    const submit = screen.getByRole('button', { name: '更新密码' });
    expect(submit).toBeDisabled();
    await act(async () => finish({ token: 'current', name: 'admin', nick_name: 'Admin', email: 'admin@example.com' }));
    fireEvent.change(screen.getByLabelText('当前密码'), { target: { value: 'incorrect' } });
    fireEvent.change(screen.getByLabelText('新密码'), { target: { value: 'next-password' } });
    fireEvent.change(screen.getByLabelText('确认新密码'), { target: { value: 'next-password' } });
    fireEvent.click(submit);
    expect(await screen.findByRole('alert')).toHaveTextContent('密码更新失败');
    expect(submit).toBeEnabled();
    expect(screen.getByLabelText('新密码')).toHaveValue('next-password');
  });

  test('ignores a profile response arriving after logout', async () => {
    let finish!: (user: any) => void;
    (UserApi.profile as jest.Mock).mockReturnValueOnce(new Promise((done) => { finish = done; }));
    render(<Profile />);
    await waitFor(() => expect(UserApi.profile).toHaveBeenCalled());
    localStorage.removeItem('user');
    await act(async () => finish({ token: 'current', name: 'previous-user' }));
    expect(localStorage.getItem('user')).toBeNull();
    expect(screen.getByLabelText('登录账号')).toHaveValue('');
  });

  test('keeps the newer account when a password change finishes for the previous session', async () => {
    let finish!: (user: any) => void;
    (UserApi.profile as jest.Mock).mockResolvedValueOnce({ token: 'current', name: 'first', email: 'first@example.com', nick_name: 'First' });
    (UserApi.updatePassword as jest.Mock).mockReturnValueOnce(new Promise((done) => { finish = done; }));
    render(<Profile />);
    await waitFor(() => expect(screen.getByLabelText('登录账号')).toHaveValue('first'));
    fireEvent.change(screen.getByLabelText('当前密码'), { target: { value: 'old-password' } });
    fireEvent.change(screen.getByLabelText('新密码'), { target: { value: 'next-password' } });
    fireEvent.change(screen.getByLabelText('确认新密码'), { target: { value: 'next-password' } });
    fireEvent.click(screen.getByRole('button', { name: '更新密码' }));
    await waitFor(() => expect(UserApi.updatePassword).toHaveBeenCalled());
    const newer = JSON.stringify({ token: 'new-session', name: 'newer-user' });
    localStorage.setItem('user', newer);
    await act(async () => finish({ token: 'rotated-token', name: 'first' }));
    expect(localStorage.getItem('user')).toBe(newer);
    expect(jest.requireMock('antd').message.success).not.toHaveBeenCalled();
  });
});
