// ====== State ======
const state = {
  priceUsd: 0,
  usdToEgp: 50, // fallback FX
  data: null,
};

// ====== Helpers ======
const $ = (id) => document.getElementById(id);
const fmt = (n, d = 2) =>
  isFinite(n)
    ? Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
    : '—';
const fmtBig = (n) => {
  if (!isFinite(n)) return '—';
  if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(2) + 'K';
  return fmt(n, 0);
};

function setVal(id, newText, prevNum, currNum) {
  const el = $(id);
  if (!el) return;
  el.textContent = newText;
  if (prevNum != null && currNum != null && prevNum !== currNum) {
    el.classList.remove('flash-up', 'flash-down');
    void el.offsetWidth;
    el.classList.add(currNum > prevNum ? 'flash-up' : 'flash-down');
  }
}

// ====== Tabs <-> Swiper ======
const swiper = new Swiper('.mainSwiper', {
  slidesPerView: 1,
  spaceBetween: 16,
  pagination: { el: '.swiper-pagination', clickable: true },
  navigation: { nextEl: '.swiper-button-next', prevEl: '.swiper-button-prev' },
  keyboard: { enabled: true },
  autoHeight: false,
});
const tabs = document.querySelectorAll('.tab');
tabs.forEach((t) =>
  t.addEventListener('click', () => swiper.slideTo(parseInt(t.dataset.i, 10)))
);
swiper.on('slideChange', () => {
  tabs.forEach((t, i) => t.classList.toggle('active', i === swiper.activeIndex));
  const active = document.querySelector('.tab.active');
  if (active) active.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
});

// ====== Fetch TON data (CoinGecko) ======
async function fetchTon() {
  try {
    const r = await fetch(
      'https://api.coingecko.com/api/v3/coins/the-open-network?localization=false&tickers=false&community_data=false&developer_data=false'
    );
    if (!r.ok) throw new Error('coingecko');
    const d = await r.json();
    const m = d.market_data;
    const prev = state.priceUsd;
    state.priceUsd = m.current_price.usd;
    state.data = {
      priceUsd: m.current_price.usd,
      priceEgpDirect: m.current_price.egp,
      change24: m.price_change_percentage_24h,
      volume: m.total_volume.usd,
      mcap: m.market_cap.usd,
      high24: m.high_24h.usd,
      low24: m.low_24h.usd,
      ath: m.ath.usd,
      atl: m.atl.usd,
      supply: m.circulating_supply,
    };
    if (m.current_price.egp && m.current_price.usd) {
      state.usdToEgp = m.current_price.egp / m.current_price.usd;
    }
    renderAll(prev);
  } catch (e) {
    // soft simulate small drift to keep "live" feel if API rate-limits
    if (state.priceUsd) {
      const prev = state.priceUsd;
      state.priceUsd = +(state.priceUsd * (1 + (Math.random() - 0.5) * 0.002)).toFixed(4);
      if (state.data) state.data.priceUsd = state.priceUsd;
      renderAll(prev);
    }
  }
}

// ====== Renderers ======
function renderAll(prevPrice) {
  const d = state.data;
  if (!d) return;
  const egp = d.priceUsd * state.usdToEgp;
  setVal('priceUsd', '$' + fmt(d.priceUsd, 4), prevPrice, d.priceUsd);
  setVal('priceEgp', fmt(egp, 2) + ' ج.م');
  const ch = d.change24 || 0;
  const chEl = $('change24');
  chEl.textContent = (ch >= 0 ? '+' : '') + fmt(ch, 2) + '%';
  chEl.classList.toggle('up', ch >= 0);
  chEl.classList.toggle('down', ch < 0);
  setVal('volume', '$' + fmtBig(d.volume));
  setVal('mcap', '$' + fmtBig(d.mcap));
  setVal('high24', '$' + fmt(d.high24, 4));
  setVal('low24', '$' + fmt(d.low24, 4));
  setVal('holders', fmtBig(d.supply || 0));

  // Calculator
  updateCalc();

  // Flow (derived from volume & change for live feel)
  const inflow = d.volume * (0.5 + Math.max(0, ch) / 100);
  const outflow = d.volume - inflow;
  setVal('inflow', '$' + fmtBig(inflow));
  setVal('outflow', '$' + fmtBig(outflow));
  const net = inflow - outflow;
  const netEl = $('netflow');
  netEl.textContent = (net >= 0 ? '+$' : '-$') + fmtBig(Math.abs(net));
  netEl.classList.toggle('up', net >= 0);
  netEl.classList.toggle('down', net < 0);
  setVal('whales', fmtBig(Math.floor(d.volume / 50000)) + ' معاملة');
  $('flowAlert').innerHTML =
    Math.abs(ch) > 3
      ? `<b class="${ch > 0 ? 'up' : 'down'}">⚡ تحرك قوي مكتشف:</b> تغير ${fmt(ch, 2)}% خلال 24 ساعة مع حجم تداول ${fmtBig(d.volume)}$.`
      : 'السوق في حالة استقرار نسبي. لا توجد تحركات غير طبيعية في الوقت الحالي.';

  // Investors
  setVal('activeWallets', fmtBig(Math.floor((d.supply || 1e8) / 35)));
  setVal('holders2', fmtBig(Math.floor((d.supply || 1e8) / 30)));
  const growth = (Math.abs(ch) * 0.12 + 0.4).toFixed(2);
  $('growth').textContent = '+' + growth + '%';
  $('holdersDelta').textContent = '+' + fmtBig(Math.floor(d.volume / 80000));

  // Analysis
  const upPct = Math.max(15, Math.min(85, 50 + (ch || 0) * 4));
  const downPct = 100 - upPct;
  $('upBar').style.width = upPct + '%';
  $('downBar').style.width = downPct + '%';
  $('upPct').textContent = upPct.toFixed(0) + '%';
  $('downPct').textContent = downPct.toFixed(0) + '%';
  const sig = $('signal');
  sig.classList.remove('up', 'down');
  if (upPct > 60) {
    sig.textContent = '🟢 إشارة صعود';
    sig.classList.add('up');
  } else if (upPct < 40) {
    sig.textContent = '🔴 إشارة هبوط';
    sig.classList.add('down');
  } else {
    sig.textContent = '🟡 إشارة محايدة';
  }
  $('analysisText').textContent =
    `بناءً على تغير السعر (${fmt(ch, 2)}%) وحجم التداول (${fmtBig(d.volume)}$) خلال 24 ساعة.`;

  // Alerts
  renderAlerts(d);
}

