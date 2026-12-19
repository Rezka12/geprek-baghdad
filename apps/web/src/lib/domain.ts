export type Role = 'pemilik' | 'dapur' | 'kasir';
export type Condition = 'kuliah' | 'libur' | 'sepi';
export type Session = 'pagi' | 'siang' | 'sore' | 'malam';
export type TransactionType = 'receipt' | 'usage' | 'waste' | 'count' | 'sale' | 'sold_out';
export type Numeric = number | string;
export interface User { id: number; name: string; username: string; role: Role; active: boolean }
export interface Ingredient { id: number; name: string; unit: string; purchase_step: Numeric; active: boolean | number }
export interface Stock extends Ingredient { received: number; used: number; wasted: number; expected: number; source: 'aktual' | 'resep' }
export interface RecipeItem { ingredient_id: number; quantity: Numeric; name?: string; unit?: string; unit_price?: number | null; price_date?: string | null }
export interface Menu { id: number; name: string; description: string | null; active: boolean | number; recipe_validated: boolean | number; cost: number | null; recipe: RecipeItem[] }
export interface TransactionInput {
  id: string; type: TransactionType; date: string; time?: string; session?: Session; place?: string;
  ingredient_id?: number; menu_id?: number | null; quantity?: number; unit_price?: number; reason?: string; note?: string; sold_out_at?: string;
}
export interface Transaction extends Omit<TransactionInput, 'quantity' | 'unit_price'> {
  quantity: Numeric | null; unit_price: Numeric | null; expected_quantity: Numeric | null; corrects_id: string | null; created_at: string;
  ingredient?: string; unit?: string; menu?: string | null; author: string;
}
export interface SoldOut { id?: string; date?: string; menu_id?: number | null; menu: string; time: string; author?: string }
export interface LastCount { date: string; time: string | null; author: string; differences: number }
export interface SummaryItem { id: number; name: string; unit: string; bought: number; average: number | null; status: 'sesuai' | 'di_bawah' | 'di_atas' | 'tanpa_pembanding' }
export interface Summary {
  date: string; condition?: Condition | null; portions?: number; sessions?: Partial<Record<Session | 'lainnya', number>>; purchases?: number;
  sold_out?: SoldOut[]; waste_count?: number; difference_count?: number;
  shopping?: { approved: boolean; count: number; condition: Condition | null };
  waste_week?: { count: number; top: string | null };
  last_count?: LastCount | null;
  purchase_trend?: { ingredient: string; unit: string; days: { date: string; quantity: number }[] } | null;
  below_average?: SummaryItem[];
}

export const roleLabels: Record<Role, string> = { pemilik: 'Pemilik', dapur: 'Petugas Dapur', kasir: 'Petugas Toko' };
export const conditions: Record<Condition, string> = { kuliah: 'Kuliah', libur: 'Libur', sepi: 'Sepi' };
export const sessions: Record<Session, string> = { pagi: 'Pagi', siang: 'Siang', sore: 'Sore', malam: 'Malam' };
export const wasteReasons: Record<string, string> = { rusak: 'Rusak', salah_olah: 'Salah olah', sisa: 'Sisa produksi', lainnya: 'Lainnya' };
export const transactionLabels: Record<TransactionType, string> = { receipt: 'Pembelian', usage: 'Pemakaian', waste: 'Bahan terbuang', count: 'Pemeriksaan fisik', sale: 'Penjualan', sold_out: 'Stok habis' };
export const ALL_CHICKEN = 'Ayam (semua varian)';
export const brand = import.meta.env.VITE_BUSINESS_NAME || 'Ayam Baghdad';
