/* TokenNgo — static-first realtime crypto dashboard for GitHub Pages.
 * Public/keyless sources only. Never put private API keys in this file.
 */

const API = {
  cmcTop100: 'https://pro-api.coinmarketcap.com/public-api/v3/cryptocurrency/listings/latest?start=1&limit=100&convert=USD',
  cmcGlobal: 'https://pro-api.coinmarketcap.com/public-api/v1/global-metrics/quotes/latest?convert=USD',
  dexTopBoosts: 'https://api.dexscreener.com/token-boosts/top/v1',
  dexLatestBoosts: 'https://api.dexscreener.com/token-boosts/latest/v1',
  dexProfiles: 'https://api.dexscreener.com/token-profiles/latest/v1',
  dexTakeovers: 'https://api.dexscreener.com/community-takeovers/latest/v1',
  dexAds: 'https://api.dexscreener.com/ads/latest/v1',
  dexTokens: (chain, addresses) => `https://api.dexscreener.com/tokens/v1/${encodeURIComponent(chain)}/${addresses.map(encodeURIComponent).join(',')}`,
};

const NATIVE_CHAINS = {
  BTC:'Bitcoin', ETH:'Ethereum', SOL:'Solana', BNB:'BNB Chain', XRP:'XRP Ledger', ADA:'Cardano',
  DOGE:'Dogecoin', TRX:'TRON', AVAX:'Avalanche', SUI:'Sui', TON:'TON', HBAR:'Hedera', XLM:'Stellar',
  BCH:'Bitcoin Cash', LTC:'Litecoin', DOT:'Polkadot', NEAR:'NEAR', APT:'Aptos', ATOM:'Cosmos', ICP:'Internet Computer',
  XMR:'Monero', ETC:'Ethereum Classic', FIL:'Filecoin', TAO:'Bittensor', KAS:'Kaspa', ALGO:'Algorand', SEI:'Sei'
};

const state = {
  view: 'top100',
  query: '',
  chain: 'all',
  sort: 'rank',
  top100: [],
  dex: [],
  global: null,
  loading: true,
  errors: [],
  lastUpdated: null,
};

const el = id => document.getElementById(id);
const dom = {
  search: el('globalSearch'), refresh: el('refreshBtn'), lastUpdated: el('lastUpdated'), ticker: el('ticker'),
  cap: el('marketCapMetric'), capChange: el('marketCapChange'), volume: el('volumeMetric'), dominance: el('btcDominanceMetric'),
  dexCount: el('dexCountMetric'), dexVolume: el('dexVolumeMetric'), chainFilter: el('chainFilter'), sort: el('sortSelect'),
  head: el('tableHead'), body: el('tableBody'), table: el('marketTable'), loading: el('loadingState'), empty: el('emptyState'),
  status: el('statusBanner'), rowCount: el('rowCount'), eyebrow: el('viewEyebrow'), title: el('viewTitle'), subtitle: el('viewSubtitle'),
  dialog: el('detailDialog'), detail: el('detailContent'), closeDialog: el('closeDialog')
};

function num(v, fallback = 0) { const n = Number(v); return Number.isFinite(n) ? n : fallback; }
function compact(v) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
  const n = Number(v), a = Math.abs(n);
  if (a >= 1e12) return `$${(n/1e12).toFixed(2)}T`;
  if (a >= 1e9) return `$${(n/1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(n/1e6).toFixed(2)}M`;
  if (a >= 1e3) return `$${(n/1e3).toFixed(2)}K`;
  return `$${n.toLocaleString('en-US',{maximumFractionDigits:2})}`;
}
function price(v) {
  const n = Number(v); if (!Number.isFinite(n)) return '—';
  if (n >= 1000) return `$${n.toLocaleString('en-US',{maximumFractionDigits:2})}`;
  if (n >= 1) return `$${n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:4})}`;
  if (n >= .01) return `$${n.toFixed(4)}`;
  if (n >= .0001) return `$${n.toFixed(6)}`;
  return `$${n.toPrecision(4)}`;
}
function pct(v) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
  const n = Number(v); return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;
}
function cls(v) { const n = Number(v); return !Number.isFinite(n) || n === 0 ? 'neutral' : n > 0 ? 'pos' : 'neg'; }
function escapeHtml(s='') { return String(s).replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c])); }
function chunk(arr, size) { const out=[]; for(let i=0;i<arr.length;i+=size) out.push(arr.slice(i,i+size)); return out; }
function chainLabel(chain='') { return chain.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase()); }

