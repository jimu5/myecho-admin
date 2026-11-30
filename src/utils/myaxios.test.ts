import { notification } from 'antd';

jest.mock('@/utils/config', () => ({ baseApiUrl: '/api' }));
jest.mock('@/utils/navigation', () => ({
  redirectToLogin: jest.fn(),
}));

import instance, { getAuthHeaders, getCurrentUser } from './myaxios';
import { redirectToLogin } from '@/utils/navigation';

describe('myaxios auth helpers', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  test('reads current user from localStorage', () => {
    localStorage.setItem('user', JSON.stringify({ token: 'abc', nick_name: 'Admin' }));

    expect(getCurrentUser()).toEqual({ token: 'abc', nick_name: 'Admin' });
  });

  test('builds token auth headers only when token exists', () => {
    expect(getAuthHeaders()).toEqual({});

    localStorage.setItem('user', JSON.stringify({ token: 'abc' }));
    expect(getAuthHeaders()).toEqual({ Authorization: 'token abc' });
  });

  test('request interceptor injects latest auth header', () => {
    localStorage.setItem('user', JSON.stringify({ token: 'fresh' }));
    const handler = (instance.interceptors.request as any).handlers[0].fulfilled;

    const config = handler({ headers: { Existing: '1' } });

    expect(config.headers).toEqual({ Existing: '1', Authorization: 'token fresh' });
  });

  test('a guarded write cannot dispatch with an account switched after the click', async () => {
    const adapter = jest.fn(async (config) => ({ data: {}, status: 200, statusText: 'OK', headers: {}, config }));
    localStorage.setItem('user', JSON.stringify({ name: 'original', token: 'first' }));
    const request = instance.post('/articles', { title: 'Draft' }, { expectedAccount: 'original', adapter });
    localStorage.setItem('user', JSON.stringify({ name: 'next', token: 'second' }));
    await expect(request).rejects.toThrow('登录账号已变化');
    expect(adapter).not.toHaveBeenCalled();

    localStorage.setItem('user', JSON.stringify({ name: 'original', token: 'refreshed' }));
    await instance.post('/articles', {}, { expectedAccount: 'original', adapter });
    expect(adapter.mock.calls[0][0].headers.Authorization).toBe('token refreshed');
  });

  test('an old guarded request failing authentication preserves the new login', async () => {
    jest.spyOn(notification, 'error').mockImplementation(() => undefined as any);
    localStorage.setItem('user', JSON.stringify({ name: 'next', token: 'second' }));
    const reject = (instance.interceptors.response as any).handlers[0].rejected;
    await expect(reject({ config: { expectedAccount: 'original' }, response: { status: 401, data: {} } }))
      .rejects.toMatchObject({ response: { status: 401 } });
    expect(getCurrentUser().name).toBe('next');
    expect(redirectToLogin).not.toHaveBeenCalled();
  });

  test('response interceptor unwraps envelopes and reports network errors safely', async () => {
    const successHandler = (instance.interceptors.response as any).handlers[0].fulfilled;
    expect(successHandler({ data: { ok: true } })).toEqual({ ok: true });
    expect(successHandler({ data: { code: 0, msg: 'ok', data: { id: 1 }, meta: {} } })).toEqual({ id: 1 });
    expect(successHandler({ data: { code: 0, msg: 'ok', data: [{ id: 1 }], meta: { total: 1, page: 1, page_size: 10 } } })).toEqual({
      total: 1,
      page: 1,
      page_size: 10,
      data: [{ id: 1 }],
    });

    const errorSpy = jest.spyOn(notification, 'error').mockImplementation(() => undefined as any);
    await expect(successHandler({ data: { code: 4031, msg: 'bad request', data: null, meta: {} } })).rejects.toEqual({
      code: 4031,
      msg: 'bad request',
      data: null,
      meta: {},
    });
    expect(errorSpy).toHaveBeenCalledWith({
      message: 'bad request', key: 'bad request',
    });

    const errorHandler = (instance.interceptors.response as any).handlers[0].rejected;

    await expect(errorHandler({ message: 'Network Error' })).rejects.toMatchObject({ msg: '无法连接服务器，请检查网络后重试' });
    expect(errorSpy).toHaveBeenCalledWith({
      message: '无法连接服务器，请检查网络后重试', key: '无法连接服务器，请检查网络后重试',
    });
  });

  test('login reports the server message inline without a second notification', async () => {
    const errorSpy = jest.spyOn(notification, 'error').mockImplementation(() => undefined as any);
    const reject = (instance.interceptors.response as any).handlers[0].rejected;
    await expect(reject({ config: { url: '/login' }, response: { status: 403, data: { msg: '账号或密码错误' } } }))
      .rejects.toMatchObject({ msg: '账号或密码错误' });
    expect(errorSpy).not.toHaveBeenCalled();
  });

  test('an interrupted write asks the user to check the outcome before retrying', async () => {
    jest.spyOn(notification, 'error').mockImplementation(() => undefined as any);
    const reject = (instance.interceptors.response as any).handlers[0].rejected;
    await expect(reject({ config: { method: 'post' }, code: 'ECONNABORTED' }))
      .rejects.toMatchObject({ msg: '未收到服务器确认，请先核对操作结果' });
  });

  test('recovers from an unreadable saved session', () => {
    localStorage.setItem('user', 'null');
    expect(getAuthHeaders()).toEqual({});
    localStorage.setItem('user', 'undefined');
    expect(getAuthHeaders()).toEqual({});
  });

  test('clears local user and redirects to login on auth failures', async () => {
    localStorage.setItem('user', JSON.stringify({ token: 'stale' }));
    const errorSpy = jest.spyOn(notification, 'error').mockImplementation(() => undefined as any);
    const errorHandler = (instance.interceptors.response as any).handlers[0].rejected;

    await expect(errorHandler({
      response: {
        status: 403,
        data: { code: 4033, msg: '无权限' },
      },
    })).rejects.toMatchObject({
      response: {
        status: 403,
        data: { code: 4033, msg: '无权限' },
      },
    });

    expect(localStorage.getItem('user')).toBeNull();
    expect(redirectToLogin).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith({
      message: '无权限', key: '无权限',
    });
  });
});
