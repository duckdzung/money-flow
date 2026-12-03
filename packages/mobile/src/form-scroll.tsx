import {
  type ComponentRef,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Keyboard,
  Platform,
  ScrollView,
  TextInput,
  type ScrollViewProps,
} from 'react-native';
import { focusScrollOffset } from './form-scroll-offset';

export function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () =>
      setVisible(true),
    );
    const hide = Keyboard.addListener('keyboardDidHide', () =>
      setVisible(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}

export function FormScroll({
  onScroll,
  onLayout,
  contentOffset,
  ...props
}: ScrollViewProps) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(contentOffset?.y ?? 0);
  const viewportHeight = useRef(0);
  const pending = useRef<number>(undefined);
  const revealFocusedInput = useCallback(() => {
    if (pending.current !== undefined) cancelAnimationFrame(pending.current);
    pending.current = requestAnimationFrame(() => {
      pending.current = undefined;
      const current = scroll.current;
      const content = current?.getInnerViewRef();
      const input = TextInput.State.currentlyFocusedInput();
      if (!current || !content || !input || !viewportHeight.current) return;
      input.measureLayout(content, (_x, top, _width, height) => {
        if (
          scroll.current !== current ||
          TextInput.State.currentlyFocusedInput() !== input
        )
          return;
        const y = focusScrollOffset({
          top,
          height,
          viewportHeight: viewportHeight.current,
          offset: offset.current,
        });
        if (Math.abs(y - offset.current) > 1) {
          current.scrollTo({ y, animated: false });
        }
      });
    });
  }, []);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', revealFocusedInput);
    return () => {
      show.remove();
      if (pending.current !== undefined) cancelAnimationFrame(pending.current);
    };
  }, [revealFocusedInput]);

  return (
    <ScrollView
      {...props}
      ref={scroll}
      contentOffset={contentOffset}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'none'}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      onFocusCapture={() => {
        if (Keyboard.isVisible()) revealFocusedInput();
      }}
      onLayout={(event) => {
        viewportHeight.current = event.nativeEvent.layout.height;
        if (Keyboard.isVisible()) revealFocusedInput();
        onLayout?.(event);
      }}
      onScroll={(event) => {
        offset.current = Math.max(0, event.nativeEvent.contentOffset.y);
        onScroll?.(event);
      }}
    />
  );
}
