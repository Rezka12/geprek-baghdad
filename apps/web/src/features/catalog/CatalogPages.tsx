import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, Feedback, Field, LoadState, Message, Page, Pill, useAction } from '../../components/ui/Surface';
import { useSync } from '../../app/providers/SyncProvider';
import { apiClient, json } from '../../lib/api-client';
import { roleLabels, type Ingredient, type Menu, type Role, type User } from '../../lib/domain';
import { formatDay, formatJumlah, formatRupiah } from '../../lib/format';
import { useData } from '../../lib/use-data';

export function IngredientsPage() {
  const list = useData<Ingredient[]>('/ingredients', true);
  const [editing, setEditing] = useState<Ingredient | null>(null);
  const [formKey, setFormKey] = useState(0);
  const { online } = useSync();
  const action = useAction();
  const edit = (item: Ingredient | null) => { setEditing(item); setFormKey((value) => value + 1); };

  return <Page title="Kelola bahan" detail="Daftar tetap bisa dibaca dari cache saat offline. Menambah atau mengubah bahan butuh koneksi. Bahan dibeli harian, tanpa stok lintas hari.">
    <LoadState data={list}/>
    <div className="catalog-layout">
      <section className="section"><h2>Daftar bahan</h2>
        {list.data?.length === 0 && <Message>Belum ada data bahan.</Message>}
        {list.data?.map((item) => <Card className="choice-row" key={item.id}>
          <span><span className="title-pill"><strong>{item.name}</strong><Pill tone={item.active ? 'success' : 'neutral'}>{item.active ? 'Aktif' : 'Nonaktif'}</Pill></span>
            <small className="muted">{item.unit} · {item.active ? 'dibeli harian' : 'tidak dipakai lagi'} · kelipatan beli {formatJumlah(item.purchase_step)}</small></span>
          <button className="btn outline compact" disabled={!online} onClick={() => edit(item)}>Ubah</button>
        </Card>)}
      </section>
      <Card className="form-surface">
        <form className="form" key={formKey} onSubmit={(event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          void action.run(async () => {
            await apiClient('/ingredients' + (editing ? '/' + editing.id : ''), json(editing ? 'PUT' : 'POST', {
              name: values.get('name'), unit: values.get('unit'), purchase_step: Number(values.get('step')), active: values.has('active'),
            }));
            edit(null); list.reload(); return 'Data bahan tersimpan.';
          });
        }}>
          <h2>{editing ? 'Ubah bahan' : 'Tambah bahan'}</h2>
          <Field label="Nama bahan"><input name="name" required maxLength={120} defaultValue={editing?.name}/></Field>
          <div className="pair">
            <Field label="Satuan"><input name="unit" required maxLength={30} defaultValue={editing?.unit} placeholder="kg, gram, liter"/></Field>
            <Field label="Kelipatan pembelian"><input name="step" type="number" inputMode="decimal" min="0.001" step="0.001" required defaultValue={editing?.purchase_step ?? 1}/></Field>
          </div>
          <label className="flex items-center gap-2 text-sm"><input name="active" type="checkbox" defaultChecked={editing ? !!editing.active : true}/> Bahan aktif</label>
          <div className="form-actions"><button className="btn primary" disabled={action.busy || !online}>Simpan</button>
            {editing && <button className="btn secondary" type="button" onClick={() => edit(null)}>Batal</button>}</div>
        </form>
        <Feedback action={action}/>
      </Card>
    </div>
  </Page>;
}

type RecipeDraft = { key: number; ingredient: string; quantity: string };