async function fetchJSON(url, timeout = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(), timeout);
  try {
    const r = await fetch(url, { headers: { 'Accept':'application/json' }, signal: controller.signal });
    if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
    return await r.json();
  } finally { clearTimeout(timer); }
}

function normalizeCMC(item) {
  const q = item.quote?.USD || {};
  const symbol = String(item.symbol || '').toUpperCase();
  const platform = item.platform?.name || NATIVE_CHAINS[symbol] || 'Native / L1';
  return {
    source:'cmc', key:`cmc:${item.id}`, id:item.id, rank:num(item.cmc_rank, 9999), name:item.name || symbol, symbol,
    image:`https://s2.coinmarketcap.com/static/img/coins/64x64/${item.id}.png`, type:item.platform ? 'Token' : 'Coin', chain:platform,
    price:num(q.price, NaN), change1h:num(q.percent_change_1h, NaN), change24h:num(q.percent_change_24h, NaN), change7d:num(q.percent_change_7d, NaN),
    marketCap:num(q.market_cap, 0), volume24h:num(q.volume_24h, 0), liquidity:null, fdv:num(q.fully_diluted_market_cap, 0),
    circulating:num(item.circulating_supply, 0), totalSupply:num(item.total_supply, 0), maxSupply:num(item.max_supply, 0),
    slug:item.slug || '', tags:item.tags || [], lastUpdated:q.last_updated || item.last_updated || null,
    url:`https://coinmarketcap.com/currencies/${item.slug || ''}/`
  };
}

async function loadCMC() {
  const [list, global] = await Promise.allSettled([fetchJSON(API.cmcTop100), fetchJSON(API.cmcGlobal)]);
  if (list.status === 'fulfilled' && Array.isArray(list.value?.data)) {
    state.top100 = list.value.data.map(normalizeCMC).sort((a,b)=>a.rank-b.rank).slice(0,100);
  } else {
    throw new Error(`CMC Top 100: ${list.reason?.message || 'không có dữ liệu'}`);
  }
  if (global.status === 'fulfilled') state.global = global.value?.data || null;
}

function feedTokens(feed, weight, label) {
  const arr = Array.isArray(feed) ? feed : feed ? [feed] : [];
  return arr.map(x=>({
    chain:String(x.chainId || ''), address:String(x.tokenAddress || ''), image:x.icon || x.openGraph || null,
    url:x.url || null, weight, label, boost:num(x.totalAmount || x.amount,0)
  })).filter(x=>x.chain && x.address);
}

