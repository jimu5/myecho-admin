import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import All from './index';
import { ArticleApi } from '@/utils/apis/article';
import { CategoryApi } from '@/utils/apis/category';
import { TagApi } from '@/utils/apis/tag';

const articleRows = [
  {
    id: 1,
    title: 'Hello',
    category: { id: 1, name: 'Tech' },
    category_uid: 'cat-tech',
    tags: [{ uid: 'tag-go', name: 'Go' }],
    post_time: '2026-05-28T09:30:00+08:00',
    read_count: 3,
    comment_count: 1,
    like_count: 0,
    status: 1,
    slug: 'hello',
    type: 1,
  },
];

jest.mock('@/routers/AdminNavlink', () => ({ to, children }: any) => <a href={`/admin/${to}`}>{children}</a>, { virtual: true });

jest.mock('@/utils/apis/article', () => ({
  articleStatus: new Map([
    [1, '公开'],
    [2, '置顶'],
    [3, '私密'],
    [4, '草稿'],
  ]),
  articleTypes: new Map([
    [1, '文章'],
    [2, '页面'],
  ]),
  canPreviewArticle: jest.fn((status?: number) => status === 1 || status === 2),
  getArticleStatusLabel: jest.fn((status?: number) => new Map([
    [1, '公开'],
    [2, '置顶'],
    [3, '私密'],
    [4, '草稿'],
  ]).get(status ?? 0)),
  isScheduledArticle: jest.fn(() => false),
  ArticleApi: {
    getAllList: jest.fn(),
    batch: jest.fn(),
    delete: jest.fn(),
  },
}), { virtual: true });

jest.mock('@/utils/apis/category', () => ({
  CategoryApi: {
    getArticleList: jest.fn(),
  },
}), { virtual: true });

jest.mock('@/utils/apis/tag', () => ({
  TagApi: {
    getList: jest.fn(),
  },
}), { virtual: true });

