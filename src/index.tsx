import React from 'react';
import ReactDOM, { type Root } from 'react-dom/client';
import { unstableSetRender } from 'antd';
import './index.css';
import App from './App';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { Provider } from 'react-redux';

import { store } from './redux/store';
import { AdminThemeProvider } from './theme';

// Ant Design 5 static dialogs and messages need the React 19 client renderer.
const overlayRoots = new WeakMap<Element | DocumentFragment, Root>();
unstableSetRender((node, container) => {
  const overlay = overlayRoots.get(container) ?? ReactDOM.createRoot(container);
  overlayRoots.set(container, overlay);
  overlay.render(node);
  return async () => {
    await Promise.resolve();
    overlay.unmount();
    overlayRoots.delete(container);
  };
});

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);
const router = createBrowserRouter([{ path: '*', element: <App /> }]);
root.render(
  <Provider store={store}>
    <AdminThemeProvider>
      <RouterProvider router={router} />
    </AdminThemeProvider>
  </Provider>
);
