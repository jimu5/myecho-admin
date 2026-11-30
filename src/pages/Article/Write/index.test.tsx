import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, useRoutes } from 'react-router-dom';
import { runInThisContext } from 'node:vm';
import { LogoutGuardContext, type ConfirmLogout } from '@/components/Main/logoutGuard';

// jsdom omits fetch globals. The data router uses Request for all navigation.
globalThis.Request ??= runInThisContext('Request');

const mockInsertValue = jest.fn();
const mockSetTheme = jest.fn();
const draftBodyKey = 'vditorvditor:writer';
let mockRichText = '';
let mockDeferEditor = false;
let mockReady: () => void;
let mockRichInput: (text: string) => void;
let mockLeaveAfterClose: (() => void) | undefined;
let mockParams: { id?: string } = {};

jest.mock('ahooks', () => ({
  useSafeState: jest.requireActual('react').useState,
}));

jest.mock('vditor', () => {
  function MockVditor(this: any, _id: string, options: any) {
    this.setValue = (text: string) => { mockRichText = text; };
    this.getValue = () => mockRichText;
    this.getHTML = jest.fn(() => '<p>Editor content</p>');
    this.insertValue = mockInsertValue;
    this.setTheme = mockSetTheme;
    this.focus = jest.fn();
    this.destroy = jest.fn();
    mockReady = () => options.after();
    mockRichInput = options.input;
    if (!mockDeferEditor) Promise.resolve().then(mockReady);
  }

  MockVditor.default = MockVditor;
  MockVditor.prototype.setValue = jest.fn();
  MockVditor.prototype.getValue = jest.fn(() => 'Editor content');
  MockVditor.prototype.getHTML = jest.fn(() => '<p>Editor content</p>');
  MockVditor.prototype.insertValue = mockInsertValue;
  MockVditor.prototype.setTheme = mockSetTheme;
  MockVditor.prototype.destroy = jest.fn();

  return MockVditor;
});

jest.mock('@/utils/apis/article', () => ({
  articleStatus: new Map([
    [1, '公开'],
    [2, '置顶'],
    [3, '私密'],
    [4, '草稿'],
  ]),
  articlePublishStatus: new Map([
    [4, '草稿'],
    [1, '公开'],
    [2, '置顶'],
  ]),
  isScheduledArticle: jest.fn(() => false),
  articleTypes: new Map([
    [1, '文章'],
    [2, '页面'],
  ]),
  articleContentFormats: new Map([
    ['markdown', 'Markdown'],
    ['html', 'HTML'],
  ]),
  ArticleApi: {
    get_no_read: jest.fn(),
    patch: jest.fn(),
    create: jest.fn(),
    revisions: jest.fn(),
    restoreRevision: jest.fn(),
  },
}));

jest.mock('@/utils/apis/tag', () => ({
  TagApi: {
    getList: jest.fn(),
  },
}));

jest.mock('@/utils/apis/category', () => ({
  CategoryApi: {
    getArticleList: jest.fn(),
  },
}));

jest.mock('@/utils/apis/mos', () => ({
  MosAPI: {
    getList: jest.fn(),
  },
}));

jest.mock('@/utils/image_tool', () => ({
  isAssetTypeAnImage: jest.fn(),
}));

jest.mock('@/utils/vditorConfg', () => ({
  vditorUploadOptions: {},
}));

jest.mock('@/utils/config', () => ({
  myLocale: { DatePicker: {} },
}));

jest.mock('@ant-design/icons', () => ({
  KeyOutlined: () => <span />,
  ClockCircleOutlined: () => <span />,
  CodeOutlined: () => <span />,
  CommentOutlined: () => <span />,
  TagsOutlined: () => <span />,
  FolderOutlined: () => <span />,
}));

jest.mock('antd', () => {
  const Layout: any = ({ children, inert, onFocusCapture }: any) => <div inert={inert} onFocusCapture={onFocusCapture}>{children}</div>;
  Layout.Content = ({ children }: any) => <main>{children}</main>;
  Layout.Sider = ({ children, breakpoint, collapsedWidth }: any) => (
    <aside
      data-testid="write-sider"
      data-breakpoint={breakpoint}
      data-collapsed-width={collapsedWidth}
    >
      {children}
    </aside>
  );

  const Select: any = ({ mode, onChange, value, children, 'aria-label': ariaLabel }: any) => (
    <div>
      <span data-testid={mode === 'multiple' ? 'tag-value' : ariaLabel === '内容类型' ? 'type-value' : ariaLabel === '内容格式' ? 'format-value' : 'status-value'}>
        {Array.isArray(value) ? value.join(',') : value}
      </span>
      <button
        type="button"
        onClick={() => onChange(mode === 'multiple' ? ['tag-react', 'tag-ts'] : ariaLabel === '内容类型' ? 2 : ariaLabel === '内容格式' ? 'html' : 2)}>
        {mode === 'multiple' ? 'select tags' : ariaLabel === '内容类型' ? 'select type' : ariaLabel === '内容格式' ? 'select format' : 'select status'}
      </button>
      {children}
    </div>
  );
  Select.Option = ({ children }: any) => <span>{children}</span>;
  const Button = ({ children, onClick, disabled }: any) => <button disabled={disabled} onClick={onClick}>{children}</button>;
  const Modal: any = ({ children, open, title, onCancel, onOk, okText, cancelText, wrapClassName, afterClose }: any) => {
    if (wrapClassName === 'article-leave-confirmation') mockLeaveAfterClose = afterClose;
    return open ? (
      <div className={'ant-modal-wrap ' + (wrapClassName || '')} role="dialog" aria-label={title}>
        {children}
        {okText && <button onClick={onOk}>{okText}</button>}
        {cancelText && <button onClick={onCancel}>{cancelText}</button>}
      </div>
    ) : null;
  };
  Modal.confirm = jest.fn(({ onOk }: any) => onOk());
  const Input: any = ({ value, onChange, placeholder, 'aria-label': ariaLabel }: any) => (
    <input aria-label={ariaLabel} placeholder={placeholder} value={value} onChange={onChange} />
  );
  Input.TextArea = ({ id, placeholder, value, maxLength, onChange, 'aria-label': ariaLabel }: any) => (
    <textarea
      id={id}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={value}
      maxLength={maxLength}
      onChange={onChange}
    />
  );
  Input.Search = ({ value, onChange, onSearch, placeholder }: any) => (
    <div>
      <input aria-label={placeholder} value={value} onChange={onChange} />
      <button onClick={() => onSearch(value)}>search media</button>
    </div>
  );
  const List: any = ({ dataSource = [], renderItem, pagination }: any) => (
    <div>
      {dataSource.map((item: any) => <div key={item.id}>{renderItem(item)}</div>)}
      {pagination && (
        <button type="button" onClick={() => pagination.onChange(2, 10)}>next media page</button>
      )}
    </div>
  );
  List.Item = ({ children, actions = [] }: any) => (
    <div>{children}{actions.map((action: any, index: number) => <span key={index}>{action}</span>)}</div>
  );
  List.Item.Meta = ({ title, description }: any) => <div>{title}{description}</div>;

  return {
    Layout,
    Card: ({ children, title }: any) => (
      <section>
        {title}
        {children}
      </section>
    ),
    Select,
    DatePicker: ({ onChange }: any) => (
      <button
        type="button"
        onClick={() => onChange(null, '2026-05-28T09:30:00+08:00')}>
        set post time
      </button>
    ),
    Switch: ({ checked, onChange }: any) => (
      <button type="button" onClick={() => onChange(!checked)}>
        {checked ? 'comments on' : 'comments off'}
      </button>
    ),
    TreeSelect: ({ value, onChange }: any) => (
      <button type="button" data-value={value || ''} onClick={() => onChange('cat-child')}>
        select category
      </button>
    ),
    Button,
    Modal,
    Input,
    List,
    Image: ({ src }: any) => <img src={src} alt="media" />,
    Space: ({ children, wrap }: any) => (
      <div data-testid="write-actions" data-wrap={wrap ? 'true' : 'false'}>{children}</div>
    ),
    notification: {
      success: jest.fn(),
      error: jest.fn(),
      warning: jest.fn(),
    },
  };
});

