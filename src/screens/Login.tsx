import { useState, type FormEvent } from 'react';
import { signInWithEmail } from '../lib/api';
import { useApp } from '../lib/app-context';
import { Logo, Screen } from '../components/Layout';

export default function Login() {
  const { tenant } = useApp();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try { await signInWithEmail(email.trim()); setSent(true); }
    catch (err) { setError(err instanceof Error ? err.message : 'Something went wrong. Try again.'); }
    finally { setBusy(false); }
  }

  return (
    <Screen tabs={false}>
      <div className="pad" style={{ minHeight: '100%', paddingTop: 64, textAlign: 'center', alignItems: 'center' }}>
        <Logo height={56} />
        <h1 style={{ marginTop: 18 }}>Your tree is waiting for you</h1>
        <p className="muted" style={{ fontSize: 16 }}>
          Follow your {tenant?.species_label ?? 'tree'} {tenant?.location ? `in ${tenant.location.split(',')[0]}` : ''}: photos from the grove, its year, your certificate and a direct line to the growers.
        </p>
        {sent ? (
          <div className="card" style={{ width: '100%', marginTop: 12 }}>
            <h2>Check your email</h2>
            <p className="muted" style={{ marginTop: 6 }}>We sent a sign-in link to <b>{email}</b>. Open it on this phone.</p>
          </div>
        ) : (
          <form onSubmit={submit} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12, textAlign: 'left' }}>
            <label className="field">Your email
              <input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </label>
            {error && <p className="error">{error}</p>}
            <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Sending…' : 'Send me a sign-in link'}</button>
            <p className="muted" style={{ fontSize: 13, textAlign: 'center' }}>No password needed.</p>
          </form>
        )}
      </div>
    </Screen>
  );
}
