import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { AppError, photoUrl, requestReset, resendCode, setPassword, signIn, signUp, verifyCode } from '../lib/api';
import { useApp } from '../lib/app-context';
import { isDemo } from '../lib/supabase';
import { LangSwitch, useI18n } from '../lib/i18n';
import { DemoNote, Logo, useErrorText } from '../components/Layout';
import { IconEye } from '../components/Icons';

type Mode = 'in' | 'up' | 'verify' | 'forgot' | 'recover';
export const MIN_PASSWORD = 10;

function AuthPage({ children }: { children: ReactNode }) {
  const { tenant } = useApp();
  const photo = photoUrl(tenant?.login_photo);
  const { t } = useI18n();
  return (
    <div className="auth">
      <div className="auth-photo">{photo && <img src={photo} alt="" />}<p>{t('Koroni, Messinia', 'Κορώνη, Μεσσηνία')}</p></div>
      <main className="auth-main">
        <div className="auth-top"><Logo height={46} /><LangSwitch /></div>
        {isDemo && <DemoNote />}
        <div className="auth-form">{children}</div>
      </main>
    </div>
  );
}

export function PasswordField({ label, value, onChange, fresh }: { label: string; value: string; onChange: (v: string) => void; fresh?: boolean }) {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  const left = MIN_PASSWORD - value.length;
  return (
    <div className="field">
      <label>{label}
        <span className="pw">
          <input className="input" type={show ? 'text' : 'password'} required minLength={fresh ? MIN_PASSWORD : undefined} maxLength={72} value={value}
            onChange={(e) => onChange(e.target.value)} autoComplete={fresh ? 'new-password' : 'current-password'} />
          <button type="button" className="pw-eye" aria-pressed={show} aria-label={t('Show password', 'Εμφάνιση κωδικού')} onClick={() => setShow(!show)}><IconEye size={20} /></button>
        </span>
      </label>
      {fresh && <span className="hint">{left > 0
        ? t(`At least ${MIN_PASSWORD} characters. A short sentence works well.`, `Τουλάχιστον ${MIN_PASSWORD} χαρακτήρες. Μια μικρή φράση είναι ό,τι πρέπει.`)
        : t('Good length.', 'Καλό μήκος.')}</span>}
    </div>
  );
}

