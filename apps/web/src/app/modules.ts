import {
  Archive, ArrowLeftRight, Boxes, ChartColumn, ChefHat, ClipboardCheck, ClockAlert, CloudUpload,
  DatabaseBackup, House, LayoutGrid, PackageOpen, ReceiptText, RotateCcw,
  ShoppingCart, TrendingUp, Trash2, Truck, UsersRound, Utensils, type LucideIcon,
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
const cash = ['pemilik', 'kasir'] as const;
const owner = ['pemilik'] as const;

export const modules = {
  dashboard: { path: '/dashboard', title: 'Beranda', detail: 'Ringkasan harian', icon: House, roles: all },
  inventory: { path: '/persediaan', title: 'Sisa bahan', detail: 'Stok bahan per hari', icon: Boxes, roles: kitchen },
  receipt: { path: '/penerimaan', title: 'Pembelian', detail: 'Catat bahan diterima', icon: Truck, roles: owner },
  usage: { path: '/pemakaian', title: 'Pemakaian', detail: 'Catat pemakaian aktual', icon: ChefHat, roles: kitchen },
  waste: { path: '/bahan-terbuang', title: 'Bahan terbuang', detail: 'Rusak, salah olah, sisa', icon: Trash2, roles: kitchen },
  count: { path: '/stock-opname', title: 'Stock Opname', detail: 'Hitung sisa fisik', icon: ClipboardCheck, roles: kitchen },
  sale: { path: '/penjualan', title: 'Penjualan', detail: 'Ayam terjual per menu', icon: ReceiptText, roles: cash },
  soldOut: { path: '/stok-habis', title: 'Stok habis', detail: 'Catat waktu stok habis', icon: ClockAlert, roles: cash },
  shopping: { path: '/daftar-belanja', title: 'Daftar belanja', detail: 'Saran dari hari sebanding', icon: ShoppingCart, roles: owner },
  reports: { path: '/laporan', title: 'Laporan', detail: 'Rekap dan waktu stok habis', icon: ChartColumn, roles: owner },
  forecast: { path: '/prediksi', title: 'Prediksi penjualan', detail: 'Perkiraan dari catatan penjualan', icon: TrendingUp, roles: owner },
  correction: { path: '/koreksi', title: 'Koreksi', detail: 'Koreksi dan riwayat perubahan', icon: RotateCcw, roles: owner },
  ingredients: { path: '/bahan', title: 'Kelola Bahan', detail: 'Data bahan dan satuan', icon: PackageOpen, roles: kitchen },
  menu: { path: '/menu-resep', title: 'Menu & Resep', detail: 'Resep dan biaya bahan per porsi', icon: Utensils, roles: owner },
  users: { path: '/users', title: 'Kelola Pengguna', detail: 'Akun dan peran pengguna', icon: UsersRound, roles: owner },
  backup: { path: '/backup', title: 'Backup', detail: 'Cadangkan dan pulihkan data', icon: Archive, roles: owner },
  sync: { path: '/sinkronisasi', title: 'Sinkronisasi', detail: 'Transaksi yang tersimpan di perangkat', icon: CloudUpload, roles: all },
  more: { path: '/lainnya', title: 'Lainnya', detail: 'Semua menu', icon: LayoutGrid, roles: all },
} satisfies Record<string, Module>;

type MenuItem = {
  label: string;
  icon: LucideIcon;
  tabs: readonly { module: Module; label?: string }[];
};

export const menuItems = {
  home: { label: 'Beranda', icon: House, tabs: [{ module: modules.dashboard }] },
  inventory: { label: 'Persediaan', icon: Boxes, tabs: [
    { module: modules.inventory }, { module: modules.soldOut }, { module: modules.shopping },
  ] },
  stock: { label: 'Transaksi Stok', icon: ArrowLeftRight, tabs: [
    { module: modules.receipt }, { module: modules.usage }, { module: modules.waste },
  ] },
  count: { label: 'Stock Opname', icon: ClipboardCheck, tabs: [
    { module: modules.count, label: 'Pemeriksaan fisik' }, { module: modules.correction },
  ] },
  sales: { label: 'Penjualan', icon: ReceiptText, tabs: [{ module: modules.sale }] },
  reports: { label: 'Laporan', icon: ChartColumn, tabs: [
    { module: modules.reports, label: 'Rekap operasional' }, { module: modules.forecast },
  ] },
  ingredients: { label: 'Kelola Bahan', icon: PackageOpen, tabs: [{ module: modules.ingredients }] },
  recipes: { label: 'Menu & Resep', icon: Utensils, tabs: [{ module: modules.menu }] },
  users: { label: 'Kelola Pengguna', icon: UsersRound, tabs: [{ module: modules.users }] },
  backup: { label: 'Backup & Sinkronisasi', icon: DatabaseBackup, tabs: [
    { module: modules.backup }, { module: modules.sync }, { module: modules.more },
  ] },
} satisfies Record<string, MenuItem>;

export const navigationGroups: readonly { label: string; items: readonly MenuItem[] }[] = [
  { label: 'Utama', items: [menuItems.home] },
  { label: 'Operasional & Stok', items: [menuItems.inventory, menuItems.stock, menuItems.count] },
  { label: 'Penjualan & Laporan', items: [menuItems.sales, menuItems.reports] },
  { label: 'Master Data', items: [menuItems.ingredients, menuItems.recipes] },
  { label: 'Pengaturan', items: [menuItems.users, menuItems.backup] },
];

export function navigationFor(role: Role) {
  return navigationGroups.map((group) => ({
    label: group.label,
    items: group.items.map((item) => ({
      ...item,
      links: item.tabs.filter(({ module }) => module.roles.includes(role))
        .map(({ module, label }) => ({ ...module, label: label ?? module.title })),
    })).filter((item) => item.links.length),
  })).filter((group) => group.items.length);
}

export function matchesModule(path: string, pathname: string) {
  return Boolean(matchPath(path, pathname));
}
