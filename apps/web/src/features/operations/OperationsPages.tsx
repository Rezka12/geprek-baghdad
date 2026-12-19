import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useSync } from '../../app/providers/SyncProvider';
import { Card, Feedback, Field, LoadState, Message, Page, Pill, useAction } from '../../components/ui/Surface';
import { SalesGroups } from '../dashboard/pages/DashboardPage';
import { dateOffset, dateTimeNow, formatDate, formatDay, formatJumlah, formatRupiah, formatSigned, formatTime, splitDateTime, timeNow } from '../../lib/format';
import {
  ALL_CHICKEN, sessions, transactionLabels, wasteReasons,
  type Ingredient, type Menu, type Session, type Stock, type Summary, type Transaction, type TransactionInput, type TransactionType,
} from '../../lib/domain';
import { useData } from '../../lib/use-data';

type Line = { key: number; ingredient: string; quantity: string; price: string };
const newLine = (key: number): Line => ({ key, ingredient: '', quantity: '', price: '' });
const nextKey = (lines: Line[]) => Math.max(0, ...lines.map((line) => line.key)) + 1;

/** Transaksi yang masih menunggu di perangkat, ditampilkan di atas riwayat. */
function usePendingRows(type: TransactionType) {
  const { batches } = useSync();
  return batches.filter((batch) => !batch.error).flatMap((batch) => batch.items).filter((item) => item.type === type);
}

function History({ type, title = 'Riwayat', render }: { type: TransactionType; title?: string; render: (row: Transaction) => ReactNode }) {
  const history = useData<Transaction[]>('/transactions?type=' + type);
  const pending = usePendingRows(type);
  return <section className="section">
    <h2>{title}</h2>
    <LoadState data={history}/>
    {pending.map((item) => <Card className="record" key={item.id}>
      <div className="record-head"><strong>{transactionLabels[type]} · {formatDay(item.date)}{item.time && ', ' + formatTime(item.time)}</strong><Pill tone="warning">Menunggu sync</Pill></div>
      <small>Tersimpan di perangkat, dikirim otomatis saat online.</small>
    </Card>)}
    {history.data?.length === 0 && !pending.length && <Message>Belum ada catatan.</Message>}
    {history.data?.map((row) => <Card className="record" key={row.id}>{render(row)}</Card>)}
  </section>;
}

function when(row: Transaction) {
  return formatDay(row.date) + (row.time ? ', ' + formatTime(row.time) : '');
}

function Status({ row }: { row: Transaction }) {
  return row.corrects_id ? <Pill tone="warning">Koreksi</Pill> : <Pill tone="success">Tercatat</Pill>;
}

function useMaterials() {
  const materials = useData<Ingredient[]>('/ingredients', true);
  return { materials, active: materials.data?.filter((item) => item.active) ?? [] };
}

/** Pembelian per bahan pada tanggal tertentu, untuk keterangan "Dibeli hari ini". */
function useBought(date: string) {
  const stock = useData<Stock[]>('/inventory?date=' + date, true);
  return (id: number) => stock.data?.find((item) => item.id === id);
}

function NoMaterials({ show }: { show: boolean }) {
  return show ? <Message>Belum ada bahan aktif. <Link className="underline" to="/bahan">Kelola bahan</Link>.</Message> : null;
}

