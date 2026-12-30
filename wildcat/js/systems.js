// Parts of the game that run by themselves. Each may export start(g), called once for a new company,
// and day(g, r), called at the end of every day after the day's flow and sales are known. Order matters.
import * as people from './people.js';
import * as research from './research.js';
import * as clean from './clean.js';
import * as cities from './cities.js';
import * as reserves from './reserves.js';
import * as rivals from './rivals.js';
import * as auctions from './auctions.js';
import * as shares from './shares.js';
import * as waste from './waste.js';
import * as seas from './seas.js';
import * as blowout from './blowout.js';
import * as partners from './partners.js';
import * as revive from './revive.js';
import * as influence from './influence.js';
import * as unlock from './unlock.js';
import * as hedges from './hedges.js';
import * as oldwells from './oldwells.js';
import * as paper from './paper.js';
import * as events from './events.js';
import * as selling from './selling.js';
import * as dues from './dues.js';
import * as rescue from './rescue.js';
import * as opening from './opening.js';
import * as spills from './spills.js';
import * as gear from './gear.js';
import * as backing from './backing.js';
import * as engineer from './engineer.js';
import * as character from './character.js';
import * as grudges from './grudges.js';
import * as projects from './projects.js';
import * as turns from './turns.js';
import * as reasons from './reasons.js';
import * as story from './story.js';
// The few that also run during the lesson. The rest would only interrupt it.
export const CALM = [people, clean, cities, reserves, revive, engineer, selling];
export const SYSTEMS = [people, gear, research, clean, cities, reserves, rivals, auctions, shares, waste, seas, blowout, partners, backing, revive, hedges, oldwells, spills, events, engineer, selling, dues, rescue, opening, paper, influence, unlock, character, grudges, turns, projects, reasons, story];
