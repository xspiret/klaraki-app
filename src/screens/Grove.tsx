import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { onNewMessages, sendMessage, treeMessages } from '../lib/api';
import { useApp } from '../lib/app-context';
import type { Message } from '../lib/types';
import { TabBar } from '../components/Layout';
import { IconSend } from '../components/Icons';

const QUICK = ['Can we visit?', 'When is the harvest?', 'Can we order olive oil?'];

export default function Grove() {
  const { current, tenant } = useApp();
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const tree = current?.tree;

  const load = useCallback(() => { if (tree) treeMessages(tree.id).then((m) => setMsgs([...m])).catch(() => {}); }, [tree]);
  useEffect(() => { load(); return tree ? onNewMessages(tree.id, load) : undefined; }, [tree, load]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs]);

  if (!tree || !tenant) return null;

  async function send(body: string) {
    if (!body.trim()) return;
    setText('');
    await sendMessage(tree!, body);
    load();
  }
  const submit = (e: FormEvent) => { e.preventDefault(); send(text); };

  return (
    <div className="screen">
      <header style={{ padding: 'calc(14px + var(--safe-t)) 18px 12px', borderBottom: '1px solid var(--line)', background: 'var(--paper)' }}>
        <h1 style={{ fontSize: 22 }}>Talk to the grove</h1>
        <p className="muted" style={{ fontSize: 13 }}>{tenant.name} · we usually reply within a day</p>
      </header>
      <main className="screen-body" style={{ paddingTop: 0 }}>
        <div className="chat">
          {msgs.length === 0 && <p className="muted" style={{ textAlign: 'center', marginTop: 24 }}>Ask the growers anything about your tree.</p>}
          {msgs.map((m) => <div key={m.id} className={`bubble ${m.from_grove ? 'grove' : 'me'}`}>{m.body}</div>)}
          <div ref={end} />
        </div>
      </main>
      <form className="composer" onSubmit={submit}>
        <div className="quick">{QUICK.map((q) => <button type="button" key={q} onClick={() => send(q)}>{q}</button>)}</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <label style={{ flex: 1, display: 'flex' }}><span className="sr">Message</span>
            <input className="input" style={{ flex: 1, borderRadius: 24, height: 48 }} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write to the grove…" />
          </label>
          <button className="send" aria-label="Send"><IconSend size={20} /></button>
        </div>
      </form>
      <TabBar />
    </div>
  );
}
