import { expect, test, type Page } from '@playwright/test';

/** 首访会弹新手引导，先把它关掉，保证用例从关卡界面开始 */
async function openGame(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('changzheng-guide-seen', '1');
  });
  await page.goto('/');
  await expect(page.locator('#stage h2')).toBeVisible();
}

const state = (page: Page) =>
  page.evaluate(() => {
    const s = (window as unknown as { __CZ__: { get: () => Record<string, unknown> } }).__CZ__.get();
    return {
      level: s.level as number,
      scene: s.scene as number,
      phase: s.phase as string,
      troops: (s.res as { troops: number }).troops,
      morale: (s.res as { morale: number }).morale,
    };
  });

/** 走一步：剧情/事件点第一个选项，战斗点第一个可用行动 */
async function step(page: Page): Promise<void> {
  await page.locator('#stage .choice:not([disabled])').first().click();
}

test.describe('TC-01 关卡加载', () => {
  test('首关 3 秒内加载完成，地图、目标与选项正确显示', async ({ page }) => {
    await openGame(page);
    await expect(page.locator('.objective')).toContainText('保存兵力');
    await expect(page.locator('#stage .choice')).toHaveCount(3);

    // 路线图要么是 Phaser 画布，要么退回了 SVG，都算加载成功
    // 首屏先用 SVG 顶上，Phaser 引擎分包到位后接管成画布
    const mapMode = await page.evaluate(() => {
      if (document.querySelector('#map-ph canvas')) return 'canvas';
      const svg = document.querySelector('#map');
      return svg && !svg.hasAttribute('hidden') ? 'svg' : 'none';
    });
    expect(mapMode).not.toBe('none');
    await expect(page.locator('#map-ph canvas')).toBeAttached({ timeout: 20_000 });
    await expect(page.locator('#map')).toBeHidden();

    const loadMs = await page.evaluate(() =>
      Math.round(performance.getEntriesByType('navigation')[0]?.loadEventEnd ?? 0),
    );
    expect(loadMs).toBeLessThan(3000);
  });

  test('底部路线图列出八关与会师节点', async ({ page }) => {
    await openGame(page);
    const text = await page.locator('.mapbox').innerText();
    for (const name of [
      '瑞金出发',
      '突破湘江',
      '遵义会议',
      '四渡赤水',
      '巧渡金沙江',
      '飞夺泸定桥',
      '翻越夹金山',
      '过草地',
      '会宁',
    ]) {
      expect(text).toContain(name);
    }
  });
});

test.describe('TC-04 存档读档', () => {
  test('中途存档后刷新再读档，进度与资源一致', async ({ page }) => {
    await openGame(page);
    await step(page); // 第一幕 -> 事件卡
    await step(page); // 事件 -> 第二幕
    const before = await state(page);
    expect(before.scene).toBe(1);

    await page.getByRole('button', { name: '存档' }).click();
    await page.reload();
    await expect(page.locator('#stage h2')).toBeVisible();
    await page.getByRole('button', { name: '读档' }).click();

    expect(await state(page)).toEqual(before);
  });
});

test.describe('TC-05 异常退出恢复', () => {
  test('没有手动存档时刷新，可从自动存档恢复', async ({ page }) => {
    await openGame(page);
    await step(page);
    const before = await state(page);

    await page.reload();
    await expect(page.locator('#stage h2')).toBeVisible();
    await expect(page.locator('#stage .choice').first()).toBeVisible();
    expect(await state(page)).toEqual(before);
  });
});

test.describe('TC-06 稳定性', () => {
  test('连续操作不产生控制台错误，1280×720 下不出现横向滚动', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(e.message));

    await page.setViewportSize({ width: 1280, height: 720 });
    await openGame(page);
    for (let i = 0; i < 12; i++) {
      const choices = page.locator('#stage .choice:not([disabled])');
      if ((await choices.count()) === 0) break;
      await choices.first().click();
      await page.waitForTimeout(60);
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
});

test.describe('TC-07 设置', () => {
  test('音量与界面缩放改完刷新仍生效', async ({ page }) => {
    await openGame(page);
    await page.getByRole('button', { name: '设置' }).click();
    await expect(page.locator('.sheet h2')).toHaveText('设置');

    const slider = page.locator('.sheet input[type="range"]');
    await slider.fill('30');
    await page.getByRole('button', { name: '宽松', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.overlay')).toBeHidden();

    await page.reload();
    await expect(page.locator('#stage .choice').first()).toBeVisible();

    const saved = await page.evaluate(() => {
      const raw = localStorage.getItem('changzheng-settings');
      return raw ? (JSON.parse(raw) as { volume: number; muted: boolean; uiScale: string }) : null;
    });
    expect(saved).toMatchObject({ volume: 30, uiScale: 'comfy' });
    expect(await page.evaluate(() => document.getElementById('app')?.style.zoom)).toBe('1.08');
  });
});
