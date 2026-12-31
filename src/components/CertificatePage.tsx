import { useLayoutEffect, useRef, useState } from 'react';
import type { Tree } from '../lib/types';
import '../certificate.css';

const PAGE = 1122.52; // 297mm in CSS pixels
/** The same certificate customers get on klaraki.com: A4 landscape, in English. On screen it shrinks to fit. */
export default function CertificatePage({ tree }: { tree: Tree }) {
  const wrap = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(0.3);
  const note = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(62);
  const [noteSize, setNoteSize] = useState(17);
  const shown = tree.planted_for ?? tree.tree_name ?? `Tree No. ${tree.number}`;

  useLayoutEffect(() => {
    const el = wrap.current!;
    const fit = () => setScale(Math.min(1, el.clientWidth / PAGE));
    fit();
    const o = new ResizeObserver(fit); o.observe(el);
    return () => o.disconnect();
  }, []);
  // Long names and dedications get smaller letters until they fit, in the same steps as on the site.
  useLayoutEffect(() => {
    let live = true;
    const fit = () => {
      const el = name.current; if (!live || !el) return;
      el.style.fontSize = '62pt';
      const full = el.offsetWidth; let s = 62;
      while (full * s / 62 > 216 * 3.7795 && s > 26) s -= 2;
      el.style.fontSize = `${s}pt`; setSize(s);
      const n = note.current; if (!n) return;
      let m = 17; n.style.fontSize = '17pt';
      while (n.scrollHeight > n.clientHeight + 1 && m > 9) { m -= 0.5; n.style.fontSize = `${m}pt`; }
      setNoteSize(m);
    };
    fit(); document.fonts?.ready.then(fit);
    return () => { live = false; };
  }, [shown, tree.gift_note, tree.tree_name]);

  const number = tree.code.match(/^[A-Z]+-\d+/)?.[0] ?? String(tree.number);
  const planted = tree.planted_on ? new Date(`${tree.planted_on}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Early 2027';
  const gps = tree.lat && tree.lng ? `${Number(tree.lat).toFixed(5)}, ${Number(tree.lng).toFixed(5)}` : 'Sent after planting';
  const col = (lbl: string, val: string) => <div className="col"><div className="lbl">{lbl}</div><div className="val">{val}</div></div>;
  return (
    <div className="kcert-wrap" ref={wrap} style={{ height: PAGE * scale * 210 / 297 }}>
      <div className="kcert" lang="en" style={{ transform: `scale(${scale})` }}>
        <span className="leaf wm tl" /><span className="leaf wm br" /><div className="b1" /><div className="b2" />
        <div className="in-page">
          <div className="logo"><span className="leaf" /><span>klaraki</span></div>
          <div className="kicker">{/^new roots/i.test(tree.package) ? 'New Roots' : 'Whole Tree · Founder'}</div>
          <h2 className="title">Certificate of {tree.planted_on ? 'Planting' : 'Adoption'}</h2>
          <div className="intro">A young Koroneiki olive tree {tree.planted_on ? 'has been' : 'will be'} planted in our family grove in the name of</div>
          <div className="name"><span ref={name} style={{ fontSize: `${size}pt` }}>{shown}</span></div>
          <div className="rule" />
          {tree.gift_note && <div ref={note} className={`dedication${tree.tree_name ? '' : ' alone'}`} style={{ fontSize: `${noteSize}pt` }}>“{tree.gift_note}”</div>}
          {tree.tree_name && <div className="treename">Tree name: <i>{tree.tree_name}</i></div>}
          <div className="info">{col('Tree No.', number)}{col('Planted', planted)}{col('Location', 'Koroni, Messinia, Greece')}{col('GPS', gps)}</div>
          <div className="sign"><div className="s">Spyros &amp; family</div><div className="c">Klaraki Family Grove</div></div>
          <div className="seal"><div className="in"><span className="leaf" /><span className="k">KLARAKI</span><span className="y">{(tree.planted_on ?? tree.adopted_on).slice(0, 4)}</span></div></div>
          <div className="site"><div className="u">klaraki.com</div><div className="t">Grown with care in the Peloponnese</div></div>
        </div>
      </div>
    </div>
  );
}
