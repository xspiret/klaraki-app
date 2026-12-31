import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { claimTree } from '../lib/api';
import { useApp } from '../lib/app-context';
import { useI18n } from '../lib/i18n';
import { Screen, useErrorText } from '../components/Layout';

/** Add a tree with the code from the certificate or gift email. Also opened by QR: /claim?code=KLR-… */
export default function Claim() {
  const { reload, trees, user } = useApp();
  const { t } = useI18n();
  const errorText = useErrorText();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [code, setCode] = useState(params.get('code') ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try { await claimTree(code); await reload(); nav('/'); } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }
  return (
    <Screen className="narrow">
      <h1>{trees?.length ? t('Add another tree', 'Πρόσθεσε κι άλλο δέντρο') : t('Let’s find your tree', 'Ας βρούμε το δέντρο σου')}</h1>
      {!trees?.length && <p className="muted">{t(`No tree is linked to ${user?.email} yet. If you ordered with another email, or got it as a gift, use the code.`, `Δεν υπάρχει ακόμη δέντρο για το ${user?.email}. Αν παράγγειλες με άλλο email ή ήταν δώρο, βάλε τον κωδικό.`)}</p>}
      <form className="card inline-form" onSubmit={submit}>
        <label className="field">{t('Tree code', 'Κωδικός δέντρου')}
          <input className="input" required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" spellCheck={false} />
          <span className="hint">{t('It’s on the certificate and in the gift email.', 'Τον γράφει το πιστοποιητικό και το email του δώρου.')}</span>
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? t('Looking…', 'Ψάχνουμε…') : t('Find my tree', 'Βρες το δέντρο μου')}</button>
      </form>
    </Screen>
  );
}
