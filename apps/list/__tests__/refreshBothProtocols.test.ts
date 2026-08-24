/**
 * The Refresh gesture's whole mechanism, checked against the real endpoints.
 *
 * The REST list and the GraphQL types live in one shared api and provide one tag, so a single
 * invalidateTags(['PokemonList']) refetches both protocols, and the detail endpoint, which
 * provides no tag, is left alone. Nothing else covers it: drop providesTags from getPokemonTypes
 * and every other suite stays green while the badges stop refreshing.
 */
import { configureStore } from '@reduxjs/toolkit';
import { baseApi, rootReducer } from '@pokedex/contracts';

// The GraphQL answer the parser accepts: the whole Kanto set, one type each.
const typesAnswer = {
  pokemon: Array.from({ length: 151 }, (_, i) => ({
    id: i + 1,
    pokemontypes: [{ type: { name: 'normal' } }],
  })),
};
const mockGraphqlRequest = jest.fn(async () => typesAnswer);
jest.mock('graphql-request', () => ({
  gql: (strings: TemplateStringsArray) => strings.join(''),
  request: () => mockGraphqlRequest(),
}));

// Fake timers keep the store's scheduled work (cache expiry, batched notifies) inside the test's
// lifetime, so nothing fires after Jest tears the environment down.
jest.useFakeTimers();

const restList = { results: [{ name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon/1/' }] };
const restDetail = { id: 1, name: 'bulbasaur', types: [{ type: { name: 'grass' } }] };
const requested: string[] = [];

beforeEach(() => {
  requested.length = 0;
  mockGraphqlRequest.mockClear();
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    requested.push(url);
    const body = url.includes('limit=') ? restList : restDetail;
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as unknown as typeof fetch;
});

test('one invalidated tag refetches the REST list and the GraphQL types, and not the detail', async () => {
  require('../src/listApi');
  require('../src/typesApi');
  require('../src/detailApi');
  const store = configureStore({
    reducer: rootReducer,
    middleware: getDefaultMiddleware => getDefaultMiddleware().concat(baseApi.middleware),
  });
  const endpoints = baseApi.endpoints as unknown as Record<
    string,
    { initiate: (arg?: unknown) => Parameters<typeof store.dispatch>[0] }
  >;
  const subscriptions = [
    store.dispatch(endpoints.getPokemonList.initiate()),
    store.dispatch(endpoints.getPokemonTypes.initiate()),
    store.dispatch(endpoints.getPokemonDetail.initiate(1)),
  ] as unknown as (Promise<unknown> & { unsubscribe: () => void })[];
  await Promise.all(subscriptions);

  const listCalls = () => requested.filter(url => url.includes('limit=')).length;
  const detailCalls = () => requested.filter(url => /pokemon\/1\/?$/.test(url)).length;
  expect([listCalls(), mockGraphqlRequest.mock.calls.length, detailCalls()]).toEqual([1, 1, 1]);

  store.dispatch(baseApi.util.invalidateTags(['PokemonList']));
  await jest.advanceTimersByTimeAsync(50);
  expect([listCalls(), mockGraphqlRequest.mock.calls.length, detailCalls()]).toEqual([2, 2, 1]);

  subscriptions.forEach(subscription => subscription.unsubscribe());
});
