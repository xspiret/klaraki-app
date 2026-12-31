import { useState, type FormEvent } from 'react';
import { replyFromGrove, treeMessages } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import type { Message, Thread } from '../../lib/types';
import { Replies } from './Replies';
import { useErrorText, useTimeAgo } from '../../components/Layout';

export function Inbox({ list, done }: { list: Thread[]; done: () => Promise<void> }) {
  const { t } = useI18n();
  const ago = useTimeAgo();
  const errorText = useErrorText();
  const [cur, setCur] = useState<Thread | null>(null);
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const show = async (x: Thread) => { if (x.tree.id !== cur?.tree.id) { setMsgs([]); setText(''); } setCur(x); setError(''); try { setMsgs([...await treeMessages(x.tree.id)]); } catch (e) { setError(errorText(e)); } };
  async function send(e: FormEvent) {
    e.preventDefault(); setError('');
    try { await replyFromGrove(cur!.tree, text); setText(''); await show(cur!); await done(); } catch (err) { setError(errorText(err)); }
  }
  if (cur) return <>
    <button className="link" onClick={() => setCur(null)}>{t('Back to all messages', 'Πίσω σε όλα τα μηνύματα')}</button>
    <h1>{cur.tree.tree_name ?? cur.tree.planted_for ?? ''} #{cur.tree.number}</h1>
    <div className="chat">{msgs.map((m) => <div key={m.id} className={`bubble ${m.from_grove ? 'me' : 'grove'}`}>{m.body}</div>)}</div>
    {error && <p className="error" role="alert">{error}</p>}
    <Replies pick={(b) => setText((x) => (x.trim() ? `${x.trimEnd()}\n\n${b}` : b))} />
    <form className="inline-form" onSubmit={send}>
      <label className="field">{t('Your answer', 'Η απάντησή σου')}<span className="hint">{t('The customer gets an email that you answered.', 'Ο πελάτης παίρνει email ότι απάντησες.')}</span><textarea className="input" rows={6} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <button className="btn btn-primary" disabled={!text.trim()}>{t('Send answer', 'Στείλε απάντηση')}</button>
    </form></>;
  const sorted = [...list].sort((a, b) => Number(a.last.from_grove) - Number(b.last.from_grove));
  return <>
    <h1>{t('Messages', 'Μηνύματα')}</h1>
    {list.length === 0 ? <p className="muted">{t('Messages from families show up here.', 'Εδώ θα βλέπεις τα μηνύματα των οικογενειών.')}</p> :
      <div className="card list">{sorted.map((x) => <button key={x.tree.id} onClick={() => show(x)}><span className="grow"><b>{x.tree.tree_name ?? x.tree.planted_for ?? ''} #{x.tree.number}</b><span className="muted clip">{x.last.body}</span></span><span className={x.last.from_grove ? 'muted' : 'waiting'}>{x.last.from_grove ? ago(x.last.created_at) : t('Waiting', 'Περιμένει')}</span></button>)}</div>}
  </>;
}
