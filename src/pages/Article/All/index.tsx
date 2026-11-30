import React, { useEffect } from 'react';
import { Button, DatePicker, Dropdown, Grid, Input, message, Modal, Select, Space, Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/lib/table';
import dayjs from 'dayjs';

import { ArticleApi, article, articleBatchRequest, articleListParams, articleStatus, articleTypes, canPreviewArticle, getArticleStatusLabel, isScheduledArticle } from '@/utils/apis/article';
import { CategoryApi, category } from '@/utils/apis/category';
import { TagApi, tag as tagModel } from '@/utils/apis/tag';
import AdminNavLink from '@/routers/AdminNavlink';
import useAdminList, { usePageSelection } from '@/components/useAdminList';

const { Option } = Select;

type Filters = Omit<articleListParams, 'page' | 'page_size'>;
type Confirmation = { request: articleBatchRequest; title: string; single?: boolean };

const All: React.FC = () => {
  const compact = !Grid.useBreakpoint().md;
  const [filters, setFilters] = React.useState<Filters>({});
  const [keyword, setKeyword] = React.useState('');
  const [advanced, setAdvanced] = React.useState(false);
  const [confirmation, setConfirmation] = React.useState<Confirmation>();
  const [saving, setSaving] = React.useState(false);
  const [actionError, setActionError] = React.useState('');
  const [categoryData, setCategoryData] = React.useState<category[]>([]);
  const [tagData, setTagData] = React.useState<tagModel[]>([]);
  const { rows, pagination, loading, error, refresh } = useAdminList<article>(filters, (page, page_size) =>
    ArticleApi.getAllList({ page, page_size, ...filters }));
  const { selectedIds, select, remove, reconcile } = usePageSelection(rows, loading, error);
  const busy = loading || saving;
  const advancedCount = [filters.type, filters.category_uid, filters.tag_uid, filters.date_from, filters.date_to].filter(Boolean).length;
  const hasFilters = Object.values(filters).some(Boolean);

  const articlePreviewPath = (record: article) => {
    if (record.slug) {
      return record.type === 2 ? `/pages/${record.slug}` : `/posts/${record.slug}`;
    }
    return `/articles/${record.id}`;
  };

  useEffect(() => {
    void Promise.allSettled([
      CategoryApi.getArticleList().then(setCategoryData),
      TagApi.getList().then(setTagData),
    ]);
  }, []);

  const applyFilters = (nextFilters: Filters) => {
    select([]);
    setActionError('');
    setFilters(nextFilters);
  };

  const resetFilters = () => {
    setKeyword('');
    applyFilters({});
  };

  const changeArticles = async (request: articleBatchRequest, single = false) => {
    if (busy || !request.ids.length) return;
    setSaving(true);
    setActionError('');
    try {
      if (single) await ArticleApi.delete(request.ids[0]);
      else await ArticleApi.batch(request);
      message.success(request.action === 'delete'
        ? `已删除 ${request.ids.length} 篇文章`
        : `已将 ${request.ids.length} 篇文章设为${articleStatus.get(request.status!)}`);
      remove(request.ids);
    } catch {
      // A lost response can leave the outcome unknown. Only offer rows still needing the change.
      reconcile(request.ids, request.status);
      setActionError('未能确认操作结果，请核对刷新后的文章列表再重试。');
    } finally {
      setConfirmation(undefined);
      setSaving(false);
      refresh();
    }
  };

  const confirmDelete = (record: article) => setConfirmation({
    request: { ids: [record.id], action: 'delete' }, title: `删除《${record.title}》？`, single: true,
  });
  const statusTag = (record: article) => (
    <Tag color={isScheduledArticle(record) ? 'blue' : record.status === 1 || record.status === 2 ? 'green' : record.status === 4 ? 'default' : 'orange'}>
      {getArticleStatusLabel(record.status, record.post_time)}
    </Tag>
  );
  const columns: ColumnsType<article> = [
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      width: compact ? undefined : 260,
      render: (text, record) => (
        <div style={{ overflowWrap: 'anywhere' }}>
          <AdminNavLink to={`article/write/${record.id}`}>{text}</AdminNavLink>
          {compact && <div>{statusTag(record)}</div>}
        </div>
      ),
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      width: 90,
      responsive: ['md'],
      render: (value: number) => <Tag>{articleTypes.get(value) || '文章'}</Tag>,
    },
    {
      title: '分类',
      dataIndex: 'category',
      key: 'category',
      responsive: ['md'],
      render: (_, record) => <span>{record.category?.name || '-'}</span>,
    },
    {
      title: '标签',
      dataIndex: 'tags',
      key: 'tags',
      responsive: ['md'],
      render: (_, record) => (
        <Space size={[0, 4]} wrap>
          {record.tags?.map((item) => <Tag key={item.uid}>{item.name}</Tag>)}
        </Space>
      ),
    },
    {
      title: '发布时间',
      dataIndex: 'post_time',
      width: 160,
      key: 'post_time',
      responsive: ['md'],
      render: (text: string) => <>{dayjs(text).format('YYYY-MM-DD HH:mm:ss')}</>,
    },
    {
      title: '浏览',
      dataIndex: 'read_count',
      key: 'read_count',
      width: 80,
      responsive: ['md'],
    },
    {
      title: '评论',
      dataIndex: 'comment_count',
      key: 'comment_count',
      width: 80,
      responsive: ['md'],
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      responsive: ['md'],
      render: (_, record) => statusTag(record),
    },
    {
      title: '操作',
      key: 'action',
      width: compact ? 72 : 140,
      render: (_, record) => compact ? (
        <Dropdown disabled={busy} trigger={['click']} menu={{
          items: [
            { key: 'edit', label: <AdminNavLink to={`article/write/${record.id}`}>编辑文章</AdminNavLink> },
            ...(canPreviewArticle(record.status, record.post_time) ? [{ key: 'preview', label:
              <a href={articlePreviewPath(record)} target="_blank" rel="noreferrer">预览</a> }] : []),
            { type: 'divider' }, { key: 'delete', label: '删除文章', danger: true },
          ],
          onClick: ({ key }) => { if (key === 'delete') confirmDelete(record); },
        }}>
          <Button type="link" size="small" disabled={busy} aria-label={`《${record.title}》的更多操作`}>更多</Button>
        </Dropdown>
      ) : (
        <Space size="middle">
          <AdminNavLink to={`article/write/${record.id}`}>编辑</AdminNavLink>
          {canPreviewArticle(record.status, record.post_time) ? (
            <a className="admin-table-action" href={articlePreviewPath(record)} target="_blank" rel="noreferrer">预览</a>
          ) : null}
          <Button type="link" size="small" danger disabled={busy} onClick={() => confirmDelete(record)}>删除</Button>
        </Space>
      ),
      fixed: compact ? undefined : 'right',
    },
  ];

  return (
    <div className="admin-table-page article-all-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">所有文章</h1>
        </div>
        <AdminNavLink to="article/write">写新文章</AdminNavLink>
      </div>
      <Space wrap className="admin-filterbar">
        <Input.Search
          allowClear
          aria-label="搜索标题或摘要"
          placeholder="搜索标题或摘要"
          style={{ width: 220 }}
          value={keyword}
          onChange={event => setKeyword(event.target.value)}
          onSearch={value => applyFilters({ ...filters, keyword: value.trim() || undefined })}
        />
        <Select
          allowClear
          aria-label="文章状态"
          placeholder="状态"
          value={filters.status}
          style={{ width: 140 }}
          onChange={(status) => applyFilters({ ...filters, status })}
        >
          {Array.from(articleStatus).map(([value, label]) => (
            <Option value={value} key={value}>{label}</Option>
          ))}
        </Select>
        <Button aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>
          {advanced ? '收起筛选' : '更多筛选'}{advancedCount > 0 && `（${advancedCount}）`}
        </Button>
        {advanced && <>
          <Select
            allowClear
            aria-label="类型"
            placeholder="类型"
            value={filters.type}
            style={{ width: 120 }}
            onChange={(type) => applyFilters({ ...filters, type })}
          >
            {Array.from(articleTypes).map(([value, label]) => (
              <Option value={value} key={value}>{label}</Option>
            ))}
          </Select>
          <Select
            allowClear
            showSearch
            aria-label="分类"
            placeholder="分类"
            value={filters.category_uid}
            optionFilterProp="children"
            style={{ width: 160 }}
            onChange={(category_uid) => applyFilters({ ...filters, category_uid })}
          >
            {categoryData.map((item) => (
              <Option value={item.uid} key={item.uid}>{item.name}</Option>
            ))}
          </Select>
          <Select
            allowClear
            showSearch
            aria-label="标签"
            placeholder="标签"
            value={filters.tag_uid}
            optionFilterProp="children"
            style={{ width: 160 }}
            onChange={(tag_uid) => applyFilters({ ...filters, tag_uid })}
          >
            {tagData.map((item) => (
              <Option value={item.uid} key={item.uid}>{item.name}</Option>
            ))}
          </Select>
          <DatePicker
            aria-label="开始日期"
            placeholder="开始日期"
            format="YYYY-MM-DD"
            value={filters.date_from ? dayjs(filters.date_from) : null}
            maxDate={filters.date_to ? dayjs(filters.date_to) : undefined}
            onChange={(_, dateString) => applyFilters({
              ...filters,
              date_from: typeof dateString === 'string' && dateString ? dateString : undefined,
            })}
          />
          <DatePicker
            aria-label="结束日期"
            placeholder="结束日期"
            format="YYYY-MM-DD"
            value={filters.date_to ? dayjs(filters.date_to) : null}
            minDate={filters.date_from ? dayjs(filters.date_from) : undefined}
            onChange={(_, dateString) => applyFilters({
              ...filters,
              date_to: typeof dateString === 'string' && dateString ? dateString : undefined,
            })}
          />
        </>}
        {(hasFilters || keyword) && <Button onClick={resetFilters}>清除筛选</Button>}
      </Space>
      {actionError && <p role="alert">{actionError}</p>}
      {selectedIds.length > 0 && (
        <Space wrap className="admin-actionbar">
          <span role="status">已选 {selectedIds.length} 篇文章</span>
          <Button disabled={busy} onClick={() => setConfirmation({
            request: { ids: selectedIds, action: 'status', status: 1 }, title: `将选中的 ${selectedIds.length} 篇文章设为公开？`,
          })}>批量公开</Button>
          <Button disabled={busy} loading={saving && !confirmation} onClick={() => changeArticles({
            ids: selectedIds, action: 'status', status: 4,
          })}>批量草稿</Button>
          <Button danger disabled={busy} onClick={() => setConfirmation({
            request: { ids: selectedIds, action: 'delete' }, title: `删除选中的 ${selectedIds.length} 篇文章？`,
          })}>批量删除</Button>
          <Button type="link" disabled={saving} onClick={() => select([])}>取消选择</Button>
        </Space>
      )}
      <div className="admin-table-card">
      <Table
        columns={columns}
        rowKey={(record) => record.id}
        dataSource={rows}
        loading={loading}
        rowSelection={{
          selectedRowKeys: selectedIds,
          onChange: select,
          getCheckboxProps: () => ({ disabled: busy }),
        }}
        pagination={{
          ...pagination,
          onChange: (current, pageSize) => {
            select([]);
            pagination.onChange(current, pageSize);
          },
        }}
        locale={{
          emptyText: (
            <div className="admin-empty" role="status">
              {loading ? '正在加载文章…' : error ? <>
                <strong>文章列表加载失败</strong>
                <Button onClick={refresh}>重试</Button>
              </> : hasFilters ? <>
                <strong>没有符合筛选条件的文章</strong>
                <Button onClick={resetFilters}>显示全部文章</Button>
              </> : <>
                <strong>还没有文章</strong>
                <AdminNavLink to="article/write">写第一篇文章</AdminNavLink>
              </>}
            </div>
          ),
        }}
        size={compact ? 'small' : undefined}
        tableLayout={compact ? 'fixed' : undefined}
        scroll={compact ? undefined : { x: 'max-content' }}
      />
      </div>
      <Modal
        open={Boolean(confirmation)}
        title={confirmation?.title}
        okText={confirmation?.request.action === 'delete' ? '删除文章' : '设为公开'}
        okButtonProps={{ danger: confirmation?.request.action === 'delete' }}
        confirmLoading={saving}
        closable={!saving}
        cancelText="取消"
        cancelButtonProps={{ disabled: saving }}
        onCancel={() => { if (!saving) setConfirmation(undefined); }}
        onOk={() => { if (confirmation) void changeArticles(confirmation.request, confirmation.single); }}
      >
        {confirmation?.request.action === 'delete' ? '文章及其评论、修订记录将一并删除。' : '已到发布时间的文章将立即对读者可见。'}
      </Modal>
    </div>
  );
};

export default All;