export function MenusPage() {
  const menus = useData<Menu[]>('/menus');
  const materials = useData<Ingredient[]>('/ingredients', true);
  const [editing, setEditing] = useState<Menu | null>(null);
  const [recipe, setRecipe] = useState<RecipeDraft[]>([]);
  const [formKey, setFormKey] = useState(0);
  const action = useAction();
  const edit = (item: Menu | null) => {
    setEditing(item);
    setRecipe(item?.recipe.map((row, key) => ({ key, ingredient: String(row.ingredient_id), quantity: String(row.quantity) })) ?? []);
    setFormKey((value) => value + 1);
  };
  const change = (key: number, field: 'ingredient' | 'quantity', value: string) =>
    setRecipe((items) => items.map((item) => item.key === key ? { ...item, [field]: value } : item));

  return <Page title="Menu & resep" detail="Takaran bahan per potong dan biaya bahan per potong. Belum termasuk tenaga kerja dan overhead.">
    <LoadState data={menus}/><LoadState data={materials}/>
    <div className="catalog-layout">
      <section className="section"><h2>Daftar menu</h2>
        {menus.data?.length === 0 && <Message>Belum ada menu.</Message>}
        {menus.data?.map((item) => <Card className="choice-row" key={item.id}>
          <span><span className="title-pill"><strong>{item.name}</strong><Pill tone={item.active ? 'success' : 'neutral'}>{item.active ? 'Aktif' : 'Nonaktif'}</Pill></span>
            <small className="muted">{item.cost == null ? 'Biaya belum lengkap' : 'Biaya bahan ' + formatRupiah(item.cost) + '/potong'} · {item.recipe.length} bahan{!item.recipe_validated && ' · resep belum divalidasi'}</small></span>
          <button className="btn outline compact" onClick={() => edit(item)}>Ubah</button>
        </Card>)}
        <Link className="btn outline" to="/biaya-per-porsi">Lihat biaya per porsi</Link>
      </section>
      <Card className="form-surface">
        <form key={formKey} className="form" onSubmit={(event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          void action.run(async () => {
            await apiClient('/menus' + (editing ? '/' + editing.id : ''), json(editing ? 'PUT' : 'POST', {
              name: values.get('name'), description: values.get('description') || null,
              active: values.has('active'), recipe_validated: values.has('validated'),
              recipe: recipe.map((row) => ({ ingredient_id: Number(row.ingredient), quantity: Number(row.quantity) })),
            }));
            edit(null); menus.reload(); return 'Menu dan resep tersimpan.';
          });
        }}>
          <h2>{editing ? 'Resep: ' + editing.name : 'Tambah menu'}</h2>
          <Field label="Nama menu"><input name="name" required maxLength={120} defaultValue={editing?.name}/></Field>
          <Field label="Deskripsi (opsional)"><input name="description" maxLength={200} defaultValue={editing?.description ?? ''}/></Field>
          <label className="flex items-center gap-2 text-sm"><input name="active" type="checkbox" defaultChecked={editing ? Boolean(editing.active) : true}/> Menu aktif</label>
          <h3>Takaran per potong</h3>
          {recipe.map((row) => <div key={row.key} className="form form-line">
            <div className="pair">
              <Field label="Bahan"><select required value={row.ingredient} onChange={(event) => change(row.key, 'ingredient', event.target.value)}>
                <option value="">Pilih bahan</option>{materials.data?.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.unit})</option>)}
              </select></Field>
              <Field label="Takaran"><input type="number" required min="0.001" step="0.001" inputMode="decimal" value={row.quantity} onChange={(event) => change(row.key, 'quantity', event.target.value)}/></Field>
            </div>
            <button type="button" className="btn link" onClick={() => setRecipe((items) => items.filter((item) => item.key !== row.key))}>Hapus bahan</button>
          </div>)}
          <button type="button" className="btn secondary justify-self-start" disabled={!materials.data?.length} onClick={() =>
            setRecipe((items) => [...items, { key: Math.max(0, ...items.map((item) => item.key)) + 1, ingredient: '', quantity: '' }])}>Tambah bahan resep</button>
          <label className="flex items-center gap-2 text-sm"><input name="validated" type="checkbox" defaultChecked={Boolean(editing?.recipe_validated)}/> Takaran resep sudah divalidasi</label>
          <div className="form-actions"><button className="btn primary" disabled={action.busy}>Simpan</button>
            {editing && <button type="button" className="btn secondary" onClick={() => edit(null)}>Batal</button>}</div>
        </form>
        <Feedback action={action}/>
      </Card>
    </div>
  </Page>;
}