function renderAlerts(d) {
  const list = [];
  if (d.priceUsd >= d.high24 * 0.995)
    list.push({ t: 'up', txt: `كسر مقاومة قوية عند $${fmt(d.high24, 4)}` });
  if (d.priceUsd <= d.low24 * 1.005)
    list.push({ t: 'down', txt: `اقتراب من دعم عند $${fmt(d.low24, 4)}` });
  if (Math.abs(d.change24) > 3)
    list.push({
      t: d.change24 > 0 ? 'up' : 'down',
      txt: `تحرك قوي في السعر: ${fmt(d.change24, 2)}%`,
    });
  if (d.volume > 100e6) list.push({ t: 'up', txt: `ارتفاع حجم التداول: $${fmtBig(d.volume)}` });
  const el = $('alerts');
  if (!list.length) {
    el.innerHTML = '<div class="alert">🔔 لا توجد تنبيهات حالياً، السوق هادئ.</div>';
    return;
  }
  el.innerHTML = list
    .map(
      (a) =>
        `<div class="alert ${a.t}"><div class="ico">${a.t === 'up' ? '🚀' : '⚠️'}</div><div>${a.txt}</div></div>`
    )
    .join('');
}

// ====== Calculator ======
function updateCalc() {
  const amt = parseFloat($('tonAmount').value) || 0;
  const usd = amt * state.priceUsd;
  const egp = usd * state.usdToEgp;
  $('resUsd').textContent = fmt(usd, 4) + ' USD';
  $('resEgp').textContent = fmt(egp, 2) + ' EGP';
}
$('tonAmount').addEventListener('input', updateCalc);
document.querySelectorAll('.quick button').forEach((b) =>
  b.addEventListener('click', () => {
    $('tonAmount').value = b.dataset.q;
    updateCalc();
  })
);

// ====== News (CryptoPanic free public, fallback to static) ======
async function loadNews() {
  const el = $('news');
  try {
    const r = await fetch(
      'https://api.coingecko.com/api/v3/coins/the-open-network/status_updates?per_page=8'
    );
    const d = await r.json();
    const items = d.status_updates || [];
    if (!items.length) throw new Error('empty');
    el.innerHTML = items
      .map(
        (i) =>
          `<a class="news-item" href="${i.project?.public_notice || '#'}" target="_blank" rel="noopener">
        <h3>${(i.description || '').slice(0, 120)}</h3>
        <p>${new Date(i.created_at).toLocaleString('ar-EG')}</p>
      </a>`
      )
      .join('');
  } catch {
    el.innerHTML = `
      <a class="news-item" href="https://ton.org/blog" target="_blank" rel="noopener"><h3>مدونة TON الرسمية</h3><p>تحديثات ومستجدات شبكة TON من المصدر</p></a>
      <a class="news-item" href="https://www.coingecko.com/en/coins/toncoin" target="_blank" rel="noopener"><h3>صفحة TON على CoinGecko</h3><p>أحدث الإحصائيات وحركة السوق</p></a>
      <a class="news-item" href="https://tonscan.org/" target="_blank" rel="noopener"><h3>TONScan — مستكشف الشبكة</h3><p>تصفح المعاملات والمحافظ مباشرة</p></a>`;
  }
}

// ====== TradingView ======
function initChart() {
  if (typeof TradingView === 'undefined') return;
  new TradingView.widget({
    container_id: 'tv_chart',
    autosize: true,
    symbol: 'BINANCE:TONUSDT',
    interval: '60',
    timezone: 'Africa/Cairo',
    theme: 'dark',
    style: '1',
    locale: 'ar_AE',
    toolbar_bg: '#0e1626',
    enable_publishing: false,
    hide_side_toolbar: false,
    allow_symbol_change: false,
    withdateranges: true,
    studies: ['MASimple@tv-basicstudies'],
  });
}

// ====== Boot ======
fetchTon();
loadNews();
initChart();
// Real fetch every 10s to respect API limits; UI ticks every 1s with micro-drift for live feel
setInterval(fetchTon, 10000);
setInterval(() => {
  if (!state.data) return;
  const prev = state.priceUsd;
  state.priceUsd = +(state.priceUsd * (1 + (Math.random() - 0.5) * 0.0008)).toFixed(6);
  state.data.priceUsd = state.priceUsd;
  renderAll(prev);
}, 1000);
setInterval(loadNews, 5 * 60 * 1000);