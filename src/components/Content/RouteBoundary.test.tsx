import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

import MyContent from './index';
import RouteBoundary from './RouteBoundary';

jest.mock('@/pages/Dashboard', () => () => <h1>仪表盘</h1>);

test('keeps the shell navigable after a lazy chunk fails and preserves healthy editor state', async () => {
  const BrokenPage = React.lazy<React.FC>(() => Promise.reject(new Error('Failed to fetch module')));
  const Page = () => useLocation().pathname === '/broken'
    ? <BrokenPage />
    : <input aria-label="草稿" />;

  render(
    <MemoryRouter initialEntries={['/broken']}>
      <Link to="/first">进入编辑页</Link>
      <Link to="/second">更新路径</Link>
      <RouteBoundary><Page /></RouteBoundary>
    </MemoryRouter>,
    { onCaughtError: jest.fn() },
  );

  expect(screen.getByRole('status')).toHaveTextContent('正在加载内容');
  expect(await screen.findByRole('alert')).toHaveTextContent('页面加载失败');
  expect(screen.getByRole('button', { name: '重新加载页面' })).toBeEnabled();
  fireEvent.click(screen.getByRole('link', { name: '进入编辑页' }));
  const input = await screen.findByRole('textbox', { name: '草稿' });
  fireEvent.change(input, { target: { value: '未提交内容' } });
  fireEvent.click(screen.getByRole('link', { name: '更新路径' }));
  expect(screen.getByRole('textbox')).toBe(input);
  expect(input).toHaveValue('未提交内容');
});

test('offers a working dashboard link for an unknown admin path', async () => {
  render(
    <MemoryRouter initialEntries={['/admin/old-bookmark']}>
      <Routes>
        <Route path="/admin/*" element={<MyContent />} />
      </Routes>
    </MemoryRouter>,
  );
  expect(screen.getByRole('heading', { name: '找不到这个页面' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: '返回仪表盘' }));
  expect(await screen.findByRole('heading', { name: '仪表盘' })).toBeInTheDocument();
});
