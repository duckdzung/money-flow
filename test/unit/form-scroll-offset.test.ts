import { describe, expect, it } from 'vitest';
import { focusScrollOffset } from '../../packages/mobile/src/form-scroll-offset';

describe('focus scrolling', () => {
  it('preserves the scroll position for a visible input', () => {
    expect(
      focusScrollOffset({
        top: 150,
        height: 48,
        viewportHeight: 250,
        offset: 90,
      }),
    ).toBe(90);
  });

  it('brings a covered bottom input above the keyboard with room to spare', () => {
    expect(
      focusScrollOffset({
        top: 580,
        height: 48,
        viewportHeight: 220,
        offset: 290,
      }),
    ).toBe(418);
  });

  it('scrolls back up when switching to a field above the viewport', () => {
    expect(
      focusScrollOffset({
        top: 125,
        height: 48,
        viewportHeight: 220,
        offset: 320,
      }),
    ).toBe(115);
  });

  it('aligns a tall multiline input with the top and never scrolls to a negative offset', () => {
    expect(
      focusScrollOffset({
        top: 50,
        height: 160,
        viewportHeight: 120,
        offset: 0,
      }),
    ).toBe(40);
    expect(
      focusScrollOffset({
        top: 4,
        height: 160,
        viewportHeight: 120,
        offset: 30,
      }),
    ).toBe(0);
  });
});
