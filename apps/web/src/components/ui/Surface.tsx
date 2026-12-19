import { useState, type ReactNode } from 'react';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { errorMessage } from '../../lib/api-client';

export function Page({ title, detail, actions, className, children }: { title: string; detail?: string; actions?: ReactNode; className?: string; children: ReactNode }) {
  return <div className={className ? 'page ' + className : 'page'}>
    <header className="page-heading">
      <div><h1>{title}</h1>{detail && <p>{detail}</p>}</div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
    {children}
  </div>;
}
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={'card ' + className}>{children}</section>;
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}
export function Message({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'error' | 'success' | 'warning' }) {
  return <p className={'message ' + tone} role={tone === 'error' ? 'alert' : 'status'}>{children}</p>;
}
export function LoadState({ data }: { data: { loading: boolean; data?: unknown; error?: string; cached?: boolean } }) {
  if (data.error) return <Message tone="error">{data.error}</Message>;
  if (data.cached) return <Message tone="warning">Menampilkan data terakhir dari perangkat.</Message>;
  return data.loading && data.data === undefined ? <p className="muted text-sm" role="status">Memuat data…</p> : null;
}
export function Pill({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'error' | 'success' | 'warning' }) {
  return <span className={'pill ' + tone}>{children}</span>;
}
export function QuickLink({ to, title, detail, icon: Icon }: { to: string; title: string; detail: string; icon: LucideIcon }) {
  return <Link className="quick-link" to={to}>
    <span className="quick-icon"><Icon size={18} aria-hidden="true"/></span>
    <span className="quick-copy"><strong>{title}</strong><small>{detail}</small></span>
    <ChevronRight className="quick-arrow" size={15} aria-hidden="true"/>
  </Link>;
}
export function useAction() {
  const [state, setState] = useState({ busy: false, error: '', message: '' });
  const run = async (action: () => Promise<string | void>) => {
    setState({ busy: true, error: '', message: '' });
    try { setState({ busy: false, error: '', message: await action() || '' }); }
    catch (error) { setState({ busy: false, error: errorMessage(error), message: '' }); }
  };
  return { ...state, run };
}
export function Feedback({ action }: { action: { error: string; message: string } }) {
  return <>{action.error && <Message tone="error">{action.error}</Message>}{action.message && <Message tone="success">{action.message}</Message>}</>;
}

/** Kartu menu besar dengan ikon bulat, dipakai di beranda ("Catat sekarang" / "Akses cepat"). */
export function Tile({ to, title, detail, icon: Icon }: { to: string; title: string; detail: string; icon: LucideIcon }) {
  return <Link className="tile" to={to}>
    <span className="tile-icon"><Icon size={20} aria-hidden="true"/></span>
    <strong>{title}</strong><small>{detail}</small>
  </Link>;
}
/** Kartu angka ringkas di beranda. */
export function Metric({ title, value, detail, tone }: { title: string; value: string; detail?: string; tone?: 'brand' }) {
  return <Card className="metric">
    <span className="metric-label">{title}</span>
    <strong className={tone === 'brand' ? 'text-brand' : undefined}>{value}</strong>
    {detail && <small>{detail}</small>}
  </Card>;
}
