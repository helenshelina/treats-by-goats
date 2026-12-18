import { test, expect } from '@playwright/test';
import { buildDailyDigestText, needsOwnerAction, type DigestOrderStatus, type DigestOrderWithNumber } from '@/lib/daily-digest';

function order(status: DigestOrderStatus, n = 1): DigestOrderWithNumber {
  return {
    id: `order-${n}`,
    order_number: String(n),
    created_at: '2026-12-01T10:00:00Z',
    first_name: 'Тест',
    last_name: 'Клієнтка',
    total: 400,
    estimated_total: 400,
    final_total: 420,
    ttn: null,
    status,
  };
}

test.describe('Daily digest: when to send', { tag: '@unit' }, () => {
  for (const status of ['new', 'contacted', 'amount_ready', 'paid'] as const) {
    test(`an order in "${status}" needs the owner`, () => {
      expect(needsOwnerAction([order('sum_sent', 1), order(status, 2)])).toBe(true);
    });
  }

  test('orders that only wait for payment do not need the owner', () => {
    expect(needsOwnerAction([order('sum_sent', 1), order('sum_sent', 2)])).toBe(false);
  });

  test('no orders do not need the owner', () => {
    expect(needsOwnerAction([])).toBe(false);
  });
});

test.describe('Daily digest: text', { tag: '@unit' }, () => {
  test('groups orders by what the owner has to do', () => {
    const text = buildDailyDigestText([order('new', 1), order('sum_sent', 2), order('paid', 3)], new Date('2026-12-18T07:00:00Z'));

    expect(text).toContain('⚡️ ПОТРІБНА ДІЯ:\n• #1 Тест К. — написати у Viber');
    expect(text).toContain('📨 ОЧІКУЮТЬ:\n• #2 Тест К. — скинула суму 420 грн, чекаємо оплату');
    expect(text).toContain('✅ ГОТОВІ ДО ВІДПРАВКИ:\n• #3 Тест К.');
  });

  test('leaves out empty sections', () => {
    const text = buildDailyDigestText([order('sum_sent', 1)]);

    expect(text).toContain('📨 ОЧІКУЮТЬ:');
    expect(text).not.toContain('ПОТРІБНА ДІЯ');
    expect(text).not.toContain('ГОТОВІ ДО ВІДПРАВКИ');
  });
});
