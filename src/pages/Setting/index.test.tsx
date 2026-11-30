import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import Setting from './index';
import { SettingApi } from '@/utils/apis/setting';

jest.mock('@/utils/apis/setting', () => ({
  SettingApi: {
    getAdminAll: jest.fn(),
    create: jest.fn(),
    updateValue: jest.fn(),
    delete: jest.fn(),
    exportBackup: jest.fn(),
    importBackup: jest.fn(),
  },
}), { virtual: true });

jest.mock('./modalCreate', () => ({ open, initialSetting, okCallBack }: any) => (
  <div>
    <span>{open ? 'modal open' : 'modal closed'}</span>
    {initialSetting && <span>{initialSetting.key}</span>}
    <button onClick={() => okCallBack()}>modal callback</button>
  </div>
));

jest.mock('antd', () => {
  const { default: FieldForm, Field } = jest.requireActual('rc-field-form');
  const Form: any = ({ disabled, form, onFinish, onValuesChange, children }: any) => (
    <FieldForm form={form} onFinish={onFinish} onValuesChange={onValuesChange}>
      <fieldset disabled={disabled}>{children}</fieldset>
    </FieldForm>
  );
  Form.useForm = FieldForm.useForm;
  Form.Item = ({ children, name, label, valuePropName, rules }: any) => {
    const input = <Field name={name} valuePropName={valuePropName} rules={rules}>{children}</Field>;
    return label ? <label>{label}{input}</label> : input;
  };
  const Input: any = ({ value = '', ...props }: any) => <input value={value} {...props} />;
  Input.TextArea = ({ value = '', ...props }: any) => <textarea value={value} {...props} />;

  return {
    Button: ({ children, onClick, htmlType, loading, disabled }: any) => (
      <button type={htmlType === 'submit' ? 'submit' : 'button'} disabled={loading || disabled} onClick={onClick}>{children}</button>
    ),
    Checkbox: ({ children, checked = false, ...props }: any) => <label><input type="checkbox" checked={checked} {...props} />{children}</label>,
    Col: ({ children }: any) => <div>{children}</div>,
    Form,
    Input,
    Row: ({ children }: any) => <div>{children}</div>,
    Space: ({ children }: any) => <div>{children}</div>,
    Table: ({ dataSource, columns }: any) => (
      <div>
        <span data-testid="setting-count">{dataSource.length}</span>
        {dataSource.length > 0 && <div data-testid="setting-actions">{columns[4].render(null, dataSource[0])}</div>}
      </div>
    ),
    Tabs: ({ items }: any) => <div>{items.map((item: any) => <section key={item.key}>{item.label}{item.children}</section>)}</div>,
    Popconfirm: ({ children, onConfirm }: any) => (
      <span onClick={onConfirm}>{children}</span>
    ),
    message: {
      success: jest.fn(),
      warning: jest.fn(),
      error: jest.fn(),
    },
  };
});

const renderSetting = async () => {
  await act(async () => {
    render(<Setting />);
    await Promise.resolve();
    await Promise.resolve();
  });
};

