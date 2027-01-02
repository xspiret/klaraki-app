import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { photoUrl, treeUpdates, weatherAt, type Weather } from '../lib/api';
import { useApp } from '../lib/app-context';
import { useI18n } from '../lib/i18n';
import { termOf } from '../lib/term';
import type { Update } from '../lib/types';
import { Logo, Screen, useTimeAgo } from '../components/Layout';
import { IconAward, IconChevron, IconPin, IconShare } from '../components/Icons';
import Rings from '../components/Rings';
import Reviews from '../components/Reviews';

/** Olive year by month: Dec-Feb rest, Mar-May blossom, Jun-Sep fruit, Oct-Nov harvest. */
const SEASONS: { months: number[]; name: [string, string]; line: [string, string] }[] = [
  { months: [11, 0, 1], name: ['Roots', 'Ρίζες'], line: ['Above ground all is quiet. Underneath, the roots are spreading.', 'Πάνω από τη γη όλα ήσυχα. Από κάτω οι ρίζες απλώνονται.'] },
  { months: [2, 3, 4], name: ['Blossom', 'Άνθη'], line: ['Tiny white flowers are opening on the branches.', 'Μικρά λευκά άνθη ανοίγουν στα κλαδιά.'] },
  { months: [5, 6, 7, 8], name: ['Olives', 'Καρπός'], line: ['Long, hot days. The olives are growing and filling with oil.', 'Μεγάλες, ζεστές μέρες. Οι ελιές μεγαλώνουν και γεμίζουν λάδι.'] },
  { months: [9, 10], name: ['Harvest', 'Συγκομιδή'], line: ['The nets are out and the olives are coming down.', 'Τα δίχτυα στρώθηκαν και οι ελιές μαζεύονται.'] }
];

function sky(code: number): [string, string] {
  if (code <= 1) return ['Clear sky', 'Καθαρός ουρανός'];
  if (code <= 3) return ['Cloudy', 'Συννεφιά'];
  if (code <= 48) return ['Fog', 'Ομίχλη'];
  if (code <= 57) return ['Drizzle', 'Ψιχάλες'];
  if (code <= 67 || (code >= 80 && code <= 82)) return ['Rain', 'Βροχή'];
  if (code <= 86) return ['Snow', 'Χιόνι'];
  return ['Thunderstorm', 'Καταιγίδα'];
}

