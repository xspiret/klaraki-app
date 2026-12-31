import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { deleteReply, quickReplies, saveReply } from '../../lib/api';
import { useApp } from '../../lib/app-context';
import { useI18n } from '../../lib/i18n';
import type { QuickReply } from '../../lib/types';
import { useErrorText } from '../../components/Layout';

/** Saved answers: one tap puts the text in the box, where it can still be changed before sending. */
export function Replies({ pick }: { pick: (body: string) => void }) {
  const { tenant } = useApp();
  const { t } = useI18n();
  const errorText = useErrorText();
  const [list, setList] = useState<QuickReply[]>([]);
  const [manage, setManage] = useState(false);
  const [edit, setEdit] = useState<{ id?: string; title: string; body: string } | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => { if (tenant) try { setList(await quickReplies(tenant)); } catch (e) { setError(errorText(e)); } }, [tenant]); // eslint-disable-line
  useEffect(() => { load(); }, [load]);
  async function run(fn: () => Promise<void>) { setError(''); try { await fn(); setEdit(null); await load(); } catch (e) { setError(errorText(e)); } }
  const save = (e: FormEvent) => { e.preventDefault(); run(() => saveReply(tenant!, { ...edit!, title: edit!.title.trim(), body: edit!.body.trim() })); };
  return (
    <section>
      <div className="between"><b>{t('Saved answers', 'Έτοιμες απαντήσεις')}</b><button type="button" className="link" onClick={() => { setManage(!manage); setEdit(null); }}>{manage ? t('Done', 'Τέλος') : t('Change them', 'Άλλαξέ τες')}</button></div>
      {!manage && <div className="tree-pick">{list.map((r) => <button type="button" key={r.id} className="pick" onClick={() => pick(r.body)}>{r.title}</button>)}</div>}
      {manage && !edit && <div className="card list">
        {list.map((r) => <button type="button" key={r.id} onClick={() => setEdit(r)}><span className="grow"><b>{r.title}</b><span className="muted clip">{r.body}</span></span></button>)}
        <button type="button" onClick={() => setEdit({ title: '', body: '' })}><b>{t('Add a new one', 'Πρόσθεσε καινούρια')}</b></button>
      </div>}
      {edit && <form className="card" onSubmit={save}>
        <label className="field">{t('Short name, only you see it', 'Σύντομο όνομα, το βλέπεις μόνο εσύ')}<input className="input" required maxLength={60} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></label>
        <label className="field">{t('Text', 'Κείμενο')}<textarea className="input" required rows={5} maxLength={2000} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} /></label>
        <div className="actions"><button className="btn btn-primary btn-s">{t('Save', 'Αποθήκευση')}</button><button type="button" className="btn btn-ghost btn-s" onClick={() => setEdit(null)}>{t('Cancel', 'Άκυρο')}</button>
          {edit.id && <button type="button" className="link" onClick={() => run(() => deleteReply(edit.id!))}>{t('Delete', 'Διαγραφή')}</button>}</div>
      </form>}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
