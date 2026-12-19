import { useState } from 'react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useSync } from '../../app/providers/SyncProvider';
import { Card, Feedback, Field, LoadState, Message, Page, Pill, useAction } from '../../components/ui/Surface';
import { apiClient, download, json } from '../../lib/api-client';
import { conditions, transactionLabels, wasteReasons, type Condition, type Ingredient, type Numeric, type SoldOut, type TransactionType } from '../../lib/domain';
import { dateOffset, formatDate, formatDay, formatJumlah, formatRupiah, formatSigned, formatTime } from '../../lib/format';
import { useData } from '../../lib/use-data';

/* ---------- Ringkasan harian ---------- */

interface DailySummary {
  date: string; condition: Condition | null; portions: number; sample_days: number;
  items: { id: number; name: string; unit: string; bought: number; average: number | null; status: 'sesuai' | 'di_bawah' | 'di_atas' | 'tanpa_pembanding' }[];
}
const statusLabel = { sesuai: ['Sesuai', 'success'], di_bawah: ['Di bawah rata-rata', 'error'], di_atas: ['Di atas rata-rata', 'warning'], tanpa_pembanding: ['Belum ada pembanding', 'neutral'] } as const;

export function SummaryPage() {
  const [date, setDate] = useState(dateOffset());
  const summary = useData<DailySummary>('/summary?date=' + date, true);
  const { online } = useSync();
  const action = useAction();
  const data = summary.data;
  const conditionName = data?.condition ? conditions[data.condition] : null;
  return <Page title="Ringkasan harian" detail={data ? [formatDay(data.date) + ' ' + data.date.slice(0, 4), 'Kondisi: ' + (conditionName ?? 'belum dipilih'), formatJumlah(data.portions) + ' potong terjual'].join(' · ') : undefined}>
    <div className="pair">
      <Field label="Tanggal"><input type="date" value={date} max={dateOffset()} onChange={(event) => { if (event.target.value) setDate(event.target.value); }}/></Field>
      <Field label="Kondisi hari"><select value={data?.condition ?? ''} disabled={action.busy || !online} onChange={(event) => {
        const condition = event.target.value as Condition;
        void action.run(async () => { await apiClient('/condition', json('PUT', { date, condition })); summary.reload(); return 'Kondisi hari tersimpan.'; });
      }}><option value="" disabled>Pilih kondisi</option>{Object.entries(conditions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
    </div>
    <Feedback action={action}/>
    <LoadState data={summary}/>
    {data && !data.condition && <Message tone="warning">Pilih kondisi hari supaya pembelian bisa dibandingkan dengan rata-rata hari sebanding.</Message>}
    {data?.items.length === 0 && <Message>Belum ada pembelian pada tanggal ini.</Message>}
    {data?.items.map((item) => {
      const [label, tone] = statusLabel[item.status];
      return <Card className="record" key={item.id}>
        <div className="record-head"><strong>{item.name}</strong><Pill tone={tone}>{label}</Pill></div>
        <div className="pair">
          <div><small>Dibeli</small><p className="value">{formatJumlah(item.bought)} {item.unit}</p></div>
          <div><small>Rata-rata {conditionName ? conditionName.toLowerCase() : 'sebanding'}</small><p className="value">{item.average == null ? '–' : formatJumlah(item.average) + ' ' + item.unit}</p></div>
        </div>
      </Card>;
    })}
    {data && data.items.length > 0 && <small className="muted">Rata-rata dari {data.sample_days} hari {conditionName?.toLowerCase() ?? ''} sebelumnya. "Sesuai" berarti selisih paling banyak 5%.</small>}
  </Page>;
}

/* ---------- Daftar belanja ---------- */

interface Shopping {
  approved: boolean; approved_condition: Condition | null; sample_days: number; minimum_days: number;
  items: Record<string, Numeric>; suggestions: Record<string, Numeric>; averages: Record<string, Numeric>; sold_out: SoldOut[];
}

export function ShoppingPage() {
  const date = dateOffset(1);
  const [condition, setCondition] = useState<Condition>('kuliah');
  const plan = useData<Shopping>('/shopping?' + new URLSearchParams({ date, condition }));
  const ingredients = useData<Ingredient[]>('/ingredients', true);
  return <Page title="Daftar belanja besok" detail="Pilih kondisi hari. Saran = rata-rata pembelian pada hari sebanding; ubah jumlah atau isi manual, lalu setujui dan simpan.">
    <Field label="Kondisi hari"><select value={condition} onChange={(event) => setCondition(event.target.value as Condition)}>
      {Object.entries(conditions).map(([id, name]) => <option value={id} key={id}>{name}{id === condition && plan.data ? ' · ' + plan.data.sample_days + ' hari sebanding' : ''}</option>)}
    </select></Field>
    <LoadState data={plan}/><LoadState data={ingredients}/>
    {plan.data && ingredients.data && <ShoppingEditor key={condition + String(plan.data.approved)} plan={plan.data} materials={ingredients.data.filter((item) => item.active)} date={date} condition={condition} reload={plan.reload}/>}
  </Page>;
}

function ShoppingEditor({ plan, materials, date, condition, reload }: { plan: Shopping; materials: Ingredient[]; date: string; condition: Condition; reload: () => void }) {
  const initial = plan.approved && plan.approved_condition === condition ? plan.items : plan.suggestions;
  const [values, setValues] = useState<Record<string, string>>(Object.fromEntries(Object.entries(initial).map(([id, value]) => [id, String(Number(value))])));
  const [manual, setManual] = useState<number[]>(Object.keys(initial).filter((id) => !(id in plan.suggestions)).map(Number));
  const [adding, setAdding] = useState('');
  const action = useAction();
  const shown = materials.filter((item) => item.id in plan.suggestions || manual.includes(item.id));
  const others = materials.filter((item) => !shown.includes(item));
  const chosen = shown.filter((item) => Number(values[item.id]) > 0);
  const conditionName = conditions[condition].toLowerCase();
  const text = () => ['Daftar belanja ' + formatDate(date) + ' (hari ' + conditionName + ')', ...chosen.map((item) => '- ' + item.name + ': ' + formatJumlah(values[item.id]) + ' ' + item.unit)].join('\n');

  return <>
    {plan.approved && <Message tone="success">Daftar besok sudah disetujui untuk hari {conditions[plan.approved_condition ?? condition].toLowerCase()}.</Message>}
    {plan.sample_days < plan.minimum_days && <Message tone="warning">Baru ada {plan.sample_days} hari {conditionName} sebelumnya (minimal {plan.minimum_days}). Isi jumlah belanja secara manual.</Message>}
    <Card>
      <form className="form" onSubmit={(event) => {
        event.preventDefault();
        void action.run(async () => {
          await apiClient('/shopping', json('PUT', { date, condition, items: chosen.map((item) => ({ ingredient_id: item.id, quantity: Number(values[item.id]) })) }));
          reload(); return 'Daftar belanja disetujui dan disimpan.';
        });
      }}>
        {shown.map((item) => <label key={item.id} className="numeric-row">
          <span><strong>{item.name}</strong>
            <small className="muted block">{item.id in plan.suggestions
              ? 'Rata-rata beli ' + plan.sample_days + ' hari ' + conditionName + ': ' + formatJumlah(plan.averages[item.id] ?? 0) + ' · saran ' + formatJumlah(plan.suggestions[item.id]) + ' ' + item.unit
              : 'Input manual · riwayat hari sebanding belum cukup'}</small></span>
          <span className="input-unit"><input className="control text-right" type="number" step="0.001" inputMode="decimal" min="0" value={values[item.id] ?? ''} placeholder="0"
            onChange={(event) => setValues((old) => ({ ...old, [item.id]: event.target.value }))}/><small className="muted">{item.unit}</small></span>
        </label>)}
        {shown.length === 0 && <Message>Belum ada saran. Tambahkan bahan secara manual.</Message>}
        {others.length > 0 && <div className="add-row">
          <select className="control" value={adding} aria-label="Bahan manual" onChange={(event) => setAdding(event.target.value)}>
            <option value="">Pilih bahan…</option>{others.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <button type="button" className="btn outline" disabled={!adding} onClick={() => { setManual((old) => [...old, Number(adding)]); setAdding(''); }}>+ Tambah bahan manual</button>
        </div>}
        <div className="form-actions">
          <button className="btn primary" disabled={action.busy || !chosen.length}>Setujui dan simpan</button>
          <button type="button" className="btn outline" disabled={!chosen.length} onClick={() => void action.run(async () => {
            await navigator.clipboard.writeText(text()); return 'Daftar belanja disalin. Tempel di WhatsApp atau catatan.';
          })}>Salin sebagai teks</button>
        </div>
        <Feedback action={action}/>
      </form>
    </Card>
    {plan.sold_out.length > 0 && <section className="section"><h2>Ayam habis pada hari sebanding</h2>
      {plan.sold_out.map((row, index) => <Card key={index} className="record">
        <strong>{row.menu}</strong><small>{row.date && formatDate(row.date)} · pukul {formatTime(row.time)}</small>
      </Card>)}
    </section>}
  </>;
}

/* ---------- Laporan ---------- */

interface Report {
  from: string; to: string; portions: number; purchases: number;
  days: { date: string; condition: Condition | null; portions: number; purchases: number; sold_out: SoldOut[] }[];
  usage_differences: { ingredient: string; unit: string; actual: number; theoretical: number; difference: number }[];
  waste: Record<string, { count: number; value: number; missing_price: number; amounts: Record<string, number> }>;
  counts: { date: string; ingredient: string; unit: string; expected: number; physical: number; difference: number }[];
}

function periods() {
  const today = dateOffset();
  const monthStart = today.slice(0, 8) + '01';
  const lastMonthEnd = new Date(monthStart + 'T12:00:00+07:00');
  lastMonthEnd.setDate(0);
  const end = lastMonthEnd.toISOString().slice(0, 10);
  return [
    { id: 'month', from: monthStart, to: today },
    { id: '7', from: dateOffset(-6), to: today },
    { id: '30', from: dateOffset(-29), to: today },
    { id: 'last', from: end.slice(0, 8) + '01', to: end },
  ].map((period) => ({ ...period, label: formatDay(period.from) + ' – ' + formatDay(period.to) + ' ' + period.to.slice(0, 4) }));
}

export function ReportsPage() {
  const options = periods();
  const [selected, setSelected] = useState(options[0].id);
  const period = options.find((item) => item.id === selected) ?? options[0];
  const query = new URLSearchParams({ from: period.from, to: period.to });
  const report = useData<Report>('/reports?' + query);
  const action = useAction();
  const data = report.data;
  const counted = (condition: Condition) => data?.days.filter((day) => day.condition === condition).length ?? 0;
  const max = Math.max(1, ...(data?.days.map((day) => day.portions) ?? []));
  const wasteTotal = data ? Object.values(data.waste).reduce((sum, row) => sum + row.value, 0) : 0;
  return <Page title="Laporan" detail="Rekap pembelian, penjualan, waktu ayam habis dan kondisi hari.">
    <Field label="Periode"><select value={selected} onChange={(event) => setSelected(event.target.value)}>
      {options.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
    </select></Field>
    <LoadState data={report}/>
    {data && <>
      <p className="summary-line">{formatJumlah(data.portions)} potong terjual · {counted('kuliah')} hari kuliah, {counted('libur')} libur, {counted('sepi')} sepi · pembelian {formatRupiah(data.purchases)}</p>
      <div className="form-actions">{['pdf', 'xlsx'].map((format) => <button className="btn outline" key={format} disabled={action.busy}
        onClick={() => void action.run(() => download('/reports/export/' + format + '?' + query, 'laporan.' + format))}>Unduh {format === 'pdf' ? 'PDF' : 'Excel'}</button>)}</div>
      <Feedback action={action}/>
      <section className="section"><h2>Selisih pemakaian (pendukung)</h2>
        <p className="muted text-sm">Pemakaian aktual dibanding teoretis (potong terjual × takaran resep). Tampil bila resep sudah divalidasi.</p>
        {data.usage_differences.length ? <Card className="rows">{data.usage_differences.map((row) => <div key={row.ingredient} className="row-between">
          <div><strong>{row.ingredient}</strong><small className="muted block">Aktual {formatJumlah(row.actual)} {row.unit} · teoretis {formatJumlah(row.theoretical)} {row.unit}</small></div>
          <strong>{formatSigned(row.difference)} {row.unit}</strong>
        </div>)}</Card> : <Message>Belum ada hari dengan pemakaian aktual dan resep tervalidasi yang dapat dibandingkan.</Message>}
      </section>
      <section className="section"><h2>Bahan terbuang per alasan</h2>
        <p className="muted text-sm">Nilai = jumlah terbuang × harga beli terakhir. Total {formatRupiah(wasteTotal)}.</p>
        {Object.keys(data.waste).length ? <Card className="rows">{Object.entries(data.waste).map(([reason, row]) => <div key={reason} className="row-between">
          <div><strong>{wasteReasons[reason] ?? reason} · {Object.entries(row.amounts).map(([unit, amount]) => formatJumlah(amount) + ' ' + unit).join(', ')}</strong><small className="muted block">{row.count} catatan{row.missing_price > 0 && ' · ' + row.missing_price + ' tanpa harga'}</small></div>
          <strong>{formatRupiah(row.value)}</strong>
        </div>)}</Card> : <Message>Belum ada catatan bahan terbuang.</Message>}
      </section>
      <section className="section"><h2>Rekap harian</h2>
        {data.days.length === 0 && <Message>Belum ada catatan pada periode ini.</Message>}
        {data.days.length > 0 && <Card className="rows">{data.days.map((day) => <div key={day.date} className="day-row">
          <div className="row-between"><strong>{formatDate(day.date)}</strong><small className="muted">{day.condition ? conditions[day.condition] : 'Kondisi belum dicatat'}</small></div>
          <div className="trend-track" aria-hidden="true"><div style={{ width: (day.portions / max * 100) + '%' }}/></div>
          <small>{formatJumlah(day.portions)} potong · {formatRupiah(day.purchases)}</small>
          {day.sold_out.map((row, index) => <small className="muted block" key={index}>{row.menu} habis pukul {formatTime(row.time)}</small>)}
        </div>)}</Card>}
      </section>
      <section className="section"><h2>Selisih pemeriksaan fisik</h2>
        {data.counts.length ? <Card className="rows">{data.counts.map((row, index) => <div key={index} className="row-between">
          <div><strong>{row.ingredient}</strong><small className="muted block">{formatDate(row.date)} · fisik {formatJumlah(row.physical)} · tercatat {formatJumlah(row.expected)} {row.unit}</small></div>
          <strong>{formatSigned(row.difference)} {row.unit}</strong>
        </div>)}</Card> : <Message>Belum ada pemeriksaan fisik.</Message>}
      </section>
    </>}
  </Page>;
}

/* ---------- Koreksi transaksi (entri pembalik) ---------- */

interface Correctable { id: string; type: TransactionType; date: string; time: string | null; quantity: Numeric; effective: number; ingredient: string | null; menu: string | null; unit: string | null }
interface Correction { id: number; author: string; type: TransactionType; reason: string; created_at: string; date: string; time: string | null; ingredient: string | null; menu: string | null; unit: string | null; before: { quantity: number }; after: { quantity: number } }

const itemName = (row: { ingredient: string | null; menu: string | null }) => row.ingredient ?? row.menu ?? '';
const itemUnit = (row: { unit: string | null }) => row.unit ?? 'potong';
const moment = (row: { date: string; time: string | null }) => formatDay(row.date) + (row.time ? ', ' + formatTime(row.time) : '');

export function CorrectionsPage() {
  const [id, setId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const list = useData<Correctable[]>('/correctable');
  const audits = useData<Correction[]>('/corrections');
  const action = useAction();
  const selected = list.data?.find((item) => item.id === id);
  const delta = selected && quantity !== '' ? Math.round((Number(quantity) - selected.effective) * 1000) / 1000 : 0;
  return <Page title="Koreksi transaksi" detail="Koreksi tidak mengubah atau menghapus transaksi lama. Sistem mencatat entri pembalik sebesar selisihnya.">
    <Feedback action={action}/>
    <Card>
      <form className="form" onSubmit={(event) => {
        event.preventDefault();
        if (!selected) return;
        void action.run(async () => {
          await apiClient('/transactions/' + id, json('PATCH', { quantity: Number(quantity), reason }));
          setId(''); setQuantity(''); setReason(''); list.reload(); audits.reload();
          return 'Koreksi tersimpan sebagai entri pembalik.';
        });
      }}>
        <h2>Koreksi jumlah</h2>
        <LoadState data={list}/>
        <Field label="Transaksi yang dikoreksi"><select value={id} required onChange={(event) => { setId(event.target.value); setQuantity(''); }}>
          <option value="">Pilih transaksi (30 hari terakhir)</option>
          {list.data?.map((row) => <option key={row.id} value={row.id}>{transactionLabels[row.type]} {moment(row)} · {itemName(row)}</option>)}
        </select></Field>
        {selected && <>
          <Field label={'Jumlah seharusnya (tercatat ' + formatJumlah(selected.effective) + ' ' + itemUnit(selected) + ')'}>
            <input type="number" required min="0" step={selected.type === 'sale' ? 1 : 0.001} inputMode="decimal" value={quantity} onChange={(event) => setQuantity(event.target.value)}/>
          </Field>
          {quantity !== '' && delta !== 0 && <p className="message warning">Akan dicatat entri pembalik: {itemName(selected)} {formatSigned(delta)} {itemUnit(selected)}. {transactionLabels[selected.type]} {formatDay(selected.date)} berubah dari {formatJumlah(selected.effective)} menjadi {formatJumlah(Number(quantity))} {itemUnit(selected)}.</p>}
          <Field label="Alasan (wajib)"><textarea required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)}/></Field>
          <div><button className="btn primary" disabled={action.busy || delta === 0}>Simpan koreksi</button></div>
        </>}
      </form>
    </Card>
    <section className="section"><h2>Riwayat koreksi</h2><LoadState data={audits}/>
      {audits.data?.length === 0 && <Message>Belum ada koreksi.</Message>}
      {audits.data?.map((row) => {
        const change = Math.round((row.after.quantity - row.before.quantity) * 1000) / 1000;
        return <Card key={row.id} className="record">
          <div className="record-head"><strong>{itemName(row)}: {formatSigned(change)} {itemUnit(row)}</strong><Pill tone="success">Tercatat</Pill></div>
          <small>{transactionLabels[row.type]} {moment(row)} tercatat {formatJumlah(row.before.quantity)} menjadi {formatJumlah(row.after.quantity)} {itemUnit(row)}.</small>
          <small>Alasan: {row.reason} · oleh {row.author}</small>
        </Card>;
      })}
    </section>
  </Page>;
}

/* ---------- Backup ---------- */

export function BackupPage() {
  const { clear } = useAuth();
  const backup = useAction();
  const restore = useAction();
  return <Page title="Backup data" detail="Data dari server disusun menjadi satu file terenkripsi di perangkat ini. Butuh koneksi.">
    <Card className="form"><h2>Cadangkan data</h2><p className="muted text-sm">Cadangan memuat akun dan catatan operasional.</p>
      <button className="btn primary" disabled={backup.busy} onClick={() => void backup.run(() => download('/backup', 'ayam-baghdad-backup.baghdad'))}>{backup.busy ? 'Sedang mencadangkan…' : 'Unduh file backup'}</button>
      <small className="muted">Jangan tutup aplikasi sampai unduhan selesai.</small>
      <Feedback action={backup}/>
    </Card>
    <Card>
      <form className="form" onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void restore.run(async () => { await apiClient('/backup/restore', { method: 'POST', body: form }); clear(); });
      }}>
        <h2>Pulihkan data</h2>
        <Message tone="warning">Pemulihan mengganti seluruh data operasional dan mengakhiri semua sesi.</Message>
        <Field label="Berkas cadangan"><input type="file" name="file" accept=".baghdad" required/></Field>
        <Field label="Password pemilik"><input type="password" autoComplete="current-password" name="password" required/></Field>
        <label className="check"><input name="confirm" value="1" type="checkbox" required/> Saya setuju mengganti data dengan isi cadangan.</label>
        <div><button className="btn danger" disabled={restore.busy}>Pulihkan data</button></div>
        <Feedback action={restore}/>
      </form>
    </Card>
  </Page>;
}
