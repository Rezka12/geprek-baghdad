import { useState } from 'react';
import { useAuth } from '../../app/providers/AuthProvider';
import { Card, Feedback, Field, LoadState, Message, Page, Pill, useAction } from '../../components/ui/Surface';
import { apiClient, download, json } from '../../lib/api-client';
import { type Condition, type Ingredient, type Numeric, type SoldOut, type Transaction, type TransactionType, conditions, transactionLabels, wasteReasons } from '../../lib/domain';
import { dateOffset, formatDate, formatJumlah, formatRupiah, formatTime } from '../../lib/format';
import { useData } from '../../lib/use-data';

interface Shopping {
  approved: boolean; approved_condition: Condition | null; sample_days: number; minimum_days: number;
  items: Record<string, Numeric>; suggestions: Record<string, Numeric>; sold_out: SoldOut[];
}

export function ShoppingPage() {
  const [date, setDate] = useState(dateOffset(1));
  const [condition, setCondition] = useState<Condition>('kuliah');
  const query = new URLSearchParams({ date, condition });
  const plan = useData<Shopping>('/shopping?' + query);
  const ingredients = useData<Ingredient[]>('/ingredients');
  return <Page title="Daftar belanja" detail="Tinjau pembelian pada hari sebanding dan setujui jumlah yang akan dibeli.">
    <Card className="pair">
      <Field label="Tanggal rencana"><input type="date" value={date} onChange={(event) => { if (event.target.value) setDate(event.target.value); }}/></Field>
      <Field label="Kondisi hari"><select value={condition} onChange={(event) => setCondition(event.target.value as Condition)}>
        {Object.entries(conditions).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
      </select></Field>
    </Card>
    <LoadState data={plan}/><LoadState data={ingredients}/>
    {plan.data && ingredients.data && <ShoppingEditor key={query.toString()} plan={plan.data} materials={ingredients.data} date={date} condition={condition} reload={plan.reload}/>}
  </Page>;
}

function ShoppingEditor({ plan, materials, date, condition, reload }: { plan: Shopping; materials: Ingredient[]; date: string; condition: Condition; reload: () => void }) {
  const [values, setValues] = useState<Record<string, Numeric>>(plan.approved ? plan.items : plan.suggestions);
  const action = useAction();
  const active = materials.filter((item) => item.active || !!plan.items[item.id]);
  const quantities = Object.entries(values).filter(([id, value]) => Number(value) > 0 && active.some((item) => item.id === Number(id) && item.active));
  return <>
    {plan.approved && <Message tone="success">Daftar sudah disetujui untuk kondisi {conditions[plan.approved_condition ?? condition].toLowerCase()}.</Message>}
    {!plan.approved && plan.sample_days < plan.minimum_days && <Message tone="warning">Tersedia {plan.sample_days} hari sebanding dari minimal {plan.minimum_days}. Isi jumlah belanja secara manual.</Message>}
    {plan.sample_days >= plan.minimum_days && <Message>Saran memakai {plan.sample_days} hari sebanding. Pemilik dapat mengubah jumlah.</Message>}
    <Card>
      <form className="form" onSubmit={(event) => {
        event.preventDefault();
        void action.run(async () => {
          await apiClient('/shopping', json('PUT', {
            date, condition, items: quantities.map(([id, value]) => ({ ingredient_id: Number(id), quantity: Number(value) })),
          }));
          reload(); return 'Daftar belanja disetujui.';
        });
      }}>
        <h2>Jumlah belanja</h2>
        {active.length === 0 && <Message>Tambahkan bahan sebelum menyusun daftar belanja.</Message>}
        {active.map((item) => <label key={item.id} className="numeric-row"><span><strong>{item.name}</strong><small className="muted block">{item.unit}{!item.active && ' · Nonaktif'}</small></span>
          <input className="control text-right" type="number" step="0.001" inputMode="decimal" min="0" disabled={!item.active} value={values[item.id] ?? ''} placeholder="0"
            onChange={(event) => setValues((old) => ({ ...old, [item.id]: event.target.value }))}/>
        </label>)}
        <div className="form-actions">
          <button className="btn primary" disabled={action.busy || date < dateOffset() || !quantities.length}>Setujui daftar</button>
          {Object.keys(plan.suggestions).length > 0 && <button className="btn secondary" type="button" onClick={() => setValues(plan.suggestions)}>Pakai saran</button>}
        </div>
        {date < dateOffset() && <small className="muted">Tanggal rencana sudah lewat.</small>}
        <Feedback action={action}/>
      </form>
    </Card>
    <section className="section"><h2>Stok habis pada hari sebanding</h2>
      {plan.sold_out.length ? <div className="row-list">{plan.sold_out.map((row, index) => <Card key={index} className="record">
        <strong>{row.menu}</strong><small>{row.date && formatDate(row.date)} · {formatTime(row.time)}</small>
      </Card>)}</div> : <Message>Belum ada catatan stok habis pada hari sebanding.</Message>}
    </section>
  </>;
}

interface Report {
  portions: number; purchases: number;
  days: { date: string; condition: Condition | null; portions: number; purchases: number; sold_out: SoldOut[] }[];
  usage_differences: { ingredient: string; unit: string; actual: number; theoretical: number; difference: number }[];
  waste: Record<string, { count: number; value: number; missing_price: number; amounts: Record<string, number> }>;
  counts: { date: string; ingredient: string; unit: string; expected: number; physical: number; difference: number }[];
}

export function ReportsPage() {
  const [from, setFrom] = useState(dateOffset(-6));
  const [to, setTo] = useState(dateOffset());
  const period = new URLSearchParams({ from, to });
  const report = useData<Report>(from && to && from <= to ? '/reports?' + period : null);
  const action = useAction();
  const data = report.data;
  const max = Math.max(1, ...(data?.days.map((day) => day.portions) ?? []));
  return <Page title="Laporan" detail="Rekap pembelian, penjualan, dan kondisi harian.">
    <div className="pair"><Field label="Dari tanggal"><input type="date" value={from} max={dateOffset()} onChange={(event) => setFrom(event.target.value)}/></Field>
      <Field label="Sampai tanggal"><input type="date" value={to} min={from} max={dateOffset()} onChange={(event) => setTo(event.target.value)}/></Field></div>
    {from > to && <Message tone="error">Tanggal akhir harus sama atau setelah tanggal awal.</Message>}
    <LoadState data={report}/>
    {data && <>
      <div className="form-actions">{['pdf', 'xlsx'].map((format) => <button className="btn secondary" key={format} disabled={action.busy}
        onClick={() => void action.run(() => download('/reports/export/' + format + '?' + period, 'laporan.' + format))}>Unduh {format === 'pdf' ? 'PDF' : 'Excel'}</button>)}</div>
      <Feedback action={action}/>
      <div className="stat-grid"><Card className="stat"><small>Ayam terjual</small><strong>{formatJumlah(data.portions)} potong</strong></Card>
        <Card className="stat"><small>Total pembelian</small><strong>{formatRupiah(data.purchases)}</strong></Card></div>
      <section className="section"><h2>Rekap harian</h2>
        {data.days.length === 0 && <Message>Belum ada catatan pada periode ini.</Message>}
        {data.days.length > 0 && <Card className="row-list">{data.days.map((day) => <div key={day.date} className="border-b border-slate-200 pb-3 last:border-0 last:pb-0">
          <div className="flex flex-wrap justify-between gap-1"><strong>{formatDate(day.date)}</strong><small className="muted">{day.condition ? conditions[day.condition] : 'Kondisi belum dicatat'}</small></div>
          <div className="my-1.5 h-1.5 rounded-full bg-slate-100" aria-hidden="true"><div className="h-full rounded-full bg-brand" style={{ width: (day.portions / max * 100) + '%' }}/></div>
          <small>{formatJumlah(day.portions)} potong · {formatRupiah(day.purchases)}</small>
          {day.sold_out.map((row, index) => <small className="muted block" key={index}>{row.menu} habis pukul {formatTime(row.time)}</small>)}
        </div>)}</Card>}
      </section>
      <section className="section"><h2>Selisih pemakaian</h2>
        {data.usage_differences.length ? <Card className="row-list">{data.usage_differences.map((row) => <div key={row.ingredient} className="flex justify-between gap-2">
          <div><strong>{row.ingredient}</strong><small className="muted block">Aktual {formatJumlah(row.actual)} · Teoretis {formatJumlah(row.theoretical)} {row.unit}</small></div>
          <strong>{formatJumlah(row.difference)} {row.unit}</strong>
        </div>)}</Card> : <Message>Belum ada hari dengan pemakaian aktual dan estimasi resep yang dapat dibandingkan.</Message>}
      </section>
      <section className="section"><h2>Bahan terbuang per alasan</h2>
        {Object.keys(data.waste).length ? <Card className="row-list">{Object.entries(data.waste).map(([reason, row]) => <div key={reason} className="flex justify-between gap-3">
          <div><strong>{wasteReasons[reason] ?? reason}</strong><small className="muted block">{row.count} catatan · {Object.entries(row.amounts).map(([unit, amount]) => formatJumlah(amount) + ' ' + unit).join(' · ')}</small></div>
          <div className="text-right"><strong>{formatRupiah(row.value)}</strong>{row.missing_price > 0 && <small className="muted block">{row.missing_price} tanpa harga</small>}</div>
        </div>)}</Card> : <Message>Belum ada catatan bahan terbuang.</Message>}
      </section>
      <section className="section"><h2>Selisih stock opname</h2>
        {data.counts.length ? <Card className="row-list">{data.counts.map((row, index) => <div key={index} className="flex justify-between gap-2">
          <div><strong>{row.ingredient}</strong><small className="muted block">{formatDate(row.date)} · Fisik {formatJumlah(row.physical)} · Tercatat {formatJumlah(row.expected)} {row.unit}</small></div>
          <strong>{formatJumlah(row.difference)} {row.unit}</strong>
        </div>)}</Card> : <Message>Belum ada pemeriksaan fisik.</Message>}
      </section>
    </>}
  </Page>;
}

interface Forecast {
  status: string; minimum_days?: number; observations: number; predictions: { date: string; portions: number }[]; mae?: number;
  recommendations?: { id: number; name: string; unit: string; quantity: number }[];
}

export function ForecastPage() {
  const [days, setDays] = useState('7');
  const forecast = useData<Forecast>('/forecast?days=' + days);
  return <Page title="Prediksi penjualan" detail="Perkiraan porsi terjual berdasarkan riwayat operasional.">
    <Field label="Horizon prediksi"><select value={days} onChange={(event) => setDays(event.target.value)}><option value="3">3 hari</option><option value="7">7 hari</option><option value="14">14 hari</option></select></Field>
    <LoadState data={forecast}/>
    {forecast.data?.status === 'insufficient_history' && <Message tone="warning">Riwayat tersedia {forecast.data.observations} hari. Prediksi memerlukan minimal {forecast.data.minimum_days} hari operasional.</Message>}
    {forecast.data?.status === 'ready' && <><Card className="section">
      <h2>Perkiraan porsi terjual</h2>
      <small className="muted">{forecast.data.observations} hari riwayat · Galat absolut rata-rata pada data uji {formatJumlah(forecast.data.mae ?? 0)} porsi</small>
      <table className="data-table"><thead><tr><th>Tanggal</th><th>Perkiraan</th></tr></thead><tbody>
        {forecast.data.predictions.map((row) => <tr key={row.date}><td>{formatDate(row.date)}</td><td>{formatJumlah(row.portions)} porsi</td></tr>)}
      </tbody></table>
    </Card><section className="section">
      <h2>Perkiraan kebutuhan bahan untuk {formatDate(forecast.data.predictions[0].date)}</h2>
      <p className="muted text-sm">Berdasarkan proporsi penjualan per menu dan takaran resep yang tervalidasi.</p>
      {forecast.data.recommendations?.length ? <Card className="row-list">
        {forecast.data.recommendations.map((item) => <div key={item.id} className="flex justify-between gap-2"><strong>{item.name}</strong><span>{formatJumlah(item.quantity)} {item.unit}</span></div>)}
      </Card> : <Message>Belum ada kebutuhan terhitung. Periksa takaran resep aktif dan riwayat penjualan per menu.</Message>}
    </section></>}
  </Page>;
}

interface Correction { id: number; author: string; type: TransactionType; reason: string; created_at: string; before: Record<string, Numeric>; after: Record<string, Numeric> }
const correctionFields = { quantity: 'Jumlah', unit_price: 'Harga satuan', sold_out_at: 'Waktu stok habis' };
type CorrectionField = keyof typeof correctionFields;

export function CorrectionsPage() {
  const [type, setType] = useState<TransactionType>('receipt');
  const [id, setId] = useState('');
  const transactions = useData<Transaction[]>('/transactions?type=' + type);
  const audits = useData<Correction[]>('/corrections');
  const action = useAction();
  const selected = transactions.data?.find((item) => item.id === id);
  const fields: CorrectionField[] = type === 'receipt' ? ['quantity', 'unit_price'] : type === 'sold_out' ? ['sold_out_at'] : ['quantity'];
  return <Page title="Koreksi transaksi" detail="Perbarui nilai transaksi dan simpan alasannya pada riwayat.">
    <div className="entry-layout">
      <Card className="form-surface">
        <form className="form" key={type + id} onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          if (!selected) return;
          void action.run(async () => {
            const changes = Object.fromEntries(fields.flatMap((field) => {
              const value = String(form.get(field));
              const original = field === 'sold_out_at' ? formatTime(selected[field] ?? '') : String(Number(selected[field]));
              return value === original ? [] : [[field, field === 'sold_out_at' ? value : Number(value)]];
            }));
            if (!Object.keys(changes).length) throw new Error('Ubah minimal satu nilai transaksi.');
            await apiClient('/transactions/' + id, json('PATCH', { changes, reason: form.get('reason') }));
            setId(''); transactions.reload(); audits.reload(); return 'Koreksi tersimpan.';
          });
        }}>
          <Field label="Jenis transaksi"><select value={type} onChange={(event) => { setType(event.target.value as TransactionType); setId(''); }}>
            {Object.entries(transactionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></Field>
          <LoadState data={transactions}/>
          <Field label="Transaksi"><select value={id} required onChange={(event) => setId(event.target.value)}>
            <option value="">Pilih transaksi</option>{transactions.data?.map((row) => <option key={row.id} value={row.id}>{formatDate(row.date)} · {row.ingredient ?? row.menu} · {row.quantity ?? row.sold_out_at} · {row.author}</option>)}
          </select></Field>
          {selected && <>
            {fields.map((field) => <Field key={field} label={correctionFields[field]}>
              {field === 'sold_out_at' ? <input type="time" name={field} required defaultValue={formatTime(selected[field] ?? '')}/>
                : <input type="number" name={field} required min={field === 'unit_price' || type === 'count' ? 0 : type === 'sale' ? 1 : 0.001}
                  step={field === 'unit_price' ? 0.01 : type === 'sale' ? 1 : 0.001} defaultValue={Number(selected[field])}/>}
            </Field>)}
            <Field label="Alasan koreksi"><textarea name="reason" required maxLength={500}/></Field>
            <button className="btn primary justify-self-start" disabled={action.busy}>Simpan koreksi</button>
          </>}
        </form>
        <Feedback action={action}/>
      </Card>
      <section className="section transaction-history"><h2>Riwayat koreksi</h2><LoadState data={audits}/>
        {audits.data?.length === 0 && <Message>Belum ada koreksi.</Message>}
        <div className="row-list">{audits.data?.map((row) => <Card key={row.id} className="record"><div className="flex justify-between gap-2"><strong>{transactionLabels[row.type]}</strong><Pill>{row.author}</Pill></div>
          <small>{row.created_at}</small><p className="text-sm">{row.reason}</p>
          {Object.entries(row.after).map(([key, value]) => <small key={key}>{correctionFields[key as CorrectionField] ?? key} · {row.before[key]} → {value}</small>)}
        </Card>)}</div>
      </section>
    </div>
  </Page>;
}

export function BackupPage() {
  const { clear } = useAuth();
  const backup = useAction();
  const restore = useAction();
  return <Page title="Backup data" detail="Cadangkan atau pulihkan data operasional.">
    <div className="settings-layout">
      <Card className="form"><h2>Cadangkan data</h2><p className="muted text-sm">Cadangan memuat akun dan catatan operasional dalam berkas terenkripsi.</p>
        <button className="btn primary justify-self-start" disabled={backup.busy} onClick={() => void backup.run(() => download('/backup', 'ayam-baghdad-backup.baghdad'))}>Unduh cadangan</button>
        <Feedback action={backup}/>
      </Card>
      <Card>
        <form className="form" onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          void restore.run(async () => {
            await apiClient('/backup/restore', { method: 'POST', body: form });
            clear();
          });
        }}>
          <h2>Pulihkan data</h2>
          <Message tone="warning">Pemulihan mengganti seluruh data operasional dan mengakhiri semua sesi.</Message>
          <Field label="Berkas cadangan"><input type="file" name="file" accept=".baghdad" required/></Field>
          <Field label="Kata sandi pemilik"><input type="password" autoComplete="current-password" name="password" required/></Field>
          <label className="flex items-start gap-2 text-sm"><input name="confirm" value="1" type="checkbox" required className="mt-1"/> Saya setuju mengganti data dengan isi cadangan.</label>
          <button className="btn danger justify-self-start" disabled={restore.busy}>Pulihkan data</button>
          <Feedback action={restore}/>
        </form>
      </Card>
    </div>
  </Page>;
}
