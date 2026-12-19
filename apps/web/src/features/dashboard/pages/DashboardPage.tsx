import {
  ChevronRight, ClipboardCheck, CloudUpload, Drumstick, ShoppingCart, Trash2, type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../app/providers/AuthProvider';
import { useSync } from '../../../app/providers/SyncProvider';
import { modules, type Module } from '../../../app/modules';
import { apiClient, json } from '../../../lib/api-client';
import { conditions, roleLabels, type Condition, type Role, type Summary } from '../../../lib/domain';
import { dateOffset, formatDate, formatJumlah, formatRupiah, formatTime } from '../../../lib/format';
import { useData } from '../../../lib/use-data';
import { Card, Feedback, Field, LoadState, Message, Page, Pill, QuickLink, useAction } from '../../../components/ui/Surface';

const quickLinks: Record<Role, Module[]> = {
  pemilik: [modules.reports, modules.shopping, modules.correction, modules.backup],
  dapur: [modules.usage, modules.waste, modules.count, modules.ingredients],
  kasir: [modules.sale, modules.soldOut],
};

function Stat({ title, value, detail, icon: Icon }: { title: string; value: string; detail: string; icon: LucideIcon }) {
  return <Card className="metric">
    <div className="metric-label"><span>{title}</span><Icon size={17} aria-hidden="true"/></div>
    <strong>{value}</strong>
    <small>{detail}</small>
  </Card>;
}

function SalesTrend({ trend }: { trend: NonNullable<Summary['sales_trend']> }) {
  const max = Math.max(1, ...trend.map((item) => item.portions));
  return <Card className="section sales-trend">
    <div><h2>Penjualan 7 hari terakhir</h2><p className="muted text-sm">Porsi pada hari dengan catatan penjualan</p></div>
    {trend.length > 0
      ? <ul className="trend-list">{trend.map((item) => <li key={item.date}>
        <span>{formatDate(item.date).split(' ').slice(0, 2).join(' ')}</span>
        <div className="trend-track" aria-hidden="true"><div style={{ width: (item.portions / max * 100) + '%' }}/></div>
        <strong>{formatJumlah(item.portions)}</strong>
      </li>)}</ul>
      : <Message>Belum ada penjualan dalam periode ini.</Message>}
  </Card>;
}

export function DashboardPage() {
  const { user } = useAuth();
  const { batches, online } = useSync();
  const [date, setDate] = useState(dateOffset());
  const data = useData<Summary>('/dashboard?date=' + date, true);
  const action = useAction();
  if (!user) return null;

  const summary = data.data;
  const role = user.role;
  const pending = batches.filter((batch) => !batch.error).reduce((sum, batch) => sum + batch.items.length, 0);
  const soldOut = summary?.sold_out ?? [];
  const detail = [formatDate(date, true), roleLabels[role], summary?.condition && conditions[summary.condition]].filter(Boolean).join(' · ');

  return <Page title={'Halo, ' + user.name.split(' ')[0]} detail={detail} className="dashboard">
    <LoadState data={data}/>
    {role !== 'pemilik' && <Link to={modules.sync.path} className={'sync-banner ' + (pending || !online ? 'warning' : '')}>
      <CloudUpload size={18} aria-hidden="true"/>
      <span><strong>{pending ? pending + ' transaksi menunggu sinkronisasi' : online ? 'Tidak ada transaksi tertunda' : 'Perangkat sedang offline'}</strong>
        <small>{pending ? 'Terkirim otomatis saat koneksi tersedia.' : 'Lihat status pengiriman transaksi.'}</small></span>
      <ChevronRight size={17} aria-hidden="true"/>
    </Link>}

    {role === 'pemilik' && summary && <div className="stat-grid owner-metrics">
        <Stat title="Daftar belanja besok" value={formatJumlah(summary.shopping_count ?? 0)} detail="Bahan yang disetujui" icon={ShoppingCart}/>
        <Stat title="Ayam terjual" value={formatJumlah(summary.portions ?? 0)} detail="Potong tercatat" icon={Drumstick}/>
        <Stat title="Bahan terbuang" value={formatJumlah(summary.waste_count ?? 0)} detail="Catatan hari ini" icon={Trash2}/>
        <Stat title="Selisih fisik" value={formatJumlah(summary.difference_count ?? 0)} detail="Pemeriksaan berselisih" icon={ClipboardCheck}/>
    </div>}
    {role === 'kasir' && summary && <section className="section"><h2>Hari ini</h2><div className="stat-grid">
      <Stat title="Ayam terjual" value={formatJumlah(summary.portions ?? 0)} detail="Potong tercatat" icon={Drumstick}/>
      <Stat title="Stok habis" value={String(soldOut.length)} detail="Menu yang dilaporkan" icon={modules.soldOut.icon}/>
    </div></section>}
    <section className="section">
      <h2>{role === 'pemilik' ? 'Akses cepat' : 'Catat sekarang'}</h2>
      <div className="quick-grid">{quickLinks[role].map((item) => <QuickLink key={item.path} to={item.path} title={item.title} detail={item.detail} icon={item.icon}/>)}</div>
    </section>
    {role === 'pemilik' &&
      <div className="dashboard-grid">
        <SalesTrend trend={summary?.sales_trend ?? []}/>
        <Card className="section">
          <h2>Ringkasan harian</h2>
          <div className="form">
            <Field label="Tanggal"><input type="date" value={date} max={dateOffset()} onChange={(event) => { if (event.target.value) setDate(event.target.value); }}/></Field>
            <Field label="Kondisi hari"><select value={summary?.condition ?? ''} disabled={action.busy || !online} onChange={(event) => {
              const condition = event.target.value as Condition;
              void action.run(async () => { await apiClient('/condition', json('PUT', { date, condition })); data.reload(); return 'Kondisi hari tersimpan.'; });
            }}><option value="" disabled>Pilih kondisi</option>{Object.entries(conditions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
          </div>
          <div className="total-row"><span>Total pembelian</span><strong>{formatRupiah(summary?.purchases ?? 0)}</strong></div>
          <Feedback action={action}/>
        </Card>
      </div>}
    {role !== 'dapur' && <section className="section"><h2>Laporan stok habis</h2>
      {soldOut.length ? <div className="row-list">{soldOut.map((item) => <Card key={item.id} className="record">
        <div className="flex justify-between gap-2"><strong>{item.menu}</strong><Pill tone="warning">Tercatat</Pill></div><small>Dicatat pukul {formatTime(item.time)}</small>
      </Card>)}</div> : <Message>Belum ada laporan stok habis.</Message>}
    </section>}
    {role === 'dapur' && <section className="section"><h2>Perlu perhatian</h2>
      {summary?.attention?.length ? <div className="row-list">{summary.attention.map((item) => <Card key={item.id} className="record">
        <strong>{item.name}</strong><small>Sisa tercatat {formatJumlah(item.expected)} {item.unit}</small>
      </Card>)}</div> : <Message>Belum ada bahan dengan sisa tercatat negatif.</Message>}
    </section>}
  </Page>;
}
