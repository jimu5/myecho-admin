import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import CommentPage from './index';
import { CommentApi } from '@/utils/apis/comment';

const commentRows = [
  {
    id: 1,
    article_id: 17,
    article_title: 'Article title',
    article_uid: 'article-uid',
    author_name: 'Alice',
    author_email: 'alice@example.com',
    author_ip: '127.0.0.1',
    author_url: '',
    author_agent: 'ua',
    content: 'hello',
    status: 1,
    like_count: 0,
    parent_id: 12,
    user_id: 0,
    post_time: '2026-05-28T09:30:00+08:00',
  },
];

jest.mock('@/utils/apis/comment', () => ({
  commentStatus: new Map([
    [1, '待审核'],
    [2, '已通过'],
    [3, '已拒绝'],
    [4, '垃圾评论'],
  ]),
  CommentApi: {
    getList: jest.fn(),
    batch: jest.fn(),
    reply: jest.fn(),
    delete: jest.fn(),
  },
}), { virtual: true });

jest.mock('antd', () => {
  const Select: any = ({ children, onChange, value }: any) => (
    <div>
      <span data-testid="status-filter">{value}</span>
      <button type="button" onClick={() => onChange(2)}>filter approved</button>
      {children}
    </div>
  );
  Select.Option = ({ children }: any) => <span>{children}</span>;
  const Input: any = ({ value, onChange, placeholder, type, 'aria-label': ariaLabel }: any) => (
    <input
      aria-label={ariaLabel}
      placeholder={placeholder}
      type={type}
      value={value}
      onChange={onChange}
    />
  );
  Input.TextArea = ({ value, onChange, placeholder }: any) => (
    <textarea placeholder={placeholder} value={value} onChange={onChange} />
  );

  return {
    Grid: { useBreakpoint: jest.fn(() => ({ md: true })) },
    Button: ({ children, onClick, disabled, htmlType = 'button' }: any) => <button type={htmlType} disabled={disabled} onClick={onClick}>{children}</button>,
    Dropdown: ({ menu, children }: any) => {
      const [open, setOpen] = require('react').useState(false);
      return <div><span onClick={() => setOpen(!open)}>{children}</span>
        {open && menu.items.filter((item: any) => item.label).map((item: any) => (
          <button key={item.key} onClick={() => { setOpen(false); menu.onClick(item); }}>{item.label}</button>
        ))}
      </div>;
    },
    Input,
    Modal: ({ children, open, onOk, onCancel, okText, title, okButtonProps, confirmLoading }: any) => open ? (
      <div role="dialog" aria-label={title}>
        {children}
        <button disabled={confirmLoading || okButtonProps?.disabled} onClick={onOk}>{okText}</button>
        <button disabled={confirmLoading} onClick={onCancel}>取消</button>
      </div>
    ) : null,
    Select,
    Space: ({ children }: any) => <div>{children}</div>,
    Table: ({ dataSource = [], columns, rowSelection, pagination, locale }: any) => {
      const row = dataSource[0];
      if (!row) return locale.emptyText;
      const actionColumn = columns.find((column: any) => column.key === 'action');
      const dataColumns = columns.filter((column: any) => column.key !== 'action');
      return (
        <div>
          <span data-testid="total">{pagination.total}</span>
          {dataColumns.map((column: any) => (
            <div data-testid={`column-${column.key}`} key={column.key}>
              {column.render ? column.render(row[column.dataIndex], row) : row[column.dataIndex]}
            </div>
          ))}
          <button disabled={rowSelection.getCheckboxProps().disabled} onClick={() => rowSelection.onChange([row.id])}>select row</button>
          <button onClick={() => pagination.onChange(2, 10)}>next page</button>
          {actionColumn.render(null, row)}
        </div>
      );
    },
    Tag: ({ children }: any) => <span>{children}</span>,
    message: {
      success: jest.fn(),
      warning: jest.fn(),
    },
  };
});

jest.mock('dayjs', () => () => ({ format: () => '2026-05-28 09:30:00' }));

