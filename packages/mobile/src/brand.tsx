import { Image, View, type ImageSourcePropType } from 'react-native';
import { useFonts } from 'expo-font';
import { Txt } from './ui';

// Metro includes bundled assets only when their paths can be resolved statically.
/* eslint-disable @typescript-eslint/no-require-imports */
const fonts = {
  FlowInterRegular: require('../assets/fonts/Inter-Regular.ttf'),
  FlowInterMedium: require('../assets/fonts/Inter-Medium.ttf'),
  FlowInterSemiBold: require('../assets/fonts/Inter-SemiBold.ttf'),
  FlowInterBold: require('../assets/fonts/Inter-Bold.ttf'),
};
const confluence: ImageSourcePropType = require('../assets/figma/brand/confluence.png');
const illustrations = {
  start: require('../assets/figma/illustrations/start.png'),
  empty: require('../assets/figma/illustrations/empty.png'),
  budget: require('../assets/figma/illustrations/budget.png'),
  review: require('../assets/figma/illustrations/review.png'),
} satisfies Record<string, ImageSourcePropType>;
/* eslint-enable @typescript-eslint/no-require-imports */

export function useBrandFonts() {
  const [loaded] = useFonts(fonts);
  return loaded;
}

export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <Image
      source={confluence}
      style={{ width: size, height: size }}
      accessible={false}
      resizeMode="contain"
    />
  );
}

export function Wordmark({ size = 32 }: { size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <BrandMark size={size} />
      <Txt
        style={{
          fontSize: 18,
          lineHeight: 24,
          fontWeight: '700',
          flexShrink: 1,
        }}
      >
        money flow.
      </Txt>
    </View>
  );
}

export function Illustration({
  name,
  width = 220,
}: {
  name: keyof typeof illustrations;
  width?: number;
}) {
  return (
    <Image
      source={illustrations[name]}
      style={{ width, height: (width * 165) / 220, maxWidth: '100%' }}
      resizeMode="contain"
      accessible={false}
    />
  );
}
