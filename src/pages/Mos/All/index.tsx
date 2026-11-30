import React from "react";
import dayjs from "dayjs";
import type { ColumnsType } from 'antd/lib/table';
import { message, Space, Dropdown, Grid, Image, Input, Button, Modal, Table } from "antd";
import { PaperClipOutlined } from "@ant-design/icons"

import { MosAPI, File } from "@/utils/apis/mos";
import { isAssetTypeAnImage } from "@/utils/image_tool";
import AdminNavLink from "@/routers/AdminNavlink";
import useAdminList from "@/components/useAdminList";

const FileAll: React.FC = () => {
  const compact = !Grid.useBreakpoint().md;
  const [editFile, setEditFile] = React.useState<File>();
  const [saving, setSaving] = React.useState(false);
  const saveInFlight = React.useRef(false);
  const [saveError, setSaveError] = React.useState(false);
  const [name, setName] = React.useState('');
  const [searchText, setSearchText] = React.useState('');
  const [deleteTarget, setDeleteTarget] = React.useState<File>();
  const [deleting, setDeleting] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState('');
  const { rows, loading, error, pagination, refresh } = useAdminList<File>(name, (page, pageSize) =>
    MosAPI.getList(page, pageSize, name));
  const busy = loading || deleting || saving;
  const search = (value: string) => {
    setSearchText(value);
    setDeleteError('');
    if (value.trim() === name) refresh();
    else setName(value.trim());
  };

  const columns: ColumnsType<File> = [
    {
      title: '文件名',
      dataIndex: 'full_name',
      ellipsis: !compact && { showTitle: false },
      render: (_, record) => (
        <div style={{ overflowWrap: 'anywhere' }}>
          <a href={record.url} target="_blank" rel="noreferrer">{record.full_name}</a>
          {compact && record.note && <div className="admin-muted-text">{record.note}</div>}
        </div>
      ),
    },
    {
      title: '预览',
      dataIndex: 'url',
      width: 200,
      responsive: ['md'],
      render: (_, record) => <span>{isAssetTypeAnImage(record.extension_name) ?
        <Image alt={record.full_name} src={record.url} /> :
        <PaperClipOutlined aria-label="附件" />}</span>
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      width: 105,
      responsive: ['md'],
      render: (_, record) => <>{dayjs(record.created_at).format('YYYY-MM-DD HH:mm:ss')}</>
    },
    {
      title: '备注',
      dataIndex: 'note',
      responsive: ['md'],
      render: (text) => <span>{text}</span>
    },
    {
      title: '操作',
      key: 'action',
      width: compact ? 84 : 150,
      render: (_, record) => (
        <Space size={[0, 4]} wrap>
          <Button type="link" size="small" onClick={async () => {
            try {
              await navigator.clipboard.writeText(new URL(record.url, window.location.origin).href);
              message.success('复制成功');
            } catch {
              message.error('复制失败，请手动复制链接');
            }
          }}>复制链接</Button>
          <Dropdown disabled={busy} trigger={['click']} menu={{
            items: [{ key: 'edit', label: '编辑' }, { key: 'delete', label: '删除', danger: true }],
            onClick: ({ key }) => {
              if (key === 'edit') {
                setSaveError(false);
                setEditFile({ ...record });
              } else if (key === 'delete') {
                setDeleteTarget(record);
              }
            },
          }}>
            <Button type="link" size="small" disabled={busy} aria-label={`${record.full_name} 的更多操作`}>更多</Button>
          </Dropdown>
        </Space>
      ),
      fixed: compact ? undefined : 'right',
    },
  ];
  return (
    <div className="admin-table-page file-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">文件管理</h1>
        </div>
        <AdminNavLink to="mos/files/upload">上传文件</AdminNavLink>
      </div>
      <Space wrap className="admin-filterbar">
        <Input.Search allowClear aria-label="搜索文件名" placeholder="搜索文件名（不含扩展名）"
          value={searchText}
          onChange={event => setSearchText(event.target.value)} onSearch={search} />
        {(name || searchText) && <Button onClick={() => search('')}>清除筛选</Button>}
      </Space>
      {deleteError && <p role="alert">{deleteError}</p>}
      <div className="admin-table-card">
      <Table
        columns={columns}
        rowKey={(data) => data.id}
        dataSource={rows}
        loading={loading}
        pagination={pagination}
        locale={{ emptyText: (
          <div className="admin-empty" role="status">
            {loading ? '正在加载文件…' : error ? <>
              <strong>文件列表加载失败</strong>
              <Button onClick={refresh}>重试</Button>
            </> : name ? <>
              <strong>没有找到匹配的文件</strong>
              <Button onClick={() => search('')}>显示全部文件</Button>
            </> : <>
              <strong>还没有上传文件</strong>
              <AdminNavLink to="mos/files/upload">上传第一个文件</AdminNavLink>
            </>}
          </div>
        ) }}
        size={compact ? 'small' : undefined}
        tableLayout={compact ? 'fixed' : undefined}
        scroll={compact ? undefined : { x: 'max-content' }}
      />
      </div>
      <Modal
        open={Boolean(editFile)} title="编辑文件"
        okText="保存" cancelText="取消" okButtonProps={{ disabled: !editFile?.full_name.trim() }}
        closable={!saving}
        confirmLoading={saving} cancelButtonProps={{ disabled: saving }}
        onCancel={() => { if (!saveInFlight.current) setEditFile(undefined); }}
        onOk={async () => {
          if (!editFile?.full_name.trim() || saveInFlight.current) return;
          saveInFlight.current = true;
          setSaving(true);
          setSaveError(false);
          try {
            await MosAPI.Update(editFile);
            message.success('保存成功');
            setEditFile(undefined);
            refresh();
          } catch {
            setSaveError(true);
          } finally {
            saveInFlight.current = false;
            setSaving(false);
          }
        }}
      >
        {editFile && <Space direction="vertical" style={{ width: '100%' }}>
          <label htmlFor="file-edit-name">文件名（保留原扩展名）</label>
          <Input id="file-edit-name" value={editFile.full_name} disabled={saving}
            onChange={event => setEditFile({ ...editFile, full_name: event.target.value })} />
          <label htmlFor="file-edit-note">备注</label>
          <Input.TextArea id="file-edit-note" rows={3} value={editFile.note} maxLength={256} disabled={saving}
            onChange={event => setEditFile({ ...editFile, note: event.target.value })} />
        </Space>}
        {saveError && <p role="alert">保存未获确认，编辑内容已保留。</p>}
      </Modal>
      <Modal
        open={Boolean(deleteTarget)} title={`删除文件“${deleteTarget?.full_name ?? ''}”？`}
        okText="删除文件" cancelText="取消" okButtonProps={{ danger: true }}
        closable={!deleting}
        confirmLoading={deleting} cancelButtonProps={{ disabled: deleting }}
        onCancel={() => { if (!deleting) setDeleteTarget(undefined); }}
        onOk={async () => {
          if (!deleteTarget || busy) return;
          setDeleting(true);
          setDeleteError('');
          try {
            await MosAPI.delete(deleteTarget.id);
            message.success('删除成功');
          } catch {
            setDeleteError(`未能确认“${deleteTarget.full_name}”的删除结果，请核对刷新后的文件列表。`);
          } finally {
            setDeleting(false);
            setDeleteTarget(undefined);
            refresh();
          }
        }}
      >
        引用这个文件的文章和页面将无法加载它。
      </Modal>
    </div>
  )
}

export default FileAll;
