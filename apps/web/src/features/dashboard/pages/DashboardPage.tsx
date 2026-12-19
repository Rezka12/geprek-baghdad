import { ChevronRight, CloudUpload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../app/providers/AuthProvider';
import { useSync } from '../../../app/providers/SyncProvider';
import { modules } from '../../../app/modules';
import { usePending } from '../../../components/layout/AppLayout';
import { conditions, roleLabels, sessions, type Session, type Summary, type Transaction } from '../../../lib/domain';
import { dateOffset, formatDate, formatDay, formatJumlah, formatTime } from '../../../lib/format';
import { useData } from '../../../lib/use-data';
import { Card, LoadState, Message, Metric, Page, Pill, Tile } from '../../../components/ui/Surface';

export function sessionText(values?: Summary['sessions']) {
  if (!values) return undefined;
  const parts = (Object.keys(sessions) as Session[]).filter((key) => values[key]).map((key) => key + ' ' + formatJumlah(values[key] ?? 0));
  return parts.length ? parts.join(' · ') : undefined;
}

export function SyncBanner() {
  const { online, lastSync } = useSync();
  const pending = usePending();
  const lastSyncAt = lastSync?.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).replace(':', '.');
  const waiting = pending > 0 || !online;
  return <Link to={modules.sync.path} className={'sync-banner ' + (waiting ? 'warning' : 'success')}>
    <CloudUpload size={20} aria-hidden="true"/>
    <span><strong>{pending ? pending + ' transaksi menunggu sync' : online ? 'Semua transaksi sudah terkirim' : 'Perangkat sedang offline'}</strong>
      <small>{waiting ? 'Terkirim otomatis saat online. Ketuk untuk detail.' : (lastSyncAt ? 'Sinkron terakhir ' + lastSyncAt + '. ' : '') + 'Ketuk untuk detail.'}</small></span>
    <ChevronRight size={18} aria-hidden="true"/>
  </Link>;
}

function heading(name: string, role: keyof typeof roleLabels, summary?: Summary) {
  return {
    title: 'Halo, ' + name.split(' ')[0],
    detail: [formatDate(summary?.date ?? dateOffset(), true), roleLabels[role], summary?.condition && conditions[summary.condition]].filter(Boolean).join(' · '),
  };
}

export function DashboardPage() {
  const { user } = useAuth();
  const data = useData<Summary>('/dashboard?date=' + dateOffset(), true);
  if (!user) return null;
  const { title, detail } = heading(user.name, user.role, data.data);
  return <Page title={title} detail={detail} className="dashboard">
    <LoadState data={data}/>
    {user.role === 'pemilik' && <OwnerHome summary={data.data}/>}
    {user.role === 'dapur' && <KitchenHome summary={data.data}/>}
    {user.role === 'kasir' && <ShopHome summary={data.data}/>}
  </Page>;
}

function OwnerHome({ summary }: { summary?: Summary }) {
  if (!summary) return null;
  const shopping = summary.shopping;
  const last = summary.last_count;
  const trend = summary.purchase_trend;
  const max = Math.max(1, ...(trend?.days.map((day) => day.quantity) ?? []));
  const average = trend?.days.length ? trend.days.reduce((sum, day) => sum + day.quantity, 0) / trend.days.length : 0;
  return <>
    <div className="stat-grid">
      <Metric title="Daftar belanja besok" tone="brand" value={formatJumlah(shopping?.count ?? 0) + ' bahan'}
        detail={shopping?.approved ? 'disetujui untuk hari ' + conditions[shopping.condition ?? 'kuliah'].toLowerCase() : 'belum disetujui'}/>
      <Metric title="Ayam terjual (potong)" value={formatJumlah(summary.portions ?? 0)} detail={sessionText(summary.sessions) ?? 'belum ada penjualan'}/>
      <Metric title="Bahan terbuang (7 hari)" value={formatJumlah(summary.waste_week?.count ?? 0) + ' catatan'}
        detail={summary.waste_week?.top ? 'terbanyak: ' + summary.waste_week.top.toLowerCase() : 'tidak ada'}/>
      <Metric title="Selisih fisik" tone={last?.differences ? 'brand' : undefined} value={formatJumlah(last?.differences ?? 0) + ' bahan'}
        detail={last ? formatDay(last.date) + (last.time ? ', ' + formatTime(last.time) : '') : 'belum ada pemeriksaan'}/>
    </div>
    <section className="section"><h2>Akses cepat</h2>
      <div className="tile-grid">
        <Tile to={modules.reports.path} title="Laporan" detail="Rekap & waktu habis" icon={modules.reports.icon}/>
        <Tile to={modules.shopping.path} title="Daftar belanja" detail="Saran hari sebanding" icon={modules.shopping.icon}/>
        <Tile to={modules.correction.path} title="Koreksi" detail="Entri pembalik" icon={modules.correction.icon}/>
        <Tile to={modules.backup.path} title="Backup" detail="Cadangkan data" icon={modules.backup.icon}/>
      </div>
    </section>
    {trend && <Card className="section">
      <div><h2>Pembelian {trend.ingredient.toLowerCase()}</h2>
        <p className="muted text-sm">7 hari terakhir, {trend.unit} per hari. Rata-rata {formatJumlah(Math.round(average * 10) / 10)} {trend.unit}.</p></div>
      {trend.days.length ? <ul className="trend-list">{trend.days.map((day) => <li key={day.date}>
        <span>{formatDay(day.date)}</span>
        <div className="trend-track" aria-hidden="true"><div style={{ width: (day.quantity / max * 100) + '%' }}/></div>
        <strong>{formatJumlah(day.quantity)}</strong>
      </li>)}</ul> : <Message>Belum ada pembelian dalam 7 hari terakhir.</Message>}
    </Card>}
  </>;
}