export function PurchasePage() {
  const [moment, setMoment] = useState(dateTimeNow());
  const [place, setPlace] = useState('');
  const [lines, setLines] = useState<Line[]>([newLine(1)]);
  const { materials, active } = useMaterials();
  const { submit } = useSync();
  const action = useAction();
  const change = (key: number, field: keyof Omit<Line, 'key'>, value: string) => setLines((items) => items.map((item) => item.key === key ? { ...item, [field]: value } : item));

  return <Page title="Pembelian bahan">
    <LoadState data={materials}/>
    <Feedback action={action}/>
    <Card>
      <form className="form" onSubmit={(event) => {
        event.preventDefault();
        const { date, time } = splitDateTime(moment);
        void action.run(async () => {
          const result = await submit(lines.map((line) => ({ type: 'receipt', date, time, place: place || undefined,
            ingredient_id: Number(line.ingredient), quantity: Number(line.quantity), unit_price: Number(line.price) })));
          setLines([newLine(1)]); setPlace('');
          return result;
        });
      }}>
        <h2>Catat pembelian</h2>
        <Field label="Tanggal & waktu beli"><input type="datetime-local" required max={dateOffset() + 'T23:59'} value={moment} onChange={(event) => setMoment(event.target.value)}/></Field>
        <Field label="Tempat beli (opsional)"><input maxLength={100} value={place} onChange={(event) => setPlace(event.target.value)}/></Field>
        <NoMaterials show={!active.length && !materials.loading}/>
        <fieldset className="line-group"><legend>Bahan dibeli</legend>
          {lines.map((line, index) => {
            const material = active.find((item) => item.id === Number(line.ingredient));
            return <div className="line" key={line.key}>
              <Field label={'Bahan ' + (index + 1)}><select required value={line.ingredient} onChange={(event) => change(line.key, 'ingredient', event.target.value)}>
                <option value="">Pilih bahan</option>{active.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select></Field>
              <div className="pair">
                <Field label={'Jumlah' + (material ? ' (' + material.unit + ')' : '')}><input required type="number" inputMode="decimal" step="0.001" min="0.001" value={line.quantity} onChange={(event) => change(line.key, 'quantity', event.target.value)}/></Field>
                <Field label="Harga per satuan (Rp)"><input required type="number" inputMode="decimal" step="0.01" min="0" value={line.price} onChange={(event) => change(line.key, 'price', event.target.value)}/></Field>
              </div>
              {line.quantity && line.price && <small className="muted">Subtotal {formatRupiah(Number(line.quantity) * Number(line.price))}</small>}
              {lines.length > 1 && <button type="button" className="btn outline compact" onClick={() => setLines((items) => items.filter((item) => item.key !== line.key))}>Hapus</button>}
            </div>;
          })}
          <button type="button" className="btn outline" disabled={!active.length} onClick={() => setLines((items) => [...items, newLine(nextKey(items))])}>+ Tambah bahan</button>
        </fieldset>
        <div><button className="btn primary" disabled={action.busy || !active.length}>Simpan</button></div>
      </form>
    </Card>
    <History type="receipt" title="Riwayat pembelian" render={(row) => <>
      <div className="record-head"><strong>{row.ingredient}: {formatSigned(Number(row.quantity))} {row.unit}</strong><Status row={row}/></div>
      <small>{when(row)}{row.place && ' · ' + row.place} · {row.author}</small>
      <small>{formatRupiah(Number(row.unit_price))}/{row.unit} · total {formatRupiah(Number(row.quantity) * Number(row.unit_price))}</small>
    </>}/>
  </Page>;
}

export function UsagePage() {
  const [moment, setMoment] = useState(dateTimeNow());
  const [session, setSession] = useState<Session>(Number(timeNow().slice(0, 2)) < 11 ? 'pagi' : Number(timeNow().slice(0, 2)) < 15 ? 'siang' : 'sore');
  const [lines, setLines] = useState<Line[]>([newLine(1)]);
  const { materials, active } = useMaterials();
  const bought = useBought(splitDateTime(moment).date);
  const { submit } = useSync();
  const action = useAction();
  const change = (key: number, field: keyof Omit<Line, 'key'>, value: string) => setLines((items) => items.map((item) => item.key === key ? { ...item, [field]: value } : item));

  return <Page title="Pemakaian bahan">
    <LoadState data={materials}/>
    <Feedback action={action}/>
    <Card>
      <form className="form" onSubmit={(event) => {
        event.preventDefault();
        const { date, time } = splitDateTime(moment);
        void action.run(async () => {
          const result = await submit(lines.map((line) => ({ type: 'usage', date, time, session, ingredient_id: Number(line.ingredient), quantity: Number(line.quantity) })));
          setLines([newLine(1)]);
          return result;
        });
      }}>
        <h2>Catat pemakaian sesi produksi</h2>
        <Field label="Waktu produksi"><input type="datetime-local" required max={dateOffset() + 'T23:59'} value={moment} onChange={(event) => setMoment(event.target.value)}/></Field>
        <Field label="Sesi produksi"><select value={session} onChange={(event) => setSession(event.target.value as Session)}>
          {Object.entries(sessions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></Field>
        <NoMaterials show={!active.length && !materials.loading}/>
        <fieldset className="line-group"><legend>Bahan dipakai</legend>
          {lines.map((line, index) => {
            const material = active.find((item) => item.id === Number(line.ingredient));
            const stock = material && bought(material.id);
            return <div className="line" key={line.key}>
              <Field label={'Bahan ' + (index + 1)}><select required value={line.ingredient} onChange={(event) => change(line.key, 'ingredient', event.target.value)}>
                <option value="">Pilih bahan</option>{active.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select></Field>
              {material && <small className="muted">Dibeli hari ini: {formatJumlah(stock?.received ?? 0)} {material.unit}</small>}
              <div className="half"><Field label={'Jumlah' + (material ? ' (' + material.unit + ')' : '')}><input required type="number" inputMode="decimal" step="0.001" min="0.001" value={line.quantity} onChange={(event) => change(line.key, 'quantity', event.target.value)}/></Field></div>
              {lines.length > 1 && <button type="button" className="btn outline compact" onClick={() => setLines((items) => items.filter((item) => item.key !== line.key))}>Hapus</button>}
            </div>;
          })}
          <button type="button" className="btn outline" disabled={!active.length} onClick={() => setLines((items) => [...items, newLine(nextKey(items))])}>+ Tambah bahan</button>
        </fieldset>
        <div><button className="btn primary" disabled={action.busy || !active.length}>Simpan</button></div>
      </form>
    </Card>
    <History type="usage" render={(row) => <>
      <div className="record-head"><strong>{row.ingredient}: {formatSigned(Number(row.quantity))} {row.unit}</strong><Status row={row}/></div>
      <small>{when(row)}{row.session && ' · sesi ' + row.session} · {row.author}</small>
    </>}/>
  </Page>;
}

export function WastePage() {
  const [moment, setMoment] = useState(dateTimeNow());
  const [ingredient, setIngredient] = useState('');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('rusak');
  const [note, setNote] = useState('');
  const { materials, active } = useMaterials();
  const bought = useBought(splitDateTime(moment).date);
  const { submit } = useSync();
  const action = useAction();
  const material = active.find((item) => item.id === Number(ingredient));

  return <Page title="Bahan terbuang">
    <LoadState data={materials}/>
    <Feedback action={action}/>
    <Card>
      <form className="form" onSubmit={(event) => {
        event.preventDefault();
        const { date, time } = splitDateTime(moment);
        void action.run(async () => {
          const result = await submit([{ type: 'waste', date, time, ingredient_id: Number(ingredient), quantity: Number(quantity), reason, note: note || undefined }]);
          setQuantity(''); setNote('');
          return result;
        });
      }}>
        <h2>Catat bahan terbuang</h2>
        <Field label="Waktu"><input type="datetime-local" required max={dateOffset() + 'T23:59'} value={moment} onChange={(event) => setMoment(event.target.value)}/></Field>
        <NoMaterials show={!active.length && !materials.loading}/>
        <Field label="Bahan"><select required value={ingredient} onChange={(event) => setIngredient(event.target.value)}>
          <option value="">Pilih bahan</option>{active.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></Field>
        {material && <small className="muted">Dibeli hari ini: {formatJumlah(bought(material.id)?.received ?? 0)} {material.unit}</small>}
        <Field label={'Jumlah terbuang' + (material ? ' (' + material.unit + ')' : '')}><input required type="number" inputMode="decimal" step="0.001" min="0.001" value={quantity} onChange={(event) => setQuantity(event.target.value)}/></Field>
        <div className="field"><span>Alasan</span>
          <div className="chips" role="radiogroup" aria-label="Alasan">{Object.entries(wasteReasons).map(([value, label]) =>
            <button type="button" key={value} role="radio" aria-checked={reason === value} className={'chip' + (reason === value ? ' active' : '')} onClick={() => setReason(value)}>{label}</button>)}
          </div>
          <small className="muted">Pilih Lainnya bila alasannya tidak ada di daftar, lalu isi catatan.</small>
        </div>
        {reason === 'lainnya' && <Field label="Catatan"><textarea required maxLength={500} value={note} onChange={(event) => setNote(event.target.value)}/></Field>}
        <div><button className="btn primary" disabled={action.busy || !active.length}>Simpan</button></div>
      </form>
    </Card>
    <History type="waste" render={(row) => <>
      <div className="record-head"><strong>{row.ingredient}: {formatSigned(Number(row.quantity))} {row.unit}</strong><Status row={row}/></div>
      <small>{when(row)} · {wasteReasons[row.reason ?? ''] ?? row.reason} · {row.author}</small>
      {row.note && !row.corrects_id && <small>{row.note}</small>}
    </>}/>
  </Page>;
}

export function CountPage() {
  const [moment, setMoment] = useState(dateTimeNow());
  const [values, setValues] = useState<Record<number, string>>({});
  const [note, setNote] = useState('');
  const { date, time } = splitDateTime(moment);
  const stock = useData<Stock[]>('/inventory?date=' + date, true);
  const { submit } = useSync();
  const action = useAction();
  const rows = stock.data?.filter((item) => item.active) ?? [];
  const filled = rows.filter((item) => values[item.id] !== undefined && values[item.id] !== '');

  return <Page title="Pemeriksaan fisik">
    <LoadState data={stock}/>
    <Feedback action={action}/>
    <Card>
      <form className="form" onSubmit={(event) => {
        event.preventDefault();
        void action.run(async () => {
          const result = await submit(filled.map((item) => ({ type: 'count', date, time, ingredient_id: item.id, quantity: Number(values[item.id]), note: note || undefined })));
          setValues({}); setNote(''); stock.reload();
          return result;
        });
      }}>
        <h2>Sisa bahan hari ini</h2>
        <p className="muted text-sm">Isi sisa fisik bahan di akhir hari. Selisih = sisa fisik − sisa tercatat, tampil per bahan.</p>
        <Field label="Waktu pemeriksaan"><input type="datetime-local" required max={dateOffset() + 'T23:59'} value={moment} onChange={(event) => setMoment(event.target.value)}/></Field>
        {rows.length === 0 && !stock.loading && <Message>Belum ada bahan aktif.</Message>}
        <div className="count-list">{rows.map((item) => {
          const value = values[item.id];
          const difference = value !== undefined && value !== '' ? Number(value) - item.expected : null;
          return <label className="count-row" key={item.id}>
            <span><strong>{item.name}</strong>
              <small className="muted">Sisa menurut catatan: {formatJumlah(item.expected)} {item.unit}</small>
              {difference !== null && <small className={difference === 0 ? 'diff zero' : 'diff'}>Selisih: {formatSigned(Math.round(difference * 1000) / 1000)} {item.unit}</small>}
            </span>
            <input className="control text-right" type="number" inputMode="decimal" step="0.001" min="0" value={value ?? ''}
              onChange={(event) => setValues((old) => ({ ...old, [item.id]: event.target.value }))}/>
          </label>;
        })}</div>
        <Field label="Catatan selisih (opsional)"><textarea maxLength={500} value={note} onChange={(event) => setNote(event.target.value)}/></Field>
        <div><button className="btn primary" disabled={action.busy || !filled.length}>Simpan</button></div>
      </form>
    </Card>
    <History type="count" render={(row) => <>
      <div className="record-head"><strong>{row.ingredient}</strong><Pill tone="success">Tercatat</Pill></div>
      <small>{when(row)} · {row.author}</small>
      <small>Fisik {formatJumlah(row.quantity ?? 0)} · tercatat {formatJumlah(row.expected_quantity ?? 0)} {row.unit} · selisih {formatSigned(Math.round((Number(row.quantity) - Number(row.expected_quantity)) * 1000) / 1000)} {row.unit}</small>
    </>}/>
  </Page>;
}

export function SalesPage() {
  const [date, setDate] = useState(dateOffset());
  const [session, setSession] = useState<Session>(Number(timeNow().slice(0, 2)) < 12 ? 'pagi' : 'siang');
  const [portions, setPortions] = useState<Record<number, string>>({});
  const menus = useData<Pick<Menu, 'id' | 'name' | 'description'>[]>('/sales-menus', true);
  const history = useData<Transaction[]>('/transactions?type=sale');
  const { submit } = useSync();
  const action = useAction();
  const total = Object.values(portions).reduce((sum, amount) => sum + (Number(amount) || 0), 0);

  return <Page title="Penjualan" detail="Catat jumlah ayam terjual per varian sambal. Penjualan tidak mengurangi stok bahan.">
    <LoadState data={menus}/>
    <Feedback action={action}/>
    {menus.data?.length === 0 && <Message>Belum ada varian aktif. Pemilik dapat menambahkannya di Menu & resep.</Message>}
    <Card>
      <form className="form" onSubmit={(event) => {
        event.preventDefault();
        const items: Omit<TransactionInput, 'id'>[] = Object.entries(portions).filter((entry) => Number(entry[1]) > 0)
          .map(([id, quantity]) => ({ type: 'sale', date, session, time: date === dateOffset() ? timeNow() : undefined, menu_id: Number(id), quantity: Number(quantity) }));
        if (!items.length) return;
        void action.run(async () => { const result = await submit(items); setPortions({}); history.reload(); return result; });
      }}>
        <h2>Ayam terjual</h2>
        <div className="pair">
          <Field label="Tanggal"><input type="date" required max={dateOffset()} value={date} onChange={(event) => setDate(event.target.value)}/></Field>
          <Field label="Sesi"><select value={session} onChange={(event) => setSession(event.target.value as Session)}>
            {Object.entries(sessions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></Field>
        </div>
        {menus.data?.map((item) => <label className="numeric-row" key={item.id}><span><strong>{item.name}</strong>{item.description && <small className="muted block">{item.description}</small>}</span>
          <input className="control text-right" type="number" min="0" max="999999" step="1" inputMode="numeric" value={portions[item.id] ?? ''} placeholder="0"
            onChange={(event) => setPortions((old) => ({ ...old, [item.id]: event.target.value }))}/>
        </label>)}
        <div className="total-row"><span>Total ayam</span><strong>{formatJumlah(total)} potong</strong></div>
        <div><button className="btn primary" disabled={action.busy || total === 0}>Simpan</button></div>
      </form>
    </Card>
    <section className="section"><h2>Riwayat</h2>
      <LoadState data={history}/>
      <SalesGroups rows={history.data ?? []} showDate/>
      {history.data?.length === 0 && <Message>Belum ada penjualan.</Message>}
    </section>
  </Page>;
}

export function SoldOutPage() {
  const today = dateOffset();
  const menus = useData<Pick<Menu, 'id' | 'name'>[]>('/sales-menus', true);
  const summary = useData<Summary>('/dashboard?date=' + today, true);
  const history = useData<Transaction[]>('/transactions?type=sold_out');
  const { submit } = useSync();
  const action = useAction();
  const pending = usePendingRows('sold_out').filter((item) => item.date === today);
  const items = [{ id: null as number | null, name: ALL_CHICKEN }, ...(menus.data ?? []).map((item) => ({ id: item.id as number | null, name: item.name }))];
  const status = (id: number | null) => summary.data?.sold_out?.find((row) => (row.menu_id ?? null) === id)
    ?? (pending.find((row) => (row.menu_id ?? null) === id) ? { time: pending.find((row) => (row.menu_id ?? null) === id)!.sold_out_at!, author: undefined, pending: true } : undefined);

  return <Page title="Laporkan Stok Habis" detail="Catat waktu ayam atau varian sambal habis. Pemilik memakai data ini untuk mengevaluasi daftar belanja besok.">
    <LoadState data={menus}/>
    <Feedback action={action}/>
    <Card className="choice-list">{items.map((item) => {
      const done = status(item.id);
      return <div className="choice-row" key={item.id ?? 'all'}>
        <span><strong>{item.name}</strong>
          <small className="muted">{done ? 'Habis sejak ' + formatTime(done.time) + (done.author ? ' · dicatat ' + done.author.split(' ')[0] : ' · menunggu sync') : 'Tersedia'}</small></span>
        {done ? <Pill tone="warning">Habis</Pill>
          : <button type="button" className="btn outline" disabled={action.busy} onClick={() => void action.run(async () => {
            const result = await submit([{ type: 'sold_out', date: today, menu_id: item.id, sold_out_at: timeNow() }]);
            summary.reload(); history.reload();
            return result;
          })}>Catat habis</button>}
      </div>;
    })}</Card>
    <section className="section"><h2>Riwayat</h2>
      <LoadState data={history}/>
      {history.data?.length === 0 && <Message>Belum ada laporan stok habis.</Message>}
      {history.data?.map((row) => <Card className="record" key={row.id}>
        <div className="record-head"><strong>{row.menu ?? ALL_CHICKEN}</strong><Pill tone="success">Tercatat</Pill></div>
        <small>{row.date === today ? 'Hari ini' : formatDate(row.date)} · {formatTime(row.sold_out_at ?? '')} · dicatat {row.author}</small>
      </Card>)}
    </section>
  </Page>;
}

export function SyncPage() {
  const sync = useSync();
  const action = useAction();
  const pending = sync.batches.filter((batch) => !batch.error).reduce((count, batch) => count + batch.items.length, 0);
  const rejected = sync.batches.filter((batch) => batch.error);
  return <Page title="Sinkronisasi">
    <Card className="form">
      <dl className="sync-facts">
        <div><dt>Koneksi:</dt><dd>{sync.online ? 'online' : 'offline'}</dd></div>
        <div><dt>Belum terkirim:</dt><dd>{pending}</dd></div>
        <div><dt>Terakhir sinkron:</dt><dd>{sync.lastSync ? sync.lastSync.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' }) : 'belum ada di sesi ini'}</dd></div>
      </dl>
      <div><button className="btn primary" disabled={sync.busy || !sync.online} onClick={() => void sync.run()}>{sync.busy ? 'Menyinkronkan…' : 'Sinkronkan sekarang'}</button></div>
    </Card>
    {sync.issue && <Message tone="warning">{sync.issue}</Message>}
    <Feedback action={action}/>
    {rejected.length > 0 && <section className="section"><h2>Ditolak server ({rejected.length})</h2>
      {rejected.map((batch) => <Card className="record" key={batch.id}>
        <div className="record-head"><strong>{transactionLabels[batch.items[0].type]}</strong><Pill tone="error">Ditolak</Pill></div>
        <small>Waktu kejadian: {formatDate(batch.items[0].date)}{batch.items[0].time && ', ' + formatTime(batch.items[0].time)}</small>
        <p className="message error">Alasan: {batch.error}</p>
        <div className="form-actions">
          <button className="btn outline" disabled={action.busy || !sync.online} onClick={() => void action.run(async () => { await sync.retry(batch); return 'Transaksi dikirim ulang.'; })}>Kirim ulang</button>
          <button className="btn outline" disabled={action.busy} onClick={() => {
            if (window.confirm('Hapus transaksi yang ditolak dari perangkat?')) void action.run(async () => { await sync.discard(batch); return 'Transaksi ditolak dihapus dari perangkat.'; });
          }}>Hapus</button>
        </div>
      </Card>)}
    </section>}
    {pending > 0 && <section className="section"><h2>Menunggu dikirim</h2>
      {sync.batches.filter((batch) => !batch.error).map((batch) => <Card className="record" key={batch.id}>
        <div className="record-head"><strong>{transactionLabels[batch.items[0].type]} · {batch.items.length} baris</strong><Pill tone="warning">Menunggu sync</Pill></div>
        <small>{formatDate(batch.items[0].date)}</small>
      </Card>)}
    </section>}
  </Page>;
}
