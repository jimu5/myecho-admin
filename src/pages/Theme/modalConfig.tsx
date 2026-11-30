import React, { useEffect, useState } from 'react';
import { Modal, Form, Input, InputNumber, Switch, message, Select } from 'antd';
import { getThemeErrorMessage, ThemeApi } from '@/utils/apis/theme';
import type { ThemeConfigSchemaField, themeModel } from '@/utils/apis/theme';
import ThemeFormGuard, { type ThemeFormActions } from './ThemeFormGuard';

interface ModalConfigProps {
  open: boolean;
  setOpen: (open: boolean) => void;
  theme: themeModel | null;
  okCallBack: () => void | Promise<void>;
}

const ModalConfig: React.FC<ModalConfigProps> = ({ open, setOpen, theme, okCallBack }) => {
  const [form] = Form.useForm();
  const actions = React.useRef<ThemeFormActions | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [jsonError, setJSONError] = useState('');
  const schema = theme?.config_schema || [];
  const hasSchema = schema.length > 0;

  useEffect(() => {
    if (open && theme) {
      setJSONError('');
      form.setFieldsValue({
        config: theme.config || {},
        editor: {
          json: JSON.stringify(theme.config || {}, null, 2),
          css: theme.css || '',
          js: theme.js || '',
        },
      });
    }
  }, [open, theme, form, hasSchema]);

  const syncConfigEditors = (changedValues: any, values: any) => {
    const jsonChanged = changedValues.editor && 'json' in changedValues.editor;
    if (!jsonChanged && !changedValues.config) return;
    try {
      const config = parseThemeConfig(values.editor?.json);
      setJSONError('');
      if (jsonChanged) {
        form.setFieldsValue({ config: Object.fromEntries(schema.map(({ key }) => [key, config[key]])) });
      } else {
        form.setFieldsValue({
          editor: { ...values.editor, json: JSON.stringify({ ...config, ...changedValues.config }, null, 2) },
        });
      }
    } catch (error) {
      setJSONError(getThemeErrorMessage(error));
    }
  };

  const handleOk = async () => {
    if (!theme || submitting) return;

    setSubmitting(true);
    try {
      const values = await form.validateFields();
      const editor = values.editor || {};
      let payload;
      try {
        payload = parseThemeConfig(editor.json);
      } catch (error) {
        setJSONError(getThemeErrorMessage(error));
        form.scrollToField(['editor', 'json'], { focus: true, behavior: 'instant' });
        return;
      }
      await ThemeApi.update(theme.id, {
        config: payload,
        css: editor.css || '',
        js: editor.js || '',
      });
      message.success('主题配置更新成功');
      actions.current?.saved();
      setOpen(false);
      try {
        await okCallBack();
      } catch (error) {
        message.warning('配置已保存，但主题列表刷新失败，请手动刷新');
      }
    } catch (error: any) {
      if (!error?.errorFields) {
        message.error('主题配置更新失败：' + getThemeErrorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const changed = () => {
    const editor = form.getFieldValue('editor') || {};
    return editor.json !== JSON.stringify(theme?.config || {}, null, 2)
      || editor.css !== (theme?.css || '') || editor.js !== (theme?.js || '');
  };

  if (!theme) return null;

  return (
    <>
    <Modal
      title={`${theme.display_name} 配置`}
      open={open}
      onOk={handleOk}
      onCancel={() => actions.current?.close()}
      okText="保存配置"
      cancelText="取消"
      closable={!submitting}
      maskClosable={!submitting}
      keyboard={!submitting}
      cancelButtonProps={{ disabled: submitting }}
      confirmLoading={submitting}
      destroyOnHidden
      width={600}
    >
      <Form form={form} layout="vertical" disabled={submitting} preserve={false} onValuesChange={syncConfigEditors}>
        {hasSchema && schema.map((field) => (
          <Form.Item
            key={field.key}
            name={['config', field.key]}
            label={field.label || field.key}
            valuePropName={field.type === 'boolean' ? 'checked' : 'value'}
          >
            {renderSchemaField(field, Boolean(jsonError) || submitting)}
          </Form.Item>
        ))}
        <Form.Item
          name={['editor', 'json']}
          label="完整配置（JSON）"
          validateStatus={jsonError ? 'error' : undefined}
          help={jsonError || undefined}
        >
          <Input.TextArea rows={10} style={{ fontFamily: 'monospace' }} />
        </Form.Item>
        <Form.Item
          name={['editor', 'css']}
          label="自定义 CSS"
        >
          <Input.TextArea rows={10} style={{ fontFamily: 'monospace' }} />
        </Form.Item>
        <Form.Item
          name={['editor', 'js']}
          label="自定义 JavaScript"
        >
          <Input.TextArea rows={8} style={{ fontFamily: 'monospace' }} />
        </Form.Item>
      </Form>
    </Modal>
    {open && <ThemeFormGuard actions={actions} changed={changed} saving={submitting} close={() => setOpen(false)} />}
    </>
  );
};

function parseThemeConfig(value?: string) {
  let config;
  try { config = JSON.parse(value || '{}'); } catch { throw new Error('JSON 配置格式有误'); }
  if (!config || Array.isArray(config) || typeof config !== 'object') throw new Error('JSON 配置必须是对象');
  return config;
}

function renderSchemaField(field: ThemeConfigSchemaField, disabled: boolean) {
  switch (field.type) {
    case 'boolean':
      return <Switch disabled={disabled} className="theme-config-switch" />;
    case 'number':
      return <InputNumber disabled={disabled} style={{ width: '100%' }} />;
    case 'textarea':
      return <Input.TextArea disabled={disabled} rows={4} />;
    case 'color':
      return <Input disabled={disabled} type="color" />;
    case 'select':
      return <Select disabled={disabled} options={(field.options || []).map((option) => {
        if (typeof option === 'string') {
          return { label: option, value: option };
        }
        return option;
      })} />;
    case 'text':
    default:
      return <Input disabled={disabled} />;
  }
}

export default ModalConfig;
