// The shop: what Tokens buy, your wallet, and how buying works during a show.
import { html } from '../lib/html.js';
import { useStore, meOf } from '../store.js';
import { Icon, Coin } from '../ui/icons.js';
import { Money, Notice, Face } from '../ui/kit.js';
import { href } from '../router.js';
import { withDefaults, balances, GAME_NAMES, sortEpisodes } from '../data/rules.js';
import { PageHead, byUid } from './common.js';

export function ShopPage() {
  const s = useStore();
  const me = meOf(s);
  const show = withDefaults(s.show);
  const bal = balances(s.ledger);
  const map = byUid(s.members);
  const next = sortEpisodes(s.episodes).find(e => e.status !== 'done');
  const mine = s.ledger.filter(l => l.uid === me?.uid).slice(-6).reverse();
  return html`<${PageHead} title="Shop" color="grape" icon="bag" sub=${`Win episodes, earn ${show.currency}, spend them mid-game. Up to ${show.purchaseCap} purchases per episode.`}/>
  <div class="wrap section stack loose">
    <div class="grid cols-3">
      <div class="card pad-lg stack tight wallet-card">
        <span class="kpi-label">YOUR WALLET</span>
        <div class="row"><${Coin} size=${44}/><span class="kpi" style="font-size:56px">${bal[me?.uid] || 0}</span><span class="muted" style="font-weight:800">${show.currency}</span></div>
        ${mine.length ? html`<div class="stack tight">${mine.map(l => html`<div class="spread small" key=${l.id}><span>${l.note || l.kind}</span><b>${l.amount > 0 ? '+' : ''}${l.amount}</b></div>`)}</div>`
          : html`<p class="small muted">Win an episode to get ${show.winnerPayout} ${show.currency}.</p>`}
      </div>
      <div class="card pad-lg stack tight" style="grid-column:span 2">
        <span class="kpi-label">EVERYONE</span>
        <div class="wallet-row">${s.members.filter(m => m.status === 'member').sort((a, b) => (bal[b.uid] || 0) - (bal[a.uid] || 0)).map(m => html`<a class="wallet-chip" href=${href('member', m.uid)} key=${m.uid}>
          <${Face} m=${m} size=${44}/><b>${m.name}</b><${Money} n=${bal[m.uid] || 0}/></a>`)}</div>
        <p class="small muted" style="margin:0">Wallets never reset, not even between seasons. Saving up for the finale is a strategy.</p>
      </div>
    </div>

    <section class="stack">
      <h2>Items</h2>
      <div class="grid cols-3">${show.shop.map(it => html`<${ItemCard} it=${it} key=${it.id}/>`)}
        ${next?.special?.name ? html`<${ItemCard} it=${{ ...next.special, id: 'special', icon: 'gift' }} special=${next} map=${map}/>` : null}</div>
    </section>

    <div class="grid cols-2">
      <div class="card pad stack tight">
        <div class="panel-title"><${Icon} name="info"/>How buying works</div>
        <ol class="steps">
          <li>During a live episode, open the <b>Shop</b> panel in the studio.</li>
          <li>Pick an item (and a target if it needs one). ${show.autoApprove ? 'It goes through right away.' : 'The host gets a request and allows it, usually instantly.'}</li>
          <li>The ${show.currency} leave your wallet and the effect lands on stage with a big banner.</li>
          <li>Max ${show.purchaseCap} purchases per person per episode. Shields block the next item aimed at you, then break.</li>
        </ol>
      </div>
      <div class="card pad stack tight">
        <div class="panel-title"><${Icon} name="gift"/>The host special</div>
        <p class="small" style="margin:0">Every host can add one special item to their episode, priced however they like: a Golden Letter in Letter Clues, a Peek in trivia, an Extra Vote in Hot Takes. It's set in the episode planner and only exists for that episode.</p>
        ${next?.special?.name ? html`<${Notice} icon="gift">Next episode's special: <b>${next.special.name}</b> (${next.special.cost}) from ${map[next.hostUid]?.name}.</${Notice}>` : null}
        ${me?.role === 'admin' ? html`<a class="btn sm" href="#admin" style="align-self:flex-start"><${Icon} name="gear"/>Edit shop items</a>` : null}
      </div>
    </div>
  </div>`;
}

function ItemCard({ it, special, map }) {
  return html`<div class=${'card pad item-card' + (special ? ' special' : '')}>
    <div class="spread"><span class="item-ic"><${Icon} name=${it.icon || 'gift'} size=${30}/></span><span class="price"><${Coin} size=${22}/>${it.cost}</span></div>
    <h3 style="margin:6px 0 2px">${it.name}</h3>
    <p class="small" style="margin:0">${it.desc}</p>
    <div class="row tight" style="margin-top:8px">
      ${it.game ? html`<span class="chip tiny">${GAME_NAMES[it.game]} only</span>` : html`<span class="chip tiny">Any game</span>`}
      ${it.target ? html`<span class="chip tiny tomato">Pick a target</span>` : null}
      ${special ? html`<span class="chip tiny sun">Episode ${special.number} only · by ${map[special.hostUid]?.name}</span>` : null}
    </div>
  </div>`;
}