export function UsersPage() {
  const list = useData<User[]>('/users');
  const [editing, setEditing] = useState<User | null>(null);
  const [formKey, setFormKey] = useState(0);
  const action = useAction();
  const edit = (item: User | null) => { setEditing(item); setFormKey((value) => value + 1); };
  return <Page title="Kelola pengguna" detail="Atur akun Pemilik, Petugas Dapur, dan Petugas Toko.">
    <LoadState data={list}/>
    <div className="catalog-layout">
      <section className="section"><h2>Daftar pengguna</h2>
        {list.data?.length === 0 && <Message>Belum ada akun pengguna.</Message>}
        <div className="row-list catalog-list">{list.data?.map((user) => <Card className="record" key={user.id}>
          <div className="flex justify-between gap-2"><strong>{user.name}</strong><Pill tone={user.active ? 'success' : 'neutral'}>{user.active ? 'Aktif' : 'Nonaktif'}</Pill></div>
          <small>{roleLabels[user.role]} · username {user.username}</small><button className="btn secondary compact justify-self-start" onClick={() => edit(user)}>Ubah</button>
        </Card>)}</div>
      </section>
      <Card className="form-surface">
        <form key={formKey} className="form" onSubmit={(event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          void action.run(async () => {
            await apiClient('/users' + (editing ? '/' + editing.id : ''), json(editing ? 'PUT' : 'POST', {
              name: values.get('name'), username: values.get('username'), password: values.get('password') || null,
              role: values.get('role'), active: values.has('active'),
            }));
            edit(null); list.reload(); return 'Akun pengguna tersimpan.';
          });
        }}>
          <h2>{editing ? 'Ubah pengguna' : 'Tambah pengguna'}</h2>
          <Field label="Nama"><input name="name" required maxLength={120} defaultValue={editing?.name}/></Field>
          <Field label="Username"><input name="username" required maxLength={50} pattern="[A-Za-z0-9_\-]+" title="Huruf, angka, garis bawah, atau tanda minus" autoCapitalize="none" defaultValue={editing?.username}/></Field>
          <Field label={editing ? 'Password baru (opsional)' : 'Password (minimal 10 karakter)'}>
            <input name="password" type="password" required={!editing} minLength={10} maxLength={72} autoComplete="new-password"/>
          </Field>
          <Field label="Peran"><select name="role" defaultValue={editing?.role ?? 'kasir' satisfies Role}>{Object.entries(roleLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></Field>
          <label className="flex items-center gap-2 text-sm"><input name="active" type="checkbox" defaultChecked={editing?.active ?? true}/> Akun aktif</label>
          <div className="form-actions"><button className="btn primary" disabled={action.busy}>Simpan</button>
            {editing && <button className="btn secondary" type="button" onClick={() => edit(null)}>Batal</button>}</div>
        </form>
        <Feedback action={action}/>
      </Card>
    </div>
  </Page>;
}

export function CostPage() {
  const menus = useData<Menu[]>('/menus');
  const [id, setId] = useState('');
  const list = menus.data?.filter((item) => item.active) ?? [];
  const menu = list.find((item) => String(item.id) === id) ?? list[0];
  const rows = menu?.recipe.map((row) => ({ ...row, cost: row.unit_price == null ? null : Number(row.quantity) * row.unit_price })) ?? [];
  const missing = rows.filter((row) => row.cost == null);
  const total = rows.reduce((sum, row) => sum + (row.cost ?? 0), 0);
  return <Page title="Biaya per porsi" detail="Biaya bahan per potong = takaran resep × harga beli terakhir per satuan. Belum termasuk tenaga kerja dan overhead.">
    <LoadState data={menus}/>
    {menu && <>
      <Field label="Menu"><select value={String(menu.id)} onChange={(event) => setId(event.target.value)}>
        {list.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
      <section className="section"><h2>Bahan per potong</h2>
        <p className="muted text-sm">Takaran resep × harga beli terakhir per satuan.</p>
        {rows.length === 0 ? <Message>Resep menu ini belum diisi. <Link className="underline" to="/menu-resep">Isi di Menu & resep</Link>.</Message>
          : <Card className="rows">{rows.map((row) => <div className="row-between" key={row.ingredient_id}>
            <div><strong>{row.name}</strong><small className="muted block">{formatJumlah(row.quantity)} {row.unit} × {row.unit_price == null ? 'harga belum ada' : formatRupiah(row.unit_price) + (row.price_date ? ' (beli ' + formatDay(row.price_date) + ')' : '')}</small></div>
            <strong>{row.cost == null ? '–' : formatRupiah(row.cost)}</strong>
          </div>)}</Card>}
      </section>
      {rows.length > 0 && <div className="total-box"><span>Total biaya bahan per potong</span><strong>{formatRupiah(total)}{missing.length > 0 && '*'}</strong>
        {missing.length > 0 && <small>*Sementara, belum termasuk {missing.map((row) => row.name?.toLowerCase()).join(', ')}. Total final muncul setelah semua bahan punya takaran dan harga beli.</small>}</div>}
      {missing.length > 0 && <Message tone="warning">Resep atau harga belum lengkap: {missing.map((row) => row.name).join(', ')} belum punya harga beli terakhir. Catat pembeliannya untuk melengkapi.</Message>}
      {!menu.recipe_validated && <Message tone="warning">Takaran resep menu ini belum divalidasi.</Message>}
    </>}
    {menus.data && list.length === 0 && <Message>Belum ada menu aktif.</Message>}
  </Page>;
}
