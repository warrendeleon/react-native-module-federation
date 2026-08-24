/**
 * What this stack promises, checked against the contract package it actually ships.
 *
 * The twin swaps RTK Query and an injected slice for one QueryClient and one Zustand store, both
 * exported from @pokedex/contracts. These tests pin the four behaviours the swap rests on: the cap
 * lives in the store's own action, setState goes around it, the shared client's staleTime lets a
 * second screen read the first one's fetch, and invalidating the key prefix reaches every query
 * under it.
 */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { MAX_PARTY, partyStore, pokemonKeys, queryClient } from '@pokedex/contracts';

const bulbasaur = { id: 1, name: 'Bulbasaur', spriteUri: 'sprite://1' };

function Observer({ queryKey, queryFn }: { queryKey: readonly unknown[]; queryFn: () => Promise<string> }) {
  const query = useQuery({ queryKey, queryFn });
  return <Text>{query.data ?? '-'}</Text>;
}

const settle = () =>
  act(async () => {
    await new Promise<void>(resolve => {
      setTimeout(() => resolve(), 20);
    });
  });

afterEach(() => {
  partyStore.setState({ members: [] });
  queryClient.clear();
});

test('add stops at MAX_PARTY and gives every member its own uid', () => {
  for (let i = 0; i < MAX_PARTY + 2; i++) {
    partyStore.getState().add(bulbasaur);
  }
  const { members } = partyStore.getState();
  expect(members).toHaveLength(MAX_PARTY);
  expect(new Set(members.map(member => member.uid)).size).toBe(MAX_PARTY);
});

test('setState goes around the cap: the rule lives in add, not in the store', () => {
  for (let i = 0; i < MAX_PARTY; i++) {
    partyStore.getState().add(bulbasaur);
  }
  partyStore.setState(state => ({ members: [...state.members, { ...bulbasaur, uid: 'past-the-cap' }] }));
  expect(partyStore.getState().members).toHaveLength(MAX_PARTY + 1);
});

test("a second observer of the same key reads the shared client's cache instead of fetching", async () => {
  const queryFn = jest.fn(async () => 'detail');
  const key = pokemonKeys.detail(1);
  let first!: ReactTestRenderer.ReactTestRenderer;
  let second!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    first = ReactTestRenderer.create(
      <QueryClientProvider client={queryClient}><Observer queryKey={key} queryFn={queryFn} /></QueryClientProvider>,
    );
  });
  await settle();
  await act(async () => {
    second = ReactTestRenderer.create(
      <QueryClientProvider client={queryClient}><Observer queryKey={key} queryFn={queryFn} /></QueryClientProvider>,
    );
  });
  await settle();
  expect(queryFn).toHaveBeenCalledTimes(1);
  await act(async () => {
    first.unmount();
    second.unmount();
  });
});

test('invalidating pokemonKeys.all refetches the list and every detail under it', async () => {
  const listFn = jest.fn(async () => 'list');
  const detailFn = jest.fn(async () => 'detail');
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    tree = ReactTestRenderer.create(
      <QueryClientProvider client={queryClient}>
        <Observer queryKey={pokemonKeys.list()} queryFn={listFn} />
        <Observer queryKey={pokemonKeys.detail(25)} queryFn={detailFn} />
      </QueryClientProvider>,
    );
  });
  await settle();
  await act(async () => {
    await queryClient.invalidateQueries({ queryKey: pokemonKeys.all });
  });
  expect(listFn).toHaveBeenCalledTimes(2);
  expect(detailFn).toHaveBeenCalledTimes(2);
  await act(async () => {
    tree.unmount();
  });
});
