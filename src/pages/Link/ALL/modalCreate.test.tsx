import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import ModalCreate from './modalCreate';
import { LinkAPI } from '@/utils/apis/link';

jest.mock('@/utils/apis/link', () => ({
  LinkAPI: {
    create: jest.fn(),
    getAll: jest.fn(),
  },
}));

jest.mock('@/utils/apis/category', () => ({
  CategoryApi: {
    getLinkList: jest.fn(),
  },
}));

jest.mock('antd', () => ({
  Modal: ({ open, onOk, okText, onCancel, confirmLoading, okButtonProps, cancelButtonProps, children }: any) =>
    open ? (
      <div>
        <button disabled={confirmLoading || okButtonProps?.disabled} onClick={onOk}>{okText}</button>
        <button disabled={cancelButtonProps?.disabled} onClick={onCancel}>cancel</button>
        {children}
      </div>
    ) : null,
  Space: ({ children }: any) => <div>{children}</div>,
  Input: (props: any) => <input {...props} />,
  Button: ({ children, onClick }: any) => <button onClick={onClick}>{children}</button>,
  TreeSelect: ({ onChange }: any) => (
    <button onClick={() => onChange('root')}>choose category</button>
  ),
  message: {
    success: jest.fn(),
  },
}));

describe('Link modalCreate', () => {
  const { CategoryApi } = jest.requireMock('@/utils/apis/category');

  beforeEach(() => {
    jest.clearAllMocks();
    (LinkAPI.create as jest.Mock).mockResolvedValue({});
    CategoryApi.getLinkList.mockResolvedValue([
      { uid: 'root', name: 'Root', father_uid: '' },
      { uid: 'child', name: 'Child', father_uid: 'root' },
    ]);
  });

  test('creates a link and refreshes parent list', async () => {
    const setOpen = jest.fn();
    const okCallBack = jest.fn();

    render(<ModalCreate open={true} setOpen={setOpen} okCallBack={okCallBack} />);
    await waitFor(() => expect(CategoryApi.getLinkList).toHaveBeenCalled());
    fireEvent.change(screen.getByPlaceholderText('链接名'), { target: { value: 'Go' } });
    fireEvent.change(screen.getByPlaceholderText('链接描述'), { target: { value: 'Go site' } });
    fireEvent.change(screen.getByPlaceholderText(/链接地址/), { target: { value: 'https://go.dev' } });
    fireEvent.change(screen.getByPlaceholderText(/链接图像地址/), { target: { value: 'https://go.dev/icon.png' } });
    fireEvent.click(screen.getByText('choose category'));
    fireEvent.click(screen.getByText('创建'));

    await waitFor(() =>
      expect(LinkAPI.create).toHaveBeenCalledWith({
        name: 'Go',
        description: 'Go site',
        url: 'https://go.dev',
        icon_url: 'https://go.dev/icon.png',
        category_uid: 'root',
      })
    );
    expect(setOpen).toHaveBeenCalledWith(false);
    expect(okCallBack).toHaveBeenCalled();
  });

  test('closes without creating on cancel', async () => {
    const setOpen = jest.fn();

    render(<ModalCreate open={true} setOpen={setOpen} okCallBack={jest.fn()} />);
    await waitFor(() => expect(CategoryApi.getLinkList).toHaveBeenCalled());
    fireEvent.click(screen.getByText('cancel'));

    expect(setOpen).toHaveBeenCalledWith(false);
    expect(LinkAPI.create).not.toHaveBeenCalled();
  });

  test('keeps entered fields for retry and clears their displayed values after success', async () => {
    let reject!: () => void;
    (LinkAPI.create as jest.Mock).mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));
    render(<ModalCreate open setOpen={jest.fn()} />);
    const submit = screen.getByText('创建');
    expect(submit).toBeDisabled();
    const name = screen.getByLabelText('链接名');
    const url = screen.getByLabelText('链接地址');
    fireEvent.change(name, { target: { value: 'Go' } });
    fireEvent.change(url, { target: { value: 'go.dev' } });
    fireEvent.click(submit);
    expect(submit).toBeDisabled();
    expect(screen.getByText('cancel')).toBeDisabled();
    fireEvent.click(submit);
    expect(LinkAPI.create).toHaveBeenCalledTimes(1);
    await act(async () => reject());
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(name).toHaveValue('Go');
    expect(url).toHaveValue('go.dev');
    fireEvent.click(submit);
    await waitFor(() => expect(name).toHaveValue(''));
    expect(url).toHaveValue('');
    expect(submit).toBeDisabled();
  });

  test('double-clicking the primary after a timeout only checks the list, and a new POST requires explicit retry', async () => {
    (LinkAPI.create as jest.Mock).mockRejectedValueOnce({ isAxiosError: true, code: 'ECONNABORTED' });
    (LinkAPI.getAll as jest.Mock).mockResolvedValue([]);
    const setOpen = jest.fn();
    render(<ModalCreate open setOpen={setOpen} />);
    fireEvent.change(screen.getByLabelText('链接名'), { target: { value: 'Go' } });
    fireEvent.change(screen.getByLabelText('链接地址'), { target: { value: 'go.dev' } });
    fireEvent.click(screen.getByText('创建'));
    expect(await screen.findByRole('status')).toHaveTextContent('创建结果待确认');
    await userEvent.dblClick(screen.getByRole('button', { name: '核对友链列表' }));
    expect(LinkAPI.getAll).toHaveBeenCalled();
    expect(screen.getByLabelText('链接名')).toHaveValue('Go');
    expect(setOpen).not.toHaveBeenCalled();
    expect(LinkAPI.create).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: '未找到，重新创建' }));
    await waitFor(() => expect(setOpen).toHaveBeenCalledWith(false));
    expect(LinkAPI.create).toHaveBeenCalledTimes(2);
  });

  test('keeps retry unavailable after a failed check or when the list contains the normalized link', async () => {
    (LinkAPI.create as jest.Mock).mockRejectedValueOnce({ isAxiosError: true, code: 'ERR_NETWORK' });
    (LinkAPI.getAll as jest.Mock).mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([{ name: 'Go', url: 'https://go.dev/' }]);
    render(<ModalCreate open setOpen={jest.fn()} />);
    fireEvent.change(screen.getByLabelText('链接名'), { target: { value: ' Go ' } });
    fireEvent.change(screen.getByLabelText('链接地址'), { target: { value: 'go.dev' } });
    fireEvent.click(screen.getByText('创建'));
    const check = await screen.findByRole('button', { name: '核对友链列表' });
    fireEvent.click(check);
    await screen.findByText(/暂时无法核对/);
    expect(screen.queryByText('未找到，重新创建')).not.toBeInTheDocument();
    fireEvent.click(check);
    await screen.findByText(/已有相同名称和地址/);
    expect(screen.queryByText('未找到，重新创建')).not.toBeInTheDocument();
    expect(LinkAPI.create).toHaveBeenCalledTimes(1);
  });
});
