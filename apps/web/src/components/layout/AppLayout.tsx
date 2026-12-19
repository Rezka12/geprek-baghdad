import { ChevronRight, Store } from 'lucide-react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useSync } from '../../app/providers/SyncProvider';
import { bottomNavigation, matchesModule, moreGroups, modules } from '../../app/modules';
import { brand, roleLabels } from '../../lib/domain';
import { Message, Page, useAction } from '../ui/Surface';

export function Brand() {
  return <span className="brand"><span className="brand-mark"><Store size={18} aria-hidden="true"/></span><span>{brand}</span></span>;
}

/** Jumlah transaksi di perangkat yang belum terkirim. */
export function usePending() {
  const { batches } = useSync();
  return batches.filter((batch) => !batch.error).reduce((total, batch) => total + batch.items.length, 0);
}

export function AppLayout() {
  const { user, loading, signOut } = useAuth();
  const { online, lastSync } = useSync();
  const pending = usePending();
  const location = useLocation();
  const action = useAction();
  const pathname = location.pathname;
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  if (loading) return <div className="center-screen" role="status">Memuat sesi…</div>;
  if (!user) return <Navigate to="/auth" state={{ from: pathname + location.search + location.hash }} replace/>;

  const nav = bottomNavigation[user.role];
  const activeNav = nav.find((item) => matchesModule(item.path, pathname));
  const lastSyncAt = lastSync?.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).replace(':', '.');
  const status = !online ? 'Offline' : lastSyncAt ? 'Sinkron ' + lastSyncAt : 'Online';
  const sidebarItems = user.role === 'pemilik' ? [...nav.slice(0, -1), ...moreGroups.flatMap((group) => group.items)] : [...nav, modules.ingredients, modules.sync];

  return <div className="app-shell">
    <a className="skip-link" href="#content">Ke konten</a>
    <aside className="sidebar">
      <Link className="sidebar-brand" to={modules.dashboard.path}><Brand/></Link>
      <nav className="sidebar-nav" aria-label="Menu utama">
        {sidebarItems.filter((item, index, list) => list.findIndex((other) => other.path === item.path) === index).map(({ path, title, icon: Icon }) =>
          <Link key={path} className="sidebar-link" to={path} aria-current={matchesModule(path, pathname) ? 'page' : undefined}>
            <Icon size={17} aria-hidden="true"/><span>{title}</span>
          </Link>)}
      </nav>
      <div className="sidebar-footer"><span className="account-details"><strong title={user.name}>{user.name}</strong><small>{roleLabels[user.role]}</small></span></div>
    </aside>

    <div className="workspace">
      <header className="app-header">
        <div className="header-inner">
          <Link className="header-brand" to={modules.dashboard.path}>{brand}</Link>
          <div className="header-actions">
            <Link to={modules.sync.path} className="connection" aria-label={['Sinkronisasi', status, pending ? pending + ' transaksi pending' : ''].filter(Boolean).join(', ')}>
              <span className={'connection-dot ' + (online ? 'online' : 'offline')} aria-hidden="true"/><span>{status}</span>
              {pending > 0 && <span className="header-pending">{pending} pending</span>}
            </Link>
            <button className="btn header-logout" type="button" disabled={action.busy} onClick={() => void action.run(signOut)}>Keluar</button>
          </div>
        </div>
        {!online && <p className="offline-banner" role="status">Sedang offline. Transaksi tetap disimpan di perangkat dan dikirim otomatis saat online.</p>}
      </header>

      <main id="content" tabIndex={-1}>
        {action.error && <Message tone="error">{action.error}</Message>}
        <Outlet/>
      </main>
    </div>

    <nav className="mobile-nav" aria-label="Menu utama ponsel">
      {nav.map(({ path, title, icon: Icon }) => {
        const active = activeNav ? activeNav.path === path : path === modules.more.path;
        return <Link key={path} to={path} aria-label={title} title={title} aria-current={active ? 'page' : undefined}>
          <Icon size={22} aria-hidden="true"/>
        </Link>;
      })}
    </nav>
  </div>;
}

export function MorePage() {
  const { user } = useAuth();
  if (!user) return null;
  return <Page title="Lainnya" detail={user.name + ' · ' + roleLabels[user.role] + '. Menu yang tampil mengikuti peran.'}>
    {moreGroups.map((group) => <section className="section" key={group.label}>
      <h2 className="group-label">{group.label}</h2>
      <ul className="menu-list">{group.items.map(({ path, title, icon: Icon }) => <li key={path}>
        <Link to={path}><Icon size={19} aria-hidden="true"/><span>{title}</span><ChevronRight size={17} aria-hidden="true"/></Link>
      </li>)}</ul>
    </section>)}
  </Page>;
}
