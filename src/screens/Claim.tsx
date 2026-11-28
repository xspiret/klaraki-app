import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { claimTree } from '../lib/api';
import { useApp } from '../lib/app-context';
import { Logo, Screen } from '../components/Layout';

/** Add a tree with the code from the certificate or gift email. Also opened by QR: /claim?code=KLR-… */
export default function Claim() {
  const { reload, trees } = useApp();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [code, setCode] = useState(params.get('code') ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try { await claimTree(code); await reload(); nav('/'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Something went wrong.'); }
    finally { setBusy(false); }
  }

  return (
    <Screen tabs={false}>
      <div className="pad" style={{ paddingTop: 64 }}>
        <div style={{ textAlign: 'center' }}><Logo height={48} /></div>
        <h1 style={{ marginTop: 16 }}>{trees?.length ? 'Add another tree' : 'Find your tree'}</h1>
        <p className="muted">Enter the code from your certificate or gift email. You can also scan the QR code on the certificate.</p>
        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label className="field">Tree code
            <input className="input" required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="KLR-24-XXXX" autoCapitalize="characters" style={{ letterSpacing: 2, fontWeight: 600 }} />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Looking…' : 'Find my tree'}</button>
        </form>
      </div>
    </Screen>
  );
}
