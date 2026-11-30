import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import FileAll from './index';
import { MosAPI } from '@/utils/apis/mos';

const tableRows = [
  {
    id: 1,
    full_name: 'avatar.png',
    uuid: 'uuid-1',
    extension_name: 'png',
    md5: 'md5-1',
    url: '/assets/avatar.png',
    note: 'old note',
    created_at: '2024-01-02T03:04:05Z',
  },
];

jest.mock('@/utils/apis/mos', () => ({
  MosAPI: {
    getList: jest.fn(),
    delete: jest.fn(),
    Update: jest.fn(),
  },
}), { virtual: true });

jest.mock('@/utils/image_tool', () => ({
  isAssetTypeAnImage: () => true,
}), { virtual: true });

jest.mock('@/routers/AdminNavlink', () => ({ to, children }: any) => <a href={`/admin/${to}`}>{children}</a>);

jest.mock('dayjs', () => () => ({ format: () => '2024-01-02 03:04:05' }));

jest.mock('@ant-design/icons', () => ({
  PaperClipOutlined: () => <span>clip icon</span>,
}));

jest.mock('antd', () => ({
  Grid: { useBreakpoint: jest.fn(() => ({ md: true })) },
  Button: ({ children, onClick, disabled }: any) => <button disabled={disabled} onClick={onClick}>{children}</button>,
  Image: ({ src, alt }: any) => <img alt={alt} src={src} />,
  Input: Object.assign((props: any) => <input {...props} />, { Search: ({ value, onChange, onSearch, 'aria-label': label }: any) => (
    <form onSubmit={event => { event.preventDefault(); onSearch(value); }}>
      <input aria-label={label} value={value} onChange={onChange} /><button>搜索</button>
    </form>
  ), TextArea: (props: any) => <textarea {...props} /> }),
  Dropdown: ({ children, disabled, menu }: any) => {
    const [open, setOpen] = require('react').useState(false);
    return <span>
      <span onClick={() => { if (!disabled) setOpen(true); }}>{children}</span>
      {open && menu.items.map((item: any) => <button key={item.key} onClick={() => {
        setOpen(false);
        menu.onClick(item);
      }}>{item.label}</button>)}
    </span>;
  },
  Modal: ({ children, open, title, okText, onOk, onCancel, confirmLoading }: any) => open ? (
    <div role="dialog"><b>{title}</b>{children}
      <button disabled={confirmLoading} onClick={onOk}>{okText}</button>
      <button disabled={confirmLoading} onClick={onCancel}>取消</button>
    </div>
  ) : null,
  Space: ({ children }: any) => <div>{children}</div>,
  message: {
    success: jest.fn(),
    error: jest.fn(),
  },
  Table: ({ dataSource, loading, columns, pagination, locale }: any) => {
    const firstRow = dataSource[0];
    if (!firstRow) return locale.emptyText;
    const actionColumn = columns.find((column: any) => column.key === 'action');
    const dataColumns = columns.filter((column: any) => column.key !== 'action');

    return (
      <div>
        <span data-testid="loading">{String(loading)}</span>
        <span data-testid="total">{pagination.total || 0}</span>
        <span data-testid="current">{pagination.current}</span>
        <span data-testid="page-size">{pagination.pageSize}</span>
        <span data-testid="file-name">{firstRow.full_name}</span>
        <span data-testid="file-note">{firstRow.note}</span>
        {dataColumns.map((column: any) => (
          <div data-testid={`column-${column.dataIndex}`} key={column.dataIndex}>
            {column.render ? column.render(firstRow[column.dataIndex], firstRow) : firstRow[column.dataIndex]}
          </div>
        ))}
        <button onClick={() => pagination.onChange(2, 10)}>next page</button>
        {actionColumn.render(null, firstRow)}
      </div>
    );
  },
}));

const { message } = require('antd');
const openDeletion = async () => {
  fireEvent.click(await screen.findByText('更多'));
  fireEvent.click(screen.getByText('删除'));
};

