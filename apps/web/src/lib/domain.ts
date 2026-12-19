export type Role = 'pemilik' | 'dapur' | 'kasir';
export type Condition = 'kuliah' | 'libur' | 'sepi';
export type TransactionType = 'receipt' | 'usage' | 'waste' | 'count' | 'sale' | 'sold_out';
export type Numeric = number | string;
export interface User { id: number; name: string; email: string; role: Role; active: boolean }
export interface Ingredient { id: number; name: string; unit: string; purchase_step: Numeric; active: boolean | number }
export interface Stock extends Ingredient { received: number; used: number; wasted: number; expected: number; source: 'aktual' | 'resep' }
export interface Menu { id: number; name: string; description: string | null; active: boolean | number; recipe_validated: boolean | number; cost: number | null; recipe: RecipeItem[] }
export interface RecipeItem { ingredient_id: number; quantity: Numeric; name?: string; unit?: string }
export interface TransactionInput { id: string; type: TransactionType; date: string; ingredient_id?: number; menu_id?: number; quantity?: number; unit_price?: number; reason?: string; note?: string; variant?: string; sold_out_at?: string }
export interface Transaction extends Omit<TransactionInput, 'quantity' | 'unit_price'> { quantity: Numeric | null; unit_price: Numeric | null; expected_quantity: Numeric | null; ingredient?: string; unit?: string; menu?: string; author: string }
export interface SoldOut { id?: string; date?: string; menu: string; time: string }
export interface Summary { date: string; condition?: Condition; portions?: number; purchases?: number; sold_out?: SoldOut[]; waste_count?: number; difference_count?: number; shopping_count?: number; attention?: Stock[]; sales_trend?: { date: string; portions: number }[] }

export const roleLabels: Record<Role, string> = { pemilik: 'Pemilik', dapur: 'Petugas Dapur', kasir: 'Petugas Toko' };
export const conditions: Record<Condition, string> = { kuliah: 'Kuliah', libur: 'Libur', sepi: 'Sepi' };
export const wasteReasons: Record<string, string> = { rusak: 'Rusak (umur simpan)', salah_olah: 'Salah olah', sisa: 'Sisa produksi', lainnya: 'Lainnya' };
export const transactionLabels: Record<TransactionType, string> = { receipt: 'Pembelian', usage: 'Pemakaian', waste: 'Bahan terbuang', count: 'Stock opname', sale: 'Penjualan', sold_out: 'Stok habis' };
export const brand = import.meta.env.VITE_BUSINESS_NAME || 'Ayam Baghdad';
