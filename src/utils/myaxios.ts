import axios from "axios";
import { notification } from "antd";
import { baseApiUrl } from "@/utils/config";
import { redirectToLogin } from "@/utils/navigation";

declare module 'axios' {
  interface AxiosRequestConfig {
    expectedAccount?: string;
  }
}

const instance = axios.create({
  baseURL: baseApiUrl,
  timeout: 10000,
});

interface ApiEnvelope<T = any> {
  code: number;
  msg: string;
  data: T;
  meta?: Record<string, any>;
}

const AUTH_ERROR_CODES = new Set([4011, 4033]);

export const getCurrentUser = () => {
  try {
    return JSON.parse(localStorage.getItem('user') || '{}') || {};
  } catch {
    return {};
  }
};

export const getAuthHeaders = (user = getCurrentUser()): Record<string, string> => {
  if (user.token) {
    return { Authorization: `token ${user.token}` };
  }
  return {};
};

// 全局拦截器
instance.interceptors.request.use(
  function (config) {
    const user = getCurrentUser();
    if (config.expectedAccount !== undefined && (!user.token || user.name !== config.expectedAccount)) {
      throw new axios.CanceledError('登录账号已变化，操作尚未提交');
    }
    if (config.headers) {
      Object.assign(config.headers, getAuthHeaders(user));
    }
    return config;
  },
  function (error) {
    // Do something with request error
    return Promise.reject(error);
  }
);

instance.interceptors.response.use(
  function (response) {
    // Any status code that lie within the range of 2xx cause this function to trigger
    // Do something with response data
    const payload = response.data;
    if (isApiEnvelope(payload)) {
      if (payload.code !== 0) {
        handleAuthFailure(payload.code, undefined, response.config?.expectedAccount);
        showRequestError(payload.msg || '请求未完成，请重试', response.config?.url);
        return Promise.reject(payload);
      }
      if (payload.meta && Object.keys(payload.meta).length > 0) {
        return { ...payload.meta, data: payload.data };
      }
      return payload.data;
    }
    return payload;
  },
  function (error) {
    if (axios.isCancel(error)) return Promise.reject(error);
    const responseData = error.response?.data || {};
    handleAuthFailure(getResponseCode(responseData), error.response?.status, error.config?.expectedAccount);
    let msg = responseData.msg || responseData.Msg || '请求未完成，请重试';
    if (!error.response) {
      const writeRequest = ['post', 'put', 'patch', 'delete'].includes(error.config?.method);
      msg = writeRequest
        ? '未收到服务器确认，请先核对操作结果'
        : error.code === 'ECONNABORTED' ? '请求超时，请稍后重试' : '无法连接服务器，请检查网络后重试';
    } else if (error.response.status >= 500) {
      msg = '服务器暂时无法处理请求，请稍后重试';
    }
    error.msg = msg;
    showRequestError(msg, error.config?.url);
    return Promise.reject(error);
  }
);

function showRequestError(message: string, url?: string) {
  // Login and setup already display the error next to the form.
  if (url === '/login' || url === '/setup' || url === '/setup/status') return;
  notification.error({ key: message, message });
}

function isApiEnvelope(payload: any): payload is ApiEnvelope {
  return payload
    && typeof payload === 'object'
    && typeof payload.code === 'number'
    && typeof payload.msg === 'string'
    && Object.prototype.hasOwnProperty.call(payload, 'data');
}

function getResponseCode(payload: any): number | undefined {
  const code = payload?.code ?? payload?.Code;
  if (typeof code === 'number') {
    return code;
  }
  if (typeof code === 'string') {
    const parsed = Number(code);
    return Number.isNaN(parsed) ? undefined : parsed;
  }
  return undefined;
}

function handleAuthFailure(code?: number, status?: number, expectedAccount?: string) {
  if (status !== 401 && (code === undefined || !AUTH_ERROR_CODES.has(code))) {
    return;
  }
  if (expectedAccount !== undefined && getCurrentUser().name !== expectedAccount) return;
  localStorage.removeItem('user');
  if (window.location.pathname !== '/admin/login') {
    redirectToLogin();
  }
}

export default instance;
