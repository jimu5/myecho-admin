export function adminReturnPath(value: string | null): string {
  if (!value?.startsWith('/admin/')) return '/admin';
  const target = new URL(value, window.location.origin);
  if (target.origin !== window.location.origin || !target.pathname.startsWith('/admin/')
    || /^\/admin\/(login|setup)\/?$/i.test(target.pathname)) return '/admin';
  return target.pathname + target.search + target.hash;
}

export function loginPath(from: Pick<Location, 'pathname' | 'search' | 'hash'>) {
  const target = adminReturnPath(from.pathname + from.search + from.hash);
  return target === '/admin' ? '/admin/login' : '/admin/login?next=' + encodeURIComponent(target);
}

export const redirectToAdmin = () => {
  window.location.replace(adminReturnPath(new URLSearchParams(window.location.search).get('next')));
};

export const redirectToLogin = () => {
  window.location.replace(loginPath(window.location));
};

export const redirectToSetup = () => {
  window.location.replace('/admin/setup');
};
