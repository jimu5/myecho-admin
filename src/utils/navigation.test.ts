import { adminReturnPath, loginPath } from './navigation';

test('login preserves the requested admin page, query and section', () => {
  const target = '/admin/article/write/3?tab=edit#draft';
  const path = loginPath(new URL(target, window.location.origin));
  expect(adminReturnPath(new URL(path, window.location.origin).searchParams.get('next'))).toBe(target);
});

test.each([null, '/admin/login?next=/admin/login', '/admin/setup/', '/admin/../posts', '//example.org', 'https://example.org/admin/'])(
  'uses the dashboard for a non-workspace destination %s', (value) => {
    expect(adminReturnPath(value)).toBe('/admin');
  },
);
