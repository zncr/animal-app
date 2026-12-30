// Panels made outside ui.js. Each file has one default export, an object that may hold:
//   tab: 'Cities'            a page in the Company tool with this name
//   html(g, ui)              the HTML of that page
//   dialog(g)                HTML of a question that needs an answer now, or null. Time stops while it shows
//   DO: { name(g, v, data) } what a button with data-do="name" data-v="..." does. A sentence back means it failed.
//                            A range or select with data-change="name" calls the same with its value when let go
//   buyer(g, b), node(g, n), spot(g, i), well(g, w)   extra HTML at the end of those panels
//   scene(g)                 [{ i, text, cls }] extra name tags on the map
// DO names must be unique across files. Use the helpers in kit.js, and esc() any name a player typed.
import cities from './cities.js';
import events from './events.js';
import auctions from './auctions.js';
import companies from './companies.js';
import reserves from './reserves.js';
import research from './research.js';
import people from './people.js';
import clean from './clean.js';
import extras from './extras.js';
import frack from './frack.js';
import selling from './selling.js';
import guide from './guide.js';
import physics from './physics.js';
import wells2 from './wells2.js';
import influence from './influence.js';
import rescue from './rescue.js';
import backing from './backing.js';
import piping from './piping.js';
import opening from './opening.js';
import path from './path.js';
import spills from './spills.js';
import explain from './explain.js';
import world from './world.js';
import month from './month.js';
import character from './character.js';
import turns from './turns.js';
import projects from './projects.js';
import story from './story.js';
import grudges from './grudges.js';
export const PANELS = [story, month, opening, spills, turns, projects, character, grudges, path, piping, backing, explain, rescue, selling, guide, wells2, physics, cities, events, auctions, companies, reserves, research, people, world, clean, extras, frack, influence];
