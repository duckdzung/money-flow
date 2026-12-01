import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { FlowProvider } from '../src/flow';
import { usePalette } from '../src/theme';

export const unstable_settings = { initialRouteName: '(tabs)' };

export default function RootLayout() {
  const colors = usePalette();
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaProvider>
        <FlowProvider>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.bg },
            }}
          >
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="[section]" />
          </Stack>
        </FlowProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
