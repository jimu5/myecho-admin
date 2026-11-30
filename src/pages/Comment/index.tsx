import React from 'react';
import { Button, Dropdown, Grid, Input, message, Modal, Select, Space, Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/lib/table';
import dayjs from 'dayjs';

import { CommentApi, comment, commentStatus } from '@/utils/apis/comment';
import useAdminList, { usePageSelection } from '@/components/useAdminList';

const { Option } = Select;
const emptyFilters = { keyword: '', articleId: '', dateFrom: '', dateTo: '' };
type ReplyDraft = { parent: comment; content: string };

const statusColor = (status: number) => {
  if (status === 1) return 'orange';
  if (status === 2) return 'green';
  if (status === 3) return 'red';
  return 'default';
};

const CommentPage: React.FC = () => {
  const compact = !Grid.useBreakpoint().md;
  const [advanced, setAdvanced] = React.useState(false);
  const [draftFilters, setDraftFilters] = React.useState(emptyFilters);
  const [filters, setFilters] = React.useState({ ...emptyFilters, status: 1 as number | undefined });
  const [deleting, setDeleting] = React.useState<{ ids: number[]; comment?: comment }>();
  const [pending, setPending] = React.useState<string>();
  const [actionError, setActionError] = React.useState('');
  const [replying, setReplying] = React.useState<comment>();
  const [replyContent, setReplyContent] = React.useState('');
  const [replyError, setReplyError] = React.useState<'rejected' | 'uncertain'>();
  const [unconfirmed, setUnconfirmed] = React.useState<Record<number, ReplyDraft>>({});
  const [reviewingId, setReviewingId] = React.useState<number>();
  const { rows, pagination, loading, error, refresh } = useAdminList<comment>(filters, (page, page_size) =>
    CommentApi.getList({
      page, page_size, status: filters.status, keyword: filters.keyword || undefined,
      article_id: Number(filters.articleId) || undefined,
      date_from: filters.dateFrom || undefined, date_to: filters.dateTo || undefined,
    }));
  const { selectedIds, select, remove, reconcile } = usePageSelection(rows, loading, error);
  const busy = loading || Boolean(pending);
  const hasFilters = Object.values(filters).some(Boolean);
  const advancedCount = [filters.articleId, filters.dateFrom, filters.dateTo].filter(Boolean).length;

  const applyFilters = (next: typeof filters) => {
    select([]);
    setActionError('');
    setReviewingId(undefined);
    setFilters(next);
  };
  const clearFilters = () => {
    setDraftFilters(emptyFilters);
    applyFilters({ ...emptyFilters, status: undefined });
  };
  const forgetDraft = (id: number) => setUnconfirmed(previous => {
    const remaining = { ...previous };
    delete remaining[id];
    return remaining;
  });
  const openReply = (parent: comment, reviewed = false) => {
    const draft = unconfirmed[parent.id];
    setReplying(parent);
    setReplyContent(draft?.content || '');
    setReplyError(draft && !reviewed ? 'uncertain' : undefined);
  };
  const reviewReply = ({ parent, content }: ReplyDraft) => {
    // Use a short excerpt for the GET query and keep the full text in the draft.
    const search = { ...emptyFilters, articleId: String(parent.article_id), keyword: Array.from(content).slice(0, 64).join('') };
    setDraftFilters(search);
    applyFilters({ ...search, status: 2 });
    setReviewingId(parent.id);
    setReplying(undefined);
  };

  const changeComments = async (ids: number[], status?: number, single = false) => {
    if (busy || !ids.length) return;
    setPending(status ? single ? `row-${ids[0]}` : `status-${status}` : 'delete');
    setActionError('');
    try {
      if (status) await CommentApi.batch({ ids, action: 'status', status });
      else if (single) await CommentApi.delete(ids[0]);
      else await CommentApi.batch({ ids, action: 'delete' });
      message.success(status ? `${ids.length} 条评论已设为${commentStatus.get(status)}` : `已删除 ${ids.length} 条评论`);
      remove(ids);
    } catch {
      reconcile(ids, status);
      setActionError('未能确认操作结果，请核对刷新后的评论列表再重试。');
    } finally {
      setDeleting(undefined);
      setPending(undefined);
      refresh();
    }
  };

  const columns: ColumnsType<comment> = [
    {
      title: '评论内容',
      dataIndex: 'content',
      key: 'content',
      width: compact ? undefined : 320,
      render: (text, record) => (
        <Space direction="vertical" size={2} style={{ overflowWrap: 'anywhere' }}>
          <span>{text}</span>
          <span className="admin-muted-text" style={{ fontSize: 12 }}>
            {record.author_name}{record.author_email ? ` · ${record.author_email}` : ''}
            {record.parent_id ? ` · 回复 #${record.parent_id}` : ''}
          </span>
          {compact && <Tag color={statusColor(record.status)}>{commentStatus.get(record.status)}</Tag>}
        </Space>
      ),
    },
    {
      title: '文章',
      dataIndex: 'article_title',
      key: 'article_title',
      width: 220,
      responsive: ['md'],
      render: (text, record) => record.article_id ? <a href={`/admin/article/write/${record.article_id}`}>{text || '-'}</a> : '-',
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 110,
      responsive: ['md'],
      render: (value: number) => <Tag color={statusColor(value)}>{commentStatus.get(value)}</Tag>,
    },
    {
      title: 'IP',
      dataIndex: 'author_ip',
      key: 'author_ip',
      width: 130,
      responsive: ['md'],
    },
    {
      title: '提交时间',
      dataIndex: 'post_time',
      key: 'post_time',
      width: 160,
      responsive: ['md'],
      render: (value: string) => value ? dayjs(value).format('YYYY-MM-DD HH:mm:ss') : '-',
    },
    {
      title: '操作',
      key: 'action',
      fixed: compact ? undefined : 'right',
      width: compact ? 72 : 160,
      render: (_, record) => (
        <Space size={[0, 4]} wrap>
          {record.status === 1 && <Button type="link" size="small" disabled={busy} loading={pending === `row-${record.id}`}
            onClick={() => changeComments([record.id], 2, true)}>通过</Button>}
          {(!compact || record.status !== 1) && (
            <Button type="link" size="small" disabled={busy} onClick={() => openReply(record)}>回复</Button>
          )}
          <Dropdown disabled={busy} trigger={['click']} menu={{
            items: [
              ...(compact && record.status === 1 ? [{ key: 'reply', label: '回复' }] : []),
              ...(record.status > 2 ? [{ key: '2', label: '通过' }] : []),
              ...(record.status !== 3 ? [{ key: '3', label: '拒绝' }] : []),
              ...(record.status !== 4 ? [{ key: '4', label: '标记垃圾' }] : []),
              { type: 'divider' }, { key: 'delete', label: '删除评论', danger: true },
            ],
            onClick: ({ key }) => {
              if (key === 'delete') setDeleting({ ids: [record.id], comment: record });
              else if (key === 'reply') openReply(record);
              else void changeComments([record.id], Number(key), true);
            },
          }}>
            <Button type="link" size="small" disabled={busy} aria-label={`评论 #${record.id} 的更多操作`}>更多</Button>
          </Dropdown>
        </Space>
      ),
    },
  ];

  return (
    <div className="admin-table-page comment-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">评论审核</h1>
        </div>
      </div>
      <form onSubmit={event => {
        event.preventDefault();
        const articleId = Number(draftFilters.articleId);
        if (draftFilters.articleId && (!Number.isSafeInteger(articleId) || articleId < 1)) {
          setAdvanced(true);
          message.warning('请输入正整数文章 ID。');
          return;
        }
        if (draftFilters.dateFrom && draftFilters.dateTo && draftFilters.dateFrom > draftFilters.dateTo) {
          setAdvanced(true);
          message.warning('结束日期不能早于开始日期。');
          return;
        }
        applyFilters({ ...draftFilters, keyword: draftFilters.keyword.trim(), status: filters.status });
      }}>
        <Space wrap className="admin-filterbar">
          <Select
            allowClear
            aria-label="评论状态"
            placeholder="评论状态"
            style={{ width: 160 }}
            value={filters.status}
            onChange={status => applyFilters({ ...filters, status })}
          >
            {Array.from(commentStatus).map(([value, label]) => (
              <Option value={value} key={value}>{label}</Option>
            ))}
          </Select>
          <Input
            allowClear
            aria-label="搜索内容、作者或邮箱"
            placeholder="内容 / 作者 / 邮箱"
            style={{ width: 210 }}
            value={draftFilters.keyword}
            onChange={(event) => setDraftFilters((prev) => ({ ...prev, keyword: event.target.value }))}
          />
          <Button type="primary" htmlType="submit">筛选</Button>
          <Button aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>
            {advanced ? '收起筛选' : '更多筛选'}{advancedCount > 0 && `（${advancedCount}）`}
          </Button>
          {advanced && <>
            <Input
              allowClear
              aria-label="文章 ID"
              placeholder="文章 ID"
              type="number"
              min={1}
              step={1}
              style={{ width: 110 }}
              value={draftFilters.articleId}
              onChange={(event) => setDraftFilters((prev) => ({ ...prev, articleId: event.target.value }))}
            />
            <Input
              type="date"
              aria-label="开始日期"
              max={draftFilters.dateTo || undefined}
              style={{ width: 145 }}
              value={draftFilters.dateFrom}
              onChange={(event) => setDraftFilters((prev) => ({ ...prev, dateFrom: event.target.value }))}
            />
            <Input
              type="date"
              aria-label="结束日期"
              min={draftFilters.dateFrom || undefined}
              style={{ width: 145 }}
              value={draftFilters.dateTo}
              onChange={(event) => setDraftFilters((prev) => ({ ...prev, dateTo: event.target.value }))}
            />
          </>}
          {(hasFilters || Object.values(draftFilters).some(Boolean)) && <Button onClick={clearFilters}>清除筛选</Button>}
        </Space>
      </form>
      {actionError && <p role="alert">{actionError}</p>}
      {Object.values(unconfirmed).filter(draft => draft.parent.id !== replying?.id).map(draft =>
        <Space className="admin-actionbar" wrap key={draft.parent.id}>
          <span>请核对评论 #{draft.parent.id} 下是否已有这条回复。</span>
          {reviewingId === draft.parent.id ? <>
            <Button disabled={loading || Boolean(error)} onClick={() => forgetDraft(draft.parent.id)}>已确认送达</Button>
            <Button disabled={loading || Boolean(error)} onClick={() => openReply(draft.parent, true)}>未找到，返回草稿</Button>
          </> : <Button onClick={() => reviewReply(draft)}>查看已发送的回复</Button>}
        </Space>
      )}
      {selectedIds.length > 0 && (
        <Space wrap className="admin-actionbar">
          <span role="status">已选 {selectedIds.length} 条评论</span>
          <Button disabled={busy} loading={pending === 'status-2'} onClick={() => changeComments(selectedIds, 2)}>批量通过</Button>
          <Button disabled={busy} loading={pending === 'status-3'} onClick={() => changeComments(selectedIds, 3)}>批量拒绝</Button>
          <Button disabled={busy} loading={pending === 'status-4'} onClick={() => changeComments(selectedIds, 4)}>标记垃圾</Button>
          <Button danger disabled={busy} onClick={() => setDeleting({ ids: selectedIds })}>批量删除</Button>
          <Button type="link" disabled={busy} onClick={() => select([])}>取消选择</Button>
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
              {loading ? '正在加载评论…' : error ? <>
                <strong>评论列表加载失败</strong>
                <Button onClick={refresh}>重试</Button>
              </> : hasFilters ? <>
                <strong>{filters.status === 1 && !filters.keyword && !advancedCount ? '没有待审核的评论' : '没有符合筛选条件的评论'}</strong>
                <Button onClick={clearFilters}>查看全部评论</Button>
              </> : <strong>暂无评论</strong>}
            </div>
          ),
        }}
        size={compact ? 'small' : undefined}
        tableLayout={compact ? 'fixed' : undefined}
        scroll={compact ? undefined : { x: 'max-content' }}
      />
      </div>
      <Modal
        open={Boolean(deleting)}
        title={deleting?.comment ? `删除 ${deleting.comment.author_name} 的评论 #${deleting.comment.id}？` : `删除选中的 ${deleting?.ids.length ?? 0} 条评论？`}
        okText="删除评论" cancelText="取消"
        okButtonProps={{ danger: true }}
        confirmLoading={pending === 'delete'}
        closable={!pending}
        cancelButtonProps={{ disabled: Boolean(pending) }}
        onCancel={() => { if (!pending) setDeleting(undefined); }}
        onOk={() => { if (deleting) void changeComments(deleting.ids, undefined, Boolean(deleting.comment)); }}
      >
        删除后无法在后台恢复。
      </Modal>
      <Modal
        title={`回复 ${replying?.author_name || '评论'}`}
        open={Boolean(replying)}
        okText={replyError === 'uncertain' ? '查看已发送的回复' : '发送回复'}
        cancelText="取消"
        confirmLoading={pending === 'reply'}
        closable={pending !== 'reply'}
        cancelButtonProps={{ disabled: pending === 'reply' }}
        okButtonProps={{ disabled: !replyContent.trim() }}
        onCancel={() => {
          if (pending === 'reply') return;
          setReplying(undefined);
          setReplyContent('');
          setReplyError(undefined);
        }}
        onOk={async () => {
          if (!replying || pending || !replyContent.trim()) return;
          if (replyError === 'uncertain') {
            reviewReply(unconfirmed[replying.id]);
            return;
          }
          setPending('reply');
          setReplyError(undefined);
          try {
            await CommentApi.reply(replying.id, replyContent.trim());
            message.success('回复成功');
            forgetDraft(replying.id);
            setReplying(undefined);
            setReplyContent('');
            refresh();
          } catch (error) {
            const failure = error as { code?: unknown; response?: { status: number } } | null;
            const status = failure?.response?.status;
            if (typeof failure?.code === 'number' || (status && [400, 401, 403, 404, 422].includes(status))) {
              setReplyError('rejected');
            } else {
              setUnconfirmed(previous => ({ ...previous, [replying.id]: { parent: replying, content: replyContent.trim() } }));
              setReplyError('uncertain');
            }
          } finally {
            setPending(undefined);
          }
        }}
      >
        {replyError && <p role="alert">{replyError === 'uncertain'
          ? '未能确认回复是否送达。草稿已保留，请先核对已发送的回复。'
          : '服务器未接受这条回复。回复内容已保留。'}</p>}
        <Input.TextArea
          disabled={pending === 'reply' || replyError === 'uncertain'}
          aria-label="管理员回复"
          rows={5}
          maxLength={2000}
          showCount
          value={replyContent}
          onChange={(event) => setReplyContent(event.target.value)}
          placeholder="输入管理员回复"
        />
      </Modal>
    </div>
  );
};

export default CommentPage;
