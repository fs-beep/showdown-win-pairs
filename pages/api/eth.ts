import type { NextApiRequest, NextApiResponse } from 'next';
import { Interface } from 'ethers';

const RPC = process.env.RPC_URL as string;
const CONTRACT = (process.env.CONTRACT_ADDR || '0xae2afe4d192127e6617cfa638a94384b53facec1') as string;
const TOPIC0 = '0xccc938abc01344413efee36b5d484cedd3bf4ce93b496e8021ba021fed9e2725';
const MAX_BLOCK_SPAN = 100_000;

type Log = any;
type Row = {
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

const iface = new Interface([
  "event GameResultEvent(uint256 gameNumber, string gameId, string startedAt, string winningPlayer, string winningClasses, string losingPlayer, string losingClasses, string gameLength, string endReason)",
]);

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const toHex = (n: number) => '0x' + n.toString(16);

async function rpc(body: any, attempts = 4, base = 250) {
  let last: any;
  for (let i=0;i<attempts;i++){
    try{
      const res = await fetch(RPC, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)});
      if (!res.ok) { if (res.status===429 || res.status>=500) throw new Error('HTTP '+res.status); }
      const j = await res.json();
      if (Array.isArray(j)) {
        const err = j.find((x: any)=>x?.error);
        if (err) throw new Error(err.error?.message || 'Batch error');
      } else if (j?.error) throw new Error(j.error?.message || 'RPC error');
      return j;
    }catch(e:any){
      last = e;
      await sleep(Math.round(base*Math.pow(1.6,i) + Math.random()*120));
    }
  }
  throw last || new Error('RPC failed');
}

async function getBlockByTag(tag: string) {
  const j = await rpc({ jsonrpc:'2.0', id:1, method:'eth_getBlockByNumber', params:[tag, false] });
  const b = j?.result;
  if (!b) throw new Error('block not found for '+tag);
  return { num: parseInt(b.number,16), ts: parseInt(b.timestamp,16) };
}
async function getBlockByNumber(n: number){ return getBlockByTag(toHex(n)); }
async function getEarliest(){ return getBlockByTag('earliest'); }
async function getLatest(){ return getBlockByTag('latest'); }

async function findBlockAtOrAfter(targetTs: number) {
  const earliest = await getEarliest(); const latest = await getLatest();
  if (targetTs <= earliest.ts) return earliest.num;
  if (targetTs > latest.ts) return latest.num;
  let lo = earliest.num, hi = latest.num;
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo)/2);
    const b = await getBlockByNumber(mid);
    if (b.ts >= targetTs) hi = mid; else lo = mid + 1;
  }
  return lo;
}
async function findBlockAtOrBefore(targetTs: number) {
  const earliest = await getEarliest(); const latest = await getLatest();
  if (targetTs < earliest.ts) return earliest.num;
  if (targetTs >= latest.ts) return latest.num;
  let lo = earliest.num, hi = latest.num;
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo + 1)/2);
    const b = await getBlockByNumber(mid);
    if (b.ts <= targetTs) lo = mid; else hi = mid - 1;
  }
  return lo;
}

function buildRanges(fromBlock: number, toBlock: number){
  const out: Array<{from:number;to:number}> = [];
  let s = fromBlock;
  while (s <= toBlock) {
    const e = Math.min(s + MAX_BLOCK_SPAN - 1, toBlock);
    out.push({ from: s, to: e });
    s = e + 1;
  }
  return out;
}

async function fetchLogsChunked(fromBlock: number, toBlock: number){
  const ranges = buildRanges(fromBlock, toBlock);
  let all: Log[] = [];
  for (let i=0;i<ranges.length;i+=12){
    const chunk = ranges.slice(i, i+12);
    const batch = chunk.map((r,idx)=>({
      jsonrpc:'2.0', id: i+idx+100, method:'eth_getLogs',
      params:[{ fromBlock: toHex(r.from), toBlock: toHex(r.to), address: CONTRACT, topics:[TOPIC0] }]
    }));
    const j = await rpc(batch, 4, 200);
    for (const resp of j) all = all.concat(resp.result || []);
  }
  const uniq = new Map<string, Log>();
  for (const log of all) {
    const key = `${log.transactionHash}-${parseInt(log.logIndex,16)}`;
    uniq.set(key, log);
  }
  return Array.from(uniq.values());
}