async function loadDexLive() {
  const feeds = await Promise.allSettled([
    fetchJSON(API.dexTopBoosts), fetchJSON(API.dexLatestBoosts), fetchJSON(API.dexProfiles), fetchJSON(API.dexTakeovers), fetchJSON(API.dexAds)
  ]);
  const merged = [
    ...feedTokens(feeds[0].status==='fulfilled'?feeds[0].value:[], 50, 'Top boost'),
    ...feedTokens(feeds[1].status==='fulfilled'?feeds[1].value:[], 35, 'Boost mới'),
    ...feedTokens(feeds[2].status==='fulfilled'?feeds[2].value:[], 22, 'Profile mới'),
    ...feedTokens(feeds[3].status==='fulfilled'?feeds[3].value:[], 16, 'Community'),
    ...feedTokens(feeds[4].status==='fulfilled'?feeds[4].value:[], 8, 'Quảng bá'),
  ];
  const map = new Map();
  for (const x of merged) {
    const k = `${x.chain}:${x.address.toLowerCase()}`;
    const old = map.get(k);
    if (!old) map.set(k, x); else { old.weight=Math.max(old.weight,x.weight); old.boost=Math.max(old.boost,x.boost); if(!old.image) old.image=x.image; }
  }
  const seeds = [...map.values()].sort((a,b)=>(b.weight+b.boost)-(a.weight+a.boost)).slice(0,120);
  const groups = new Map();
  for (const x of seeds) { if(!groups.has(x.chain)) groups.set(x.chain,[]); groups.get(x.chain).push(x); }

  const tasks=[];
  for (const [chain, entries] of groups) {
    for (const part of chunk(entries,30)) tasks.push((async()=>({chain, entries:part, data:await fetchJSON(API.dexTokens(chain,part.map(x=>x.address))) }))());
  }
  const results = await Promise.allSettled(tasks);
  const rows=[];
  for (const result of results) {
    if (result.status !== 'fulfilled') continue;
    const {chain, entries, data} = result.value;
    const pairs = Array.isArray(data) ? data : (data?.pairs || []);
    for (const seed of entries) {
      const candidates = pairs.filter(p => String(p.baseToken?.address||'').toLowerCase() === seed.address.toLowerCase());
      const pair = candidates.sort((a,b)=>num(b.liquidity?.usd)-num(a.liquidity?.usd))[0];
      if (!pair) continue;
      const h24 = pair.txns?.h24 || {};
      const volume = num(pair.volume?.h24,0), liquidity=num(pair.liquidity?.usd,0), mcap=num(pair.marketCap || pair.fdv,0);
      const activity = seed.weight + Math.log10(volume+1)*8 + Math.log10(liquidity+1)*5 + Math.log10(seed.boost+1)*4;
      rows.push({
        source:'dex', key:`dex:${chain}:${seed.address.toLowerCase()}`, id:seed.address, rank:0, name:pair.baseToken?.name || pair.baseToken?.symbol || 'Unknown',
        symbol:String(pair.baseToken?.symbol || '').toUpperCase(), image:pair.info?.imageUrl || seed.image || null, type:'Token', chain:chainLabel(chain), chainId:chain,
        price:num(pair.priceUsd,NaN), change5m:num(pair.priceChange?.m5,NaN), change1h:num(pair.priceChange?.h1,NaN), change6h:num(pair.priceChange?.h6,NaN),
        change24h:num(pair.priceChange?.h24,NaN), change7d:null, marketCap:mcap, volume24h:volume, liquidity, fdv:num(pair.fdv,0),
        buys24h:num(h24.buys,0), sells24h:num(h24.sells,0), tx24h:num(h24.buys,0)+num(h24.sells,0), dexId:pair.dexId || '',
        pairAddress:pair.pairAddress || '', address:seed.address, url:pair.url || seed.url || '', activity, signal:seed.label,
        websites:pair.info?.websites || [], socials:pair.info?.socials || [], pairCreatedAt:pair.pairCreatedAt || null
      });
    }
  }
  const dedup = new Map();
  for (const r of rows) { const old=dedup.get(r.key); if(!old || r.liquidity>old.liquidity) dedup.set(r.key,r); }
  state.dex = [...dedup.values()].sort((a,b)=>b.activity-a.activity).slice(0,100).map((x,i)=>({...x,rank:i+1}));
  if (!state.dex.length) throw new Error('DEX Screener: chưa nhận được dữ liệu pair');
}

function showStatus(message='') {
  dom.status.textContent = message;
  dom.status.classList.toggle('hidden', !message);
}

function updateMetrics() {
  const g = state.global;
  const usd = g?.quote?.USD || {};
  const fallbackCap = state.top100.reduce((s,x)=>s+x.marketCap,0);
  const fallbackVol = state.top100.reduce((s,x)=>s+x.volume24h,0);
  dom.cap.textContent = compact(num(usd.total_market_cap, fallbackCap));
  dom.volume.textContent = compact(num(usd.total_volume_24h, fallbackVol));
  const globalChange = usd.total_market_cap_yesterday_percentage_change ?? usd.total_market_cap_24h_reported_percentage_change;
  dom.capChange.textContent = Number.isFinite(Number(globalChange)) ? `${pct(globalChange)} trong 24h` : 'Toàn thị trường';
  dom.capChange.className = `metric-foot ${cls(globalChange)}`;
  dom.dominance.textContent = Number.isFinite(Number(g?.btc_dominance)) ? `${Number(g.btc_dominance).toFixed(2)}%` : '—';
  dom.dexCount.textContent = state.dex.length ? String(state.dex.length) : '—';
  dom.dexVolume.textContent = state.dex.length ? `${compact(state.dex.reduce((s,x)=>s+x.volume24h,0))} volume 24h` : 'DEX Screener realtime';
}

function updateTicker() {
  const list = state.top100.length ? state.top100.slice(0,12) : state.dex.slice(0,12);
  dom.ticker.innerHTML = list.map(x=>`<div class="ticker-item"><b>${escapeHtml(x.symbol)}</b><span class="ticker-price">${price(x.price)}</span><span class="${cls(x.change24h)}">${pct(x.change24h)}</span></div>`).join('');
}