describe('Setting page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (SettingApi.getAdminAll as jest.Mock).mockResolvedValue([
      { id: 1, key: 'SiteTitle', value: 'Myecho', description: '站点标题说明', type: 'string', is_system: true, is_public: false },
      { id: 2, key: 'CustomKey', value: 'custom', description: 'custom', type: 'string', is_system: false, is_public: false },
      { id: 3, key: 'CommentNotificationWebhook', value: '', description: '通知', type: 'string', is_system: true, is_public: false },
    ]);
    (SettingApi.create as jest.Mock).mockResolvedValue({});
    (SettingApi.updateValue as jest.Mock).mockResolvedValue({});
    (SettingApi.delete as jest.Mock).mockResolvedValue({});
    (SettingApi.exportBackup as jest.Mock).mockResolvedValue(new Blob(['backup']));
    (SettingApi.importBackup as jest.Mock).mockResolvedValue({
      version: 1,
      exported_at: '2026-05-28T09:30:00Z',
      counts: { articles: 2, comments: 3, settings: 4 },
      storage_files: 5,
      storage_bytes: 100,
      backup_path: '/backups/safety.zip',
    });
  });

  test('loads basic settings and preserves their descriptions when saving', async () => {
    await renderSetting();

    await waitFor(() => expect(screen.getByTestId('setting-count')).toHaveTextContent('1'));
    expect(screen.getByLabelText('站点名称')).toHaveValue('Myecho');
    expect(screen.getByLabelText('站点描述')).toBeInTheDocument();
    expect(screen.getByLabelText('作者简介')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('站点名称'), { target: { value: 'My Blog' } });
    fireEvent.change(screen.getByLabelText('站点地址'), { target: { value: 'https://example.com' } });
    fireEvent.click(screen.getByText('保存基础设置'));

    await waitFor(() => expect(SettingApi.updateValue).toHaveBeenCalledWith('SiteTitle', 'My Blog', '站点标题说明', false));
    expect(SettingApi.create).toHaveBeenCalledWith(expect.objectContaining({
      key: 'SiteDescription',
      description: '站点描述',
    }));
    await waitFor(() => expect(SettingApi.getAdminAll).toHaveBeenCalledTimes(2));
  });

  test('deletes a setting and refreshes list', async () => {
    await renderSetting();

    await waitFor(() => expect(screen.getByTestId('setting-actions')).toBeInTheDocument());
    await act(async () => {
      fireEvent.click(screen.getByText('删除'));
      await Promise.resolve();
      await Promise.resolve();
    });

    await waitFor(() => expect(SettingApi.delete).toHaveBeenCalledWith('CustomKey'));
    expect(SettingApi.getAdminAll).toHaveBeenCalledTimes(2);
  });

  test('opens create modal and wires callback to refresh', async () => {
    await renderSetting();

    expect(screen.queryByText('modal open')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('创建自定义设置'));

    expect(screen.getByText('modal open')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByText('modal callback'));
      await Promise.resolve();
      await Promise.resolve();
    });

    await waitFor(() => expect(SettingApi.getAdminAll).toHaveBeenCalledTimes(2));
  });

  test('opens the selected advanced setting in its editor', async () => {
    await renderSetting();
    fireEvent.click(screen.getByRole('button', { name: '编辑' }));
    expect(screen.getByText('CustomKey')).toBeInTheDocument();
  });

  test('downloads an exported backup', async () => {
    const createObjectURL = jest.fn(() => 'blob:backup');
    const revokeObjectURL = jest.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    await renderSetting();

    fireEvent.click(screen.getByText('导出备份'));

    await waitFor(() => expect(SettingApi.exportBackup).toHaveBeenCalledTimes(1));
    expect(createObjectURL).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:backup');

    click.mockRestore();
  });

  test('previews and restores a backup, keeping the comment webhook private', async () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
    await renderSetting();

    fireEvent.change(screen.getByLabelText('新评论通知 Webhook'), { target: { value: 'https://hooks.example.com/comment' } });
    fireEvent.click(screen.getByText('保存通知设置'));
    await waitFor(() => expect(SettingApi.updateValue).toHaveBeenCalledWith(
      'CommentNotificationWebhook',
      'https://hooks.example.com/comment',
      '通知',
      false,
    ));

    const backup = new File(['backup'], 'backup.zip', { type: 'application/zip' });
    fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [backup] } });
    fireEvent.click(screen.getByText('预检备份'));
    await waitFor(() => expect(SettingApi.importBackup).toHaveBeenCalledWith(backup, true));
    expect(await screen.findByText('预检通过')).toBeInTheDocument();

    fireEvent.click(screen.getByText('确认恢复'));
    await waitFor(() => expect(SettingApi.importBackup).toHaveBeenCalledWith(backup, false));
    expect(await screen.findByText('恢复完成')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '确认恢复' })).toBeDisabled();
    confirm.mockRestore();
  });

  test('ties restore authorization to the exact file that finished preflight', async () => {
    let finish!: (value: any) => void;
    (SettingApi.importBackup as jest.Mock).mockReturnValueOnce(new Promise((done) => { finish = done; }));
    await renderSetting();
    const input = screen.getByLabelText('选择 ZIP 备份文件');
    const first = new File(['first'], 'backup.zip');
    const second = new File(['second'], 'backup.zip');
    fireEvent.change(input, { target: { files: [first] } });
    fireEvent.click(screen.getByText('预检备份'));
    fireEvent.change(input, { target: { files: [second] } });
    await act(async () => finish({ exported_at: '', counts: {}, storage_files: 0 }));
    expect(screen.queryByText('预检通过')).not.toBeInTheDocument();
    const restore = screen.getByRole('button', { name: '确认恢复' });
    expect(restore).toBeDisabled();
    fireEvent.click(restore);
    expect(SettingApi.importBackup).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('预检备份'));
    await screen.findByText('预检通过');
    expect(SettingApi.importBackup).toHaveBeenLastCalledWith(second, true);
    expect(restore).toBeEnabled();
  });

  test('preserves an unfinished basic setting when another tab saves and refreshes', async () => {
    await renderSetting();
    const title = screen.getByLabelText('站点名称');
    fireEvent.change(title, { target: { value: '未保存的标题' } });
    fireEvent.change(screen.getByLabelText('新评论通知 Webhook'), { target: { value: 'https://example.com/hook' } });
    fireEvent.click(screen.getByText('保存通知设置'));
    await waitFor(() => expect(SettingApi.getAdminAll).toHaveBeenCalledTimes(2));
    expect(title).toHaveValue('未保存的标题');
    expect(SettingApi.updateValue).toHaveBeenCalledTimes(1);
  });

  test('retains failed fields and avoids creating successful settings again on retry', async () => {
    const settings = [
      { key: 'SiteTitle', value: 'Myecho', description: '标题', is_public: false },
      { key: 'BaseURL', value: 'https://example.com', description: '网址', is_public: false },
    ];
    (SettingApi.getAdminAll as jest.Mock).mockImplementation(async () => [...settings]);
    (SettingApi.create as jest.Mock).mockImplementation(async (setting) => { settings.push(setting); });
    (SettingApi.updateValue as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    await renderSetting();
    const title = screen.getByLabelText('站点名称');
    fireEvent.change(title, { target: { value: '新标题' } });
    const save = screen.getByText('保存基础设置');
    fireEvent.click(save);
    await waitFor(() => expect(SettingApi.getAdminAll).toHaveBeenCalledTimes(2));
    expect(jest.requireMock('antd').message.warning).toHaveBeenCalledWith(expect.stringContaining('站点名称'));
    expect(title).toHaveValue('新标题');
    const createdCount = (SettingApi.create as jest.Mock).mock.calls.length;
    expect(createdCount).toBeGreaterThan(0);
    fireEvent.click(save);
    await waitFor(() => expect(SettingApi.updateValue).toHaveBeenCalledTimes(2));
    expect(SettingApi.create).toHaveBeenCalledTimes(createdCount);
  });
});