function decode(log: Log): Row | null {
  try {
    const parsed = iface.parseLog({ topics: (log as any).topics, data: (log as any).data }) as any;
    if (!parsed || !parsed.args) return null;
    const args = parsed.args as any[];
    const gameNumber = args[0];
    const gameId = args[1];
    const startedAt = args[2];
    const winningPlayer = args[3];
    const winningClasses = args[4];
    const losingPlayer = args[5];
    const losingClasses = args[6];
    const gameLength = args[7];
    const endReason = args[8];
    return {
      blockNumber: parseInt((log as any).blockNumber, 16),
      txHash: (log as any).transactionHash,
      gameNumber: Number(gameNumber?.toString?.() ?? gameNumber),
      gameId: String(gameId),
      startedAt: String(startedAt),
      winningPlayer: String(winningPlayer),
      winningClasses: String(winningClasses),
      losingPlayer: String(losingPlayer),
      losingClasses: String(losingClasses),
      gameLength: String(gameLength),
      endReason: String(endReason),
    };
  } catch (e) {
    return null;
  }
}
}

// ---- Simple in-memory cache (per server instance) ----
type CacheState = { fromBlock: number; toBlock: number; logs: Log[]; };
const globalAny = global as any;
if (!globalAny.__SHOWDOWN_CACHE__) globalAny.__SHOWDOWN_CACHE__ = null as CacheState | null;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Access-Control-Allow-Origin', process.env.ALLOWED_ORIGINS || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'content-type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  try{
    const { startDate, endDate } = (req.body || {});
    // Convert dates (YYYY-MM-DD) to epoch boundaries
    const toStartEpoch = (s?: string) => s ? Math.floor(new Date(`${s}T00:00:00`).getTime()/1000) : undefined;
    const toEndEpoch = (s?: string) => s ? Math.floor(new Date(`${s}T23:59:59`).getTime()/1000) : undefined;

    const startTs = toStartEpoch(startDate);
    const endTs = toEndEpoch(endDate);

    const earliest = await getEarliest();
    const latest = await getLatest();

    const fromBlock = startTs ? await findBlockAtOrAfter(startTs) : earliest.num;
    const toBlock = endTs ? await findBlockAtOrBefore(endTs) : latest.num;
    if (toBlock < fromBlock) return res.json({ rows: [] });

    // merge with cache
    let cache: CacheState | null = globalAny.__SHOWDOWN_CACHE__;
    if (!cache) {
      const logs = await fetchLogsChunked(fromBlock, toBlock);
      cache = { fromBlock, toBlock, logs };
      globalAny.__SHOWDOWN_CACHE__ = cache;
    } else {
      // Expand backwards
      if (fromBlock < cache.fromBlock) {
        const newLogs = await fetchLogsChunked(fromBlock, cache.fromBlock - 1);
        cache.logs = newLogs.concat(cache.logs);
        cache.fromBlock = fromBlock;
      }
      // Expand forwards
      if (toBlock > cache.toBlock) {
        const newLogs = await fetchLogsChunked(cache.toBlock + 1, toBlock);
        cache.logs = cache.logs.concat(newLogs);
        cache.toBlock = toBlock;
      }
    }

    // Slice from cache for requested range
    const rows = (cache.logs || [])
      .filter((l: Log) => {
        const bn = parseInt(l.blockNumber, 16);
        return bn >= fromBlock && bn <= toBlock;
      })
      .map(decode)
      .filter((r: any) => !!r) as Row[];

    rows.sort((a,b)=>a.blockNumber - b.blockNumber);
    res.json({ rows, fromBlock, toBlock });

  }catch(e:any){
    res.status(500).send(e?.message || 'Server error');
  }
}
