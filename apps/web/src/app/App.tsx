import { RouterProvider } from 'react-router-dom';
import { router } from './router';
import { AuthProvider } from './providers/AuthProvider';
import { SyncProvider } from './providers/SyncProvider';
export function App() { return <AuthProvider><SyncProvider><RouterProvider router={router}/></SyncProvider></AuthProvider>; }
