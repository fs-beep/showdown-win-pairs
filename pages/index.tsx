import React, { useMemo, useState } from 'react';
import Head from 'next/head';
import { motion } from 'framer-motion';
import { Loader2, Play, Server, Download, ShieldAlert, Calendar } from 'lucide-react';

type MatchRow = {
  blockNumber: number;
  txHash: string;
  gameNumber: number;
  gameId: string;
  startedAt: string;
  winningPlayer: string;
  winningClasses: string;
  losingPlayer: string;
  losingClasses: string;
  gameLength: string;
  endReason: string;
};

const SHOWDOWN_LOGO = "/images/showdown_small.jpg";
const SHOWDOWN_BANNER = "/images/showdown_large.jpeg";
const MIN_DATE = '2025-07-25';

function fmtDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth()+1).padStart(2,'0');
  const day = String(d.getDate()).padStart(2,'0');
  return `${y}-${m}-${day}`;
}

export default function Home() {
  const [startDate, setStartDate] = useState<string>(MIN_DATE);
  const [endDate, setEndDate] = useState<string>("");
  const [player, setPlayer] = useState<string>("megaflop");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<MatchRow[]>([]);
  const [matrixOnlyPlayer, setMatrixOnlyPlayer] = useState<boolean>(false);
  const [oppQuery, setOppQuery] = useState<string>("");

  const stats = useMemo(() => {
    const p = player.trim().toLowerCase();
    const winRows = rows.filter(r => r.winningPlayer?.trim?.().toLowerCase() === p);
    const loseRows = rows.filter(r => r.losingPlayer?.trim?.().toLowerCase() === p);
    const wins = winRows.length;
    const losses = loseRows.length;
    const total = wins + losses;
    const winrate = total ? (wins / total) : 0;

    const classCounts = new Map<string, number>();
    for (const r of winRows) {
      const cls = (r.winningClasses ?? '').trim();
      if (!cls) continue;
      classCounts.set(cls, (classCounts.get(cls) || 0) + 1);
    }
    let dominantClass: string | null = null;
    let dominantClassCount = 0;
    for (const [cls, cnt] of classCounts.entries()) {
      if (cnt > dominantClassCount) { dominantClass = cls; dominantClassCount = cnt; }
    }
    const dominantClassPct = wins ? (dominantClassCount / wins) : 0;

    return { wins, losses, total, winrate, dominantClass, dominantClassCount, dominantClassPct };
  }, [rows, player]);

  const filtered = useMemo(() => {
    const p = player.trim().toLowerCase();
    return rows
      .filter(r => r.winningPlayer?.trim?.().toLowerCase() === p || r.losingPlayer?.trim?.().toLowerCase() === p)
      .map(r => ({
        ...r,
        result: r.winningPlayer?.trim?.().toLowerCase() === p ? 'W' : 'L',
        opponent: r.winningPlayer?.trim?.().toLowerCase() === p ? r.losingPlayer : r.winningPlayer,
      }))
      .sort((a, b) => b.blockNumber - a.blockNumber);
  }, [rows, player]);

  const classStats = useMemo(() => {
    const p = player.trim().toLowerCase();
    const map = new Map<string, { wins: number; losses: number; total: number }>();
    for (const r of rows) {
      if (r.winningPlayer?.trim?.().toLowerCase() === p) {
        const cls = (r.winningClasses ?? '').trim() || '(unknown)';
        const s = map.get(cls) || { wins: 0, losses: 0, total: 0 };
        s.wins += 1; s.total += 1; map.set(cls, s);
      } else if (r.losingPlayer?.trim?.().toLowerCase() === p) {
        const cls = (r.losingClasses ?? '').trim() || '(unknown)';
        const s = map.get(cls) || { wins: 0, losses: 0, total: 0 };
        s.losses += 1; s.total += 1; map.set(cls, s);
      }
    }
    const out = Array.from(map.entries()).map(([klass, s]) => ({ klass, ...s, winrate: s.total ? s.wins / s.total : 0 }));
    out.sort((a,b) => b.total - a.total || b.winrate - a.winrate);
    return out;
  }, [rows, player]);

  const classVsClass = useMemo(() => {
    const p = player.trim().toLowerCase();
    const subset = matrixOnlyPlayer
      ? rows.filter(r => r.winningPlayer?.trim?.().toLowerCase() === p || r.losingPlayer?.trim?.().toLowerCase() === p)
      : rows;

    const classesSet = new Set<string>();
    const wins: Record<string, Record<string, number>> = {};
    for (const r of subset) {
      const w = (r.winningClasses ?? '').trim();
      const l = (r.losingClasses ?? '').trim();
      if (!w || !l) continue;
      if (!w.includes('/') || !l.includes('/')) continue;
      classesSet.add(w); classesSet.add(l);
      if (!wins[w]) wins[w] = {};
      wins[w][l] = (wins[w][l] ?? 0) + 1;
    }
    const classes = Array.from(classesSet).sort();
    const matrix = classes.map(rowClass => {
      const cells = classes.map(colClass => {
        if (rowClass === colClass) return { colClass, pct: null as number | null, wins: 0, losses: 0, total: 0 };
        const w_rc_cc = (wins[rowClass]?.[colClass]) ?? 0;
        const w_cc_rc = (wins[colClass]?.[rowClass]) ?? 0;
        const total = w_rc_cc + w_cc_rc;
        const pct = total > 0 ? w_rc_cc / total : null;
        return { colClass, pct, wins: w_rc_cc, losses: w_cc_rc, total };
      });
      return { rowClass, cells };
    });
    return { classes, matrix };
  }, [rows, player, matrixOnlyPlayer]);

  const [headsUp, setHeadsUp] = useState<any[]>([]);
  const [oppQuery, setOppQuery] = useState<string>("");
  const filteredHU = useMemo(() => {
    const q = oppQuery.trim().toLowerCase();
    if (!q) return headsUp;
    return headsUp.filter(h => h.opponent?.toLowerCase().includes(q));
  }, [headsUp, oppQuery]);

  const applyPreset = (kind: 'today'|'last7'|'last30'|'thisMonth'|'prevMonth'|'allTime') => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (kind === 'today') {
      setStartDate(fmtDate(today)); setEndDate(fmtDate(today));
    } else if (kind === 'last7') {
      const start = new Date(today); start.setDate(start.getDate()-6);
      setStartDate(fmtDate(start)); setEndDate(fmtDate(today));
    } else if (kind === 'last30') {
      const start = new Date(today); start.setDate(start.getDate()-29);
      setStartDate(fmtDate(start)); setEndDate(fmtDate(today));
    } else if (kind === 'thisMonth') {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      setStartDate(fmtDate(start)); setEndDate(fmtDate(today));
    } else if (kind === 'prevMonth') {
      const startPrev = new Date(today.getFullYear(), today.getMonth()-1, 1);
      const endPrev = new Date(today.getFullYear(), today.getMonth(), 0);
      setStartDate(fmtDate(startPrev)); setEndDate(fmtDate(endPrev));
    } else if (kind === 'allTime') {
      setStartDate(MIN_DATE); setEndDate('');
    }
  };

  const downloadJSON = (filename: string, data: any) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const run = async () => {
    setError(null);
    setLoading(true);
    setRows([]);
    setHeadsUp([]);
    try {
      const res = await fetch("/api/eth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startDate, endDate })
      });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      const rows: MatchRow[] = data.rows || [];
      rows.sort((a,b)=>a.blockNumber - b.blockNumber);
      setRows(rows);

      // Build heads-up from rows on client (same logic as React build)
      const p = player.trim().toLowerCase();
      const map = new Map<string, { wins: number; losses: number; classMap: Map<string, { wins: number; losses: number }>; oppClassMap: Map<string, { wins: number; losses: number }> }>();
      for (const r of rows) {
        let opp: string | null = null;
        let pClass = '';
        let oClass = '';
        let isWin = false;
        if (r.winningPlayer?.trim?.().toLowerCase() === p) {
          opp = r.losingPlayer;
          pClass = (r.winningClasses ?? '').trim();
          oClass = (r.losingClasses ?? '').trim();
          isWin = true;
        } else if (r.losingPlayer?.trim?.().toLowerCase() === p) {
          opp = r.winningPlayer;
          pClass = (r.losingClasses ?? '').trim();
          oClass = (r.winningClasses ?? '').trim();
          isWin = false;
        } else continue;
        const key = opp || '(unknown)';
        const ent = map.get(key) || { wins: 0, losses: 0, classMap: new Map(), oppClassMap: new Map() };
        if (isWin) ent.wins += 1; else ent.losses += 1;
        if (pClass) {
          const cs = ent.classMap.get(pClass) || { wins: 0, losses: 0 };
          if (isWin) cs.wins += 1; else cs.losses += 1;
          ent.classMap.set(pClass, cs);
        }
        if (oClass) {
          const os = ent.oppClassMap.get(oClass) || { wins: 0, losses: 0 };
          if (isWin) os.wins += 1; else os.losses += 1;
          ent.oppClassMap.set(oClass, os);
        }
        map.set(key, ent);
      }
      const out = Array.from(map.entries()).map(([opponent, e]) => {
        const total = e.wins + e.losses;
        const winrate = total ? e.wins / total : 0;
        const classes = Array.from(e.classMap.entries()).map(([klass, s]) => {
          const tot = s.wins + s.losses;
          return { klass, wins: s.wins, losses: s.losses, total: tot, winrate: tot ? s.wins / tot : 0 };
        }).sort((a,b)=> b.total - a.total || b.winrate - a.winrate);
        const oppClasses = Array.from(e.oppClassMap.entries()).map(([klass, s]) => {
          const tot = s.wins + s.losses;
          return { klass, wins: s.wins, losses: s.losses, total: tot, winrate: tot ? s.wins / tot : 0 };
        }).sort((a,b)=> b.total - a.total || b.winrate - a.winrate);
        let dominantClass: string | undefined;
        let domCount = 0;
        for (const c of classes) { if (c.wins > domCount) { domCount = c.wins; dominantClass = c.klass; } }
        const dominantClassPct = e.wins ? domCount / e.wins : 0;
        return { opponent, wins: e.wins, losses: e.losses, total, winrate, dominantClass, dominantClassPct, classes, oppClasses };
      });
      out.sort((a,b)=> b.total - a.total || b.winrate - a.winrate);
      setHeadsUp(out);

    } catch (e:any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Head>
        <title>Showdown Winrate Checker</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <div className="container">
        <div className="badge">This tool was brought to you by <b style={{marginLeft:4, marginRight:4}}>megaflop</b><a href="https://x.com/fisiroky" target="_blank" rel="noreferrer">Follow on X</a></div>
        <div className="flex mt">
          <img src={SHOWDOWN_LOGO} alt="Showdown logo" style={{height:40, width:40, borderRadius:8}}/>
          <motion.h1 initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} style={{fontSize:28, fontWeight:700, margin:0, marginLeft:10}}>Showdown Winrate Checker</motion.h1>
        </div>
        <p className="small mt">Pick a <b>start</b> and <b>end</b> date (local). We resolve them to blocks server‑side and return decoded <code>GameResultEvent</code> logs with daily caching.</p>

        <img className="mt rounded" src={SHOWDOWN_BANNER} alt="Showdown banner" style={{width:'100%'}}/>

        <div className="grid grid-2 mt2">
          <div className="card">
            <div className="flex" style={{gap:8}}><Server size={16}/> <span style={{fontSize:14,fontWeight:600}}>Filters</span></div>
            <label className="small mt">Player Name</label>
            <input className="input" value={player} onChange={(e)=>setPlayer(e.target.value)} placeholder="megaflop"/>

            <div className="grid grid-2 mt">
              <div>
                <label className="small">Start date</label>
                <div className="flex">
                  <Calendar size={16}/>
                  <input type="date" className="input" value={startDate} min={MIN_DATE} onChange={(e)=>setStartDate(e.target.value < MIN_DATE ? MIN_DATE : e.target.value)} />
                </div>
              </div>
              <div>
                <label className="small">End date (empty = latest)</label>
                <div className="flex">
                  <Calendar size={16}/>
                  <input type="date" className="input" value={endDate} min={MIN_DATE} onChange={(e)=>setEndDate(e.target.value && e.target.value < MIN_DATE ? MIN_DATE : e.target.value)} />
                </div>
              </div>
            </div>

            <div className="mt small">
              Presets:
              <button className="btn" style={{background:'#fff',color:'#111',border:'1px solid #e5e7eb',marginLeft:8}} onClick={()=>applyPreset('today')}>Today</button>
              <button className="btn" style={{background:'#fff',color:'#111',border:'1px solid #e5e7eb',marginLeft:6}} onClick={()=>applyPreset('last7')}>Last 7</button>
              <button className="btn" style={{background:'#fff',color:'#111',border:'1px solid #e5e7eb',marginLeft:6}} onClick={()=>applyPreset('last30')}>Last 30</button>
              <button className="btn" style={{background:'#fff',color:'#111',border:'1px solid #e5e7eb',marginLeft:6}} onClick={()=>applyPreset('thisMonth')}>This month</button>
              <button className="btn" style={{background:'#fff',color:'#111',border:'1px solid #e5e7eb',marginLeft:6}} onClick={()=>applyPreset('prevMonth')}>Prev month</button>
              <button className="btn" style={{background:'#fff',color:'#111',border:'1px solid #e5e7eb',marginLeft:6}} onClick={()=>applyPreset('allTime')}>All time</button>
            </div>

            <button className="btn mt2" onClick={run} disabled={loading}>
              {loading ? <Loader2 size={16} className="spin"/> : <Play size={16}/>}
              {loading ? 'Fetching…' : 'Compute Winrate'}
            </button>
            {error && (
              <div className="card mt" style={{borderColor:'#fecaca', background:'#fef2f2', color:'#991b1b'}}>
                <div className="flex"><ShieldAlert size={16}/> <b style={{marginLeft:6}}>Error</b></div>
                <div className="small" style={{marginTop:6}}>{error}</div>
              </div>
            )}
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-2 mt2">
          <div className="kpi">
            <div className="label">Wins</div>
            <div className="value">{stats.wins}</div>
          </div>
          <div className="kpi">
            <div className="label">Losses</div>
            <div className="value">{stats.losses}</div>
          </div>
          <div className="kpi">
            <div className="label">Win Rate</div>
            <div className="value">{(stats.winrate*100).toFixed(2)}%</div>
          </div>
          <div className="kpi">
            <div className="label">Dominant Class</div>
            <div className="value">{stats.dominantClass || '—'}</div>
          </div>
        </div>

        {/* Per-class table */}
        <div className="card mt2">
          <div className="flex" style={{justifyContent:'space-between'}}>
            <b>Per‑Class Performance for {player || '—'}</b>
            {classStats.length > 0 && (
              <button className="btn" style={{background:'#fff',color:'#111',border:'1px solid #e5e7eb'}} onClick={()=>downloadJSON(`showdown_class_stats_${player||'player'}.json`, classStats)}>
                <Download size={16}/> Download JSON
              </button>
            )}
          </div>
          <div className="table-wrap mt">
            <table>
              <thead>
                <tr>
                  <th>Class</th><th>Wins</th><th>Losses</th><th>Games</th><th>Win Rate</th>
                </tr>
              </thead>
              <tbody>
                {classStats.map((r,i)=>(
                  <tr key={r.klass+i}><td>{r.klass}</td><td>{r.wins}</td><td>{r.losses}</td><td>{r.total}</td><td>{(r.winrate*100).toFixed(1)}%</td></tr>
                ))}
                {classStats.length===0 && <tr><td colSpan={5} className="small">No class stats yet — run a query above.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        {/* Class vs Class matrix */}
        <div className="card mt2">
          <div className="flex" style={{justifyContent:'space-between', alignItems:'center'}}>
            <b>Class vs Class — Win rate of <em>class</em> vs <em>class</em></b>
            <label className="small"><input type="checkbox" checked={matrixOnlyPlayer} onChange={(e)=>setMatrixOnlyPlayer(e.target.checked)} style={{marginRight:6}}/> Only matches incl. {player||'player'}</label>
          </div>
          <div className="small">Only dual‑classes (with a <code>/</code>) are included. Cell shows row‑class win rate vs column‑class with sample size.</div>
          <div className="table-wrap mt">
            <table>
              <thead>
                <tr>
                  <th>Class \ Class</th>
                  {classVsClass.classes.map(c => <th key={c}>{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {classVsClass.matrix.map(row => (
                  <tr key={row.rowClass}>
                    <td><b>{row.rowClass}</b></td>
                    {row.cells.map(cell => {
                      const bg = cell.pct===null ? 'transparent' : `hsl(${Math.round((cell.pct as number)*120)},85%,60%)`;
                      return <td key={row.rowClass+'->'+cell.colClass} style={{textAlign:'center', background:bg}} title={`${cell.wins}/${cell.total} wins`}>{cell.pct===null ? '—' : `${Math.round((cell.pct as number)*100)}% (${cell.total})`}</td>
                    })}
                  </tr>
                ))}
                {classVsClass.classes.length===0 && <tr><td className="small">No data yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        {/* Heads-Up light (search only) */}
        <div className="card mt2">
          <div className="flex" style={{justifyContent:'space-between', alignItems:'center'}}>
            <b>Heads‑Up vs Opponents for {player || '—'}</b>
            <div className="flex">
              <input className="input" placeholder="Search opponent…" value={oppQuery} onChange={(e)=>setOppQuery(e.target.value)} />
              {filteredHU.length>0 && <button className="btn" style={{background:'#fff',color:'#111',border:'1px solid #e5e7eb'}} onClick={()=>downloadJSON(`showdown_heads_up_${player||'player'}.json`, filteredHU)}><Download size={16}/>Download JSON</button>}
            </div>
          </div>
          <div className="table-wrap mt">
            <table>
              <thead>
                <tr><th>Opponent</th><th>Games</th><th>W</th><th>L</th><th>Win Rate</th><th>Dominant Class</th></tr>
              </thead>
              <tbody>
                {filteredHU.map(h=>(
                  <tr key={h.opponent}><td>{h.opponent}</td><td>{h.total}</td><td>{h.wins}</td><td>{h.losses}</td><td>{(h.winrate*100).toFixed(1)}%</td><td>{h.dominantClass || '—'}</td></tr>
                ))}
                {filteredHU.length===0 && <tr><td className="small" colSpan={6}>No heads‑up data yet — fetch first.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        {/* Player-specific matches */}
        <div className="card mt2">
          <div className="flex" style={{justifyContent:'space-between'}}>
            <b>Matches for {player || '—'}</b>
            {filtered.length>0 && (
              <button className="btn" style={{background:'#fff',color:'#111',border:'1px solid #e5e7eb'}} onClick={()=>downloadJSON(`showdown_matches_for_${player||'player'}.json`, filtered)}>
                <Download size={16}/> Download JSON
              </button>
            )}
          </div>
          <div className="table-wrap mt">
            <table>
              <thead>
                <tr><th>Block</th><th>Game #</th><th>Result</th><th>Opponent</th><th>Started</th><th>Reason</th><th>Tx</th></tr>
              </thead>
              <tbody>
                {filtered.map((r,i)=>(
                  <tr key={r.txHash+i}><td>{r.blockNumber}</td><td>{r.gameNumber}</td><td><b>{r.result}</b></td><td>{(r as any).opponent}</td><td>{r.startedAt}</td><td>{r.endReason}</td><td><a target="_blank" rel="noreferrer" href={`https://web3.okx.com/explorer/megaeth-testnet/tx/${r.txHash}`}>tx</a></td></tr>
                ))}
                {filtered.length===0 && <tr><td className="small" colSpan={7}>No matches for this player.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        {/* All decoded matches */}
        <div className="card mt2">
          <div className="flex" style={{justifyContent:'space-between'}}>
            <b>All Decoded Matches ({rows.length})</b>
            {rows.length>0 && <button className="btn" style={{background:'#fff',color:'#111',border:'1px solid #e5e7eb'}} onClick={()=>downloadJSON("showdown_winrate_results.json", rows)}><Download size={16}/>Download JSON</button>}
          </div>
          <div className="table-wrap mt">
            <table>
              <thead>
                <tr><th>Block</th><th>Game #</th><th>Game ID</th><th>Started</th><th>Winner</th><th>Loser</th><th>Reason</th><th>Tx</th></tr>
              </thead>
              <tbody>
                {rows.slice().sort((a,b)=>b.blockNumber - a.blockNumber).map((r,i)=>(
                  <tr key={r.txHash+i}><td>{r.blockNumber}</td><td>{r.gameNumber}</td><td>{r.gameId}</td><td>{r.startedAt}</td><td><b>{r.winningPlayer}</b></td><td>{r.losingPlayer}</td><td>{r.endReason}</td><td><a target="_blank" rel="noreferrer" href={`https://web3.okx.com/explorer/megaeth-testnet/tx/${r.txHash}`}>tx</a></td></tr>
                ))}
                {rows.length===0 && <tr><td className="small" colSpan={8}>No rows yet. Pick a date range and click Compute.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

      </div>
      <style jsx global>{`
        .spin { animation: spin 1s linear infinite }
        @keyframes spin { from {transform:rotate(0)} to {transform:rotate(360deg)} }
      `}</style>
    </>
  );
}
