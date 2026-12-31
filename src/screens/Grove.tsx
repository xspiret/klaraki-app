import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { onNewMessages, sendMessage, treeMessages } from '../lib/api';
import { useApp } from '../lib/app-context';
import { useI18n } from '../lib/i18n';
import type { Message } from '../lib/types';
import { Screen, useErrorText } from '../components/Layout';
import { IconSend } from '../components/Icons';

export default function Grove() {
  const { current, viewing } = useApp();
  const { t } = useI18n();
  const errorText = useErrorText();
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const tree = current?.tree;

  const load = useCallback(() => { if (tree) treeMessages(tree.id).then((m) => setMsgs([...m])).catch(() => {}); }, [tree]);
  useEffect(() => { load(); return tree ? onNewMessages(tree.id, load) : undefined; }, [tree, load]);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [msgs]);
  if (!tree) return null;

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setError('');
    try { await sendMessage(tree!, text); setText(''); load(); } catch (err) { setError(errorText(err)); }
  }
  return (
    <Screen className="narrow chat-page">
      <div><h1>{t('Messages', 'Μηνύματα')}</h1><p className="muted">{t('Spyros and family read these themselves.', 'Τα διαβάζουμε εμείς, ο Σπύρος και η οικογένεια.')}</p></div>
      <div className="chat" ref={box} aria-live="polite">
        {msgs.length === 0 && <p className="muted">{t('Ask us anything about your tree.', 'Ρώτησέ μας ό,τι θέλεις για το δέντρο σου.')}</p>}
        {msgs.map((m) => <div key={m.id} className={`bubble ${m.from_grove ? 'grove' : 'me'}`}>{m.body}</div>)}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {!viewing && <form className="composer" onSubmit={send}>
        <input className="input" aria-label={t('Message', 'Μήνυμα')} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Write to the grove', 'Γράψε στον ελαιώνα')} />
        <button className="send" aria-label={t('Send', 'Αποστολή')}><IconSend size={20} /></button>
      </form>}
    </Screen>
  );
}
