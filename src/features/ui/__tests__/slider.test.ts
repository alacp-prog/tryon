import { sliderRatio, sliderValueAt } from '@/features/ui/slider';

describe('sliderValueAt', () => {
  it('maps the track to the value range, rounded to the step', () => {
    expect(sliderValueAt(0, 200, 10, 50, 2)).toBe(10);
    expect(sliderValueAt(100, 200, 10, 50, 2)).toBe(30);
    expect(sliderValueAt(200, 200, 10, 50, 2)).toBe(50);
    expect(sliderValueAt(51, 200, 0, 100, 5)).toBe(25);
  });

  it('clamps touches outside the track and bad sizes', () => {
    expect(sliderValueAt(-40, 200, 10, 50)).toBe(10);
    expect(sliderValueAt(999, 200, 10, 50)).toBe(50);
    expect(sliderValueAt(10, 0, 10, 50)).toBe(10);
  });
});

describe('sliderRatio', () => {
  it('positions the thumb', () => {
    expect(sliderRatio(30, 10, 50)).toBe(0.5);
    expect(sliderRatio(5, 10, 50)).toBe(0);
    expect(sliderRatio(5, 10, 10)).toBe(0);
  });
});
