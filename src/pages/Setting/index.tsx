import React from "react";
import { message, Popconfirm, Space, Button, Checkbox, Col, Form, Input, Row, Table, Tabs } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useRequest, useSafeState } from "ahooks";

import { RestorePreview, SettingApi, settingModel } from "@/utils/apis/setting";

import SettingEditor from "./modalCreate";

type BasicSetting = {
  key: string;
  label: string;
  required?: boolean;
  textarea?: boolean;
};

const BASIC_SETTINGS: BasicSetting[] = [
  { key: 'SiteTitle', label: '站点名称', required: true },
  { key: 'SiteDescription', label: '站点描述', textarea: true },
  { key: 'SiteLogo', label: 'Logo 地址' },
  { key: 'SiteFaviconIcon', label: 'Favicon 地址' },
  { key: 'SiteAuthor', label: '作者名称' },
  { key: 'SiteAuthorBio', label: '作者简介', textarea: true },
  { key: 'SiteFooter', label: '页脚内容', textarea: true },
  { key: 'SiteICP', label: '备案号' },
  { key: 'SiteSocialLinks', label: '社交链接', textarea: true },
  { key: 'SiteShareImage', label: '默认分享图地址' },
  { key: 'BaseURL', label: '站点地址', required: true },
];

const NOTIFICATION_KEY = 'CommentNotificationWebhook';
const MANAGED_KEYS = new Set<string>([...BASIC_SETTINGS.map(({ key }) => key), NOTIFICATION_KEY]);

