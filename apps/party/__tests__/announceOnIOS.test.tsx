/**
 * The counter's iOS announcement. A live region is an Android prop, so on iOS the change is
 * spoken through announceForAccessibility instead: once per change, never on mount, and never on
 * Android, where the live region already speaks.
 */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { AccessibilityInfo, Platform } from 'react-native';

import { useAnnounceOnIOS } from '../src/announceOnIOS';

function Counter({ label }: { label: string }) {
  useAnnounceOnIOS(label);
  return null;
}

async function renderCounts(labels: string[]) {
  // Because React Native's Jest setup already makes this a mock, spyOn hands back that same mock
  // with the calls of earlier tests still on it; cleared here, each test counts only its own.
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  announce.mockClear();
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    tree = ReactTestRenderer.create(<Counter label={labels[0]} />);
  });
  for (const label of labels.slice(1)) {
    await act(async () => {
      tree.update(<Counter label={label} />);
    });
  }
  await act(async () => {
    tree.unmount();
  });
  return announce;
}

const originalOS = Platform.OS;
afterEach(() => {
  Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
  jest.restoreAllMocks();
});

test('on iOS, announces each change and not the first render', async () => {
  Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
  const announce = await renderCounts(['3 of 6', '3 of 6', '4 of 6', '5 of 6']);
  expect(announce.mock.calls).toEqual([['4 of 6'], ['5 of 6']]);
});

test('on Android, announces nothing: the live region speaks there', async () => {
  Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
  const announce = await renderCounts(['3 of 6', '4 of 6']);
  expect(announce).not.toHaveBeenCalled();
});