const ArticleWrite = require('./index').default;
const { ArticleApi } = require('@/utils/apis/article');
const { CategoryApi } = require('@/utils/apis/category');
const { isAssetTypeAnImage } = require('@/utils/image_tool');
const { MosAPI } = require('@/utils/apis/mos');
const { TagApi } = require('@/utils/apis/tag');
const { notification, Modal } = require('antd');

const editArticle = {
  id: 42,
  title: 'Old title',
  slug: 'old-title',
  type: 1,
  content_format: 'markdown',
  is_password_protected: true,
  summary: 'Old summary',
  detail: { id: 7, content: 'Loaded markdown' },
  category_uid: 'cat-root',
  is_allow_comment: false,
  post_time: '2026-01-01T00:00:00+08:00',
  status: 2,
  visibility: 1,
  tags: [{ uid: 'tag-old', name: 'old' }],
};

function ArticleRoutes() {
  return useRoutes([
    { path: 'admin/article/write', element: <ArticleWrite />, children: [
      { path: ':id', element: <ArticleWrite /> },
    ] },
    { path: 'admin/article/all', element: <h1>文章列表</h1> },
    { path: 'admin/login', element: <h1>登录</h1> },
  ]);
}

const renderArticleWrite = async (logoutGuard: React.RefObject<ConfirmLogout | null> = { current: null }) => {
  const path = mockParams.id ? '/admin/article/write/' + mockParams.id : '/admin/article/write';
  const router = createMemoryRouter([{ path: '*', element: <ArticleRoutes /> }], {
    initialEntries: ['/admin/article/all', path],
  });
  await act(async () => {
    render(<LogoutGuardContext.Provider value={logoutGuard}><RouterProvider router={router} /></LogoutGuardContext.Provider>);
  });
  return router;
};

