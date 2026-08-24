import type { PartyStackModule } from '@pokedex/contracts';

import PartyStack from './PartyStack';

// The host types `partyApp/PartyStack` with PartyStackModule from the contract, in an ambient
// declaration its compiler believes and never checks against this app. This assignment is the
// remote's half: it holds the stack this app exposes to the same definition, so a stack that stops
// matching the contract (one that grows a required prop, say) fails this app's own type check.
export const partyStackContract: PartyStackModule = PartyStack;
