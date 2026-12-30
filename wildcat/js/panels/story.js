// The story of the company so far, its score, and the last page when it ends.
import { score, total, rank, years, retire } from '../story.js';
import { esc, big, day, dl } from '../kit.js';

let sure = false, closed = null;
const list = (g, n = 99) => `<ol class="story">${[...(g.story?.list || [])].sort((a, b) => a.day - b.day).slice(-n).map(o => `<li><time>${day(g, o.day)}</time><b>${esc(o.title)}</b><span>${esc(o.text)}</span>${o.i != null ? `<button class="link" data-do="goto" data-v="${o.i}">Show me</button>` : ''}</li>`).join('')}</ol>`;
const marks = g => { const n = total(g); return `<p class="score"><b>${n}</b><span>out of 1,000<br>${rank(n)}</span></p>${dl(score(g).map(([k, v]) => [k, v]))}`; };
export default {
  tab: 'Our story',
  html: g => `<h2>The story of ${esc(g.name)}</h2>${marks(g)}<h3>Days to remember</h3>${g.story?.list.length ? list(g) : '<p class="note">Nothing yet. Go and find some oil.</p>'}
  ${g.over ? '' : `<h3>Retire</h3><p class="note">Ends the game here and keeps this score. You can also play for ever.</p><div class="row">${sure ? '<button data-do="storyEnd">Yes, retire</button><button data-do="storySure">Keep going</button>' : '<button data-do="storySure">Hand over the keys</button>'}</div>`}`,
  dialog(g) {
    if (!g.over || g.lesson || closed === g.seed + '/' + g.day) return ''; const why = g.retired ? 'You retired' : g.sold ? `You sold up for ${big(g.sold)}` : 'The company is gone';
    return `<h2>${why}</h2><p>${esc(g.name)} lasted ${years(g)} years.</p>${marks(g)}<h3>What people will remember</h3>${list(g, 8).replace(/<button.*?<\/button>/g, '')}<div class="row"><button class="main" data-do="storyClose">Look round once more</button></div><p class="note">A new company starts from the menu, top left.</p>`;
  },
  DO: { storySure() { sure = !sure; return null; }, storyEnd(g) { sure = false; return retire(g); }, storyClose(g) { closed = g.seed + '/' + g.day; return null; } },
};