export default function Home() {
  const { current, tenant, trees, setCurrent } = useApp();
  const { t, date, num } = useI18n();
  const timeAgo = useTimeAgo();
  const [weather, setWeather] = useState<Weather | null>(null);
  const [latest, setLatest] = useState<Update | null>(null);
  const [copied, setCopied] = useState(false);
  const tree = current?.tree;

  useEffect(() => {
    if (!tree) return;
    let live = true;
    setWeather(null); setLatest(null);
    // Before planting there are no coordinates yet: show the weather in Koroni.
    weatherAt(Number(tree.lat ?? 36.796), Number(tree.lng ?? 21.957)).then((w) => live && setWeather(w));
    treeUpdates(tree).then((u) => live && setLatest(u[0] ?? null)).catch(() => {});
    return () => { live = false; };
  }, [tree]);

  if (!current || !tree || !tenant) return null;
  const season = SEASONS.findIndex((s) => s.months.includes(new Date().getMonth()));
  const term = termOf(tree);
  const name = tree.tree_name ?? tree.planted_for ?? t(`Tree #${tree.number}`, `Δέντρο #${tree.number}`);
  const place = tenant.location?.split(',')[0] ?? '';
  const photo = photoUrl(tree.hero_photo) ?? photoUrl(tenant.tree_photo);
  const oilLeft = tree.oil_deliveries_total - tree.oil_deliveries_done;

  async function share() {
    const data = { title: name, text: t(`I have an olive tree in ${place}, Greece. Meet ${name}.`, `Έχω μια ελιά στην Κορώνη. Αυτό είναι: ${name}.`), url: 'https://klaraki.com' };
    if (navigator.share) { await navigator.share(data).catch(() => {}); return; }
    try { await navigator.clipboard.writeText(`${data.text} ${data.url}`); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* not allowed */ }
  }

  return (
    <Screen>
      <div className="topbar mob"><Logo height={38} /></div>
      {trees && trees.length > 1 && (
        <div className="tree-pick" role="group" aria-label={t('Choose tree', 'Διάλεξε δέντρο')}>
          {trees.map((x) => <button key={x.tree.id} className={`pick${x.tree.id === tree.id ? ' on' : ''}`} aria-pressed={x.tree.id === tree.id} onClick={() => setCurrent(x.tree.id)}>{x.tree.tree_name ?? x.tree.planted_for ?? `#${x.tree.number}`}</button>)}
        </div>
      )}
      <div className="home">
        <div className="hero">
          {photo && <img src={photo} alt="" />}
          <div className="hero-caption">
            <p>{t('Tree', 'Δέντρο')} #{tree.number}{place ? ` · ${t(place, place === 'Koroni' ? 'Κορώνη' : place)}` : ''}</p>
            <h1>{name}</h1>
          </div>
        </div>

        <section className="card term" aria-labelledby="term-h">
          <h2 id="term-h" className="sr">{t('Your time together', 'Ο χρόνος σας μαζί')}</h2>
          {term.left === null ? (
            <Rings progress={0} years={3} label={t(`${term.together} days together`, `${term.together} μέρες μαζί`)}>
              <b>{num(term.together)}</b><span>{t('days together', 'μέρες μαζί')}</span>
            </Rings>
          ) : (
            <Rings progress={term.progress} years={Math.round((term.total ?? 365) / 365)}
              label={t(`${term.together} days together, ${term.left} days left`, `${term.together} μέρες μαζί, απομένουν ${term.left}`)}>
              <b>{num(term.left)}</b><span>{term.left === 1 ? t('day left', 'μέρα ακόμη') : t('days left', 'μέρες ακόμη')}</span>
            </Rings>
          )}
          <div className="term-side">
            <dl>
              <div><dt>{t('Together', 'Μαζί')}</dt><dd>{num(term.together)} {term.together === 1 ? t('day', 'μέρα') : t('days', 'μέρες')}</dd></div>
              <div><dt>{t('Since', 'Από')}</dt><dd>{date(tree.adopted_on)}</dd></div>
              {tree.term_ends_on && <div><dt>{term.state === 'ended' ? t('Ended', 'Έληξε') : t('Until', 'Έως')}</dt><dd>{date(tree.term_ends_on)}</dd></div>}
            </dl>
            {term.state === 'ended' && <p>{t('Your adoption has ended. Your tree is still in our grove.', 'Η υιοθεσία έληξε. Το δέντρο σου είναι ακόμη στον ελαιώνα μας.')}</p>}
            {tree.term_ends_on && <Link className={`btn ${term.state === 'active' ? 'btn-ghost' : 'btn-clay'}`} to="/shop?renew=1">{t('Renew', 'Ανανέωση')}</Link>}
          </div>
        </section>

        <section className="card">
          <div className="between"><h2>{t('The grove now', 'Ο ελαιώνας τώρα')}</h2>{weather && <span className="weather"><b>{weather.temp}°</b> {t(...sky(weather.code))}</span>}</div>
          <ol className="year">{SEASONS.map((s, i) => <li key={s.name[0]} className={i === season ? 'on' : ''} aria-current={i === season ? 'step' : undefined}>{t(...s.name)}</li>)}</ol>
          <p>{t(...SEASONS[season].line)}</p>
        </section>

        {latest && (
          <Link to="/journal" className="card linkcard">
            {latest.photo && <img src={photoUrl(latest.photo)!} alt="" />}
            <span className="grow"><b>{latest.title}</b><span className="muted">{latest.author ?? tenant.name}, {timeAgo(latest.created_at)}</span></span>
            <IconChevron size={20} />
          </Link>
        )}

        <section className="card">
          <h2>{t('About your tree', 'Για το δέντρο σου')}</h2>
          <dl className="facts">
            <Fact k={t('Variety', 'Ποικιλία')} v={tenant.species === 'olive' ? t('Koroneiki olive', 'Κορωνέικη ελιά') : tenant.species_label} />
            <Fact k={t('Package', 'Πακέτο')} v={tree.package} />
            {tree.planted_for && <Fact k={t('Planted for', 'Αφιερωμένο σε')} v={tree.planted_for} />}
            <Fact k={t('Planting', 'Φύτευση')} v={tree.planted_on ? date(tree.planted_on) : t('Soon. We’ll send a photo.', 'Σύντομα. Θα στείλουμε φωτογραφία.')} />
            {tree.row_label && <Fact k={t('Spot in the grove', 'Θέση')} v={tree.row_label} />}
            {tree.oil_deliveries_total > 0 && <Fact k={t('Oil in your package', 'Λάδι στο πακέτο')} v={oilLeft > 0 ? t(`${oilLeft} of ${tree.oil_deliveries_total} deliveries to come`, `Απομένουν ${oilLeft} από ${tree.oil_deliveries_total} αποστολές`) : t('All delivered', 'Παραδόθηκε')} />}
          </dl>
          <div className="actions">
            <Link className="btn btn-ghost btn-s" to="/certificate"><IconAward size={18} />{t('Certificate', 'Πιστοποιητικό')}</Link>
            {tree.lat && tree.lng && <a className="btn btn-ghost btn-s" href={`https://www.google.com/maps/search/?api=1&query=${tree.lat},${tree.lng}`} target="_blank" rel="noreferrer"><IconPin size={18} />{t('Map', 'Χάρτης')}</a>}
            <button className="btn btn-ghost btn-s" onClick={share}><IconShare size={18} />{copied ? t('Copied', 'Αντιγράφηκε') : t('Share', 'Κοινοποίηση')}</button>
          </div>
        </section>
        <Reviews />
      </div>
    </Screen>
  );
}
function Fact({ k, v }: { k: string; v: string }) { return <div><dt>{k}</dt><dd>{v}</dd></div>; }
