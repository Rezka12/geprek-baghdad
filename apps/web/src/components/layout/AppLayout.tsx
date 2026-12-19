import { ChevronRight, LogOut, Plus, Store } from 'lucide-react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useSync } from '../../app/providers/SyncProvider';
import { matchesModule, menuItems, modules, navigationFor } from '../../app/modules';
import { brand, roleLabels, type Role } from '../../lib/domain';
import { Message, Page, QuickLink, useAction, type SectionLinks } from '../ui/Surface';

export function Brand() {
  return <span className="brand"><span className="brand-mark"><Store size={18} aria-hidden="true"/></span><span>{brand}</span></span>;
}

const mobileItems = {
  pemilik: [menuItems.home, menuItems.inventory, menuItems.sales],
  dapur: [menuItems.home, menuItems.inventory, menuItems.stock],
  kasir: [menuItems.home, menuItems.sales, menuItems.inventory],
};

function MobileNavigation({ role, pathname }: { role: Role; pathname: string }) {
  const links = mobileItems[role].map((item) => {
    const tabs = item.tabs.filter(({ module }) => (module.roles as readonly Role[]).includes(role));
    const module = tabs[0].module;
    const label = item === menuItems.stock ? 'Transaksi' : role === 'kasir' && item === menuItems.inventory ? 'Stok habis' : item.label;
    return { path: module.path, label, icon: item === menuItems.inventory && role === 'kasir' ? module.icon : item.icon,
      active: tabs.some(({ module }) => matchesModule(module.path, pathname)) };
  });
  links.push({ path: modules.more.path, label: modules.more.title, icon: modules.more.icon, active: !links.some((link) => link.active) });
  return <nav className="mobile-nav" aria-label="Menu utama ponsel">
    {links.map(({ path, label, icon: Icon, active }) => <Link key={path} to={path}
      aria-current={active ? (matchesModule(path, pathname) ? 'page' : 'location') : undefined}>
      <Icon size={19} aria-hidden="true"/><span>{label}</span>
    </Link>)}
  </nav>;
}

export function AppLayout() {
  const { user, loading, signOut } = useAuth();
  const { online, batches, lastSync } = useSync();
  const location = useLocation();
  const action = useAction();
  const pathname = location.pathname;
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  if (loading) return <div className="center-screen" role="status">Memuat sesi…</div>;
  if (!user) return <Navigate to="/auth" state={{ from: pathname + location.search + location.hash }} replace/>;

  const groups = navigationFor(user.role);
  const isActive = (path: string) => matchesModule(path, pathname);
  const currentGroup = groups.find((group) => group.items.some((item) => item.links.some((link) => isActive(link.path))));
  const currentItem = currentGroup?.items.find((item) => item.links.some((link) => isActive(link.path)));
  const currentLink = currentItem?.links.find((link) => isActive(link.path));
  const section: SectionLinks | null = currentItem && currentLink && currentItem.links.length > 1
    ? { title: currentItem.label, links: currentItem.links, activePath: currentLink.path }
    : null;
  const pending = batches.filter((batch) => !batch.error).reduce((total, batch) => total + batch.items.length, 0);
  const lastSyncAt = lastSync?.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
  const connectionLabel = online ? 'Online' : 'Offline';
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  const newTransaction = user.role === 'pemilik' ? modules.receipt : user.role === 'dapur' ? modules.usage : modules.sale;

  return <div className="app-shell">
    <a className="skip-link" href="#content">Ke konten</a>
    <aside className="sidebar">
      <Link className="sidebar-brand" to={modules.dashboard.path}><Brand/></Link>
      <nav className="sidebar-nav" aria-label="Menu utama">
        {groups.map((group, index) => <div className="nav-group" key={group.label} role="group" aria-labelledby={'nav-group-' + index}>
          <p className="nav-label" id={'nav-group-' + index}>{group.label}</p>
          {group.items.map(({ label, icon: Icon, links }) => {
            const destination = links[0].path;
            const active = links.some((link) => isActive(link.path));
            return <Link key={label} className="sidebar-link" to={destination}
              aria-current={active ? (isActive(destination) ? 'page' : 'location') : undefined}>
              <Icon size={17} aria-hidden="true"/><span>{label}</span>
            </Link>;
          })}
        </div>)}
      </nav>
      <div className="sidebar-footer">
        <span className="account-avatar" aria-hidden="true">{initials}</span>
        <span className="account-details"><strong title={user.name}>{user.name}</strong><small>{roleLabels[user.role]}</small></span>
      </div>
    </aside>

    <div className="workspace">
      <header className="app-header">
        <div className="header-inner">
          <Link className="mobile-brand" to={modules.dashboard.path}><Brand/></Link>
          <div className="breadcrumb" aria-label="Lokasi halaman">
            {currentGroup && <><span>{currentGroup.label}</span><ChevronRight size={14} aria-hidden="true"/></>}
            <strong>{currentItem?.label ?? 'Halaman'}</strong>
          </div>
          <div className="header-actions">
            <Link to={modules.sync.path} className="connection" title={lastSyncAt ? 'Sinkron terakhir ' + lastSyncAt : undefined}
              aria-label={['Sinkronisasi', connectionLabel, pending ? pending + ' transaksi tertunda' : '', lastSyncAt ? 'Terakhir sinkron ' + lastSyncAt : ''].filter(Boolean).join(', ')}>
              <span className={'connection-dot ' + (online ? 'online' : 'offline')} aria-hidden="true"/><span>{connectionLabel}</span>
              {pending > 0 && <span className="header-pending">{pending}</span>}
            </Link>
            {!isActive(newTransaction.path) && <Link className="btn primary header-create" to={newTransaction.path}>
              <Plus size={16} aria-hidden="true"/>{newTransaction.title}
            </Link>}
            <span className="header-divider" aria-hidden="true"/>
            <button className="btn topbar-logout" type="button" aria-label="Keluar" disabled={action.busy} onClick={() => void action.run(signOut)}>
              <LogOut size={16} aria-hidden="true"/><span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main id="content" tabIndex={-1}>
        {!online && <Message tone="warning">Koneksi terputus. Transaksi dapat disimpan dari data yang sudah dimuat.</Message>}
        {action.error && <Message tone="error">{action.error}</Message>}
        <Outlet context={section}/>
      </main>
    </div>

    <MobileNavigation role={user.role} pathname={pathname}/>
  </div>;
}

export function MorePage() {
  const { user } = useAuth();
  if (!user) return null;
  return <Page title="Lainnya">
    <div className="directory">
      {navigationFor(user.role).slice(1).map((group) => <section className="directory-group" key={group.label}>
        <h2>{group.label}</h2>
        <ul>{group.items.flatMap((item) => item.links).filter((item) => item.path !== modules.more.path).map((item) => <li key={item.path}>
          <QuickLink to={item.path} title={item.title} detail={item.detail} icon={item.icon}/>
        </li>)}</ul>
      </section>)}
    </div>
  </Page>;
}
