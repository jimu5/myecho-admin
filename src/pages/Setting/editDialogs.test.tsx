import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfigProvider } from 'antd';

import LinkEditor from '../Link/ALL/modalCreate';
import SettingEditor from './modalCreate';
import { LinkAPI } from '@/utils/apis/link';
import { SettingApi } from '@/utils/apis/setting';

jest.mock('@/utils/apis/link', () => ({ LinkAPI: { put: jest.fn() } }));
jest.mock('@/utils/apis/setting', () => ({ SettingApi: { updateValue: jest.fn() } }));
jest.mock('@/utils/apis/category', () => ({ CategoryApi: { getLinkList: async () => [] } }));
jest.mock('antd', () => ({ ...jest.requireActual('antd'), message: { success: jest.fn() } }));

const link = { id: 1, name: 'Go', description: '', url: 'https://go.dev', icon_url: '', category_uid: '', created_at: '', updated_at: '' };
const setting = { id: 2, key: 'Custom', type: 'string', description: '语言', value: 'en', is_system: false, is_public: true, created_at: '', updated_at: '' };

const cases = [
  {
    field: '链接名',
    mutate: LinkAPI.put as jest.Mock,
    editor: (close: () => void) => <LinkEditor open initialLink={link} setOpen={close} />,
    expected: [link.id, { ...link, name: 'Changed' }],
  },
  {
    field: '设置值',
    mutate: SettingApi.updateValue as jest.Mock,
    editor: (close: () => void) => <SettingEditor open initialSetting={setting} setOpen={close} />,
    expected: [setting.key, 'Changed', setting.description, true],
  },
];

describe('edit dialogs with Ant Design controls', () => {
  beforeAll(() => {
    // jsdom supports element styles but cannot measure the scrollbar pseudo-element.
    const getStyle = window.getComputedStyle.bind(window);
    jest.spyOn(window, 'getComputedStyle').mockImplementation((element) => getStyle(element));
  });
  afterAll(() => jest.restoreAllMocks());

  test.each(cases)('$field saves once, locks typing while pending and keeps a rejected edit', async ({ field, mutate, editor, expected }) => {
    const user = userEvent.setup();
    let reject!: () => void;
    mutate.mockReturnValueOnce(new Promise((_, fail) => { reject = fail; })).mockResolvedValueOnce({});
    const close = jest.fn();
    render(<ConfigProvider theme={{ token: { motion: false } }}>{editor(close)}</ConfigProvider>);
    const input = screen.getByRole('textbox', { name: field });
    await user.clear(input);
    await user.type(input, 'Changed');
    const save = screen.getByRole('button', { name: /保\s*存/ });
    await user.dblClick(save);
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith(...expected);
    expect(save).toBeDisabled();
    expect(input).toBeDisabled();
    await user.type(input, 'not included');
    await user.keyboard('{Escape}');
    expect(input).toHaveValue('Changed');
    expect(close).not.toHaveBeenCalled();
    await act(async () => reject());
    expect(await screen.findByRole('alert')).toHaveTextContent('保存失败');
    expect(input).toHaveValue('Changed');
    expect(save).toBeEnabled();
    await user.click(save);
    await waitFor(() => expect(close).toHaveBeenCalledWith(false));
    expect(mutate).toHaveBeenCalledTimes(2);
  });
});