jest.mock('antd', () => {
  const Select: any = ({ children, onChange, placeholder }: any) => (
    <div>
      <button onClick={() => onChange(placeholder === '状态' ? 4 : placeholder === '分类' ? 'cat-tech' : placeholder === '类型' ? 2 : 'tag-go')}>
        select {placeholder}
      </button>
      {children}
    </div>
  );
  Select.Option = ({ children }: any) => <span>{children}</span>;
  const DatePicker: any = () => null;
  DatePicker.RangePicker = ({ onChange }: any) => (
    <button onClick={() => onChange(null, ['2026-05-01', '2026-05-31'])}>select date</button>
  );
  const Input: any = () => null;
  Input.Search = ({ onSearch }: any) => <button onClick={() => onSearch('hello')}>search keyword</button>;

  return {
    Grid: { useBreakpoint: jest.fn(() => ({ md: true })) },
    Dropdown: ({ children }: any) => children,
    Button: ({ children, onClick, disabled }: any) => <button disabled={disabled} onClick={onClick}>{children}</button>,
    DatePicker,
    Input,
    Modal: ({ children, open, title, okText, onOk, onCancel, confirmLoading }: any) => open ? (
      <div role="dialog"><h2>{title}</h2>{children}
        <button disabled={confirmLoading} onClick={onOk}>{okText}</button>
        <button disabled={confirmLoading} onClick={onCancel}>取消</button>
      </div>
    ) : null,
    Select,
    Space: ({ children }: any) => <div>{children}</div>,
    Table: ({ dataSource = [], columns, rowSelection, pagination, locale, tableLayout, scroll }: any) => {
      const actionColumn = columns.find((column: any) => column.key === 'action');
      const statusColumn = columns.find((column: any) => column.key === 'status');
      const titleColumn = columns.find((column: any) => column.key === 'title');
      return (
        <div>
          <span data-testid="total">{pagination.total}</span>
          {dataSource.map((row: any) => <div key={row.id} data-testid={`article-${row.id}`} data-layout={tableLayout} data-scroll-x={scroll?.x}>
            {titleColumn.render(row.title, row)}
            {tableLayout !== 'fixed' && statusColumn.render(row.status, row)}
            {actionColumn.render(null, row)}
          </div>)}
          {dataSource.length ? (
            <button disabled={rowSelection.getCheckboxProps().disabled}
              onClick={() => rowSelection.onChange(dataSource.map((row: any) => row.id))}>select article</button>
          ) : locale.emptyText}
          <button onClick={() => pagination.onChange(2, 10)}>next page</button>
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

describe('Article All', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    require('antd').Grid.useBreakpoint.mockReturnValue({ md: true });
    (ArticleApi.getAllList as jest.Mock).mockResolvedValue({ total: 1, data: articleRows });
    (ArticleApi.batch as jest.Mock).mockResolvedValue({});
    (ArticleApi.delete as jest.Mock).mockResolvedValue({});
    (CategoryApi.getArticleList as jest.Mock).mockResolvedValue([{ uid: 'cat-tech', name: 'Tech' }]);
    (TagApi.getList as jest.Mock).mockResolvedValue([{ uid: 'tag-go', name: 'Go' }]);
  });

  test('keeps the editor link, status and row menu in the compact table', async () => {
    require('antd').Grid.useBreakpoint.mockReturnValue({ md: false });
    render(<All />);
    const row = await screen.findByTestId('article-1');
    expect(row).toHaveAttribute('data-layout', 'fixed');
    expect(row).not.toHaveAttribute('data-scroll-x');
    expect(within(row).getByRole('link', { name: 'Hello' })).toHaveAttribute('href', '/admin/article/write/1');
    expect(within(row).getByText('公开')).toBeInTheDocument();
    expect(within(row).getByText('更多')).toBeInTheDocument();
  });

  test('loads article list and applies keyword filter', async () => {
    render(<All />);

    await waitFor(() => expect(ArticleApi.getAllList).toHaveBeenCalledWith(expect.objectContaining({
      page: 1,
      page_size: 10,
    })));
    fireEvent.click(screen.getByText('search keyword'));

    await waitFor(() => expect(ArticleApi.getAllList).toHaveBeenLastCalledWith(expect.objectContaining({
      keyword: 'hello',
      page: 1,
      page_size: 10,
    })));
  });

  test('batch updates selected articles to draft', async () => {
    render(<All />);

    await waitFor(() => expect(screen.getByText('select article')).toBeInTheDocument());
    fireEvent.click(screen.getByText('select article'));
    fireEvent.click(screen.getByText('批量草稿'));

    await waitFor(() => expect(ArticleApi.batch).toHaveBeenCalledWith({
      ids: [1],
      action: 'status',
      status: 4,
    }));
  });

  test('clears selected rows when applying a filter', async () => {
    render(<All />);

    await waitFor(() => expect(screen.getByText('select article')).toBeInTheDocument());
    fireEvent.click(screen.getByText('select article'));
    expect(screen.getByText('批量草稿')).not.toBeDisabled();

    fireEvent.click(screen.getByText('search keyword'));

    await waitFor(() => expect(screen.queryByText('批量草稿')).not.toBeInTheDocument());
  });

  test('filters articles by content type', async () => {
    render(<All />);

    expect(screen.queryByText('select 类型')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByText('更多筛选'));
    fireEvent.click(screen.getByText('select 类型'));

    await waitFor(() => expect(ArticleApi.getAllList).toHaveBeenLastCalledWith(expect.objectContaining({
      type: 2,
      page: 1,
      page_size: 10,
    })));
  });

  test('offers every article status as a filter option', async () => {
    render(<All />);

    expect(await screen.findByText('置顶')).toBeInTheDocument();
    expect(screen.getByText('私密')).toBeInTheDocument();
    expect(screen.getByText('草稿')).toBeInTheDocument();
  });

  test('confirms the named article and permits cancellation before deleting', async () => {
    render(<All />);
    fireEvent.click(await screen.findByText('删除'));
    expect(screen.getByText('删除《Hello》？')).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('dialog')).getByText('取消'));
    expect(ArticleApi.delete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('删除'));
    fireEvent.click(within(screen.getByRole('dialog')).getByText('删除文章'));
    await waitFor(() => expect(ArticleApi.delete).toHaveBeenCalledWith(1));
  });

  test('reconciles an uncertain bulk update and retries only visible articles still needing the change', async () => {
    const rows = [articleRows[0], { ...articleRows[0], id: 2, title: 'Second' }];
    (ArticleApi.getAllList as jest.Mock)
      .mockResolvedValueOnce({ total: 2, data: rows })
      .mockResolvedValueOnce({ total: 2, data: [{ ...rows[0], status: 4 }, rows[1]] });
    (ArticleApi.batch as jest.Mock).mockRejectedValueOnce(new Error('connection lost'));
    render(<All />);
    fireEvent.click(await screen.findByText('select article'));
    fireEvent.click(screen.getByText('批量草稿'));
    expect(await screen.findByText('已选 1 篇文章')).toBeInTheDocument();
    fireEvent.click(screen.getByText('批量草稿'));
    await waitFor(() => expect(ArticleApi.batch).toHaveBeenLastCalledWith({ ids: [2], action: 'status', status: 4 }));
    await waitFor(() => expect(screen.queryByText('批量草稿')).not.toBeInTheDocument());
  });

  test('reconciles a single selected article after a lost response', async () => {
    (ArticleApi.getAllList as jest.Mock)
      .mockResolvedValueOnce({ total: 1, data: articleRows })
      .mockResolvedValueOnce({ total: 1, data: [{ ...articleRows[0], status: 4 }] });
    (ArticleApi.batch as jest.Mock).mockRejectedValueOnce(new Error('timeout'));
    render(<All />);
    fireEvent.click(await screen.findByText('select article'));
    fireEvent.click(screen.getByText('批量草稿'));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('批量草稿')).not.toBeInTheDocument());
  });

  test('keeps late responses from replacing results for the active filter', async () => {
    let finishFirst!: (value: unknown) => void;
    (ArticleApi.getAllList as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve; }));
    render(<All />);
    fireEvent.click(screen.getByText('search keyword'));
    expect(await screen.findByText('Hello')).toBeInTheDocument();
    await act(async () => { finishFirst({ total: 1, data: [{ ...articleRows[0], title: 'Old query' }] }); });
    expect(screen.queryByText('Old query')).not.toBeInTheDocument();
  });

  test('distinguishes request failure from an empty collection and retries', async () => {
    (ArticleApi.getAllList as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    render(<All />);
    expect(await screen.findByText('文章列表加载失败')).toBeInTheDocument();
    expect(screen.queryByText('还没有文章')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('重试'));
    expect(await screen.findByText('Hello')).toBeInTheDocument();
  });
});