describe('ArticleWrite', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = {};
    mockDeferEditor = false;
    mockRichText = '';
    (ArticleApi.get_no_read as jest.Mock).mockResolvedValue(editArticle);
    (ArticleApi.patch as jest.Mock).mockImplementation(async (id, fields) => ({ ...editArticle, ...fields, id, detail: { content: fields.content } }));
    (ArticleApi.create as jest.Mock).mockImplementation(async fields => ({ ...fields, id: 81, detail: { content: fields.content } }));
    (ArticleApi.revisions as jest.Mock).mockResolvedValue([]);
    (ArticleApi.restoreRevision as jest.Mock).mockResolvedValue(editArticle);
    (MosAPI.getList as jest.Mock).mockResolvedValue({
      total: 1,
      data: [{ id: 1, full_name: 'cover.png', extension_name: 'png', url: '/mos/cover.png', note: '站点封面' }],
    });
    (isAssetTypeAnImage as jest.Mock).mockImplementation((ext = '') => ['png', 'jpg', 'jpeg'].includes(String(ext).toLowerCase().replace(/^\./, '')));
    mockInsertValue.mockClear();
    (TagApi.getList as jest.Mock).mockResolvedValue([
      { uid: 'tag-react', name: 'React' },
      { uid: 'tag-ts', name: 'TypeScript' },
    ]);
    (CategoryApi.getArticleList as jest.Mock).mockResolvedValue([
      { uid: 'cat-root', name: 'Root', father_uid: '' },
      { uid: 'cat-child', name: 'Child', father_uid: 'cat-root' },
    ]);
    localStorage.clear();
    localStorage.setItem('user', JSON.stringify({ name: 'writer', token: 'first' }));
    document.body.innerHTML = '';
  });

  test('loads edit article data into the form', async () => {
    mockParams = { id: '42' };

    await renderArticleWrite();

    await waitFor(() => expect(ArticleApi.get_no_read).toHaveBeenCalledWith(42));
    await waitFor(() => expect(screen.getByPlaceholderText('添加标题')).toHaveValue('Old title'));
    fireEvent.click(screen.getByText('链接、摘要、SEO 与分享设置'));
    expect(screen.getByPlaceholderText('自定义链接 slug')).toHaveValue('old-title');
    expect(screen.getByPlaceholderText('用于文章列表和分享预览，留空则自动从正文生成')).toHaveValue('Old summary');
    expect(screen.getByPlaceholderText('用于文章列表和分享预览，留空则自动从正文生成')).toHaveAttribute('maxlength', '255');
    expect(screen.getByLabelText('列表和分享摘要预览')).toHaveTextContent('Old title');
    expect(screen.getByLabelText('列表和分享摘要预览')).toHaveTextContent('Old summary');
    expect(screen.getByTestId('status-value')).toHaveTextContent('2');
    expect(screen.getByTestId('type-value')).toHaveTextContent('1');
    expect(screen.getByTestId('format-value')).toHaveTextContent('markdown');
    expect(screen.getByTestId('tag-value')).toHaveTextContent('tag-old');
    expect(screen.getByTestId('write-actions')).toHaveAttribute('data-wrap', 'true');
    expect(screen.getByTestId('write-sider')).not.toHaveAttribute('data-breakpoint');
    expect(screen.getByTestId('write-sider')).not.toHaveAttribute('data-collapsed-width');
    expect(mockSetTheme).toHaveBeenCalledWith('classic', 'light');
  });

  test('puts the body directly after the title and keeps optional metadata in one native disclosure', async () => {
    mockDeferEditor = true;
    await renderArticleWrite();
    const title = screen.getByLabelText('文章标题');
    const body = screen.getByRole('textbox', { name: '文章正文' });
    const summaryToggle = screen.getByText('链接、摘要、SEO 与分享设置');
    const options = summaryToggle.closest('details')!;
    expect(title.nextElementSibling).toBe(body);
    expect(body.compareDocumentPosition(options) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(summaryToggle.tagName).toBe('SUMMARY');
    expect(options.open).toBe(false);
    expect(screen.getByLabelText('SEO 标题')).not.toBeVisible();
    fireEvent.click(summaryToggle);
    expect(options.open).toBe(true);
    fireEvent.change(screen.getByLabelText('SEO 标题'), { target: { value: 'Search result title' } });
    fireEvent.click(summaryToggle);
    expect(options.open).toBe(false);
    fireEvent.click(summaryToggle);
    expect(screen.getByLabelText('SEO 标题')).toHaveValue('Search result title');
    expect(screen.getByRole('textbox', { name: '文章正文' })).toBe(body);
  });

  test('patches edited article with updated title, status, time, comments, tags and category', async () => {
    mockParams = { id: '42' };

    await renderArticleWrite();

    await waitFor(() => expect(screen.getByPlaceholderText('添加标题')).toHaveValue('Old title'));
    fireEvent.change(screen.getByPlaceholderText('添加标题'), { target: { value: 'Updated title' } });
    fireEvent.click(screen.getByText('链接、摘要、SEO 与分享设置'));
    fireEvent.change(screen.getByPlaceholderText('自定义链接 slug'), { target: { value: 'updated-title' } });
    fireEvent.change(screen.getByPlaceholderText('用于文章列表和分享预览，留空则自动从正文生成'), { target: { value: 'Updated summary' } });
    fireEvent.change(screen.getByLabelText('SEO 标题'), { target: { value: 'Search title' } });
    fireEvent.change(screen.getByLabelText('SEO 描述'), { target: { value: 'Search description' } });
    fireEvent.change(screen.getByLabelText('分享图地址'), { target: { value: '/storage/share.png' } });
    fireEvent.change(screen.getByPlaceholderText('访问密码'), { target: { value: 'new secret' } });
    fireEvent.click(screen.getByText('select status'));
    fireEvent.click(screen.getByText('select type'));
    fireEvent.click(screen.getByText('select format'));
    fireEvent.click(screen.getByText('set post time'));
    fireEvent.click(screen.getByText('comments off'));
    fireEvent.click(screen.getByText('select tags'));
    fireEvent.click(screen.getByText('select category'));
    fireEvent.click(screen.getByText('保存更改'));

    await waitFor(() => expect(ArticleApi.patch).toHaveBeenCalledWith(
      42,
      expect.objectContaining({
        title: 'Updated title',
        slug: 'updated-title',
        summary: 'Updated summary',
        seo_title: 'Search title',
        seo_description: 'Search description',
        share_image: '/storage/share.png',
        type: 2,
        content_format: 'html',
        password: 'new secret',
        status: 2,
        post_time: '2026-05-28T09:30:00+08:00',
        is_allow_comment: true,
        category_uid: 'cat-child',
        tag_uids: ['tag-react', 'tag-ts'],
      }), 'writer'
    ));
    expect(notification.success).toHaveBeenCalledWith({ message: '更新成功' });
    expect(await screen.findByRole('heading', { name: '文章列表' })).toBeVisible();
  });

  test('creates a new article from draft page state when publishing', async () => {
    await renderArticleWrite();

    await waitFor(() => expect(TagApi.getList).toHaveBeenCalled());
    fireEvent.change(screen.getByPlaceholderText('添加标题'), { target: { value: 'New article' } });
    fireEvent.click(screen.getByText('链接、摘要、SEO 与分享设置'));
    fireEvent.change(screen.getByPlaceholderText('自定义链接 slug'), { target: { value: 'new-article' } });
    fireEvent.change(screen.getByPlaceholderText('用于文章列表和分享预览，留空则自动从正文生成'), { target: { value: 'New summary' } });
    fireEvent.click(screen.getByText('select status'));
    fireEvent.click(screen.getByText('select type'));
    fireEvent.click(screen.getByText('select format'));
    fireEvent.click(screen.getByText('set post time'));
    fireEvent.click(screen.getByText('comments off'));
    fireEvent.click(screen.getByText('select tags'));
    fireEvent.click(screen.getByText('select category'));
    fireEvent.click(screen.getByText('立即发布'));

    await waitFor(() => expect(ArticleApi.create).toHaveBeenCalledWith(expect.objectContaining({
      title: 'New article',
      slug: 'new-article',
      summary: 'New summary',
      type: 2,
      content_format: 'html',
      status: 2,
      post_time: '2026-05-28T09:30:00+08:00',
      is_allow_comment: true,
      category_uid: 'cat-child',
      tag_uids: ['tag-react', 'tag-ts'],
      visibility: 1,
    }), 'writer'));
    expect(notification.success).toHaveBeenCalledWith({ message: '保存成功' });
    expect(await screen.findByRole('heading', { name: '文章列表' })).toBeVisible();
  });

  test('saves an existing article as draft with status override', async () => {
    mockParams = { id: '42' };

    await renderArticleWrite();

    await waitFor(() => expect(screen.getByPlaceholderText('添加标题')).toHaveValue('Old title'));
    fireEvent.click(screen.getByText('转为草稿'));

    await waitFor(() => expect(ArticleApi.patch).toHaveBeenCalledWith(
      42,
      expect.objectContaining({
        status: 4,
        tag_uids: ['tag-old'],
      }), 'writer'
    ));
  });

  test('clears an existing article password when requested', async () => {
    mockParams = { id: '42' };

    await renderArticleWrite();

    await waitFor(() => expect(screen.getByPlaceholderText('添加标题')).toHaveValue('Old title'));
    fireEvent.click(screen.getByText('清除密码'));
    fireEvent.click(screen.getByText('保存更改'));

    await waitFor(() => expect(ArticleApi.patch).toHaveBeenCalledWith(
      42,
      expect.objectContaining({
        clear_password: true,
      }), 'writer'
    ));
  });

  test('saves a new draft twice and publishes the same article without losing the editing position', async () => {
    mockDeferEditor = true;
    const router = await renderArticleWrite();
    fireEvent.change(screen.getByLabelText('文章标题'), { target: { value: 'Draft article' } });
    const body = screen.getByRole('textbox', { name: '文章正文' }) as HTMLTextAreaElement;
    act(() => body.focus());
    fireEvent.change(body, { target: { value: 'First paragraph' } });
    body.setSelectionRange(3, 7);
    const save = screen.getByRole('button', { name: '保存草稿' });
    act(() => save.focus());
    fireEvent.click(save);

    expect(await screen.findByText(/草稿已保存/)).toBeVisible();
    expect(router.state.location.pathname).toBe('/admin/article/write/81');
    expect(router.state.historyAction).toBe('REPLACE');
    expect(screen.getByRole('textbox', { name: '文章正文' })).toBe(body);
    await waitFor(() => expect(body).toHaveFocus());
    expect([body.selectionStart, body.selectionEnd]).toEqual([3, 7]);
    expect(ArticleApi.get_no_read).not.toHaveBeenCalled();
    expect(TagApi.getList).toHaveBeenCalledTimes(1);
    expect(ArticleApi.create).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Draft article', content: 'First paragraph', status: 4,
    }), 'writer');

    fireEvent.change(body, { target: { value: 'First paragraph and second paragraph' } });
    expect(screen.getByRole('status')).toHaveTextContent('有未保存修改');
    await act(() => router.navigate(-1));
    expect(screen.getByRole('dialog', { name: '离开文章编辑页？' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '继续编辑' }));
    fireEvent.click(save);
    expect(await screen.findByText(/草稿已保存/)).toBeVisible();
    expect(ArticleApi.patch).toHaveBeenLastCalledWith(81, expect.objectContaining({
      content: 'First paragraph and second paragraph', status: 4,
    }), 'writer');

    fireEvent.click(screen.getByRole('button', { name: '立即发布' }));
    expect(await screen.findByRole('heading', { name: '文章列表' })).toBeVisible();
    expect(ArticleApi.patch).toHaveBeenLastCalledWith(81, expect.objectContaining({
      content: 'First paragraph and second paragraph', status: 1,
    }), 'writer');
    expect(ArticleApi.create).toHaveBeenCalledTimes(1);
  });

  test('ignores the late Vditor notification for a saved body and records later formatting and undo edits', async () => {
    jest.useFakeTimers();
    try {
      const router = await renderArticleWrite();
      fireEvent.change(screen.getByLabelText('文章标题'), { target: { value: 'Rich draft' } });
      mockRichText = 'First paragraph\n';
      fireEvent.input(document.getElementById('vditor')!);
      window.setTimeout(() => mockRichInput(mockRichText), 800);
      const save = screen.getByRole('button', { name: '保存草稿' });
      await act(async () => fireEvent.click(save));
      expect(screen.getByRole('status')).toHaveTextContent('草稿已保存');
      act(() => jest.advanceTimersByTime(800));
      expect(screen.getByRole('status')).toHaveTextContent('草稿已保存');

      mockRichText = '**First paragraph**\n';
      act(() => mockRichInput(mockRichText));
      expect(screen.getByRole('status')).toHaveTextContent('有未保存修改');
      await act(async () => fireEvent.click(save));
      expect(ArticleApi.patch).toHaveBeenLastCalledWith(81, expect.objectContaining({ content: mockRichText }), 'writer');
      expect(screen.getByRole('status')).toHaveTextContent('草稿已保存');

      mockRichText = 'First paragraph\n';
      act(() => mockRichInput(mockRichText));
      expect(screen.getByRole('status')).toHaveTextContent('有未保存修改');
      await act(() => router.navigate(-1));
      expect(screen.getByRole('dialog', { name: '离开文章编辑页？' })).toBeVisible();
    } finally {
      jest.useRealTimers();
    }
  });

  test('does not treat the late Vditor notification for a rejected save as a confirmation', async () => {
    (ArticleApi.create as jest.Mock).mockRejectedValueOnce({ code: 4000, msg: '请补全标题' });
    await renderArticleWrite();
    mockRichText = 'Unsaved body';
    fireEvent.input(document.getElementById('vditor')!);
    fireEvent.click(screen.getByRole('button', { name: '保存草稿' }));
    await waitFor(() => expect(notification.error).toHaveBeenCalled());
    act(() => mockRichInput(mockRichText));
    expect(screen.getByRole('status')).toHaveTextContent('有未保存修改');
    expect(localStorage.getItem(draftBodyKey)).toBe(mockRichText);
  });

  test('reopens a saved draft by its URL and starts a separate blank article when requested', async () => {
    const router = await renderArticleWrite();
    fireEvent.change(screen.getByLabelText('文章标题'), { target: { value: 'My draft' } });
    mockRichText = 'Body';
    fireEvent.click(screen.getByRole('button', { name: '保存草稿' }));
    await screen.findByText(/草稿已保存/);
    await act(() => router.navigate('/admin/article/write'));
    expect(screen.getByLabelText('文章标题')).toHaveValue('');
    expect(mockRichText).toBe('');

    (ArticleApi.get_no_read as jest.Mock).mockResolvedValueOnce({ ...editArticle, id: 81, status: 4, title: 'My draft' });
    await act(() => router.navigate(-1));
    expect(ArticleApi.get_no_read).toHaveBeenCalledWith(81);
    expect(screen.getByLabelText('文章标题')).toHaveValue('My draft');
    fireEvent.change(screen.getByLabelText('文章标题'), { target: { value: 'Edited again' } });
    fireEvent.click(screen.getByRole('button', { name: '保存草稿' }));
    await screen.findByText(/草稿已保存/);
    expect(router.state.location.pathname).toBe('/admin/article/write/81');
    expect(ArticleApi.patch).toHaveBeenCalledWith(81, expect.objectContaining({ title: 'Edited again', status: 4 }), 'writer');
    expect(ArticleApi.create).toHaveBeenCalledTimes(1);
  });

  test.each(['missing-id', 'lost-response'])('requires checking an uncertain creation (%s) before another POST', async reason => {
    if (reason === 'missing-id') (ArticleApi.create as jest.Mock).mockResolvedValueOnce({});
    else (ArticleApi.create as jest.Mock).mockRejectedValueOnce({ isAxiosError: true, request: {}, code: 'ECONNABORTED' });
    const router = await renderArticleWrite();
    fireEvent.change(screen.getByLabelText('文章标题'), { target: { value: 'Uncertain draft' } });
    mockRichText = 'Keep this body';
    fireEvent.click(screen.getByRole('button', { name: '保存草稿' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('未能确认草稿是否已创建');
    expect(screen.getByRole('link', { name: '在新标签页核对文章' })).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('button', { name: '保存草稿' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '立即发布' })).toBeDisabled();
    expect(ArticleApi.create).toHaveBeenCalledTimes(1);

    await act(() => router.navigate(-1));
    fireEvent.click(screen.getByRole('button', { name: '离开编辑页' }));
    await screen.findByRole('heading', { name: '文章列表' });
    await act(() => router.navigate('/admin/article/write'));
    expect(screen.getByRole('alert')).toHaveTextContent('未能确认草稿是否已创建');
    expect(screen.getByLabelText('文章标题')).toHaveValue('Uncertain draft');
    expect(mockRichText).toBe('Keep this body');
    fireEvent.click(screen.getByRole('button', { name: '已核对，没有这篇草稿' }));
    fireEvent.click(screen.getByRole('button', { name: '保存草稿' }));
    expect(await screen.findByText(/草稿已保存/)).toBeVisible();
    expect(router.state.location.pathname).toBe('/admin/article/write/81');
    expect(ArticleApi.create).toHaveBeenCalledTimes(2);
  });

  test('removes the checked local copy when the author has found the server draft', async () => {
    (ArticleApi.create as jest.Mock).mockRejectedValueOnce({ isAxiosError: true, request: {}, code: 'ECONNABORTED' });
    const router = await renderArticleWrite();
    fireEvent.change(screen.getByLabelText('文章标题'), { target: { value: 'Found remotely' } });
    mockRichText = 'Local copy';
    fireEvent.click(screen.getByRole('button', { name: '保存草稿' }));
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: '已找到，清除本地副本' }));
    expect(Modal.confirm).toHaveBeenCalledWith(expect.objectContaining({ autoFocusButton: 'cancel' }));
    expect(await screen.findByRole('heading', { name: '文章列表' })).toBeVisible();
    await act(() => router.navigate('/admin/article/write'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('文章标题')).toHaveValue('');
    expect(mockRichText).toBe('');
    expect(ArticleApi.create).toHaveBeenCalledTimes(1);
  });

  test.each(['new', 'existing'])('finishes a requested departure once the %s draft save is confirmed', async kind => {
    mockParams = kind === 'existing' ? { id: '42' } : {};
    const draft = { ...editArticle, status: 4 };
    (ArticleApi.get_no_read as jest.Mock).mockResolvedValue(draft);
    let finish!: (result: typeof draft) => void;
    const request = kind === 'existing' ? ArticleApi.patch : ArticleApi.create;
    (request as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const router = await renderArticleWrite();
    fireEvent.change(screen.getByLabelText('文章标题'), { target: { value: 'Edited' } });
    fireEvent.click(screen.getByRole('button', { name: '保存草稿' }));
    await act(() => router.navigate(-1));
    expect(screen.getByRole('dialog', { name: '正在保存文章' })).toBeVisible();
    await act(async () => finish({ ...draft, title: 'Edited' }));
    expect(await screen.findByRole('heading', { name: '文章列表' })).toBeVisible();
    expect(request).toHaveBeenCalledTimes(1);
  });

  test('offers only supported publish statuses for new articles', async () => {
    await renderArticleWrite();

    expect(screen.getByText('公开')).toBeInTheDocument();
    expect(screen.getByText('置顶')).toBeInTheDocument();
    expect(screen.getByText('草稿')).toBeInTheDocument();
    expect(screen.queryByText(/私密/)).not.toBeInTheDocument();
  });

  test('prevents duplicate article submissions while saving', async () => {
    let resolveCreate: (value: unknown) => void = () => undefined;
    (ArticleApi.create as jest.Mock).mockImplementationOnce(() => new Promise((resolve) => {
      resolveCreate = resolve;
    }));
    await renderArticleWrite();

    fireEvent.change(screen.getByPlaceholderText('添加标题'), { target: { value: 'Single submit' } });
    const publish = screen.getByRole('button', { name: '立即发布' });
    fireEvent.click(publish);
    fireEvent.click(publish);

    expect(ArticleApi.create).toHaveBeenCalledTimes(1);
    expect(publish).toHaveTextContent('正在保存…');
    expect(publish).toBeDisabled();
    expect(screen.getByRole('button', { name: '保存草稿' })).toBeDisabled();
    expect(screen.getByLabelText('文章标题').closest('[inert]')).not.toBeNull();

    await act(async () => resolveCreate({}));
    expect(await screen.findByRole('heading', { name: '文章列表' })).toBeVisible();
  });

  test('previews html articles in an iframe without script permissions', async () => {
    await renderArticleWrite();

    fireEvent.click(screen.getByText('select format'));
    mockRichText = 'Editor content';
    fireEvent.click(screen.getByText('预览'));

    const preview = screen.getByTitle('文章预览内容');
    expect(preview).toHaveAttribute('sandbox', '');
    expect(preview.getAttribute('srcdoc')).toContain('<body>Editor content</body>');
    expect(preview.getAttribute('srcdoc')).not.toContain('allow-scripts');
  });

  test('blocks saving after an edit article load failure and retries successfully', async () => {
    mockParams = { id: '42' };
    (ArticleApi.get_no_read as jest.Mock)
      .mockRejectedValueOnce(new Error('详情加载失败'))
      .mockResolvedValueOnce(editArticle);

    await renderArticleWrite();

    expect(await screen.findByRole('alert')).toHaveTextContent('文章加载失败：详情加载失败');
    const publish = screen.getByRole('button', { name: '立即发布' });
    expect(publish).toBeDisabled();
    fireEvent.click(publish);
    expect(ArticleApi.patch).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: '重试' }));

    await waitFor(() => expect(ArticleApi.get_no_read).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByPlaceholderText('添加标题')).toHaveValue('Old title'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '保存更改' })).toBeEnabled();
  });

  test('marks metadata edits as unsaved changes', async () => {
    await renderArticleWrite();

    fireEvent.change(screen.getByPlaceholderText('添加标题'), { target: { value: 'Unsaved title' } });

    expect(screen.getByText(/有未保存修改/)).toBeInTheDocument();
    expect(screen.getByText(/最近编辑/)).toBeInTheDocument();
    expect(screen.queryByText(/已自动保存/)).not.toBeInTheDocument();
  });

  test('blocks browser Back with unsaved changes and keeps the form on cancel', async () => {
    mockParams = { id: '42' };
    const router = await renderArticleWrite();
    const title = screen.getByLabelText('文章标题');
    fireEvent.change(title, { target: { value: 'Unsaved edit' } });

    await act(() => router.navigate(-1));
    expect(screen.getByRole('dialog', { name: '离开文章编辑页？' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '继续编辑' }));
    expect(title).toHaveValue('Unsaved edit');
    await act(() => router.navigate('/admin/article/all'));
    fireEvent.click(screen.getByRole('button', { name: '放弃修改并离开' }));
    expect(await screen.findByRole('heading', { name: '文章列表' })).toBeVisible();
    expect(ArticleApi.patch).not.toHaveBeenCalled();
  });

  test('restores the local draft body after leaving before the editor debounce completes', async () => {
    localStorage.setItem(draftBodyKey, 'Earlier draft');
    const router = await renderArticleWrite();
    expect(mockRichText).toBe('Earlier draft');
    mockRichText = 'Last keystroke';
    fireEvent.input(document.getElementById('vditor')!);
    await act(() => router.navigate(-1));
    fireEvent.click(screen.getByRole('button', { name: '离开编辑页' }));
    await screen.findByRole('heading', { name: '文章列表' });
    expect(localStorage.getItem(draftBodyKey)).toBe('Last keystroke');
    await act(() => router.navigate('/admin/article/write'));
    expect(mockRichText).toBe('Last keystroke');
  });

  test('saves plain text while rich editor assets are pending and retains it after a failed save', async () => {
    mockDeferEditor = true;
    (ArticleApi.create as jest.Mock).mockRejectedValueOnce({ code: 4000, msg: '请补全标题' });
    await renderArticleWrite();
    const body = screen.getByRole('textbox', { name: '文章正文' });
    fireEvent.change(body, { target: { value: 'Offline body' } });
    fireEvent.click(screen.getByRole('button', { name: '保存草稿' }));
    await waitFor(() => expect(notification.error).toHaveBeenCalledWith({
      message: '保存失败', description: '请补全标题',
    }));
    expect(body).toHaveValue('Offline body');
    expect(localStorage.getItem(draftBodyKey)).toBe('Offline body');
    fireEvent.change(screen.getByLabelText('文章标题'), { target: { value: 'Valid title' } });
    fireEvent.click(screen.getByRole('button', { name: '保存草稿' }));
    expect(await screen.findByText(/草稿已保存/)).toBeVisible();
    expect(ArticleApi.create).toHaveBeenLastCalledWith(expect.objectContaining({ content: 'Offline body' }), 'writer');
    expect(localStorage.getItem(draftBodyKey)).toBeNull();
    await act(async () => mockReady());
  });

  test('offers unowned legacy drafts for explicit recovery and isolates other accounts', async () => {
    localStorage.setItem('articleEditCache', JSON.stringify({ title: 'Legacy title', summary: 'Legacy summary' }));
    localStorage.setItem('vditorvditor', 'Legacy body');
    localStorage.setItem('articleEditCache:another', JSON.stringify({ title: 'Other title' }));
    localStorage.setItem('vditorvditor:another', 'Other body');
    await renderArticleWrite();
    expect(screen.getByLabelText('文章标题')).toHaveValue('');
    expect(mockRichText).toBe('');
    expect(localStorage.getItem(draftBodyKey)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '恢复旧版草稿到当前账号' }));
    expect(screen.getByLabelText('文章标题')).toHaveValue('Legacy title');
    expect(mockRichText).toBe('Legacy body');
    expect(localStorage.getItem(draftBodyKey)).toBe('Legacy body');
    expect(localStorage.getItem('vditorvditor')).toBeNull();
    expect(localStorage.getItem('vditorvditor:another')).toBe('Other body');
  });

  test('reserves a skipped legacy draft for the next blank editor after saving a new article', async () => {
    localStorage.setItem('articleEditCache', JSON.stringify({ title: 'Legacy title' }));
    localStorage.setItem('vditorvditor', 'Legacy body');
    const router = await renderArticleWrite();
    expect(screen.getByRole('button', { name: '恢复旧版草稿到当前账号' })).toBeVisible();
    fireEvent.change(screen.getByLabelText('文章标题'), { target: { value: 'Separate draft' } });
    mockRichText = 'Separate body';
    fireEvent.click(screen.getByRole('button', { name: '保存草稿' }));
    await screen.findByText(/草稿已保存/);
    expect(router.state.location.pathname).toBe('/admin/article/write/81');
    expect(screen.queryByRole('button', { name: '恢复旧版草稿到当前账号' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('文章标题')).toHaveValue('Separate draft');
    expect(mockRichText).toBe('Separate body');
    expect(localStorage.getItem('vditorvditor')).toBe('Legacy body');

    await act(() => router.navigate('/admin/article/write'));
    fireEvent.click(screen.getByRole('button', { name: '恢复旧版草稿到当前账号' }));
    expect(screen.getByLabelText('文章标题')).toHaveValue('Legacy title');
    expect(mockRichText).toBe('Legacy body');
    expect(ArticleApi.patch).not.toHaveBeenCalled();
  });

  test('treats a completed server save as successful when browser cleanup fails', async () => {
    await renderArticleWrite();
    const remove = jest.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('Unavailable', 'SecurityError');
    });
    try {
      fireEvent.click(screen.getByRole('button', { name: '保存草稿' }));
      expect(await screen.findByText(/草稿已保存/)).toBeVisible();
      expect(ArticleApi.create).toHaveBeenCalledTimes(1);
      expect(notification.error).not.toHaveBeenCalled();
      expect(notification.warning).toHaveBeenCalledWith({ message: '浏览器未能清理本地草稿' });
    } finally {
      remove.mockRestore();
    }
  });

  test('cancels dirty logout before revocation and allows the completed logout redirect', async () => {
    const guard: React.RefObject<ConfirmLogout | null> = { current: null };
    mockParams = { id: '42' };
    const router = await renderArticleWrite(guard);
    expect(guard.current?.()).toBe(true);
    fireEvent.change(screen.getByLabelText('文章标题'), { target: { value: 'Keep these edits' } });
    let decision: ReturnType<ConfirmLogout> | undefined;
    act(() => { decision = guard.current?.(); });
    fireEvent.click(screen.getByRole('button', { name: '继续编辑' }));
    await expect(decision).resolves.toBe(false);
    expect(screen.getByLabelText('文章标题')).toHaveValue('Keep these edits');
    act(() => { decision = guard.current?.(); });
    fireEvent.click(screen.getByRole('button', { name: '确认退出' }));
    await expect(decision).resolves.toBe(true);
    expect(screen.getByText(/有未保存修改/)).toBeInTheDocument();
    await act(() => router.navigate('/admin/login', { state: { loggedOut: true }, replace: true }));
    expect(screen.getByRole('heading', { name: '登录' })).toBeVisible();
  });

  test('keeps the plain editor and first preview click stable until explicitly switching editors', async () => {
    mockDeferEditor = true;
    await renderArticleWrite();
    const body = screen.getByRole('textbox', { name: '文章正文' }) as HTMLTextAreaElement;
    act(() => body.focus());
    fireEvent.change(body, { target: { value: 'First words' } });
    body.setSelectionRange(2, 5);
    await act(async () => mockReady());
    expect(body).toHaveFocus();
    expect(body.selectionStart).toBe(2);
    fireEvent.change(body, { target: { value: 'Final words' } });
    const preview = screen.getByRole('button', { name: '预览' });
    fireEvent.pointerDown(preview);
    act(() => body.blur());
    expect(body).toBeVisible();
    fireEvent.pointerUp(preview);
    fireEvent.click(preview);
    expect(screen.getByTitle('文章预览内容').getAttribute('srcdoc')).toContain('<pre>Final words</pre>');
    fireEvent.click(screen.getByRole('button', { name: '使用 Markdown 编辑器' }));
    expect(mockRichText).toBe('Final words');
    fireEvent.click(screen.getByRole('button', { name: '保存草稿' }));
    expect(ArticleApi.create).toHaveBeenCalledWith(expect.objectContaining({ content: 'Final words' }), 'writer');
    expect(await screen.findByText(/草稿已保存/)).toBeVisible();
  });

  test('inserts selected media into editor', async () => {
    await renderArticleWrite();

    fireEvent.click(screen.getByText('媒体库'));
    await waitFor(() => expect(MosAPI.getList).toHaveBeenCalledWith(1, 20, ''));
    await waitFor(() => expect(screen.getByText('cover.png')).toBeInTheDocument());
    fireEvent.click(screen.getByText('cover.png'));

    expect(mockInsertValue).toHaveBeenCalledWith('![站点封面](/mos/cover.png)');
  });

  test('cancelling navigation keeps focus inside an already open media library', async () => {
    const router = await renderArticleWrite();
    fireEvent.change(screen.getByLabelText('文章标题'), { target: { value: 'Dirty' } });
    fireEvent.click(screen.getByRole('button', { name: '媒体库' }));
    const search = screen.getByRole('textbox', { name: '搜索文件名' });
    act(() => search.focus());
    await act(() => router.navigate(-1));
    fireEvent.click(screen.getByRole('button', { name: '继续编辑' }));
    act(() => { search.focus(); mockLeaveAfterClose?.(); });
    expect(search).toHaveFocus();
  });

  test.each(['new', 'existing'])('keeps a %s article in the editor after another tab switches accounts', async kind => {
    mockParams = kind === 'existing' ? { id: '42' } : {};
    await renderArticleWrite();
    const title = screen.getByLabelText('文章标题');
    fireEvent.change(title, { target: { value: 'Work by original author' } });
    mockRichText = 'Last edit under first login';
    fireEvent.input(document.getElementById('vditor')!);
    localStorage.setItem('user', JSON.stringify({ name: 'next', token: 'second' }));
    const submit = screen.getByRole('button', { name: kind === 'new' ? '立即发布' : '保存更改' });
    fireEvent.click(submit);
    expect(ArticleApi.create).not.toHaveBeenCalled();
    expect(ArticleApi.patch).not.toHaveBeenCalled();
    expect(title).toHaveValue('Work by original author');
    expect(screen.getByRole('alert')).toHaveTextContent('请切回原账号');
    expect(submit).toBeDisabled();
    if (kind === 'new') expect(localStorage.getItem(draftBodyKey)).toBe('Last edit under first login');
    expect(localStorage.getItem('vditorvditor:next')).toBeNull();
    localStorage.setItem('user', JSON.stringify({ name: 'writer', token: 'refreshed' }));
    fireEvent(window, new StorageEvent('storage', { key: 'user' }));
    expect(submit).toBeEnabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('a confirmed save returning after an account switch retains the originating draft', async () => {
    let finish!: (result: { id: number }) => void;
    (ArticleApi.create as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    await renderArticleWrite();
    fireEvent.change(screen.getByLabelText('文章标题'), { target: { value: 'Original draft' } });
    mockRichText = 'Original body';
    fireEvent.click(screen.getByRole('button', { name: '保存草稿' }));
    expect(ArticleApi.create).toHaveBeenCalledTimes(1);
    localStorage.setItem('user', JSON.stringify({ name: 'next', token: 'second' }));
    await act(async () => finish({ id: 81 }));
    const writes = jest.spyOn(Storage.prototype, 'setItem');
    try {
      act(() => mockRichInput('Original body'));
      expect(writes).not.toHaveBeenCalled();
      expect(screen.getByRole('status')).toHaveTextContent('文章已保存到原账号');
    } finally {
      writes.mockRestore();
    }
    expect(localStorage.getItem(draftBodyKey)).toBe('Original body');
    expect(localStorage.getItem('articleEditCache:writer')).toContain('Original draft');
    expect(screen.getByRole('button', { name: '保存草稿' })).toBeDisabled();
    expect(screen.queryByRole('heading', { name: '文章列表' })).not.toBeInTheDocument();
  });

  test('rechecks the original account when a revision confirmation is accepted', async () => {
    mockParams = { id: '42' };
    (ArticleApi.revisions as jest.Mock).mockResolvedValueOnce([{ id: 2, title: 'Revision', slug: 'rev' }]);
    (Modal.confirm as jest.Mock).mockImplementationOnce(() => {});
    await renderArticleWrite();
    fireEvent.click(screen.getByRole('button', { name: '版本历史' }));
    fireEvent.click(await screen.findByRole('button', { name: '恢复' }));
    localStorage.setItem('user', JSON.stringify({ name: 'next', token: 'second' }));
    await act(() => Modal.confirm.mock.calls[0][0].onOk());
    expect(ArticleApi.restoreRevision).not.toHaveBeenCalled();
    expect(screen.getByText('登录账号已变化，请切回原账号后再恢复版本。')).toBeVisible();
    expect(screen.getByLabelText('文章标题')).toHaveValue('Old title');
  });

  test('loads media by keyword and pagination before inserting', async () => {
    await renderArticleWrite();

    fireEvent.click(screen.getByText('媒体库'));
    await waitFor(() => expect(MosAPI.getList).toHaveBeenCalledWith(1, 20, ''));
    fireEvent.change(screen.getByLabelText('搜索文件名'), { target: { value: 'cover' } });
    fireEvent.click(screen.getByText('search media'));
    await waitFor(() => expect(MosAPI.getList).toHaveBeenCalledWith(1, 20, 'cover'));
    fireEvent.click(screen.getByText('next media page'));

    await waitFor(() => expect(MosAPI.getList).toHaveBeenCalledWith(2, 10, 'cover'));
  });

  test('retries the submitted media search and ignores an older result that arrives last', async () => {
    let finishOld!: (result: unknown) => void;
    (MosAPI.getList as jest.Mock)
      .mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }))
      .mockRejectedValueOnce(new Error('媒体暂时离线'));
    await renderArticleWrite();
    fireEvent.click(screen.getByRole('button', { name: '媒体库' }));
    fireEvent.change(screen.getByLabelText('搜索文件名'), { target: { value: 'cover' } });
    fireEvent.click(screen.getByText('search media'));
    expect(await screen.findByRole('alert')).toHaveTextContent('媒体暂时离线');
    fireEvent.change(screen.getByLabelText('搜索文件名'), { target: { value: 'not yet searched' } });
    fireEvent.click(screen.getByRole('button', { name: '重试' }));
    expect(await screen.findByText('cover.png')).toBeVisible();
    expect(MosAPI.getList).toHaveBeenLastCalledWith(1, 20, 'cover');
    await act(async () => finishOld({ data: [], total: 0 }));
    expect(screen.getByText('cover.png')).toBeVisible();
  });

  test('loads and restores an article revision', async () => {
    mockParams = { id: '42' };
    const revision = {
      id: 9,
      title: 'Previous title',
      slug: 'previous-title',
      created_at: '2026-05-01T08:00:00+08:00',
    };
    (ArticleApi.revisions as jest.Mock)
      .mockResolvedValueOnce([revision])
      .mockResolvedValueOnce([]);

    await renderArticleWrite();
    await waitFor(() => expect(screen.getByPlaceholderText('添加标题')).toHaveValue('Old title'));
    fireEvent.change(screen.getByLabelText('文章标题'), { target: { value: 'Unsaved edits' } });
    fireEvent.click(screen.getByText('版本历史'));

    expect(await screen.findByText(/Previous title/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '恢复' }));

    const { content, autoFocusButton } = Modal.confirm.mock.calls[0][0];
    expect(autoFocusButton).toBe('cancel');
    expect(render(content).getByText('恢复后将替换当前未保存的修改。')).toBeVisible();
    await waitFor(() => expect(ArticleApi.restoreRevision).toHaveBeenCalledWith(42, 9, 'writer'));
    expect(notification.success).toHaveBeenCalledWith({ message: '版本已恢复' });
    expect(ArticleApi.revisions).toHaveBeenCalledTimes(2);
  });
});