export default function Auth() {
  const { demoSignIn, setRecovering } = useApp();
  const { t } = useI18n();
  const errorText = useErrorText();
  const [mode, setMode] = useState<Mode>('in');
  const [email, setEmail] = useState(isDemo ? 'you@example.com' : '');
  const [name, setName] = useState('');
  const [pw, setPw] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  function go(m: Mode) { setMode(m); setError(''); setCode(''); }

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError('');
    try { await fn(); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }
  const mail = email.trim().toLowerCase();

  function submit(e: FormEvent) {
    e.preventDefault();
    run(async () => {
      if (mode === 'in') {
        try { await signIn(mail, pw); if (isDemo) demoSignIn(true); }
        catch (err) {
          if ((err as AppError).code !== 'email_not_confirmed') throw err;
          await resendCode(mail).catch(() => {}); setWait(60); go('verify');
        }
      } else if (mode === 'up') { await signUp(mail, pw, name.trim()); setWait(60); go('verify'); }
      else if (mode === 'verify') { await verifyCode(mail, code, 'signup'); if (isDemo) demoSignIn(true); }
      else if (mode === 'forgot') { await requestReset(mail); setWait(60); go('recover'); }
      else {
        // Set before signing in, so the app never flashes the tree first.
        setRecovering(true);
        try { await verifyCode(mail, code, 'recovery'); } catch (err) { setRecovering(false); throw err; }
      }
    });
  }

  const emailField = (
    <label className="field">Email
      <input className="input" type="email" required autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
    </label>
  );
  const codeField = (
    <label className="field">{t('6-digit code', '6ψήφιος κωδικός')}
      <input className="input code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} autoFocus
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
    </label>
  );
  const head = {
    in: [t('Welcome back', 'Καλώς ήρθες ξανά'), t('Sign in to see your tree.', 'Συνδέσου για να δεις το δέντρο σου.')],
    up: [t('Create your account', 'Φτιάξε τον λογαριασμό σου'), t('Use the email you ordered with and your tree appears on its own.', 'Βάλε το email της παραγγελίας σου και το δέντρο σου θα εμφανιστεί μόνο του.')],
    verify: [t('Check your email', 'Δες το email σου'), t(`We sent a code to ${mail}. If you already have an account, sign in instead.`, `Στείλαμε έναν κωδικό στο ${mail}. Αν έχεις ήδη λογαριασμό, κάνε σύνδεση.`)],
    forgot: [t('Forgot your password?', 'Ξέχασες τον κωδικό;'), t('We’ll email you a code to set a new one.', 'Θα σου στείλουμε έναν κωδικό για να βάλεις καινούριο.')],
    recover: [t('Check your email', 'Δες το email σου'), t(`If ${mail} has an account, a code is on its way.`, `Αν το ${mail} έχει λογαριασμό, ο κωδικός έρχεται.`)]
  }[mode];
  const action = {
    in: t('Sign in', 'Σύνδεση'), up: t('Create account', 'Δημιουργία λογαριασμού'), verify: t('Confirm email', 'Επιβεβαίωση email'),
    forgot: t('Send the code', 'Στείλε τον κωδικό'), recover: t('Continue', 'Συνέχεια')
  }[mode];

  return (
    <AuthPage>
      <h1>{head[0]}</h1>
      <p className="muted">{head[1]}</p>
      <form onSubmit={submit}>
        {mode === 'up' && <label className="field">{t('Your name', 'Το όνομά σου')}<input className="input" required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>}
        {(mode === 'in' || mode === 'up' || mode === 'forgot') && emailField}
        {(mode === 'in' || mode === 'up') && <PasswordField label={t('Password', 'Κωδικός')} value={pw} onChange={setPw} fresh={mode === 'up'} />}
        {(mode === 'verify' || mode === 'recover') && codeField}
        {isDemo && <p className="hint">{t('In the demo, any password and any 6 digits work. Don’t use a real password.', 'Στη δοκιμή δέχεται οποιονδήποτε κωδικό και 6 ψηφία. Μη βάλεις πραγματικό κωδικό.')}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? t('One moment…', 'Μισό λεπτό…') : action}</button>
      </form>
      <div className="auth-links">
        {mode === 'in' && <>
          <button className="link" onClick={() => go('forgot')}>{t('Forgot your password?', 'Ξέχασες τον κωδικό;')}</button>
          <button className="link" onClick={() => go('up')}>{t('New here? Create an account', 'Πρώτη φορά; Φτιάξε λογαριασμό')}</button>
        </>}
        {(mode === 'verify' || mode === 'recover') && (
          <button className="link" disabled={wait > 0 || busy} onClick={() => run(async () => { await (mode === 'verify' ? resendCode(mail) : requestReset(mail)); setWait(60); })}>
            {wait > 0 ? t(`Send again in ${wait}s`, `Ξανά σε ${wait}δ`) : t('Send the code again', 'Στείλε ξανά τον κωδικό')}
          </button>
        )}
        {mode !== 'in' && <button className="link" onClick={() => go('in')}>{t('Go to sign in', 'Πήγαινε στη σύνδεση')}</button>}
      </div>
    </AuthPage>
  );
}

export function NewPassword() {
  const { setRecovering, demoSignIn } = useApp();
  const { t } = useI18n();
  const errorText = useErrorText();
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try { await setPassword(pw); if (isDemo) demoSignIn(true); setRecovering(false); } catch (err) { setError(errorText(err)); setBusy(false); }
  }
  return (
    <AuthPage>
      <h1>{t('Set a new password', 'Βάλε νέο κωδικό')}</h1>
      <p className="muted">{t('Your other devices will be signed out.', 'Οι άλλες συσκευές σου θα αποσυνδεθούν.')}</p>
      <form onSubmit={submit}>
        <PasswordField label={t('New password', 'Νέος κωδικός')} value={pw} onChange={setPw} fresh />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>{t('Save password', 'Αποθήκευση κωδικού')}</button>
      </form>
    </AuthPage>
  );
}
