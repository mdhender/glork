import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

const dir = mkdtempSync(join(tmpdir(), 'glork-'));
let browser, server, baseURL;

before(async () => {
    const app = join(dir, 'glork');
    const env = {
        ...process.env,
        DATABASE_URL: `sqlite:${dir}/test.sqlite`,
        DB_WRITE_URL: `sqlite:${dir}/test.sqlite`,
        DB_READ_HOSTS: '',
        APP_KEY: 'x'.repeat(32),
    };
    execFileSync('go', ['build', '-o', app, '.']);
    execFileSync(app, ['migrate', '--force'], { env });
    server = spawn(app, ['serve', '--host', '127.0.0.1', '--port', '0'], { env });
    const [banner] = await once(server.stderr, 'data', { signal: AbortSignal.timeout(10000) });
    baseURL = banner.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    browser = await chromium.launch({ channel: 'chrome' });
});

after(async () => {
    await browser?.close();
    server?.kill();
    rmSync(dir, { recursive: true, force: true });
});

async function project(t, title) {
    const context = await browser.newContext({ baseURL });
    t.after(() => context.close());
    context.setDefaultTimeout(5000);
    const page = await context.newPage();
    await page.goto('/');
    await page.getByText('+ New project').click();
    await page.getByLabel('Working title').fill(title);
    await page.getByRole('button', { name: 'Create', exact: true }).click();
    await page.waitForURL('**/projects/*');
    return page;
}

async function interruptNotes(page) {
    await page.route('**/projects/*', (route) => route.abort(), { times: 1 });
    await page.getByLabel('Notes').fill('Unsent\nnotes');
    await page.getByText('Save failed.', { exact: false }).waitFor();
}

test('deleted projects retain a copy of pending notes and drafts through history navigation', async (t) => {
    const page = await project(t, 'Lost');
    const url = page.url();
    await page.getByText('Edit premise ↗').click();
    await page.getByLabel('One-sentence premise').fill('Ice drift');
    await page.getByText('Project settings', { exact: true }).first().click();
    await interruptNotes(page);

    const other = await page.context().newPage();
    await other.goto(`${url}/settings`);
    await other.getByText('Delete project', { exact: true }).first().click();
    await other.getByText('Confirm deletion').click();
    await other.waitForURL('/');
    await page.getByText('Retry').click();
    await page.getByText(/project was deleted/i).waitFor();
    await page.goBack();
    await page.getByText('Not Found').waitFor();
    await page.getByRole('link', { name: 'Projects' }).click();
    const copy = page.getByLabel('Unsaved work from Lost');
    const text = await copy.inputValue();
    assert.ok(text.includes('Unsent\nnotes'));
    assert.ok(text.includes('Ice drift'));
    assert.equal(await copy.isEditable(), false);
    assert.equal((await other.request.get(url)).status(), 404);
    page.once('dialog', (dialog) => dialog.dismiss());
    await page.getByText('Discard local copy').click();
    assert.equal(await copy.inputValue(), text);
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByText('Discard local copy').click();
    await copy.waitFor({ state: 'detached' });
});

test('discard with a failed refresh keeps the acknowledged notes and version', async (t) => {
    const page = await project(t, 'River');
    await page.getByText('Project settings', { exact: true }).first().click();
    const notes = page.getByLabel('Notes');
    const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && r.ok());
    await notes.fill('Last acknowledged');
    const { version } = await (await saved).json();
    await page.getByText('Project details and progress saved').waitFor();
    await interruptNotes(page);
    await page.route('**/settings', (route) => route.abort(), { times: 1 });
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByText('Discard edits').click();
    await page.getByText(/could not refresh/i).waitFor();
    assert.equal(await notes.inputValue(), 'Last acknowledged');
    assert.equal(await page.getByText('Project details and progress saved').count(), 0);
    const next = page.waitForResponse((r) => r.request().method() === 'PUT');
    await notes.fill('Next edit');
    assert.equal((await (await next).json()).version, version + 1);
    await page.getByText('Project details and progress saved').waitFor();
    await page.reload();
    assert.equal(await notes.inputValue(), 'Next edit');
});
