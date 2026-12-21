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
        APP_URL: 'http://127.0.0.1',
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

async function listing(t) {
    const context = await browser.newContext({ baseURL });
    t.after(() => context.close());
    context.setDefaultTimeout(5000);
    const page = await context.newPage();
    const response = await page.goto('/');
    assert.equal(response.status(), 200, `GET ${response.url()} returned ${response.status()}`);
    return page;
}

async function project(t, title) {
    const page = await listing(t);
    await page.getByText('+ New project').click();
    await page.getByLabel('Working title').fill(title);
    await page.getByRole('button', { name: 'Create', exact: true }).click();
    await page.waitForURL('**/projects/*');
    return page;
}

async function interruptNotes(page) {
    await page.route('**/projects/*', (route) => route.abort(), { times: 1 });
    await page.getByLabel('Notes').fill('Unsent\nnotes');
    await page.getByText(/Could not confirm the save/).waitFor();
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

test('deletion locks the workspace until failure or confirmed removal', async (t) => {
    const page = await project(t, 'Ice');
    const url = page.url();
    await page.getByText('Edit premise ↗').click();
    const premise = page.getByLabel('One-sentence premise');
    await premise.fill('Before confirmation');
    for (const outcome of ['blocked', 'stale', 'deleted']) {
        await page.getByText('Project settings', { exact: true }).first().click();
        const held = Promise.withResolvers();
        await page.route(url, (route) => held.resolve(route), { times: 1 });
        await page.getByRole('button', { name: 'Delete project' }).click();
        await page.getByRole('button', { name: 'Confirm deletion' }).click();
        await page.getByText('Deleting…').waitFor();
        const request = await held.promise;
        assert.equal(request.request().method(), 'DELETE');
        assert.equal(await page.getByRole('button', { name: 'Plot' }).count(), 0);
        if (outcome === 'blocked') {
            await page.goBack();
            await page.waitForURL(`${url}/steps/1`);
            await page.getByText('Deleting…').waitFor();
            assert.equal(await premise.count(), 0);
        }
        if (outcome === 'deleted') {
            await request.continue();
            await page.waitForURL('/');
            assert.equal((await page.request.get(url)).status(), 404);
            assert.equal(await page.getByLabel('Unsaved work from Ice').count(), 0);
            break;
        }
        if (outcome === 'blocked') {
            await request.abort();
            await page.getByText(/Could not confirm deletion/).waitFor();
        } else {
            await request.fulfill({ status: 409, json: { message: 'Conflict' } });
            await page.getByText(/Review the latest changes/).waitFor();
        }
        await page.getByRole('button', { name: 'Plot' }).click();
        assert.equal(await premise.inputValue(), 'Before confirmation');
        assert.ok(await premise.isEditable());
    }
});

test('a lost acknowledgement and a concurrent edit never overwrite the stored version', async (t) => {
    const page = await project(t, 'Current');
    const url = page.url();
    await page.getByText('Project settings', { exact: true }).first().click();
    const notes = page.getByLabel('Notes');
    await page.route(
        url,
        async (route) => {
            const response = await route.fetch();
            assert.equal(response.status(), 200);
            await route.abort();
        },
        { times: 1 },
    );
    await notes.fill('Committed');
    await page.getByText('Retry').click();
    await page.getByText(/previous save may have succeeded/i).waitFor();
    assert.equal(await notes.inputValue(), 'Committed');
    const other = await page.context().newPage();
    await other.goto(`${url}/settings`);
    assert.equal(await other.getByLabel('Notes').inputValue(), 'Committed');
    await other.getByLabel('Notes').fill('Newer');
    await other.getByText('Project details and progress saved').waitFor();
    const conflict = page.waitForResponse((r) => r.status() === 409);
    await notes.fill('Local');
    await conflict;
    await page.getByText(/previous save may have succeeded/i).waitFor();
    assert.equal(await notes.inputValue(), 'Local');
    await other.reload();
    assert.equal(await other.getByLabel('Notes').inputValue(), 'Newer');
});

test('creation retry keeps the original title and distinguishes intentional duplicates', async (t) => {
    const page = await listing(t);
    await page.getByText('+ New project').click();
    const title = page.getByLabel('Working title');
    await title.fill('X'.repeat(256));
    await page.getByRole('button', { name: 'Create', exact: true }).click();
    await page.getByText(/255 characters/).waitFor();
    assert.ok(await title.isEditable());
    await title.fill('Twin');
    let original;
    await page.route(
        '**/projects',
        async (route) => {
            const response = await route.fetch();
            original = await response.json();
            await route.abort();
        },
        { times: 1 },
    );
    await page.getByRole('button', { name: 'Create', exact: true }).click();
    await page.getByText(/Retry with the original title/).waitFor();
    assert.equal(await title.isEditable(), false);
    assert.equal(await title.inputValue(), 'Twin');
    const other = await page.context().newPage();
    await other.goto(`/projects/${original.id}/settings`);
    await other.getByLabel('Notes').fill('Edited since creation');
    await other.getByText('Project details and progress saved').waitFor();
    await page.getByRole('button', { name: 'Retry' }).click();
    await page.waitForURL(`/projects/${original.id}`);
    await page.getByText('Project settings', { exact: true }).first().click();
    assert.equal(await page.getByLabel('Notes').inputValue(), 'Edited since creation');
    const second = await project(t, 'Twin');
    const ids = [String(original.id), second.url().split('/').pop()];
    assert.notEqual(...ids);
    const selector = second.getByLabel('Current project');
    for (const id of ids) {
        assert.equal(await selector.locator(`option[value="${id}"]`).innerText(), `Twin (#${id})`);
    }
    await selector.selectOption(ids[0]);
    await second.waitForURL(`/projects/${ids[0]}`);
    await second.getByRole('link', { name: 'Projects' }).click();
    await second.waitForURL('/');
    assert.equal(await second.getByRole('link', { name: /^Twin/ }).count(), 2);
    for (const id of ids) {
        assert.equal(await second.getByRole('link', { name: `Twin (#${id})` }).getAttribute('href'), `/projects/${id}`);
    }
});
