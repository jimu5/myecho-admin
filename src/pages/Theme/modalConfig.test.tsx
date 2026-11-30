import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderThemeForm as render } from './renderThemeForm.test-util';

import ModalConfig from './modalConfig';
import { ThemeApi } from '@/utils/apis/theme';
import type { themeModel } from '@/utils/apis/theme';

const mockValidateFields = jest.fn();
const mockSetFieldsValue = jest.fn();
const mockResetFields = jest.fn();
const mockGetFieldValue = jest.fn();
const mockScrollToField = jest.fn();
let mockOnValuesChange: ((changedValues: any, values: any) => void) | undefined;

jest.mock('@/utils/apis/theme', () => ({
  getThemeErrorMessage: (error: any) => error?.msg || error?.message || '未知错误',
  ThemeApi: {
    update: jest.fn(),
  },
}), { virtual: true });

jest.mock('antd', () => {
  const React = require('react');
  const Form: any = ({ children, onValuesChange }: any) => {
    mockOnValuesChange = onValuesChange;
    return <form>{children}</form>;
  };
  Form.useForm = () => [React.useMemo(() => ({
      validateFields: mockValidateFields,
      setFieldsValue: mockSetFieldsValue,
      resetFields: mockResetFields,
      getFieldValue: mockGetFieldValue,
      scrollToField: mockScrollToField,
    }), [])];
  Form.Item = ({ label, children, help }: any) => (
    <label>
      {label}
      {children}
      {help && <span role="alert">{help}</span>}
    </label>
  );
  const Input: any = (props: any) => <input {...props} />;
  Input.TextArea = (props: any) => <textarea {...props} />;
  return {
    Modal: ({ title, open, onOk, onCancel, children, okText, okButtonProps }: any) =>
      open ? (
        <div>
          <h1>{title}</h1>
          <button disabled={okButtonProps?.disabled} onClick={onOk}>{okText === '放弃修改' ? okText : 'ok'}</button>
          <button onClick={onCancel}>{okText === '放弃修改' ? '继续编辑' : 'cancel'}</button>
          {children}
        </div>
      ) : null,
    Form,
    Input,
    InputNumber: (props: any) => <input type="number" {...props} />,
    Switch: (props: any) => <input type="checkbox" {...props} />,
    Select: (props: any) => <select {...props} />,
    message: {
      success: jest.fn(),
      error: jest.fn(),
      warning: jest.fn(),
    },
  };
});

const theme = {
  id: 9,
  display_name: 'Clean Theme',
  config: { primaryColor: '#111' },
  config_schema: [{ key: 'primaryColor', label: '主色调', type: 'color' }],
  css: 'body { color: black; }',
  js: 'window.theme = true;',
} as unknown as themeModel;

