import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderThemeForm as render } from './renderThemeForm.test-util';

import ModalCreate from './modalCreate';
import { ThemeApi } from '@/utils/apis/theme';

const mockValidateFields = jest.fn();
const mockResetFields = jest.fn();
const mockIsFieldsTouched = jest.fn();

jest.mock('@/utils/apis/theme', () => ({
  getThemeErrorMessage: (error: any) => error?.msg || error?.message || '未知错误',
  ThemeApi: {
    create: jest.fn(),
  },
}), { virtual: true });

jest.mock('antd', () => ({
  Modal: ({ open, onOk, onCancel, children, okText }: any) =>
    open ? (
      <div>
        <button onClick={onOk}>{okText === '放弃修改' ? okText : 'ok'}</button>
        <button onClick={onCancel}>{okText === '放弃修改' ? '继续编辑' : 'cancel'}</button>
        {children}
      </div>
    ) : null,
  Form: Object.assign(
    ({ children }: any) => <form>{children}</form>,
    {
      useForm: () => [{ validateFields: mockValidateFields, resetFields: mockResetFields, isFieldsTouched: mockIsFieldsTouched }],
      Item: ({ children, label }: any) => (
        <label>
          {label}
          {children}
        </label>
      ),
    }
  ),
  Input: Object.assign(
    ({ placeholder }: any) => <input placeholder={placeholder} />,
    {
      TextArea: ({ placeholder }: any) => <textarea placeholder={placeholder} />,
    }
  ),
  message: {
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
  },
}));

describe('Theme modalCreate', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsFieldsTouched.mockReturnValue(false);
    mockValidateFields.mockResolvedValue({
      name: 'clean',
      display_name: 'Clean',
      author: 'Myecho',
      version: '1.0.0',
      description: 'Theme',
    });
    (ThemeApi.create as jest.Mock).mockResolvedValue({});
  });

  test('creates theme and resets modal state', async () => {
    const setOpen = jest.fn();
    const okCallBack = jest.fn();

    render(<ModalCreate open={true} setOpen={setOpen} okCallBack={okCallBack} />);
    fireEvent.click(screen.getByText('ok'));

    await waitFor(() =>
      expect(ThemeApi.create).toHaveBeenCalledWith({
        name: 'clean',
        display_name: 'Clean',
        author: 'Myecho',
        version: '1.0.0',
        description: 'Theme',
        is_default: false,
        is_active: false,
        config: {},
      })
    );
    expect(setOpen).toHaveBeenCalledWith(false);
    expect(mockResetFields).toHaveBeenCalled();
    expect(okCallBack).toHaveBeenCalled();
  });

  test('shows error when create fails and cancels cleanly', async () => {
    (ThemeApi.create as jest.Mock).mockRejectedValueOnce(new Error('bad'));
    const setOpen = jest.fn();

    render(<ModalCreate open={true} setOpen={setOpen} okCallBack={jest.fn()} />);
    fireEvent.click(screen.getByText('ok'));
    await waitFor(() => expect(ThemeApi.create).toHaveBeenCalled());

    fireEvent.click(screen.getByText('cancel'));
    expect(setOpen).toHaveBeenCalledWith(false);
    expect(mockResetFields).toHaveBeenCalled();
  });

  test('retains a partially entered theme when dismissing unless discard is confirmed', () => {
    mockIsFieldsTouched.mockReturnValue(true);
    const setOpen = jest.fn();
    render(<ModalCreate open setOpen={setOpen} okCallBack={jest.fn()} />);
    fireEvent.click(screen.getByText('cancel'));
    expect(setOpen).not.toHaveBeenCalled();
    expect(mockResetFields).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '放弃修改' }));
    expect(setOpen).toHaveBeenCalledWith(false);
    expect(mockResetFields).toHaveBeenCalled();
  });

  test('guards Back and tab reload while a new theme has unsaved fields', async () => {
    mockIsFieldsTouched.mockReturnValue(true);
    const { router } = render(<ModalCreate open setOpen={jest.fn()} okCallBack={jest.fn()} />);
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    await act(() => router.navigate(-1));
    fireEvent.click(screen.getByRole('button', { name: '继续编辑' }));
    expect(router.state.location.pathname).toBe('/theme');
    expect(mockResetFields).not.toHaveBeenCalled();
    await act(() => router.navigate('/list'));
    fireEvent.click(screen.getByRole('button', { name: '放弃修改' }));
    expect(await screen.findByRole('heading', { name: '内容列表' })).toBeVisible();
  });
});
