import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { isDemo } from '../lib/supabase';
import { useApp } from '../lib/app-context';
import { LangSwitch, useI18n } from '../lib/i18n';
import { IconAward, IconChat, IconDrop, IconPhoto, IconTree, IconUser } from './Icons';

export function Logo({ height = 40 }: { height?: number }) {
  const { tenant } = useApp();
  if (!tenant?.logo_url) return <span className="logo-text">{tenant?.name}</span>;
  return <img src={tenant.logo_url} alt={tenant.name} style={{ height, width: 'auto', display: 'block' }} />;
}

export function Screen({ children, className = '' }: { children: ReactNode; className?: string }) {
  const { viewing, viewAs } = useApp();
  const { t } = useI18n();
  return (
    <div className="shell">
      <Nav />
      <main className={`content ${className}`}>
        {isDemo && <DemoNote />}
        {viewing && <p className="note">{t(`You see tree #${viewing.number} as its owner sees it.`, `Βλέπεις το δέντρο #${viewing.number} όπως ο πελάτης.`)} <Link to="/admin/trees" onClick={() => viewAs(null)}>{t('Back to admin', 'Πίσω στη διαχείριση')}</Link></p>}
        {children}
      </main>
    </div>
  );
}

export function DemoNote() {
  const { t } = useI18n();
  return <p className="demo-note">{t('Demo with sample data. Nothing is charged or saved.', 'Δοκιμαστική έκδοση με δείγματα. Δεν χρεώνεται και δεν αποθηκεύεται τίποτα.')}</p>;
}

function Nav() {
  const { t } = useI18n();
  const tab = (to: string, label: string, icon: ReactNode, cls = '') => (
    <NavLink to={to} end className={({ isActive }) => `tab ${cls}${isActive ? ' tab-on' : ''}`}>{icon}<span>{label}</span></NavLink>
  );
  return (
    <nav className="nav" aria-label={t('Main', 'Κύριο μενού')}>
      <div className="nav-logo"><Logo height={44} /></div>
      {tab('/', t('My tree', 'Το δέντρο'), <IconTree />)}
      {tab('/journal', t('Journal', 'Ημερολόγιο'), <IconPhoto />)}
      {tab('/shop', t('Olive oil', 'Λάδι'), <IconDrop />)}
      {tab('/grove', t('Messages', 'Μηνύματα'), <IconChat />)}
      {tab('/certificate', t('Certificate', 'Πιστοποιητικό'), <IconAward />, 'desk')}
      {tab('/account', t('Account', 'Προφίλ'), <IconUser />)}
      <div className="nav-foot"><LangSwitch /></div>
    </nav>
  );
}

export function useTimeAgo() {
  const { t, date } = useI18n();
  return (iso: string) => {
    const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    if (d < 1) return t('today', 'σήμερα');
    if (d < 2) return t('yesterday', 'χθες');
    if (d < 30) return t(`${d} days ago`, `πριν ${d} μέρες`);
    return date(iso, true);
  };
}

export function useErrorText() {
  const { t } = useI18n();
  return (e: unknown): string => {
    const code = (e as { code?: string })?.code;
    switch (code) {
      case 'invalid_credentials': return t('That email and password don’t match.', 'Το email ή ο κωδικός δεν είναι σωστά.');
      case 'otp_expired': return t('That code is wrong or has expired. Ask for a new one.', 'Ο κωδικός είναι λάθος ή έληξε. Ζήτησε καινούριο.');
      case 'weak_password': return t('That password is too easy to guess. Try a longer one.', 'Ο κωδικός μαντεύεται εύκολα. Βάλε έναν μεγαλύτερο.');
      case 'same_password': return t('Choose a password you haven’t used here before.', 'Βάλε κωδικό διαφορετικό από τον προηγούμενο.');
      case 'too_many': return t('Too many tries. Wait a little and try again.', 'Πολλές προσπάθειες. Περίμενε λίγο και δοκίμασε ξανά.');
      case 'code_not_found': return t('We couldn’t find that code. Check your certificate or gift email.', 'Δεν βρήκαμε αυτόν τον κωδικό. Δες το πιστοποιητικό ή το email του δώρου.');
      case 'main_failed': return t('The photo is in the journal, but the main picture didn’t change. Set it from Trees.', 'Η φωτογραφία μπήκε στο ημερολόγιο, αλλά δεν άλλαξε η κύρια εικόνα. Βάλ’ τη από τα Δέντρα.');
      case 'email_failed': return t('The photo was posted, but the emails didn’t go out.', 'Η φωτογραφία ανέβηκε, αλλά τα email δεν έφυγαν.');
      case 'sold_out': return t('Not enough boxes left. Try fewer, or come back next harvest.', 'Δεν έχουν μείνει αρκετά κουτιά. Δοκίμασε λιγότερα ή έλα στην επόμενη συγκομιδή.');
      case 'no_shipping': return t('We don’t ship to that country yet.', 'Δεν στέλνουμε ακόμη σε αυτή τη χώρα.');
      case 'not_available': return t('This isn’t available right now.', 'Δεν είναι διαθέσιμο αυτή τη στιγμή.');
      case 'payment_down': return t('The payment page didn’t open. You haven’t been charged. Try again.', 'Η σελίδα πληρωμής δεν άνοιξε. Δεν χρεώθηκες. Δοκίμασε ξανά.');
      default: return t('Something went wrong. Try again.', 'Κάτι πήγε στραβά. Δοκίμασε ξανά.');
    }
  };
}