function KitchenHome({ summary }: { summary?: Summary }) {
  const last = summary?.last_count;
  return <>
    <SyncBanner/>
    <section className="section"><h2>Catat sekarang</h2>
      <div className="tile-grid">
        {[modules.usage, modules.waste, modules.count, modules.ingredients].map((item) => <Tile key={item.path} to={item.path} title={item.title} detail={item.detail} icon={item.icon}/>)}
      </div>
    </section>
    <section className="section"><h2>Perlu perhatian</h2>
      {last && last.differences > 0 && <Card className="record">
        <div className="record-head"><strong>Selisih pemeriksaan terakhir</strong><Pill tone="warning">Tercatat</Pill></div>
        <small>Dicatat {last.author} · {formatDay(last.date)}{last.time && ', ' + formatTime(last.time)} · {last.differences} bahan berselisih</small>
      </Card>}
      {summary?.below_average?.map((item) => <Card key={item.id} className="record">
        <div className="record-head"><strong>{item.name}</strong><Pill tone="error">Di bawah rata-rata</Pill></div>
        <div className="pair">
          <div><small>Dibeli hari ini</small><p>{formatJumlah(item.bought)} {item.unit}</p></div>
          <div><small>Rata-rata hari {summary.condition ? conditions[summary.condition].toLowerCase() : 'sebanding'}</small><p>{formatJumlah(item.average ?? 0)} {item.unit}</p></div>
        </div>
      </Card>)}
      {summary && !(last && last.differences > 0) && !summary.below_average?.length && <Message>Tidak ada yang perlu diperhatikan.</Message>}
    </section>
  </>;
}

function ShopHome({ summary }: { summary?: Summary }) {
  const today = useData<Transaction[]>('/transactions?type=sale&date=' + dateOffset());
  const soldOut = summary?.sold_out ?? [];
  const lastSoldOut = soldOut[soldOut.length - 1];
  return <>
    <SyncBanner/>
    <section className="section"><h2>Catat sekarang</h2>
      <div className="tile-grid">
        <Tile to={modules.sale.path} title="Catat penjualan" detail="Ayam per varian" icon={modules.sale.icon}/>
        <Tile to={modules.soldOut.path} title="Stok habis" detail="Catat waktu habis" icon={modules.soldOut.icon}/>
      </div>
    </section>
    {summary && <section className="section"><h2>Hari ini</h2><div className="stat-grid">
      <Metric title="Ayam terjual (potong)" value={formatJumlah(summary.portions ?? 0)} detail={sessionText(summary.sessions) ?? 'belum ada penjualan'}/>
      <Metric title="Stok habis" value={String(soldOut.length)} detail={lastSoldOut ? (lastSoldOut.menu_id ? lastSoldOut.menu.toLowerCase().replace(/^ayam /, '') : 'semua varian') + ' ' + formatTime(lastSoldOut.time) : 'belum ada'}/>
    </div></section>}
    <section className="section"><h2>Laporan stok habis</h2>
      {soldOut.length ? soldOut.map((item) => <Card key={item.id} className="record">
        <div className="record-head"><strong>{item.menu}</strong><Pill tone="warning">Tercatat</Pill></div>
        <small>Dicatat {formatTime(item.time)}{item.author && ' · ' + item.author}</small>
      </Card>) : <Message>Belum ada laporan stok habis hari ini.</Message>}
    </section>
    <section className="section"><h2>Aktivitas terakhir</h2>
      <SalesGroups rows={today.data ?? []}/>
      {today.data?.length === 0 && <Message>Belum ada penjualan hari ini.</Message>}
    </section>
  </>;
}

/** Penjualan dikelompokkan per tanggal dan sesi, misalnya "Sesi siang · 94 potong". */
export function SalesGroups({ rows, showDate = false }: { rows: Transaction[]; showDate?: boolean }) {
  const groups = new Map<string, { date: string; session: string; items: Map<string, number>; total: number }>();
  for (const row of rows) {
    const key = row.date + '|' + (row.session ?? '');
    const group = groups.get(key) ?? { date: row.date, session: row.session ?? '', items: new Map(), total: 0 };
    const name = row.menu ?? 'Menu';
    group.items.set(name, (group.items.get(name) ?? 0) + Number(row.quantity));
    group.total += Number(row.quantity);
    groups.set(key, group);
  }
  return <>{[...groups.values()].map((group) => <Card key={group.date + group.session} className="record">
    <div className="record-head"><strong>{group.session ? 'Sesi ' + group.session : 'Penjualan'} · {formatJumlah(group.total)} potong</strong><Pill tone="success">Tercatat</Pill></div>
    {showDate && <small>{formatDate(group.date)}</small>}
    <ul className="bullet-list">{[...group.items].filter(([, amount]) => amount !== 0).map(([name, amount]) => <li key={name}>{name}: {formatJumlah(amount)}</li>)}</ul>
  </Card>)}</>;
}
