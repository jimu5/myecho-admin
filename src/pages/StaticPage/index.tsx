import React from 'react';
import { Button, Card, Col, message, Popconfirm, Row, Space, Statistic, Switch, Table, Tag, Tooltip, Upload } from 'antd';
import type { UploadProps } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { DeleteOutlined, EyeOutlined, InboxOutlined, ReloadOutlined } from '@ant-design/icons';
import { useRequest, useSafeState } from 'ahooks';

import { StaticPageApi, staticPageModel } from '@/utils/apis/staticPage';

const StaticPage: React.FC = () => {
  const [pendingAction, setPendingAction] = useSafeState('');
  const busy = Boolean(pendingAction);
  const uploading = pendingAction === 'upload';

  const { data, runAsync, run, loading, error, mutate } = useRequest(
    () => StaticPageApi.getAll().then((data: any): staticPageModel[] => data || [])
  );

  const refreshAfter = async (warning: string) => {
    try {
      await runAsync();
    } catch {
      message.warning(warning);
    }
  };

  const uploadProps: UploadProps = {
    accept: '.zip',
    showUploadList: false,
    disabled: busy,
    customRequest: async ({ file, onError, onSuccess }) => {
      const zip = file as File;
      if (!zip.name?.toLowerCase().endsWith('.zip') || zip.size > 50 * 1024 * 1024) {
        const error = new Error('请选择 50 MB 以内的 ZIP 压缩包');
        message.error(error.message);
        onError?.(error);
        return;
      }
      setPendingAction('upload');
      try {
        await StaticPageApi.upload(zip);
        message.success('静态页面上传成功');
        onSuccess?.('ok');
        await refreshAfter('静态页面已上传，但列表刷新失败，请手动刷新');
      } catch (error) {
        message.error('静态页面上传失败');
        onError?.(error as Error);
      } finally {
        setPendingAction('');
      }
    },
  };

  const columns: ColumnsType<staticPageModel> = [
    {
      title: '页面',
      dataIndex: 'display_name',
      width: 220,
      render: (_, record) => (
        <Space direction="vertical" size={2}>
          <Space>
            <strong>{record.display_name}</strong>
            <Tag color="blue">{record.entry || 'index.html'}</Tag>
          </Space>
          <span className="theme-page__muted">{record.name}</span>
        </Space>
      ),
    },
    {
      title: '访问路径',
      dataIndex: 'url',
      width: 240,
      render: (_, record) => (
        <a href={record.url} target="_blank" rel="noreferrer">
          {record.url}
        </a>
      ),
    },
    {
      title: '作者',
      dataIndex: 'author',
      width: 120,
      render: (value) => value || <span className="theme-page__muted">-</span>,
    },
    {
      title: '版本',
      dataIndex: 'version',
      width: 90,
      render: (value) => value || <span className="theme-page__muted">-</span>,
    },
    {
      title: '描述',
      dataIndex: 'description',
      render: (value) => value || <span className="theme-page__muted">-</span>,
    },
    {
      title: '主题导航',
      dataIndex: 'show_in_navigation',
      width: 110,
      render: (visible, record) => (
        <Switch
          aria-label={`${record.display_name}的主题导航`}
          checked={visible}
          disabled={busy}
          loading={pendingAction === `navigation:${record.name}`}
          onChange={async (checked) => {
            if (busy) return;
            setPendingAction(`navigation:${record.name}`);
            try {
              await StaticPageApi.updateNavigation(record.name, checked);
              mutate((rows) => rows?.map((row) => row.name === record.name ? { ...row, show_in_navigation: checked } : row));
              message.success(checked ? '已加入主题导航' : '已从主题导航移除');
              await refreshAfter('导航设置已保存，但列表刷新失败，请手动刷新');
            } catch (error) {
              message.error('导航设置更新失败');
            } finally {
              setPendingAction('');
            }
          }}
        />
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 160,
      render: (_, record) => (
        <Space>
          <Button
            type="link"
            icon={<EyeOutlined />}
            onClick={() => window.open(record.url, '_blank', 'noopener,noreferrer')}
          >
            预览
          </Button>
          <Popconfirm
            title={`删除静态页面“${record.display_name}”及其资源？`}
            disabled={busy}
            onConfirm={async () => {
              if (busy) return;
              setPendingAction(`delete:${record.name}`);
              try {
                await StaticPageApi.delete(record.name);
                mutate((rows) => rows?.filter((row) => row.name !== record.name));
                message.success('删除成功');
                await refreshAfter('静态页面已删除，但列表刷新失败，请手动刷新');
              } catch {
                message.error('静态页面删除失败');
              } finally {
                setPendingAction('');
              }
            }}
          >
            <Button type="link" danger icon={<DeleteOutlined />} disabled={busy} loading={pendingAction === `delete:${record.name}`}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div className="static-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">静态页面</h1>
          <p className="admin-page-subtitle">上传、预览和管理完整目录结构的静态页面。</p>
        </div>
        <Tooltip title="刷新">
          <Button
            className="static-page__refresh"
            aria-label="刷新静态页面"
            icon={<ReloadOutlined />}
            loading={loading}
            disabled={busy || loading}
            onClick={run}
          />
        </Tooltip>
      </div>

      <Row gutter={[16, 16]} className="theme-page__summary">
        <Col xs={24} md={8}>
          <Card bordered={false} loading={loading && !data}>
            <Statistic title="目录页面总数" value={data?.length ?? '—'} suffix="个" />
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card bordered={false}>
            <Statistic title="公开前缀" value="/static-pages" />
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card bordered={false}>
            <Statistic title="可上传格式" value="ZIP" />
          </Card>
        </Col>
      </Row>

      <Card bordered={false} className="theme-page__upload">
        <Upload.Dragger {...uploadProps}>
          <p className="ant-upload-drag-icon">
            <InboxOutlined />
          </p>
          <p className="ant-upload-text" role="status">{uploading ? '正在上传并安装静态页面…' : '拖拽静态页面压缩包到这里，或点击上传'}</p>
          <p className="ant-upload-hint">支持 50 MB 以内的 ZIP 压缩包，需包含 static-page.json 和入口 HTML。</p>
        </Upload.Dragger>
      </Card>

      <div className="admin-table-card static-page__table">
        {error && <div role="alert">静态页面列表加载失败，请刷新。</div>}
        <Table
          rowKey="name"
          columns={columns}
          dataSource={data || []}
          loading={loading}
          pagination={false}
          scroll={{ x: 'max-content' }}
        />
      </div>
    </div>
  );
};

export default StaticPage;