function currentRows() {
  let rows;
  if (state.view === 'dex') rows = [...state.dex];
  else if (state.view === 'gainers') rows = [...(state.top100.length?state.top100:state.dex)].sort((a,b)=>num(b.change24h,-999)-num(a.change24h,-999));
  else if (state.view === 'losers') rows = [...(state.top100.length?state.top100:state.dex)].sort((a,b)=>num(a.change24h,999)-num(b.change24h,999));
  else rows = [...state.top100];

  if (state.query) {
    const q=state.query.toLowerCase();
    rows=rows.filter(x=>[x.name,x.symbol,x.chain,x.address,x.id].some(v=>String(v||'').toLowerCase().includes(q)));
  }
  if (state.chain !== 'all') rows=rows.filter(x=>x.chain===state.chain);
  if (state.view === 'gainers') rows=rows.filter(x=>num(x.change24h)<=100000 && num(x.change24h)>0);
  if (state.view === 'losers') rows=rows.filter(x=>num(x.change24h)<0);
  if (state.sort === 'marketCap') rows.sort((a,b)=>b.marketCap-a.marketCap);
  if (state.sort === 'volume') rows.sort((a,b)=>b.volume24h-a.volume24h);
  if (state.sort === 'change24h') rows.sort((a,b)=>num(b.change24h,-999)-num(a.change24h,-999));
  if (state.sort === 'liquidity') rows.sort((a,b)=>num(b.liquidity)-num(a.liquidity));
  if (state.sort === 'rank') rows.sort((a,b)=>a.rank-b.rank);
  return rows.slice(0,100);
}

function iconHTML(x) {
  if (!x.image) return `<span class="coin-fallback">${escapeHtml((x.symbol||'?').slice(0,2))}</span>`;
  return `<img class="coin-icon" src="${escapeHtml(x.image)}" alt="" loading="lazy" onerror="this.outerHTML='<span class=&quot;coin-fallback&quot;>${escapeHtml((x.symbol||'?').slice(0,2))}</span>'">`;
}

function renderTable() {
  removeChainGrid(); dom.table.classList.remove('hidden');
  const dexMode = state.view === 'dex';
  dom.head.innerHTML = dexMode ? `<tr><th>#</th><th>Token</th><th>Chain</th><th>DEX</th><th>Giá</th><th>5m</th><th>1h</th><th>24h</th><th>Vốn hóa</th><th>Volume 24h</th><th>Thanh khoản</th><th>TX 24h</th></tr>`
    : `<tr><th>#</th><th>Tài sản</th><th>Loại</th><th>Chain</th><th>Giá</th><th>1h</th><th>24h</th><th>7d</th><th>Vốn hóa</th><th>Volume 24h</th><th>FDV</th></tr>`;
  const rows=currentRows();
  dom.body.innerHTML=rows.map(x=>dexMode?`<tr data-key="${escapeHtml(x.key)}">
    <td class="rank">${x.rank}</td><td><div class="asset-cell">${iconHTML(x)}<div class="asset-name"><strong>${escapeHtml(x.name)}</strong><span>${escapeHtml(x.symbol)}</span></div></div></td>
    <td><span class="chain-badge">${escapeHtml(x.chain)}</span></td><td><span class="type-badge dex">${escapeHtml(x.dexId||x.signal||'DEX')}</span></td>
    <td class="price">${price(x.price)}</td><td class="${cls(x.change5m)}">${pct(x.change5m)}</td><td class="${cls(x.change1h)}">${pct(x.change1h)}</td><td class="${cls(x.change24h)}">${pct(x.change24h)}</td>
    <td>${compact(x.marketCap)}</td><td>${compact(x.volume24h)}</td><td class="liquidity">${compact(x.liquidity)}</td><td>${x.tx24h?.toLocaleString?.()||'—'}</td></tr>`:`<tr data-key="${escapeHtml(x.key)}">
    <td class="rank">${x.rank}</td><td><div class="asset-cell">${iconHTML(x)}<div class="asset-name"><strong>${escapeHtml(x.name)}</strong><span>${escapeHtml(x.symbol)}</span></div></div></td>
    <td><span class="type-badge">${escapeHtml(x.type)}</span></td><td><span class="chain-badge">${escapeHtml(x.chain)}</span></td><td class="price">${price(x.price)}</td>
    <td class="${cls(x.change1h)}">${pct(x.change1h)}</td><td class="${cls(x.change24h)}">${pct(x.change24h)}</td><td class="${cls(x.change7d)}">${pct(x.change7d)}</td>
    <td>${compact(x.marketCap)}</td><td>${compact(x.volume24h)}</td><td>${compact(x.fdv)}</td></tr>`).join('');
  dom.rowCount.textContent=`${rows.length} tài sản`;
  dom.empty.classList.toggle('hidden', rows.length>0);
}

