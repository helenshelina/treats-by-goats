import { test, expect } from '@playwright/test';
import { buildDailyDigestText, isOpenOrder, type DigestOrderStatus, type DigestOrderWithNumber } from '@/lib/daily-digest';

function order(status: DigestOrderStatus | null, n = 1): DigestOrderWithNumber {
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

test.describe('Daily digest: which orders are open', { tag: '@unit' }, () => {
  for (const status of ['new', 'contacted', 'amount_ready', 'sum_sent', 'paid'] as const) {
    test(`an order in "${status}" is open`, () => {
      expect(isOpenOrder(order(status))).toBe(true);
    });
  }

  for (const status of ['shipped', 'completed', 'cancelled'] as const) {
    test(`an order in "${status}" is closed`, () => {
      expect(isOpenOrder(order(status))).toBe(false);
    });
  }

  test('an order without a status or with an unknown status is open', () => {
    expect(isOpenOrder(order(null))).toBe(true);
    expect(isOpenOrder(order('on_hold' as DigestOrderStatus))).toBe(true);
  });
});

test.describe('Daily digest: text', { tag: '@unit' }, () => {
  test('groups orders by what happens next', () => {
    const text = buildDailyDigestText([order('new', 1), order('sum_sent', 2), order('paid', 3)], new Date('2026-12-18T07:00:00Z'));

    expect(text).toContain('⚡️ ПОТРІБНА ДІЯ:\n• #1 Тест К. — написати у Viber');
    expect(text).toContain('📨 ОЧІКУЮТЬ:\n• #2 Тест К. — скинула суму 420 грн, чекаємо оплату');
    expect(text).toContain('✅ ГОТОВІ ДО ВІДПРАВКИ:\n• #3 Тест К.');
  });

  test('lists orders that only wait for payment', () => {
    const text = buildDailyDigestText([order('sum_sent', 1)]);

    expect(text).toContain('📨 ОЧІКУЮТЬ:');
    expect(text).not.toContain('ПОТРІБНА ДІЯ');
    expect(text).not.toContain('ГОТОВІ ДО ВІДПРАВКИ');
  });

  test('does not drop orders with a missing or unknown status', () => {
    const text = buildDailyDigestText([order(null, 1), order('on_hold' as DigestOrderStatus, 2)]);

    expect(text).toContain('❓ ІНШИЙ СТАТУС:\n• #1 Тест К. — статус «не вказано», перевірити\n• #2 Тест К. — статус «on_hold», перевірити');
  });
});
