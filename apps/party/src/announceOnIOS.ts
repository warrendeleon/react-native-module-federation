import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

// --- A counter that changes while focus is elsewhere has to say so (SC 4.1.3). The counter's
// accessibilityLiveRegion does that on Android only: it is an Android prop, and VoiceOver ignores
// it. So on iOS the new label is announced directly, once per change and never on mount, and
// Android is left to its live region, so TalkBack does not hear the change twice. ---
export function useAnnounceOnIOS(label: string): void {
  const previous = useRef(label);
  useEffect(() => {
    if (previous.current === label) {
      return;
    }
    previous.current = label;
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(label);
    }
  }, [label]);
}