function aggregateChains() {
  const map=new Map();
  const add=(x,source)=>{ const c=x.chain||'Khác'; if(!map.has(c))map.set(c,{chain:c,count:0,marketCap:0,volume:0,dexLiquidity:0,dexCount:0,changes:[]}); const z=map.get(c); z.count++; z.marketCap+=num(x.marketCap); z.volume+=num(x.volume24h); if(source==='dex'){z.dexCount++;z.dexLiquidity+=num(x.liquidity)} if(Number.isFinite(Number(x.change24h)))z.changes.push(Number(x.change24h)); };
  state.top100.forEach(x=>add(x,'cmc')); state.dex.forEach(x=>add(x,'dex'));
  return [...map.values()].map(x=>({...x,avgChange:x.changes.length?x.changes.reduce((a,b)=>a+b,0)/x.changes.length:0})).sort((a,b)=>b.marketCap-a.marketCap || b.volume-a.volume);
}
function removeChainGrid(){document.getElementById('chainGrid')?.remove()}
function renderChains(){
  dom.table.classList.add('hidden'); removeChainGrid();
  const data=aggregateChains().filter(x=>state.chain==='all'||x.chain===state.chain).filter(x=>!state.query||x.chain.toLowerCase().includes(state.query.toLowerCase()));
  const grid=document.createElement('div');grid.id='chainGrid';grid.className='chain-grid';
  grid.innerHTML=data.map(x=>`<article class="chain-card"><div class="chain-card-head"><h3>${escapeHtml(x.chain)}</h3><span class="count">${x.count} assets · ${x.dexCount} DEX</span></div><div class="chain-stats"><div><small>Vốn hóa tài sản</small><strong>${compact(x.marketCap)}</strong></div><div><small>Volume 24h</small><strong>${compact(x.volume)}</strong></div><div><small>Thanh khoản DEX</small><strong>${compact(x.dexLiquidity)}</strong></div><div><small>TB biến động 24h</small><strong class="${cls(x.avgChange)}">${pct(x.avgChange)}</strong></div></div></article>`).join('');
  dom.table.parentNode.appendChild(grid); dom.rowCount.textContent=`${data.length} chain / nền tảng`; dom.empty.classList.toggle('hidden',data.length>0);
}

function updateViewCopy(){
  const copy={
    top100:['MARKET RANKING','100 coin & token hàng đầu','Top 100 theo vốn hóa từ CoinMarketCap Keyless Public API.'],
    dex:['DEX REALTIME','100 token đang nổi bật trên DEX','Tổng hợp feed profile, boost và pair; xếp hạng theo hoạt động, volume và thanh khoản DEX Screener.'],
    chains:['CHAIN MAP','Bức tranh chain / nền tảng','Tổng hợp tài sản Top 100 và hoạt động DEX theo chain.'],
    gainers:['24H MOMENTUM','Tài sản tăng mạnh','Sắp xếp theo mức tăng giá 24 giờ trong tập dữ liệu Top 100.'],
    losers:['24H MOMENTUM','Tài sản giảm mạnh','Sắp xếp theo mức giảm giá 24 giờ trong tập dữ liệu Top 100.']
  }[state.view];
  [dom.eyebrow.textContent,dom.title.textContent,dom.subtitle.textContent]=copy;
}

function updateChainOptions(){
  const values=[...new Set([...state.top100,...state.dex].map(x=>x.chain).filter(Boolean))].sort();
  const keep=state.chain;
  dom.chainFilter.innerHTML='<option value="all">Tất cả chain</option>'+values.map(x=>`<option value="${escapeHtml(x)}">${escapeHtml(x)}</option>`).join('');
  dom.chainFilter.value=values.includes(keep)?keep:'all'; if(!values.includes(keep))state.chain='all';
}

function render(){
  updateViewCopy(); updateMetrics(); updateTicker(); updateChainOptions();
  dom.loading.classList.toggle('hidden',!state.loading);
  if(state.loading)return;
  if(state.view==='chains')renderChains();else renderTable();
}