describe('FileAll', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: jest.fn() },
    });
    (MosAPI.getList as jest.Mock).mockResolvedValue({
      total: 1,
      data: tableRows,
    });
    (MosAPI.delete as jest.Mock).mockResolvedValue({});
    (MosAPI.Update as jest.Mock).mockResolvedValue({});
  });

  test('loads file list and renders table data', async () => {
    render(<FileAll />);

    await waitFor(() => expect(MosAPI.getList).toHaveBeenCalledWith(1, 10, ''));
    await waitFor(() => expect(screen.getByTestId('total')).toHaveTextContent('1'));
    expect(screen.getByTestId('file-name')).toHaveTextContent('avatar.png');
    expect(screen.getByTestId('file-note')).toHaveTextContent('old note');
    expect(screen.getByAltText('avatar.png')).toHaveAttribute('src', '/assets/avatar.png');
    expect(screen.getByRole('link', { name: 'avatar.png' })).toHaveAttribute('href', '/assets/avatar.png');
    expect(screen.getByText('2024-01-02 03:04:05')).toBeInTheDocument();
  });

  test('passes pagination and search params when table page changes', async () => {
    (MosAPI.getList as jest.Mock).mockResolvedValue({ total: 21, data: tableRows });
    render(<FileAll />);

    await waitFor(() => expect(MosAPI.getList).toHaveBeenCalledWith(1, 10, ''));
    fireEvent.change(screen.getByRole('textbox', { name: '搜索文件名' }), { target: { value: 'logo' } });
    fireEvent.click(screen.getByText('搜索'));
    await waitFor(() => expect(MosAPI.getList).toHaveBeenLastCalledWith(1, 10, 'logo'));
    fireEvent.click(await screen.findByText('next page'));
    await waitFor(() => expect(MosAPI.getList).toHaveBeenLastCalledWith(2, 10, 'logo'));
  });

  test('deletes file and refreshes list', async () => {
    render(<FileAll />);

    await openDeletion();
    expect(screen.getByRole('dialog')).toHaveTextContent('删除文件“avatar.png”？');
    expect(MosAPI.delete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('删除文件'));
    await waitFor(() => expect(MosAPI.delete).toHaveBeenCalledWith(1));
    expect(MosAPI.getList).toHaveBeenCalledTimes(2);
  });

  test('saves edited file with MosAPI.Update and refreshes list', async () => {
    render(<FileAll />);

    fireEvent.click(await screen.findByText('更多'));
    fireEvent.click(screen.getByText('编辑'));
    fireEvent.change(screen.getByLabelText('备注'), { target: { value: 'updated note' } });
    fireEvent.click(screen.getByText('保存'));

    await waitFor(() => expect(MosAPI.Update).toHaveBeenCalledWith(expect.objectContaining({
      id: 1,
      note: 'updated note',
    })));
    expect(MosAPI.getList).toHaveBeenCalledTimes(2);
  });

  test('locks the edit form for one save and retains the draft on a rejected update', async () => {
    let fail!: (error: Error) => void;
    (MosAPI.Update as jest.Mock).mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
    render(<FileAll />);
    fireEvent.click(await screen.findByText('更多'));
    fireEvent.click(screen.getByText('编辑'));
    fireEvent.change(screen.getByLabelText('备注'), { target: { value: 'pending note' } });
    fireEvent.click(screen.getByText('保存'));
    expect(screen.getByLabelText('备注')).toBeDisabled();
    expect(screen.getByLabelText('文件名（保留原扩展名）')).toBeDisabled();
    expect(screen.getByText('取消')).toBeDisabled();
    fireEvent.click(screen.getByText('保存'));
    expect(MosAPI.Update).toHaveBeenCalledTimes(1);
    await act(async () => { fail(new Error('write failed')); });
    expect(screen.getByRole('alert')).toHaveTextContent('编辑内容已保留');
    expect(screen.getByLabelText('备注')).toHaveValue('pending note');
    expect(message.success).not.toHaveBeenCalledWith('保存成功');
    fireEvent.click(screen.getByText('保存'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  test('copies public file link', async () => {
    render(<FileAll />);

    await waitFor(() => expect(screen.getByText('复制链接')).toBeInTheDocument());
    fireEvent.click(screen.getByText('复制链接'));

    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining('/assets/avatar.png')));
    await waitFor(() => expect(message.success).toHaveBeenCalledWith('复制成功'));
  });

  test('reports clipboard failures instead of claiming success', async () => {
    (navigator.clipboard.writeText as jest.Mock).mockRejectedValueOnce(new Error('denied'));
    render(<FileAll />);

    await waitFor(() => expect(screen.getByText('复制链接')).toBeInTheDocument());
    fireEvent.click(screen.getByText('复制链接'));

    await waitFor(() => expect(message.error).toHaveBeenCalledWith('复制失败，请手动复制链接'));
    expect(message.success).not.toHaveBeenCalledWith('复制成功');
  });

  test('prevents repeat deletion while pending and leaves the failed file available after refresh', async () => {
    let fail!: (error: Error) => void;
    (MosAPI.delete as jest.Mock).mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
    render(<FileAll />);
    await openDeletion();
    fireEvent.click(screen.getByText('删除文件'));
    fireEvent.click(screen.getByText('删除文件'));
    expect(MosAPI.delete).toHaveBeenCalledTimes(1);
    await act(async () => { fail(new Error('offline')); });
    expect(screen.getByRole('alert')).toHaveTextContent('avatar.png');
    expect(message.success).not.toHaveBeenCalledWith('删除成功');
    expect(await screen.findByText('更多')).toBeEnabled();
  });

  test('recovers the previous page after deleting the last result on the final page', async () => {
    (MosAPI.getList as jest.Mock)
      .mockResolvedValueOnce({ total: 11, data: tableRows })
      .mockResolvedValueOnce({ total: 11, data: [{ ...tableRows[0], id: 11 }] })
      .mockResolvedValueOnce({ total: 10, data: [] })
      .mockResolvedValueOnce({ total: 10, data: tableRows });
    render(<FileAll />);
    fireEvent.click(await screen.findByText('next page'));
    await waitFor(() => expect(screen.getByTestId('current')).toHaveTextContent('2'));
    await openDeletion();
    fireEvent.click(screen.getByText('删除文件'));
    await waitFor(() => expect(MosAPI.delete).toHaveBeenCalledWith(11));
    await waitFor(() => expect(screen.getByTestId('current')).toHaveTextContent('1'));
  });
});
