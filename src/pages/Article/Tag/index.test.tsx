import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import TagIndex from './index';
import { TagApi } from '@/utils/apis/tag';

const mockRun = jest.fn();

jest.mock('@/utils/apis/tag', () => ({
  TagApi: {
    getList: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
  },
}), { virtual: true });

jest.mock('ahooks', () => ({
  useSafeState: jest.requireActual('react').useState,
  useRequest: () => ({
    data: [{ id: 1, name: 'go', uid: 'tag-go' }],
    loading: false,
    run: mockRun,
    mutate: jest.fn(),
  }),
}));

jest.mock('@ant-design/icons', () => ({
  PlusOutlined: () => <span>plus</span>,
  CloseOutlined: () => <span />,
}));

jest.mock('antd', () => ({
  Button: ({ children, icon, htmlType = 'button', disabled, onClick, 'aria-label': label }: any) => (
    <button type={htmlType} aria-label={label} disabled={disabled} onClick={onClick}>{icon}{children}</button>
  ),
  Tag: ({ children, onClick, closeIcon }: any) => (
    <span onClick={onClick}>
      {children}
      {closeIcon}
    </span>
  ),
  Input: ({ size, ...props }: any) => <input {...props} />,
  Popconfirm: ({ children, onConfirm }: any) => (
    <span
      onClick={() => {
        onConfirm();
      }}>
      {children}
    </span>
  ),
  notification: {
    success: jest.fn(),
  },
}));

describe('TagIndex', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (TagApi.create as jest.Mock).mockResolvedValue({});
    (TagApi.delete as jest.Mock).mockResolvedValue({});
  });

  test('creates a tag from inline input', async () => {
    render(<TagIndex />);

    fireEvent.click(screen.getByRole('button', { name: /添加新标签/ }));
    await userEvent.type(screen.getByLabelText('标签名称'), 'typescript{Enter}');

    await waitFor(() => expect(TagApi.create).toHaveBeenCalledWith({ name: 'typescript' }));
    expect(mockRun).toHaveBeenCalled();
  });

  test('deletes an existing tag through confirm', async () => {
    render(<TagIndex />);

    fireEvent.click(screen.getByRole('button', { name: '删除标签 go' }));

    await waitFor(() => expect(TagApi.delete).toHaveBeenCalledWith(1));
    expect(mockRun).toHaveBeenCalled();
  });

  test('blocks empty and repeated saves, then keeps the failed tag ready to retry', async () => {
    let reject!: () => void;
    (TagApi.create as jest.Mock).mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));
    render(<TagIndex />);
    fireEvent.click(screen.getByRole('button', { name: /添加新标签/ }));
    const input = screen.getByLabelText('标签名称');
    const save = screen.getByRole('button', { name: '保存标签' });
    fireEvent.change(input, { target: { value: '   ' } });
    expect(save).toBeDisabled();
    fireEvent.change(input, { target: { value: ' Draft ' } });
    fireEvent.click(save);
    expect(save).toBeDisabled();
    expect(input).toBeDisabled();
    fireEvent.click(save);
    expect(TagApi.create).toHaveBeenCalledTimes(1);
    await act(async () => reject());
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(input).toHaveValue(' Draft ');
    fireEvent.click(save);
    await waitFor(() => expect(screen.queryByLabelText('标签名称')).not.toBeInTheDocument());
    expect(TagApi.create).toHaveBeenLastCalledWith({ name: 'Draft' });
  });
});
