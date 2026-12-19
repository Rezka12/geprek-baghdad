import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppLayout, MorePage } from '../components/layout/AppLayout';
import { Page, Message } from '../components/ui/Surface';
import { LoginPage } from '../features/auth/pages/LoginPage';
import { DashboardPage } from '../features/dashboard/pages/DashboardPage';
import { CountPage, PurchasePage, SalesPage, SoldOutPage, SyncPage, UsagePage, WastePage } from '../features/operations/OperationsPages';
import { CostPage, IngredientsPage, MenusPage, UsersPage } from '../features/catalog/CatalogPages';
import { BackupPage, CorrectionsPage, ReportsPage, ShoppingPage, SummaryPage } from '../features/owner/OwnerPages';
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
    route(modules.summary, <SummaryPage/>),
    route(modules.receipt, <PurchasePage/>),
    route(modules.usage, <UsagePage/>),
    route(modules.waste, <WastePage/>),
    route(modules.count, <CountPage/>),
    route(modules.sale, <SalesPage/>),
    route(modules.soldOut, <SoldOutPage/>),
    route(modules.shopping, <ShoppingPage/>),
    route(modules.reports, <ReportsPage/>),
    route(modules.correction, <CorrectionsPage/>),
    route(modules.ingredients, <IngredientsPage/>),
    route(modules.menu, <MenusPage/>),
    route(modules.cost, <CostPage/>),
    route(modules.users, <UsersPage/>),
    route(modules.backup, <BackupPage/>),
    route(modules.sync, <SyncPage/>),
    route(modules.more, <MorePage/>),
    { path: '*', element: <Page title="Halaman tidak ditemukan"><Message>Gunakan menu untuk kembali ke halaman yang tersedia.</Message></Page> },
  ] },
]);
