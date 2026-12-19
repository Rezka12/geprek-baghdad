import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSync } from '../../app/providers/SyncProvider';
import { Card, Feedback, Field, LoadState, Message, Page, Pill, useAction } from '../../components/ui/Surface';
import { dateOffset, formatDate, formatJumlah, formatRupiah, formatTime, timeNow } from '../../lib/format';
import { type Ingredient, type Menu, type Stock, type Transaction, type TransactionInput, type TransactionType, transactionLabels, wasteReasons } from '../../lib/domain';
import { useData } from '../../lib/use-data';

type MaterialType = Exclude<TransactionType, 'sale' | 'sold_out'>;
type Draft = { key: number; ingredient: string; quantity: string; unitPrice: string; reason: string; note: string };
const empty = (key: number): Draft => ({ key, ingredient: '', quantity: '', unitPrice: '', reason: '', note: '' });
const descriptions: Record<MaterialType, string> = {
  receipt: 'Catat bahan yang diterima dan harga beli per satuan.',
  usage: 'Catat pemakaian bahan dalam satu hari operasional.',
  waste: 'Catat bahan yang terbuang dan pilih alasannya.',
  count: 'Bandingkan hasil hitung fisik dengan sisa bahan tercatat.',
};

function TransactionHistory({ type }: { type: TransactionType }) {
  const history = useData<Transaction[]>('/transactions?type=' + type);
  return <section className="section transaction-history">
    <h2>Riwayat {transactionLabels[type].toLowerCase()}</h2>
    <LoadState data={history}/>
    {history.data?.length === 0 && <Message>Belum ada transaksi.</Message>}
    <div className="row-list">{history.data?.map((row) => <Card className="record" key={row.id}>
      <div className="flex items-start justify-between gap-2"><strong>{row.ingredient ?? row.menu}</strong><Pill tone="success">Tercatat</Pill></div>
      <small>{formatDate(row.date)} · {row.author}</small>
      {row.quantity != null && <span>{formatJumlah(row.quantity)} {row.unit ?? 'potong'}{row.unit_price != null && ' · ' + formatRupiah(Number(row.quantity) * Number(row.unit_price))}</span>}
      {row.sold_out_at && <span>Pukul {formatTime(row.sold_out_at)}</span>}
      {row.expected_quantity != null && <small>Tercatat {formatJumlah(row.expected_quantity)} {row.unit} · Selisih {formatJumlah(Number(row.quantity) - Number(row.expected_quantity))} {row.unit}</small>}
      {row.reason && <small>{wasteReasons[row.reason] ?? row.reason}</small>}{row.variant && <small>Sambal {row.variant}</small>}{row.note && <small>{row.note}</small>}
    </Card>)}</div>
  </section>;
}

