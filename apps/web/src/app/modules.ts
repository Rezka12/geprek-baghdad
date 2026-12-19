import {
  Archive, BookOpen, ChartColumn, ChefHat, ClipboardCheck, Clock, CloudUpload, CookingPot, House, LayoutGrid,
  Package, ReceiptText, RefreshCw, ShoppingCart, Trash2, Truck, Undo2, UsersRound, Calculator, type LucideIcon,
} from 'lucide-react';
import { matchPath } from 'react-router-dom';
import type { Role } from '../lib/domain';

export interface Module {
  path: string;
  title: string;
  detail: string;
  icon: LucideIcon;
  roles: readonly Role[];
}

const all = ['pemilik', 'dapur', 'kasir'] as const;
const kitchen = ['pemilik', 'dapur'] as const;
const shop = ['pemilik', 'kasir'] as const;
const owner = ['pemilik'] as const;

export const modules = {
  dashboard: { path: '/dashboard', title: 'Beranda', detail: 'Ringkasan hari ini', icon: House, roles: all },
  summary: { path: '/ringkasan', title: 'Ringkasan harian', detail: 'Pembelian dibanding rata-rata', icon: Package, roles: owner },
  receipt: { path: '/pembelian', title: 'Pembelian', detail: 'Catat bahan dibeli', icon: Truck, roles: owner },
  usage: { path: '/pemakaian', title: 'Pemakaian', detail: 'Sesi produksi', icon: CookingPot, roles: kitchen },
  waste: { path: '/bahan-terbuang', title: 'Bahan terbuang', detail: 'Rusak, salah olah', icon: Trash2, roles: kitchen },
  count: { path: '/pemeriksaan-fisik', title: 'Pemeriksaan fisik', detail: 'Sisa bahan hari ini', icon: ClipboardCheck, roles: kitchen },
  sale: { path: '/penjualan', title: 'Catat penjualan', detail: 'Ayam per varian', icon: ReceiptText, roles: shop },
  soldOut: { path: '/stok-habis', title: 'Stok habis', detail: 'Catat waktu habis', icon: ClipboardCheck, roles: shop },
  shopping: { path: '/daftar-belanja', title: 'Daftar belanja', detail: 'Saran hari sebanding', icon: ShoppingCart, roles: owner },
  reports: { path: '/laporan', title: 'Laporan', detail: 'Rekap & waktu habis', icon: ChartColumn, roles: owner },
  correction: { path: '/koreksi', title: 'Koreksi transaksi', detail: 'Entri pembalik', icon: Undo2, roles: owner },
  ingredients: { path: '/bahan', title: 'Kelola bahan', detail: 'Daftar bahan baku', icon: Package, roles: kitchen },
  menu: { path: '/menu-resep', title: 'Menu & resep', detail: 'Takaran per potong', icon: BookOpen, roles: owner },
  cost: { path: '/biaya-per-porsi', title: 'Biaya per porsi', detail: 'Biaya bahan per potong', icon: Calculator, roles: owner },
  users: { path: '/pengguna', title: 'Kelola pengguna', detail: 'Akun dan peran', icon: UsersRound, roles: owner },
  backup: { path: '/backup', title: 'Backup data', detail: 'Cadangkan data', icon: Archive, roles: owner },
  sync: { path: '/sinkronisasi', title: 'Sinkronisasi', detail: 'Transaksi di perangkat', icon: RefreshCw, roles: all },
  more: { path: '/lainnya', title: 'Lainnya', detail: 'Semua menu', icon: LayoutGrid, roles: owner },
} satisfies Record<string, Module>;

/** Navigasi bawah per peran, sesuai prototype. */
export const bottomNavigation: Record<Role, Module[]> = {
  pemilik: [modules.dashboard, modules.summary, modules.receipt, modules.more],
  dapur: [modules.dashboard, { ...modules.usage, icon: ChefHat }, modules.waste, modules.count],
  kasir: [modules.dashboard, modules.sale, { ...modules.soldOut, icon: Clock }],
};

/** Isi halaman Lainnya (Pemilik), sesuai prototype ditambah menu yang hanya bisa dicapai dari sini. */
export const moreGroups: { label: string; items: Module[] }[] = [
  { label: 'Operasional', items: [modules.shopping, modules.sync] },
  { label: 'Pemilik', items: [modules.reports, modules.correction, modules.backup] },
  { label: 'Data master (butuh online)', items: [modules.ingredients, modules.menu, modules.cost, modules.users] },
  { label: 'Pencatatan petugas', items: [modules.sale, modules.soldOut, modules.usage, modules.waste, modules.count] },
];

export const syncIcon = CloudUpload;

export function matchesModule(path: string, pathname: string) {
  return Boolean(matchPath(path, pathname));
}
