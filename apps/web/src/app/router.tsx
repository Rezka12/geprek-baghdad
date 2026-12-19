import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppLayout, MorePage } from '../components/layout/AppLayout';
import { Page, Message } from '../components/ui/Surface';
import { LoginPage } from '../features/auth/pages/LoginPage';
import { DashboardPage } from '../features/dashboard/pages/DashboardPage';
import { InventoryPage, SalesPage, StockEntryPage, SyncPage } from '../features/operations/OperationsPages';
import { IngredientsPage, MenusPage, UsersPage } from '../features/catalog/CatalogPages';
import { BackupPage, CorrectionsPage, ForecastPage, ReportsPage, ShoppingPage } from '../features/owner/OwnerPages';
import { modules, type Module } from './modules';
import { useAuth } from './providers/AuthProvider';
import type { ReactNode } from 'react';

function Guard({ module, children }: { module: Module; children: ReactNode }) {
  const { user } = useAuth();
  if (!user || !module.roles.includes(user.role)) return <Page title="Akses dibatasi"><Message tone="warning">Menu ini tidak tersedia untuk peran akun Anda.</Message></Page>;
  return children;
}

const route = (module: Module, element: ReactNode) => ({ path: module.path.slice(1), element: <Guard module={module}>{element}</Guard> });
export const router = createBrowserRouter([
  { path: '/auth', element: <LoginPage/> },
  { path: '/login', element: <Navigate to="/auth" replace/> },
  { path: '/', element: <AppLayout/>, children: [
    { index: true, element: <Navigate to="/dashboard" replace/> },
    route(modules.dashboard, <DashboardPage/>),
    route(modules.inventory, <InventoryPage/>),
    route(modules.receipt, <StockEntryPage key="receipt" type="receipt"/>),
    route(modules.usage, <StockEntryPage key="usage" type="usage"/>),
    route(modules.waste, <StockEntryPage key="waste" type="waste"/>),
    route(modules.count, <StockEntryPage key="count" type="count"/>),
    route(modules.sale, <SalesPage key="sale"/>),
    route(modules.soldOut, <SalesPage key="sold-out" soldOut/>),
    route(modules.shopping, <ShoppingPage/>),
    route(modules.reports, <ReportsPage/>),
    route(modules.forecast, <ForecastPage/>),
    route(modules.correction, <CorrectionsPage/>),
    route(modules.ingredients, <IngredientsPage/>),
    route(modules.menu, <MenusPage/>),
    route(modules.users, <UsersPage/>),
    route(modules.backup, <BackupPage/>),
    route(modules.sync, <SyncPage/>),
    route(modules.more, <MorePage/>),
    { path: '*', element: <Page title="Halaman tidak ditemukan"><Message>Gunakan menu untuk kembali ke modul yang tersedia.</Message></Page> },
  ] },
]);