export function StockEntryPage({ type }: { type: MaterialType }) {
  const [date, setDate] = useState(dateOffset());
  const [lines, setLines] = useState<Draft[]>([empty(1)]);
  const materials = useData<Ingredient[]>('/ingredients', true);
  const stock = useData<Stock[]>(type === 'receipt' ? null : '/inventory?date=' + date, true);
  const { submit } = useSync();
  const action = useAction();
  const active = materials.data?.filter((item) => item.active) ?? [];
  const changed = (key: number, field: Exclude<keyof Draft, 'key'>, value: string) =>
    setLines((items) => items.map((item) => item.key === key ? { ...item, [field]: value } : item));

  return <Page title={transactionLabels[type]} detail={descriptions[type]}>
    <LoadState data={materials}/>
    <div className="entry-layout">
      <Card>
        <form className="form" onSubmit={(event) => {
          event.preventDefault();
          void action.run(async () => {
            const result = await submit(lines.map((line) => ({
              type, date, ingredient_id: Number(line.ingredient), quantity: Number(line.quantity),
              unit_price: type === 'receipt' ? Number(line.unitPrice) : undefined,
              reason: type === 'waste' ? line.reason : undefined, note: line.note || undefined,
            })));
            setLines([empty(1)]);
            return result;
          });
        }}>
          <h2>{type === 'count' ? 'Hasil pemeriksaan' : 'Catat ' + transactionLabels[type].toLowerCase()}</h2>
          <Field label="Tanggal"><input type="date" required max={dateOffset()} value={date} onChange={(event) => setDate(event.target.value)}/></Field>
          {active.length === 0 && !materials.loading && !materials.error && <Message>Belum ada bahan aktif. <Link className="underline" to="/bahan">Kelola bahan</Link>.</Message>}
          {lines.map((line, index) => {
            const material = active.find((item) => item.id === Number(line.ingredient));
            const balance = stock.data?.find((item) => item.id === material?.id)?.expected;
            return <fieldset key={line.key} className="form form-line">
              <legend>{lines.length > 1 ? 'Bahan ' + (index + 1) : 'Rincian bahan'}</legend>
              <Field label="Nama bahan"><select required value={line.ingredient} onChange={(event) => changed(line.key, 'ingredient', event.target.value)}>
                <option value="">Pilih bahan</option>{active.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select></Field>
              <div className={type === 'receipt' ? 'pair' : ''}>
                <Field label={(type === 'count' ? 'Jumlah fisik' : 'Jumlah') + (material ? ' (' + material.unit + ')' : '')}>
                  <input required type="number" inputMode="decimal" step="0.001" min={type === 'count' ? 0 : 0.001} max="999999999" value={line.quantity} onChange={(event) => changed(line.key, 'quantity', event.target.value)}/>
                </Field>
                {type === 'receipt' && <Field label="Harga per satuan (Rp)"><input required type="number" inputMode="decimal" step="0.01" min="0" max="999999999" value={line.unitPrice} onChange={(event) => changed(line.key, 'unitPrice', event.target.value)}/></Field>}
              </div>
              {type === 'receipt' && line.quantity && line.unitPrice && <small className="muted">Subtotal {formatRupiah(Number(line.quantity) * Number(line.unitPrice))}</small>}
              {type === 'count' && balance !== undefined && <div className="total-row"><span>Sisa tercatat {formatJumlah(balance)}</span>{line.quantity !== '' && <strong>Selisih {formatJumlah(Number(line.quantity) - balance)}</strong>}</div>}
              {type === 'usage' && balance !== undefined && Number(line.quantity) > balance && <Message tone="warning">Pemakaian melebihi sisa tercatat ({formatJumlah(balance)} {material?.unit}).</Message>}
              {type === 'waste' && <Field label="Alasan"><select required value={line.reason} onChange={(event) => changed(line.key, 'reason', event.target.value)}>
                <option value="">Pilih alasan</option>{Object.entries(wasteReasons).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
              </select></Field>}
              <Field label="Catatan (opsional)"><textarea maxLength={500} value={line.note} onChange={(event) => changed(line.key, 'note', event.target.value)}/></Field>
              {lines.length > 1 && <button className="btn link" type="button" onClick={() => setLines((items) => items.filter((item) => item.key !== line.key))}>Hapus baris</button>}
            </fieldset>;
          })}
          <div className="form-actions">
            <button type="submit" className="btn primary" disabled={action.busy || !active.length}>Simpan</button>
            <button type="button" className="btn secondary" disabled={!active.length || lines.length >= 50} onClick={() => setLines((items) => [...items, empty(Math.max(...items.map((item) => item.key)) + 1)])}>Tambah bahan</button>
          </div>
          <Feedback action={action}/>
        </form>
      </Card>
      <TransactionHistory type={type}/>
    </div>
  </Page>;
}

export function SalesPage({ soldOut = false }: { soldOut?: boolean }) {
  const [date, setDate] = useState(dateOffset());
  const [portions, setPortions] = useState<Record<number, string>>({});
  const [variant, setVariant] = useState('');
  const [menu, setMenu] = useState('');
  const [time, setTime] = useState(timeNow());
  const menus = useData<Pick<Menu, 'id' | 'name' | 'description'>[]>('/sales-menus', true);
  const { submit } = useSync();
  const action = useAction();
  const type = soldOut ? 'sold_out' : 'sale';
  const total = Object.values(portions).reduce((sum, amount) => sum + (Number(amount) || 0), 0);

  return <Page title={transactionLabels[type]} detail={soldOut ? 'Catat waktu menu habis untuk evaluasi harian.' : 'Catat jumlah potong ayam terjual per menu.'}>
    <LoadState data={menus}/>
    {menus.data?.length === 0 && <Message>Belum ada menu aktif. Pemilik dapat menambah menu melalui Menu & Resep.</Message>}
    <div className="entry-layout">
      <Card>
        <form className="form" onSubmit={(event) => {
          event.preventDefault();
          const items: Omit<TransactionInput, 'id'>[] = soldOut ? [{ type, date, menu_id: Number(menu), sold_out_at: time }]
            : Object.entries(portions).filter((entry) => Number(entry[1]) > 0).map(([id, quantity]) => ({
              type, date, menu_id: Number(id), quantity: Number(quantity), variant: variant || undefined,
            }));
          if (!items.length) return;
          void action.run(async () => {
            const result = await submit(items);
            setPortions({}); setVariant(''); setMenu('');
            return result;
          });
        }}>
          <h2>{soldOut ? 'Catat stok habis' : 'Porsi terjual'}</h2>
          <div className={soldOut ? 'pair' : ''}>
            <Field label="Tanggal"><input type="date" required max={dateOffset()} value={date} onChange={(event) => setDate(event.target.value)}/></Field>
            {soldOut && <Field label="Waktu habis"><input type="time" required value={time} onChange={(event) => setTime(event.target.value)}/></Field>}
          </div>
          {soldOut ? <Field label="Menu"><select value={menu} required onChange={(event) => setMenu(event.target.value)}><option value="">Pilih menu</option>
            {menus.data?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field> : <>
            {menus.data?.map((item) => <label className="numeric-row" key={item.id}><span><strong>{item.name}</strong>{item.description && <small className="muted block">{item.description}</small>}</span>
              <input className="control text-right" type="number" min="0" max="999999" step="1" inputMode="numeric" value={portions[item.id] ?? ''} placeholder="0" onChange={(event) => setPortions((old) => ({ ...old, [item.id]: event.target.value }))}/>
            </label>)}
            <Field label="Varian sambal (opsional)"><input maxLength={100} value={variant} onChange={(event) => setVariant(event.target.value)}/></Field>
            <div className="total-row"><span>Total porsi</span><strong>{formatJumlah(total)} porsi</strong></div>
          </>}
          <div><button className="btn primary" disabled={action.busy || !menus.data?.length || (soldOut ? !menu : total === 0)}>{soldOut ? 'Catat habis' : 'Simpan'}</button></div>
          <Feedback action={action}/>
        </form>
      </Card>
      <TransactionHistory type={type}/>
    </div>
  </Page>;
}

export function InventoryPage() {
  const [date, setDate] = useState(dateOffset());
  const stock = useData<Stock[]>('/inventory?date=' + date, true);
  return <Page title="Persediaan" detail="Sisa bahan tercatat pada hari operasional yang dipilih."
    actions={<div className="filter-field"><Field label="Tanggal"><input type="date" value={date} max={dateOffset()}
      onChange={(event) => { if (event.target.value) setDate(event.target.value); }}/></Field></div>}>
    <LoadState data={stock}/>
    {stock.data?.length === 0 && <Message>Belum ada bahan aktif.</Message>}
    <div className="stock-grid">
      {stock.data?.map((item) => <Card className="record" key={item.id}>
        <div className="flex justify-between gap-2"><strong>{item.name}</strong>
          {item.expected < 0 && <Pill tone="error">Periksa catatan</Pill>}</div>
        <div className="pair mt-1">
          <div><small>Sisa tercatat</small><p>{formatJumlah(item.expected)} {item.unit}</p></div>
          <div><small>Bahan diterima</small><p>{formatJumlah(item.received)} {item.unit}</p></div>
        </div>
        <small>Pemakaian {formatJumlah(item.used)} {item.unit} ({item.source}) · Terbuang {formatJumlah(item.wasted)} {item.unit}</small>
      </Card>)}
    </div>
  </Page>;
}

export function SyncPage() {
  const sync = useSync();
  const action = useAction();
  const pending = sync.batches.filter((batch) => !batch.error).reduce((count, batch) => count + batch.items.length, 0);
  return <Page title="Sinkronisasi" detail="Lihat status transaksi yang tersimpan di perangkat.">
    <Card className="form"><h2>Status sinkronisasi</h2>
      <div className="pair"><div className="stat p-0"><small>Menunggu</small><strong>{pending}</strong></div>
        <div className="stat p-0"><small>Ditolak</small><strong>{sync.batches.filter((batch) => batch.error).length}</strong></div></div>
      <small className="muted">{sync.online ? 'Perangkat online' : 'Perangkat offline'}{sync.lastSync && ' · Terakhir dikirim ' + sync.lastSync.toLocaleTimeString('id-ID')}</small>
      <div><button className="btn primary" disabled={sync.busy || !sync.online} onClick={() => void sync.run()}>{sync.busy ? 'Menyinkronkan…' : 'Sinkronkan sekarang'}</button></div>
    </Card>
    {sync.issue && <Message tone="warning">{sync.issue}</Message>}
    <Feedback action={action}/>
    <div className="row-list">{sync.batches.map((batch) => <Card className="record" key={batch.id}>
      <div className="flex items-start justify-between gap-2"><strong>{transactionLabels[batch.items[0].type]} · {batch.items.length} baris</strong><Pill tone={batch.error ? 'error' : 'warning'}>{batch.error ? 'Ditolak' : 'Menunggu'}</Pill></div>
      <small>{formatDate(batch.items[0].date)}</small>
      {batch.error && <><p className="text-sm">{batch.error}</p><button className="btn danger justify-self-start" disabled={action.busy} onClick={() => {
        if (window.confirm('Hapus transaksi yang ditolak dari perangkat?')) void action.run(async () => { await sync.discard(batch); return 'Transaksi ditolak dihapus dari perangkat.'; });
      }}>Hapus dari antrean</button></>}
    </Card>)}</div>
  </Page>;
}