describe('ModalConfig', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetFieldValue.mockReturnValue({
      json: JSON.stringify(theme.config, null, 2), css: theme.css, js: theme.js,
    });
    mockValidateFields.mockResolvedValue({
      config: { primaryColor: '#222' },
      editor: {
        json: '{"extra":true,"primaryColor":"#222"}',
        css: 'body { color: blue; }',
        js: 'window.theme = "custom";',
      },
    });
    (ThemeApi.update as jest.Mock).mockResolvedValue({});
  });

  test('loads and saves schema fields, JSON, CSS, and JavaScript together', async () => {
    const setOpen = jest.fn();
    const okCallBack = jest.fn();

    render(<ModalConfig open={true} setOpen={setOpen} theme={theme} okCallBack={okCallBack} />);

    expect(mockSetFieldsValue).toHaveBeenCalledWith({
      config: theme.config,
      editor: {
        json: JSON.stringify(theme.config, null, 2),
        css: theme.css,
        js: theme.js,
      },
    });
    fireEvent.click(screen.getByText('ok'));

    await waitFor(() => expect(ThemeApi.update).toHaveBeenCalledWith(9, {
      config: { extra: true, primaryColor: '#222' },
      css: 'body { color: blue; }',
      js: 'window.theme = "custom";',
    }));
    expect(setOpen).toHaveBeenCalledWith(false);
    expect(okCallBack).toHaveBeenCalled();
  });

  test('keeps schema edits and JSON on one last-write-wins data source', async () => {
    render(<ModalConfig open={true} setOpen={jest.fn()} theme={theme} okCallBack={jest.fn()} />);

    mockOnValuesChange?.(
      { config: { primaryColor: '#333' } },
      { editor: { json: '{"extra":true,"primaryColor":"#222"}', css: '', js: '' } }
    );
    expect(mockSetFieldsValue).toHaveBeenLastCalledWith({
      editor: {
        json: JSON.stringify({ extra: true, primaryColor: '#333' }, null, 2),
        css: '',
        js: '',
      },
    });

    mockValidateFields.mockResolvedValueOnce({
      config: { primaryColor: '#222' },
      editor: { json: '{"primaryColor":"#444"}', css: '', js: '' },
    });
    fireEvent.click(screen.getByText('ok'));

    await waitFor(() => expect(ThemeApi.update).toHaveBeenCalledWith(9, {
      config: { primaryColor: '#444' },
      css: '',
      js: '',
    }));
  });

  test('closes without saving when cancelled', () => {
    const setOpen = jest.fn();

    render(<ModalConfig open={true} setOpen={setOpen} theme={theme} okCallBack={jest.fn()} />);
    fireEvent.click(screen.getByText('cancel'));

    expect(setOpen).toHaveBeenCalledWith(false);
    expect(ThemeApi.update).not.toHaveBeenCalled();
  });

  test('keeps custom CSS present until the user confirms discarding it', () => {
    const setOpen = jest.fn();
    mockGetFieldValue.mockReturnValue({ json: JSON.stringify(theme.config, null, 2), css: 'edited', js: theme.js });
    render(<ModalConfig open setOpen={setOpen} theme={theme} okCallBack={jest.fn()} />);
    fireEvent.click(screen.getByText('cancel'));
    expect(setOpen).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '继续编辑' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '放弃修改' }));
    expect(setOpen).toHaveBeenCalledWith(false);
    expect(ThemeApi.update).not.toHaveBeenCalled();
  });

  test('guards raw CSS from Back and reload, then keeps the intended destination on discard', async () => {
    const { router } = render(<ModalConfig open setOpen={jest.fn()} theme={theme} okCallBack={jest.fn()} />);
    const clean = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);
    mockGetFieldValue.mockReturnValue({ json: '{}', css: 'updated', js: '' });
    const dirty = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
    await act(() => router.navigate(-1));
    fireEvent.click(screen.getByRole('button', { name: '继续编辑' }));
    expect(router.state.location.pathname).toBe('/theme');
    await act(() => router.navigate(-1));
    fireEvent.click(screen.getByRole('button', { name: '放弃修改' }));
    expect(await screen.findByRole('heading', { name: '内容列表' })).toBeVisible();
    expect(ThemeApi.update).not.toHaveBeenCalled();
  });

  test('retains navigation requested during a save until the server confirms it', async () => {
    let finish!: () => void;
    (ThemeApi.update as jest.Mock).mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    const { router } = render(<ModalConfig open setOpen={jest.fn()} theme={theme} okCallBack={jest.fn()} />);
    fireEvent.click(screen.getByText('ok'));
    await waitFor(() => expect(ThemeApi.update).toHaveBeenCalledTimes(1));
    await act(() => router.navigate(-1));
    expect(screen.getByRole('heading', { name: '正在保存主题' })).toBeVisible();
    expect(screen.getByRole('button', { name: '放弃修改' })).toBeDisabled();
    await act(async () => finish());
    expect(await screen.findByRole('heading', { name: '内容列表' })).toBeVisible();
  });

  test('replaces schemaless JSON config so removed keys stay removed', async () => {
    const schemalessTheme = {
      ...theme,
      config: { keep: true, remove: true },
      config_schema: [],
    } as themeModel;
    mockValidateFields.mockResolvedValueOnce({
      editor: { json: '{"keep":true}', css: '', js: '' },
    });

    render(<ModalConfig open={true} setOpen={jest.fn()} theme={schemalessTheme} okCallBack={jest.fn()} />);
    fireEvent.click(screen.getByText('ok'));

    await waitFor(() => expect(ThemeApi.update).toHaveBeenCalledWith(9, {
      config: { keep: true },
      css: '',
      js: '',
    }));
  });

  test('rejects schemaless JSON values that are not objects', async () => {
    const schemalessTheme = { ...theme, config_schema: [] } as themeModel;
    mockValidateFields.mockResolvedValueOnce({ editor: { json: '[]' } });

    render(<ModalConfig open={true} setOpen={jest.fn()} theme={schemalessTheme} okCallBack={jest.fn()} />);
    fireEvent.click(screen.getByText('ok'));

    expect(await screen.findByRole('alert')).toHaveTextContent('JSON 配置必须是对象');
    expect(mockScrollToField).toHaveBeenCalledWith(['editor', 'json'], { focus: true, behavior: 'instant' });
    expect(ThemeApi.update).not.toHaveBeenCalled();
  });

  test('updates the schema controls from raw JSON and pauses them when JSON is invalid', () => {
    render(<ModalConfig open setOpen={jest.fn()} theme={theme} okCallBack={jest.fn()} />);
    act(() => mockOnValuesChange?.({ editor: { json: '[' } }, { editor: { json: '[' } }));
    expect(screen.getByLabelText('主色调')).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('JSON 配置格式有误');
    const json = '{"primaryColor":"#123456","extra":true}';
    act(() => mockOnValuesChange?.({ editor: { json } }, { editor: { json } }));
    expect(screen.getByLabelText('主色调')).toBeEnabled();
    expect(mockSetFieldsValue).toHaveBeenLastCalledWith({ config: { primaryColor: '#123456' } });
  });

  test('keeps schema keys separate from editor metadata', async () => {
    const collidingTheme = {
      ...theme,
      config: { __css: 'config value' },
      config_schema: [{ key: '__css', label: '配置 CSS', type: 'text' }],
    } as themeModel;
    mockValidateFields.mockResolvedValueOnce({
      config: { __css: 'updated config value' },
      editor: { json: '{"extra":true,"__css":"updated config value"}', css: 'body {}', js: '' },
    });

    render(<ModalConfig open={true} setOpen={jest.fn()} theme={collidingTheme} okCallBack={jest.fn()} />);
    fireEvent.click(screen.getByText('ok'));

    await waitFor(() => expect(ThemeApi.update).toHaveBeenCalledWith(9, {
      config: { extra: true, __css: 'updated config value' },
      css: 'body {}',
      js: '',
    }));
  });
});
