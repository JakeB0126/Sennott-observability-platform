export const routes = Object.freeze({ priorities: '/priorities', explore: '/explore' });

export function appUrl(path) {
  return import.meta.env.BASE_URL.replace(/\/$/, '') + path;
}

export function appRoute(pathname) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const path = base && (pathname === base || pathname.startsWith(base + '/'))
    ? pathname.slice(base.length) : pathname;
  return path.replace(/\/$/, '') || '/';
}
