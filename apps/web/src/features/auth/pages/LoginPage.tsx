import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../../app/providers/AuthProvider';
import { matchesModule, modules, type Module } from '../../../app/modules';
import { brand } from '../../../lib/domain';
import { Card, Feedback, Field, useAction } from '../../../components/ui/Surface';

export function LoginPage() {
  const { user, loading, signIn } = useAuth();
  const location = useLocation();
  const action = useAction();
  if (loading) return <div className="center-screen" role="status">Memuat sesi…</div>;
  if (user) {
    const from = typeof location.state?.from === 'string' ? location.state.from : '';
    const destination = Object.values<Module>(modules).find((item) => matchesModule(item.path, from.split(/[?#]/, 1)[0]) && item.roles.includes(user.role));
    return <Navigate replace to={destination ? from : modules.dashboard.path}/>;
  }
  return <main className="login-screen">
    <Card className="login-card">
      <div className="login-heading"><h1>Masuk</h1><p className="muted">Pencatatan {brand}</p></div>
      <form className="form" onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void action.run(() => signIn(String(form.get('username')), String(form.get('password'))));
      }}>
        <Field label="Username"><input name="username" autoComplete="username" autoCapitalize="none" required maxLength={50}/></Field>
        <Field label="Password"><input type="password" name="password" autoComplete="current-password" required maxLength={72}/></Field>
        <Feedback action={action}/>
        <button className="btn primary w-full" disabled={action.busy}>{action.busy ? 'Memeriksa…' : 'Masuk'}</button>
      </form>
    </Card>
  </main>;
}
