import { expect, test } from '@playwright/test';

const dateKey = '2026-03-02';

test.describe('Calendar core flow (Android Chrome simulation)', () => {
  test('renders month view and supports month switch', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByTestId('calendar-month-title')).toBeVisible();
    const titleBefore = await page.getByTestId('calendar-month-title').innerText();

    await page.getByTestId('calendar-next-month').click();
    await expect(page.getByTestId('calendar-month-title')).not.toHaveText(titleBefore);

    await page.getByTestId('calendar-prev-month').click();
    await expect(page.getByTestId('calendar-month-title')).toHaveText(titleBefore);
  });

  test('supports CRUD and keeps data after refresh', async ({ page }) => {
    await page.goto('/');

    await page.getByTestId('add-event-button').click();
    await page.getByTestId('event-form-title').fill('IG math');
    await page.getByTestId('event-form-date').fill(dateKey);
    await page.getByTestId('event-form-start').fill('10:00');
    await page.getByTestId('event-form-end').fill('12:00');
    await page.getByTestId('event-form-save').click();

    const dayCell = page.getByTestId(`day-cell-${dateKey}`);
    await expect(dayCell.getByTestId('event-item').filter({ hasText: 'IG math' })).toBeVisible();

    await page.reload();
    await expect(dayCell.getByTestId('event-item').filter({ hasText: 'IG math' })).toBeVisible();

    await dayCell.getByTestId('event-item').filter({ hasText: 'IG math' }).first().click();
    await page.getByTestId('event-form-delete').click();
    await expect(dayCell.getByTestId('event-item').filter({ hasText: 'IG math' })).toHaveCount(0);
  });

  test('shows at most 5 items in day cell with overflow hint', async ({ page }) => {
    await page.goto('/');

    for (let i = 1; i <= 6; i += 1) {
      await page.getByTestId('add-event-button').click();
      await page.getByTestId('event-form-title').fill(`lesson-${i}`);
      await page.getByTestId('event-form-date').fill(dateKey);
      await page.getByTestId('event-form-start').fill(`0${i}:00`.slice(-5));
      await page.getByTestId('event-form-end').fill(`0${i + 1}:00`.slice(-5));
      await page.getByTestId('event-form-save').click();
    }

    const dayCell = page.getByTestId(`day-cell-${dateKey}`);
    await expect(dayCell.getByTestId('event-item')).toHaveCount(5);
    await expect(dayCell.getByTestId('day-overflow-count')).toHaveText(/还有\s*1\s*条/);
  });
});
