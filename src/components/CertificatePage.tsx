import { useLayoutEffect, useRef, useState } from 'react';
import type { Tree } from '../lib/types';
import '../certificate.css';

const PAGE = 1122.52; // 297mm in CSS pixels
/** The same certificate customers get on klaraki.com: A4 landscape, in English. On screen it shrinks to fit. */
export default function CertificatePage({ tree }: { tree: Tree }) {
  const wrap = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(0.3);
  const [size, setSize] = useState(62);
  const shown = tree.planted_for ?? tree.tree_name ?? `Tree No. ${tree.number}`;

  useLayoutEffect(() => {
    const el = wrap.current!;
    const fit = () => setScale(Math.min(1, el.clientWidth / PAGE));
    fit();
    const o = new ResizeObserver(fit); o.observe(el);
    return () => o.disconnect();
  }, []);
  // Long names get smaller letters until they fit the 216mm line.
  useLayoutEffect(() => {
    let live = true;
    const fit = () => {
      const el = name.current; if (!live || !el) return;
      el.style.fontSize = '62pt';
      const s = Math.max(18, Math.min(62, Math.floor(62 * (216 * 3.7795) / el.offsetWidth)));
      el.style.fontSize = `${s}pt`; setSize(s);
    };
    fit(); document.fonts?.ready.then(fit);
    return () => { live = false; };
  }, [shown]);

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
          <div className="kicker">{tree.package.replace(/\s+\d+\s+years?$/i, '')}</div>
          <h2 className="title">Certificate of Adoption</h2>
          <div className="intro">A young Koroneiki olive tree {tree.planted_on ? 'was' : 'will be'} planted in our family grove in the name of</div>
          <div className="name"><span ref={name} style={{ fontSize: `${size}pt` }}>{shown}</span></div>
          <div className="rule" />
          {tree.tree_name && <div className="treename">Tree name: <i>{tree.tree_name}</i></div>}
          <div className="info">{col('Tree No.', number)}{col('Planted', planted)}{col('Location', 'Koroni, Messinia, Greece')}{col('GPS', gps)}</div>
          <div className="sign"><div className="s">Spyros &amp; family</div><div className="c">Klaraki Family Grove</div></div>
          <div className="seal"><div className="in"><span className="leaf" /><span className="k">KLARAKI</span><span className="y">{tree.adopted_on.slice(0, 4)}</span></div></div>
          <div className="site"><div className="u">klaraki.com</div><div className="t">Grown with care in the Peloponnese</div></div>
        </div>
      </div>
    </div>
  );
}
