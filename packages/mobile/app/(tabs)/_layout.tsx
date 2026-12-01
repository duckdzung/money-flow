import { Tabs } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { FlowNavigatorBar } from '../../src/flow-tab-bar';
import { usePalette } from '../../src/theme';

export const unstable_settings = { initialRouteName: 'index' };

export default function TabLayout() {
  const p = usePalette();
  const initialReduceMotion = useReducedMotion();
  const [reduceMotion, setReduceMotion] = useState(initialReduceMotion);
  useEffect(() => {
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduceMotion,
    );
    return () => subscription.remove();
  }, []);
  return (
    <Tabs
      backBehavior="history"
      tabBar={(props) => <FlowNavigatorBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: p.bg },
        animation: reduceMotion ? 'none' : 'fade',
      }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="history" />
      <Tabs.Screen name="budget" />
      <Tabs.Screen name="reports" />
    </Tabs>
  );
}
