import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import MySider from './index';

const Page = () => {
  const { pathname } = useLocation();
  return <main id="admin-content" tabIndex={-1}>{pathname}</main>;
};

const renderNavigation = (pathname: string, mobile = false) => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: mobile && query.includes('max-width'),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    }),
  });
  return render(
    <MemoryRouter initialEntries={[pathname]}>
      <MySider />
      <Page />
    </MemoryRouter>,
  );
};

describe('MySider', () => {
  test('selects the current article and navigates between nested absolute paths', async () => {
    renderNavigation('/admin/article/all');
    expect(screen.getByRole('menuitem', { name: '所有文章' })).toHaveClass('ant-menu-item-selected');
    fireEvent.click(screen.getByRole('menuitem', { name: '写文章' }));
    expect(await screen.findByText('/admin/article/write')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitem', { name: '所有文章' }));
    expect(await screen.findByText('/admin/article/all')).toBeInTheDocument();
  });

  test.each([
    ['/admin', '仪表盘'],
    ['/admin/article/write/42', '写文章'],
  ])('retains the selected item for %s', (pathname, label) => {
    renderNavigation(pathname);
    expect(screen.getByText(label).closest('[role="menuitem"]')).toHaveClass('ant-menu-item-selected');
  });

  test('moves focus to the accepted mobile destination and back to the opener on Escape', async () => {
    // jsdom has no scrollbar pseudo-element for the drawer's scroll-lock measurement.
    const readStyle = window.getComputedStyle;
    const getStyle = jest.spyOn(window, 'getComputedStyle').mockImplementation((element) => readStyle(element));
    try {
      renderNavigation('/admin', true);
      const toggle = screen.getByRole('button', { name: '打开后台导航' });
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      fireEvent.click(toggle);
      let drawer = await screen.findByRole('dialog', { name: '后台导航' });
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(drawer).toHaveAttribute('id', toggle.getAttribute('aria-controls'));
      fireEvent.keyDown(drawer, { key: 'Escape', keyCode: 27 });
      await waitFor(() => expect(toggle).toHaveFocus());
      expect(toggle).toHaveAttribute('aria-expanded', 'false');

      fireEvent.click(toggle);
      drawer = await screen.findByRole('dialog', { name: '后台导航' });
      fireEvent.click(within(drawer).getByText('静态页面'));
      const page = await screen.findByText('/admin/static-pages');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(page).toHaveFocus();
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
    } finally {
      getStyle.mockRestore();
    }
  });
});
