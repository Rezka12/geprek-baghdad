import { useState } from 'react';
import { Card, Feedback, Field, LoadState, Message, Page, Pill, useAction } from '../../components/ui/Surface';
import { useSync } from '../../app/providers/SyncProvider';
import { apiClient, json } from '../../lib/api-client';
import { roleLabels, type Ingredient, type Menu, type Role, type User } from '../../lib/domain';
import { formatJumlah, formatRupiah } from '../../lib/format';
import { useData } from '../../lib/use-data';

export function IngredientsPage() {
  const list = useData<Ingredient[]>('/ingredients', true);
  const [editing, setEditing] = useState<Ingredient | null>(null);
  const [formKey, setFormKey] = useState(0);
  const { online } = useSync();
  const action = useAction();
  const edit = (item: Ingredient | null) => { setEditing(item); setFormKey((value) => value + 1); };

  return <Page title="Kelola bahan" detail="Atur data bahan, satuan, dan kelipatan pembelian.">
    <LoadState data={list}/>
    <div className="catalog-layout">
      <section className="section"><h2>Daftar bahan</h2>
        {list.data?.length === 0 && <Message>Belum ada data bahan.</Message>}
        <div className="row-list catalog-list">{list.data?.map((item) => <Card className="record" key={item.id}>
          <div className="flex justify-between gap-2"><strong>{item.name}</strong><Pill tone={item.active ? 'success' : 'neutral'}>{item.active ? 'Aktif' : 'Nonaktif'}</Pill></div>
          <small>Satuan {item.unit} · Kelipatan {formatJumlah(item.purchase_step)}</small>
          <button className="btn secondary compact justify-self-start" disabled={!online} onClick={() => edit(item)}>Ubah</button>
        </Card>)}</div>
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

  return <Page title="Menu & resep" detail="Kelola takaran resep dan lihat biaya bahan per porsi.">
    <LoadState data={menus}/><LoadState data={materials}/>
    <div className="catalog-layout">
      <section className="section"><h2>Daftar menu</h2>
        {menus.data?.length === 0 && <Message>Belum ada menu.</Message>}
        <div className="row-list catalog-list">{menus.data?.map((item) => <Card className="record" key={item.id}>
          <div className="flex items-start justify-between gap-2"><strong>{item.name}</strong><Pill tone={item.recipe_validated ? 'success' : 'neutral'}>{item.recipe_validated ? 'Resep valid' : 'Draf resep'}</Pill></div>
          {item.description && <small>{item.description}</small>}
          <p>{item.cost == null ? 'Biaya tersedia setelah resep dan harga beli lengkap.' : formatRupiah(item.cost) + ' per porsi'}</p>
          {item.recipe.length > 0 && <small>{item.recipe.map((row) => row.name + ' ' + formatJumlah(row.quantity) + ' ' + row.unit).join(' · ')}</small>}
          {!item.active && <small>Menu nonaktif</small>}
          <button className="btn secondary compact justify-self-start" onClick={() => edit(item)}>Ubah</button>
        </Card>)}</div>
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
          <h2>{editing ? 'Ubah menu' : 'Tambah menu'}</h2>
          <Field label="Nama menu"><input name="name" required maxLength={120} defaultValue={editing?.name}/></Field>
          <Field label="Deskripsi (opsional)"><input name="description" maxLength={200} defaultValue={editing?.description ?? ''}/></Field>
          <label className="flex items-center gap-2 text-sm"><input name="active" type="checkbox" defaultChecked={editing ? Boolean(editing.active) : true}/> Menu aktif</label>
          <h3>Takaran per porsi</h3>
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
          <small>{roleLabels[user.role]} · {user.email}</small><button className="btn secondary compact justify-self-start" onClick={() => edit(user)}>Ubah</button>
        </Card>)}</div>
      </section>
      <Card className="form-surface">
        <form key={formKey} className="form" onSubmit={(event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          void action.run(async () => {
            await apiClient('/users' + (editing ? '/' + editing.id : ''), json(editing ? 'PUT' : 'POST', {
              name: values.get('name'), email: values.get('email'), password: values.get('password') || null,
              role: values.get('role'), active: values.has('active'),
            }));
            edit(null); list.reload(); return 'Akun pengguna tersimpan.';
          });
        }}>
          <h2>{editing ? 'Ubah pengguna' : 'Tambah pengguna'}</h2>
          <Field label="Nama"><input name="name" required maxLength={120} defaultValue={editing?.name}/></Field>
          <Field label="Email"><input name="email" type="email" required defaultValue={editing?.email}/></Field>
          <Field label={editing ? 'Kata sandi baru (opsional)' : 'Kata sandi (minimal 10 karakter)'}>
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
