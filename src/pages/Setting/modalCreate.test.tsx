import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import ModalCreate from './modalCreate';
import { SettingApi } from '@/utils/apis/setting';

jest.mock('@/utils/apis/setting', () => ({
  SettingApi: {
    create: jest.fn(),
  },
}));

jest.mock('antd', () => ({
  Modal: ({ open, onOk, onCancel, confirmLoading, okButtonProps, cancelButtonProps, children }: any) =>
    open ? (
      <div>
        <button disabled={confirmLoading || okButtonProps?.disabled} onClick={onOk}>ok</button>
        <button disabled={cancelButtonProps?.disabled} onClick={onCancel}>cancel</button>
        {children}
      </div>
    ) : null,
  Space: ({ children }: any) => <div>{children}</div>,
  Input: (props: any) => <input {...props} />,
  message: {
    success: jest.fn(),
  },
}));

describe('Setting modalCreate', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (SettingApi.create as jest.Mock).mockResolvedValue({});
  });

  test('creates a setting and closes modal', async () => {
    const setOpen = jest.fn();
    const okCallBack = jest.fn();

    render(<ModalCreate open={true} setOpen={setOpen} okCallBack={okCallBack} />);
    fireEvent.change(screen.getByPlaceholderText('设置 key'), { target: { value: 'SiteTitle' } });
    fireEvent.change(screen.getByPlaceholderText('设置 type'), { target: { value: 'string' } });
    fireEvent.change(screen.getByPlaceholderText('设置 value'), { target: { value: 'Myecho' } });
    fireEvent.click(screen.getByRole('checkbox', { name: '允许公开读取' }));
    fireEvent.click(screen.getByText('ok'));

    await waitFor(() =>
      expect(SettingApi.create).toHaveBeenCalledWith({
        key: 'SiteTitle',
        type: 'string',
        value: 'Myecho',
        is_public: true,
      })
    );
    expect(setOpen).toHaveBeenCalledWith(false);
    expect(okCallBack).toHaveBeenCalled();
  });

  test('closes without creating on cancel', () => {
    const setOpen = jest.fn();

    render(<ModalCreate open={true} setOpen={setOpen} okCallBack={jest.fn()} />);
    fireEvent.click(screen.getByText('cancel'));

    expect(setOpen).toHaveBeenCalledWith(false);
    expect(SettingApi.create).not.toHaveBeenCalled();
  });

  test('retains a failed draft, prevents duplicate creation and clears fields after success', async () => {
    let reject!: () => void;
    (SettingApi.create as jest.Mock).mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));
    render(<ModalCreate open setOpen={jest.fn()} />);
    const submit = screen.getByText('ok');
    const key = screen.getByLabelText('设置键');
    expect(submit).toBeDisabled();
    fireEvent.change(key, { target: { value: '  Language  ' } });
    fireEvent.click(submit);
    expect(submit).toBeDisabled();
    expect(screen.getByText('cancel')).toBeDisabled();
    fireEvent.click(submit);
    expect(SettingApi.create).toHaveBeenCalledTimes(1);
    await act(async () => reject());
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(key).toHaveValue('  Language  ');
    fireEvent.click(submit);
    await waitFor(() => expect(key).toHaveValue(''));
    expect(submit).toBeDisabled();
    expect(SettingApi.create).toHaveBeenLastCalledWith(expect.objectContaining({ key: 'Language' }));
  });
});