const Setting: React.FC = () => {
  const [form] = Form.useForm<Record<string, string | boolean>>();
  const [notificationForm] = Form.useForm<{ webhook: string }>();
  const [dataSource, setDataSource] = useSafeState<settingModel[]>([]);
  const [editor, setEditor] = useSafeState<{ setting?: settingModel }>();
  const [saving, setSaving] = useSafeState(false);
  const [savingNotification, setSavingNotification] = useSafeState(false);
  const [deletingKey, setDeletingKey] = useSafeState<string>();
  const basicEdits = React.useRef(new Set<string>());
  const notificationDirty = React.useRef(false);
  const [exporting, setExporting] = useSafeState(false);
  const [backupFile, setBackupFile] = useSafeState<File>();
  const [checkedBackup, setCheckedBackup] = useSafeState<{ file: File; preview?: RestorePreview }>();
  const currentCheck = checkedBackup?.file === backupFile ? checkedBackup : undefined;
  const backupPreview = currentCheck?.preview;
  const [restoreResult, setRestoreResult] = useSafeState<RestorePreview>();
  const [previewing, setPreviewing] = useSafeState(false);
  const [restoring, setRestoring] = useSafeState(false);
  const mutationBusy = saving || savingNotification || restoring || deletingKey !== undefined;

  const columns: ColumnsType<settingModel> = [
    {
      title: '设置 key',
      dataIndex: 'key',
      width: 140,
    },
    {
      title: '描述',
      dataIndex: 'description',
    },
    {
      title: '设置 type',
      dataIndex: 'type',
      width: 100,
    },
    {
      title: '设置值',
      dataIndex: 'value',
    },
    {
      title: '操作',
      key: 'actions',
      render: (_, data) => (
        <Space size={"middle"}>
          <Button
            key="editable"
            type="link"
            disabled={mutationBusy}
            onClick={() => setEditor({ setting: data })}
          >
            编辑
          </Button>
          <Popconfirm
            title={`删除设置“${data.key}”？`}
            disabled={data.is_system || mutationBusy}
            onConfirm={async () => {
              if (data.is_system || mutationBusy) return;
              setDeletingKey(data.key);
              try {
                await SettingApi.delete(data.key);
                setDataSource((settings) => settings.filter((setting) => setting.key !== data.key));
                message.success("删除成功");
                refreshSettings();
              } catch {
                // The API interceptor displays the server's error.
              } finally {
                setDeletingKey(undefined);
              }
            }}
          >
            <Button type="link" danger loading={deletingKey === data.key} disabled={data.is_system || mutationBusy}>删除</Button>
          </Popconfirm>
        </Space>
      )
    },
    {
      title: '公开读取',
      dataIndex: 'is_public',
      width: 100,
      render: (value) => value ? '公开' : '私密',
    }
  ]

  const { run: refreshSettings, loading, error } = useRequest(
    () => SettingApi.getAdminAll().then((data: any): settingModel[] => data || []),
    {
      onSuccess: (settings) => {
        setDataSource(settings);
        const values: Record<string, string | boolean> = {};
        for (const { key } of BASIC_SETTINGS) {
          const item = settings.find((setting) => setting.key === key);
          if (!basicEdits.current.has(key)) values[key] = item?.value || '';
          const visibilityKey = `${key}__public`;
          if (!basicEdits.current.has(visibilityKey)) values[visibilityKey] = Boolean(item?.is_public);
        }
        form.setFieldsValue(values);
        if (!notificationDirty.current) {
          notificationForm.setFieldsValue({
            webhook: settings.find((item) => item.key === NOTIFICATION_KEY)?.value || '',
          });
        }
      },
    }
  );

  const formBusy = Boolean(error) || loading || mutationBusy;

  const saveBasicSettings = async (values: Record<string, string | boolean>) => {
    if (formBusy) return;
    setSaving(true);
    try {
      const results = await Promise.allSettled(BASIC_SETTINGS.map(({ key, label }) => {
        const current = dataSource.find((item) => item.key === key);
        const value = String(values[key] || '');
        const isPublic = Boolean(values[`${key}__public`]);
        if (current && current.value === value && current.is_public === isPublic) return;
        return current
          ? SettingApi.updateValue(key, value, current.description || label, isPublic)
          : SettingApi.create({ key, value, type: 'string', description: label, is_public: isPublic });
      }));
      const failed = BASIC_SETTINGS.filter((_, index) => results[index].status === 'rejected');
      if (!failed.length) {
        basicEdits.current.clear();
        message.success('基础设置已保存');
      } else {
        message.warning(`${failed.map(({ label }) => label).join('、')}保存失败，请检查后重试`);
      }
      refreshSettings();
    } finally {
      setSaving(false);
    }
  };

  const saveNotificationSettings = async ({ webhook }: { webhook: string }) => {
    if (formBusy) return;
    const current = dataSource.find((item) => item.key === NOTIFICATION_KEY);
    setSavingNotification(true);
    try {
      if (current) {
        await SettingApi.updateValue(NOTIFICATION_KEY, webhook || '', current.description || '新评论通知 Webhook', false);
      } else {
        await SettingApi.create({
          key: NOTIFICATION_KEY,
          value: webhook || '',
          type: 'string',
          description: '新评论通知 Webhook',
          is_public: false,
        });
      }
      notificationDirty.current = false;
      message.success('通知设置已保存');
      refreshSettings();
    } catch {
      // The API interceptor displays the server's error; keep the draft for a retry.
    } finally {
      setSavingNotification(false);
    }
  };

  const exportBackup = async () => {
    setExporting(true);
    try {
      const blob = await SettingApi.exportBackup();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `myecho-backup-${new Date().toISOString().slice(0, 10)}.zip`;
      link.click();
      URL.revokeObjectURL(url);
      message.success('备份已开始下载');
    } catch {
      message.error('备份导出失败，请重试');
    } finally {
      setExporting(false);
    }
  };

  const previewBackup = async () => {
    if (!backupFile || previewing || restoring) return;
    setCheckedBackup(undefined);
    setRestoreResult(undefined);
    setPreviewing(true);
    try {
      const preview = await SettingApi.importBackup(backupFile, true);
      setCheckedBackup({ file: backupFile, preview });
    } catch {
      setCheckedBackup({ file: backupFile });
    } finally {
      setPreviewing(false);
    }
  };

  const restoreBackup = async () => {
    if (!backupFile || !backupPreview || previewing || mutationBusy ||
        !window.confirm(`使用“${backupFile.name}”恢复会替换当前内容和存储文件，确定继续吗？`)) {
      return;
    }
    setRestoring(true);
    try {
      const result = await SettingApi.importBackup(backupFile, false);
      setCheckedBackup(undefined);
      setRestoreResult(result);
      message.success('恢复完成');
      basicEdits.current.clear();
      notificationDirty.current = false;
      refreshSettings();
    } catch {
      message.error('备份恢复失败，请检查错误信息后重试');
    } finally {
      setRestoring(false);
    }
  };

  const basicSettings = (
    <div className="admin-panel">
      <Form
        form={form}
        layout="vertical"
        onValuesChange={(changed) => Object.keys(changed).forEach((key) => basicEdits.current.add(key))}
        disabled={formBusy}
        onFinish={saveBasicSettings}
      >
        <Row gutter={16}>
          {BASIC_SETTINGS.map(({ key, label, ...item }) => (
            <Col xs={24} md={item.textarea ? 24 : 12} key={key}>
              <Form.Item
                name={key}
                label={label}
                rules={item.required ? [{ required: true, whitespace: true, message: `请填写${label}` }] : undefined}
              >
                {item.textarea
                  ? <Input.TextArea rows={key === 'SiteAuthorBio' ? 3 : 2} placeholder={key === 'SiteSocialLinks' ? '每行一个社交链接' : undefined} />
                  : <Input placeholder={key === 'BaseURL' ? 'https://example.com' : undefined} />}
              </Form.Item>
              <Form.Item name={`${key}__public`} valuePropName="checked" noStyle>
                <Checkbox aria-label={`允许公开读取${label}`}>允许公开读取</Checkbox>
              </Form.Item>
            </Col>
          ))}
        </Row>
        <Space wrap>
          <Button type="primary" htmlType="submit" disabled={formBusy} loading={saving}>保存基础设置</Button>
        </Space>
      </Form>
    </div>
  );

  const advancedSettings = (
    <>
      <div className="admin-toolbar">
        <Button disabled={mutationBusy} onClick={() => setEditor({})}>创建自定义设置</Button>
      </div>
      {editor && <SettingEditor open initialSetting={editor.setting} setOpen={() => setEditor(undefined)} okCallBack={refreshSettings} />}
      <div className="admin-table-card">
        <Table
          rowKey="id"
          columns={columns}
          dataSource={dataSource.filter((item) => !MANAGED_KEYS.has(item.key))}
          pagination={false}
          loading={loading}
          scroll={{ x: 'max-content' }}
        />
      </div>
    </>
  );

  const notificationSettings = (
    <div className="admin-panel">
      <Form form={notificationForm} layout="vertical" onValuesChange={() => { notificationDirty.current = true; }}
        disabled={formBusy} onFinish={saveNotificationSettings}>
        <Form.Item
          name="webhook"
          label="新评论通知 Webhook"
          extra="评论提交后可由服务端向此地址发送通知。该值始终私密，不会通过公开设置接口返回。"
        >
          <Input type="password" placeholder="https://example.com/webhook" autoComplete="off" />
        </Form.Item>
        <Button type="primary" htmlType="submit" disabled={formBusy} loading={savingNotification}>保存通知设置</Button>
      </Form>
    </div>
  );

  const backupSettings = (
    <div className="admin-panel">
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <p>导出包含内容与存储文件的脱敏 ZIP。恢复前必须先预检，正式恢复会自动保留当前站点的恢复点。</p>
        <Space wrap>
          <Button onClick={exportBackup} loading={exporting}>导出备份</Button>
          <input
            type="file"
            aria-label="选择 ZIP 备份文件"
            disabled={restoring}
            accept=".zip,application/zip"
            onChange={(event) => {
              setBackupFile(event.target.files?.[0]);
              setCheckedBackup(undefined);
              setRestoreResult(undefined);
            }}
          />
          <Button onClick={previewBackup} loading={previewing} disabled={!backupFile || restoring}>预检备份</Button>
          <Button danger type="primary" onClick={restoreBackup} loading={restoring} disabled={!backupPreview || previewing || mutationBusy}>确认恢复</Button>
        </Space>
        {currentCheck && !backupPreview && <div role="alert">“{currentCheck.file.name}”预检失败，请检查文件后重试。</div>}
        {backupPreview && (
          <div role="status">
            <strong>预检通过</strong>
            <p>
              备份时间：{new Date(backupPreview.exported_at).toLocaleString()}；
              文章 {backupPreview.counts.articles}，评论 {backupPreview.counts.comments}，
              设置 {backupPreview.counts.settings}，存储文件 {backupPreview.storage_files}
            </p>
          </div>
        )}
        {restoreResult && (
          <div role="status">
            <strong>恢复完成</strong>
            <p>恢复前自动备份：{restoreResult.backup_path}</p>
            {restoreResult.cleanup_warning && <p>旧存储清理提示：{restoreResult.cleanup_warning}</p>}
          </div>
        )}
      </Space>
    </div>
  );

  return (
    <div className="admin-table-page setting-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">站点设置</h1>
          <p className="admin-page-subtitle">配置公开展示信息、私密通知参数和站点备份恢复。</p>
        </div>
      </div>
      {error && <div className="admin-panel" role="alert">设置加载失败。 <Button onClick={refreshSettings} loading={loading}>重新加载</Button></div>}
      <Tabs
        defaultActiveKey="basic"
        items={[
          { key: 'basic', label: '基础设置', children: basicSettings, disabled: restoring },
          { key: 'notifications', label: '通知设置', children: notificationSettings, disabled: restoring },
          { key: 'backup', label: '备份与恢复', children: backupSettings },
          { key: 'advanced', label: '高级设置', children: advancedSettings, disabled: restoring },
        ]}
      />
    </div>
  );
}

export default Setting;
