#!/usr/bin/env node

import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const baseUrl = process.argv[2];
if (!baseUrl) throw new Error('Usage: node scripts/smoke_keyboard_and_upload.mjs <site URL>');

async function checkUpload(browser, width, height) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true });
    try {
        await page.goto(new URL('apps/hoopsclips/', baseUrl).href);
        await page.locator('#videoLoading').waitFor({ state: 'hidden' });
        assert.ok(await page.locator('#videoPlayer').evaluate(video => video.networkState === video.NETWORK_EMPTY),
            'The empty editor started loading media before a file or URL was selected');
        const button = page.getByRole('button', { name: 'Load Video', exact: true });
        // Scroll the document only. A locator tap can scroll a clipped, overflow-hidden player.
        await page.locator('.video-wrapper').evaluate(player => {
            window.scrollBy(0, player.getBoundingClientRect().top - 100);
        });
        const point = await button.evaluate(element => {
            const button = element.getBoundingClientRect();
            const player = element.closest('.video-wrapper').getBoundingClientRect();
            const x = button.left + button.width / 2;
            const y = button.top + button.height / 2;
            return {
                x, y,
                insidePlayer: button.top >= player.top && button.bottom <= player.bottom,
                canTap: element.contains(document.elementFromPoint(x, y))
            };
        });
        assert.ok(point.insidePlayer && point.canTap, `Load Video is clipped or covered at ${width}px`);
        const [chooser] = await Promise.all([
            page.waitForEvent('filechooser', { timeout: 5000 }),
            page.touchscreen.tap(point.x, point.y)
        ]);
        assert.equal(await chooser.element().getAttribute('id'), 'videoUpload');
        console.log(`PASS  Load Video opens the file chooser at ${width} × ${height}`);
    } finally {
        await page.close();
    }
}

async function checkKeyboard(browser) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    try {
        await page.goto(new URL('#projects', baseUrl).href, { waitUntil: 'domcontentloaded' });
        const viewport = page.locator('[data-project-slider-viewport]');
        const pages = viewport.locator('[data-project-slide-page]');
        await viewport.focus();
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Tab');
        assert.ok(await pages.nth(1).evaluate(el => el.contains(document.activeElement)), 'Tab left carousel page 2');
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('Tab');
        assert.ok(await pages.first().evaluate(el => el.contains(document.activeElement)), 'Tab left carousel page 1');
        console.log('PASS  Arrow navigation followed by Tab enters the selected project page');

        const hoopClips = pages.first().locator('.project-card').filter({ has: page.getByRole('heading', { name: /Hoops Clips/ }) });
        const requestAccess = hoopClips.getByRole('link', { name: /Request Access/ });
        await requestAccess.focus();
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => location.hash === '#contact' &&
            document.getElementById('contact-apply-tab')?.getAttribute('aria-selected') === 'true', null, { timeout: 5000 });
        console.log('PASS  Enter on the project’s Request Access link opens the application');

        const selectedWeek = page.locator('#weekly-week-strip [aria-selected="true"]');
        await selectedWeek.focus();
        await page.keyboard.press('End');
        for (const index of [1, 2]) {
            await page.keyboard.press('ArrowLeft');
            assert.equal(await selectedWeek.getAttribute('data-week-index'), String(index));
            assert.ok(await selectedWeek.evaluate(el => document.activeElement === el), 'Focus left the week selector');
        }
        console.log('PASS  Two consecutive arrow presses select and focus successive weeks');
    } finally {
        await page.close();
    }
}

const browser = await chromium.launch();
try {
    await checkKeyboard(browser);
    for (const [width, height] of [[320, 568], [390, 844], [430, 844], [768, 1024]]) {
        await checkUpload(browser, width, height);
    }
} finally {
    await browser.close();
}
