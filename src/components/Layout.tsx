import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useApp } from '../lib/app-context';
import { IconAward, IconChat, IconPhoto, IconTree } from './Icons';

export function Logo({ height = 40 }: { height?: number }) {
  const { tenant } = useApp();
  if (!tenant?.logo_url) return <span className="logo-text">{tenant?.name}</span>;
  return <img src={tenant.logo_url} alt={tenant.name} style={{ height, width: 'auto' }} />;
}

export function Screen({ children, tabs = true }: { children: ReactNode; tabs?: boolean }) {
  return (
    <div className="screen">
      <main className="screen-body">{children}</main>
      {tabs && <TabBar />}
    </div>
  );
}

export function TabBar() {
  const tab = (to: string, label: string, icon: ReactNode) => (
    <NavLink to={to} end className={({ isActive }) => `tab${isActive ? ' tab-on' : ''}`}>
      {icon}<span>{label}</span>
    </NavLink>
  );
  return (
    <nav className="tabbar" aria-label="Main">
      {tab('/', 'My tree', <IconTree />)}
      {tab('/journal', 'Journal', <IconPhoto />)}
      {tab('/certificate', 'Certificate', <IconAward />)}
      {tab('/grove', 'Grove', <IconChat />)}
    </nav>
  );
}

export function timeAgo(iso: string): string {
  const d = (Date.now() - new Date(iso).getTime()) / 86400000;
  if (d < 1) return 'today';
  if (d < 2) return 'yesterday';
  if (d < 30) return `${Math.floor(d)} days ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
