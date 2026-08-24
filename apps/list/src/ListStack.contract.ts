import type { ListStackModule } from '@pokedex/contracts';

import ListStack from './ListStack';

// In an ambient declaration its compiler believes and never checks against this app, the host types
// `listApp/ListStack` with ListStackModule from the contract. This assignment is the remote's half,
// holding the stack this app exposes to the same definition, so a stack that stops matching the
// contract (one that grows a required prop, say) fails this app's own type check.
export const listStackContract: ListStackModule = ListStack;
