import { swipeDirection } from './swipe';

test('swipes need 24 px and follow the larger axis', () => {
  expect(swipeDirection(10, 5)).toBeNull();
  expect(swipeDirection(60, 20)).toBe('right');
  expect(swipeDirection(-60, 20)).toBe('left');
  expect(swipeDirection(5, 24)).toBe('down');
  expect(swipeDirection(5, -80)).toBe('up');
});