describe('CommentPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (CommentApi.getList as jest.Mock).mockResolvedValue({ total: 1, data: commentRows });
    (CommentApi.batch as jest.Mock).mockResolvedValue({});
    (CommentApi.reply as jest.Mock).mockResolvedValue({});
    (CommentApi.delete as jest.Mock).mockResolvedValue({});
  });

  test('loads pending comments by default', async () => {
    render(<CommentPage />);

    await waitFor(() => expect(CommentApi.getList).toHaveBeenCalledWith(expect.objectContaining({
      page: 1,
      page_size: 10,
      status: 1,
    })));
    expect(await screen.findByText('hello')).toBeInTheDocument();
    expect(screen.getByText(/回复 #12/)).toBeInTheDocument();
  });

  test('batch approves selected comments', async () => {
    render(<CommentPage />);

    await waitFor(() => expect(screen.getByText('select row')).toBeInTheDocument());
    fireEvent.click(screen.getByText('select row'));
    fireEvent.click(screen.getByText('批量通过'));

    await waitFor(() => expect(CommentApi.batch).toHaveBeenCalledWith({
      ids: [1],
      action: 'status',
      status: 2,
    }));
  });

  test('shows comments without requiring an author email', async () => {
    (CommentApi.getList as jest.Mock).mockResolvedValue({
      total: 1,
      data: [{
        ...commentRows[0],
        author_name: 'Bob',
        author_email: undefined,
        parent_id: 0,
        status: 3,
      }],
    });

    render(<CommentPage />);

    expect(await screen.findByText('Bob')).toBeInTheDocument();
    expect(screen.queryByText(/alice@example.com/)).not.toBeInTheDocument();
    expect(within(screen.getByTestId('column-status')).getByText('已拒绝')).toBeInTheDocument();
  });

  test('filters comments and sends an administrator reply', async () => {
    render(<CommentPage />);
    await waitFor(() => expect(CommentApi.getList).toHaveBeenCalled());

    fireEvent.change(screen.getByPlaceholderText('内容 / 作者 / 邮箱'), { target: { value: 'Alice' } });
    fireEvent.click(screen.getByRole('button', { name: '更多筛选' }));
    fireEvent.change(screen.getByPlaceholderText('文章 ID'), { target: { value: '17' } });
    fireEvent.change(screen.getByLabelText('开始日期'), { target: { value: '2026-05-01' } });
    fireEvent.change(screen.getByLabelText('结束日期'), { target: { value: '2026-05-31' } });
    fireEvent.click(screen.getByRole('button', { name: '筛选' }));

    await waitFor(() => expect(CommentApi.getList).toHaveBeenLastCalledWith(expect.objectContaining({
      keyword: 'Alice',
      article_id: 17,
      date_from: '2026-05-01',
      date_to: '2026-05-31',
    })));

    fireEvent.click(screen.getByRole('button', { name: '回复' }));
    fireEvent.change(screen.getByPlaceholderText('输入管理员回复'), { target: { value: 'Thanks' } });
    fireEvent.click(screen.getByRole('button', { name: '发送回复' }));

    await waitFor(() => expect(CommentApi.reply).toHaveBeenCalledWith(1, 'Thanks'));
  });

  test('clears batch targets on page and status changes', async () => {
    (CommentApi.getList as jest.Mock).mockImplementation(({ page }) => Promise.resolve({
      total: 12, data: [{ ...commentRows[0], id: page }],
    }));
    render(<CommentPage />);
    fireEvent.click(await screen.findByText('select row'));
    expect(screen.getByText('已选 1 条评论')).toBeInTheDocument();
    fireEvent.click(screen.getByText('next page'));
    await waitFor(() => expect(CommentApi.getList).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
    expect(screen.queryByText('批量删除')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByText('select row'));
    fireEvent.click(screen.getByText('filter approved'));
    await waitFor(() => expect(CommentApi.getList).toHaveBeenLastCalledWith(expect.objectContaining({ status: 2, page: 1 })));
    expect(screen.queryByText('批量删除')).not.toBeInTheDocument();
  });

  test('requires confirmation for the specific comment selected in More', async () => {
    render(<CommentPage />);
    expect(screen.queryByText('删除评论')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByText('更多'));
    fireEvent.click(screen.getByText('删除评论'));
    const dialog = screen.getByRole('dialog', { name: '删除 Alice 的评论 #1？' });
    expect(CommentApi.delete).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByText('删除评论'));
    await waitFor(() => expect(CommentApi.delete).toHaveBeenCalledWith(1));
  });

  test('locks a pending reply, keeps the draft after failure and allows the author to retry', async () => {
    let fail!: (error: unknown) => void;
    (CommentApi.reply as jest.Mock).mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
    render(<CommentPage />);
    fireEvent.click(await screen.findByText('回复'));
    fireEvent.change(screen.getByPlaceholderText('输入管理员回复'), { target: { value: 'Thanks' } });
    fireEvent.click(screen.getByText('发送回复'));
    expect(screen.getByText('发送回复')).toBeDisabled();
    fireEvent.click(screen.getByText('发送回复'));
    expect(CommentApi.reply).toHaveBeenCalledTimes(1);
    await act(async () => { fail({ response: { status: 422 } }); });
    expect(screen.getByRole('alert')).toHaveTextContent('回复内容已保留');
    expect(screen.getByPlaceholderText('输入管理员回复')).toHaveValue('Thanks');
    fireEvent.click(screen.getByText('发送回复'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  test('reconciles an approved row still visible in the all-status view after a timeout', async () => {
    (CommentApi.getList as jest.Mock)
      .mockResolvedValueOnce({ total: 1, data: commentRows })
      .mockResolvedValueOnce({ total: 1, data: commentRows })
      .mockResolvedValueOnce({ total: 1, data: [{ ...commentRows[0], status: 2 }] });
    (CommentApi.batch as jest.Mock).mockRejectedValueOnce(new Error('timeout'));
    render(<CommentPage />);
    await screen.findByText('hello');
    fireEvent.click(screen.getByText('清除筛选'));
    fireEvent.click(await screen.findByText('select row'));
    fireEvent.click(screen.getByText('批量通过'));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('批量通过')).not.toBeInTheDocument());
    expect(within(screen.getByTestId('column-status')).getByText('已通过')).toBeInTheDocument();
  });

  test('requires reviewing the parent reply after a lost response and keeps its draft', async () => {
    const content = '回'.repeat(200);
    (CommentApi.reply as jest.Mock).mockRejectedValueOnce(new Error('connection lost'));
    render(<CommentPage />);
    fireEvent.click(await screen.findByText('回复'));
    fireEvent.change(screen.getByPlaceholderText('输入管理员回复'), { target: { value: content } });
    fireEvent.click(screen.getByText('发送回复'));
    fireEvent.click(await screen.findByText('查看已发送的回复'));
    await waitFor(() => expect(CommentApi.getList).toHaveBeenLastCalledWith(expect.objectContaining({
      article_id: 17, keyword: '回'.repeat(64), status: 2,
    })));
    const resume = screen.getByText('未找到，返回草稿');
    await waitFor(() => expect(resume).toBeEnabled());
    expect(CommentApi.reply).toHaveBeenCalledTimes(1);
    fireEvent.click(resume);
    expect(screen.getByPlaceholderText('输入管理员回复')).toHaveValue(content);
    fireEvent.click(screen.getByText('发送回复'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(CommentApi.reply).toHaveBeenLastCalledWith(1, content);
  });
});