function allRows(){return [...state.top100,...state.dex]}
function openDetail(key){
  const x=allRows().find(r=>r.key===key); if(!x)return;
  const links=[]; if(x.url)links.push(`<a href="${escapeHtml(x.url)}" target="_blank" rel="noopener">Mở nguồn dữ liệu ↗</a>`);
  if(x.slug)links.push(`<a href="https://coinmarketcap.com/currencies/${escapeHtml(x.slug)}/" target="_blank" rel="noopener">CoinMarketCap ↗</a>`);
  if(x.chainId&&x.address)links.push(`<a href="https://dexscreener.com/${encodeURIComponent(x.chainId)}/${encodeURIComponent(x.address)}" target="_blank" rel="noopener">DEX Screener ↗</a>`);
  dom.detail.innerHTML=`<div class="detail-inner"><div class="detail-title">${iconHTML(x)}<div><h2>${escapeHtml(x.name)} <span class="muted">${escapeHtml(x.symbol)}</span></h2><p>${escapeHtml(x.type)} · ${escapeHtml(x.chain)}${x.dexId?` · ${escapeHtml(x.dexId)}`:''}</p></div></div>
    <div class="detail-metrics"><div class="detail-metric"><small>Giá</small><strong>${price(x.price)}</strong></div><div class="detail-metric"><small>24h</small><strong class="${cls(x.change24h)}">${pct(x.change24h)}</strong></div><div class="detail-metric"><small>Vốn hóa</small><strong>${compact(x.marketCap)}</strong></div><div class="detail-metric"><small>Volume 24h</small><strong>${compact(x.volume24h)}</strong></div><div class="detail-metric"><small>Thanh khoản DEX</small><strong>${compact(x.liquidity)}</strong></div><div class="detail-metric"><small>FDV</small><strong>${compact(x.fdv)}</strong></div></div>
    ${x.address?`<p class="mono muted" style="margin-top:16px;white-space:normal;word-break:break-all">Contract: ${escapeHtml(x.address)}</p>`:''}<div class="detail-links">${links.join('')}</div></div>`;
  dom.dialog.showModal();
}

async function refreshData(initial=false){
  if(state.loading && !initial)return;
  state.loading=true; state.errors=[]; dom.refresh.classList.add('spin'); render(); showStatus('');
  const [cmc,dex]=await Promise.allSettled([loadCMC(),loadDexLive()]);
  if(cmc.status==='rejected')state.errors.push(cmc.reason?.message||'CoinMarketCap lỗi');
  if(dex.status==='rejected')state.errors.push(dex.reason?.message||'DEX Screener lỗi');
  state.loading=false;state.lastUpdated=new Date();dom.lastUpdated.textContent=state.lastUpdated.toLocaleTimeString('vi-VN');dom.refresh.classList.remove('spin');
  if(!state.top100.length&&state.dex.length&&state.view==='top100')state.view='dex';
  showStatus(state.errors.length?`Một số nguồn tạm thời chưa phản hồi: ${state.errors.join(' · ')}. Dashboard đang dùng dữ liệu còn khả dụng.`:'');
  render();
}

function bind(){
  document.querySelectorAll('.nav-tab').forEach(btn=>btn.addEventListener('click',()=>{
    document.querySelectorAll('.nav-tab').forEach(x=>x.classList.remove('active'));btn.classList.add('active');state.view=btn.dataset.view;state.sort=state.view==='dex'?'rank':state.view==='gainers'?'change24h':state.view==='losers'?'change24h':'rank';dom.sort.value=state.sort;render();
  }));
  dom.search.addEventListener('input',e=>{state.query=e.target.value.trim();render()});
  dom.chainFilter.addEventListener('change',e=>{state.chain=e.target.value;render()});
  dom.sort.addEventListener('change',e=>{state.sort=e.target.value;render()});
  dom.refresh.addEventListener('click',()=>refreshData());
  dom.body.addEventListener('click',e=>{const tr=e.target.closest('tr[data-key]');if(tr)openDetail(tr.dataset.key)});
  dom.closeDialog.addEventListener('click',()=>dom.dialog.close());
  dom.dialog.addEventListener('click',e=>{if(e.target===dom.dialog)dom.dialog.close()});
  document.addEventListener('keydown',e=>{if(e.key==='/'&&document.activeElement!==dom.search){e.preventDefault();dom.search.focus()}if(e.key==='Escape'&&dom.dialog.open)dom.dialog.close()});
}

bind();
refreshData(true);
setInterval(()=>refreshData(),60000);
