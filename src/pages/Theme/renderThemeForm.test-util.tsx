import React from 'react';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { runInThisContext } from 'node:vm';

globalThis.Request ??= runInThisContext('Request');

export function renderThemeForm(form: React.ReactElement) {
  const router = createMemoryRouter([
    { path: '/theme', element: form },
    { path: '/list', element: <h1>内容列表</h1> },
  ], { initialEntries: ['/list', '/theme'] });
  return { ...render(<RouterProvider router={router} />), router };
}
