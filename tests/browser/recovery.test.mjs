import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

const dir = mkdtempSync(join(tmpdir(), 'glork-'));
let browser, server, baseURL;

const confirmed = 'Steps 1–3, details and progress saved';
const app = join(dir, 'glork');
const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    DATABASE_URL: `sqlite:${dir}/test.sqlite`,
    DB_WRITE_URL: `sqlite:${dir}/test.sqlite`,
    DB_READ_HOSTS: '',
    APP_URL: 'http://127.0.0.1',
    APP_KEY: 'x'.repeat(32),
};

before(async () => {
    execFileSync('go', ['build', '-o', app, '.']);
    execFileSync(app, ['migrate', '--force'], { env });
    await start();
    browser = await chromium.launch({ channel: 'chrome' });
});

async function start() {
    server = spawn(app, ['serve', '--host', '127.0.0.1', '--port', '0'], { env });
    const [banner] = await once(server.stderr, 'data', { signal: AbortSignal.timeout(10000) });
    baseURL = banner.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
}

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
    await page.getByText(confirmed).waitFor();
    await page.getByText('4. Short synopsis').click();
    await page.getByLabel('Resolution').fill('Temporary ending');
    await page.getByText('2. Brief synopsis').click();
    await page.waitForURL(`${url}/steps/2`);
    await page.route(url, (route) => route.abort(), { times: 1 });
    await page.getByLabel('Resolution').fill('  Unsent ending\n雪');
    await page.getByText('Save not confirmed').waitFor();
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
    assert.ok(text.includes('  Unsent ending\n雪'));
    assert.ok(text.includes('Temporary ending'));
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
    await page.getByText(confirmed).waitFor();
    await interruptNotes(page);
    await page.route('**/settings', (route) => route.abort(), { times: 1 });
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByText('Discard edits').click();
    await page.getByText(/could not refresh/i).waitFor();
    assert.equal(await notes.inputValue(), 'Last acknowledged');
    assert.equal(await page.getByText(confirmed).count(), 0);
    await page.route('**/projects/**', (route) => route.abort());
    await page.goBack();
    await page.getByText(/could not refresh/i).waitFor();
    await page.goForward();
    await page.getByText(/could not refresh/i).waitFor();
    assert.equal(await notes.inputValue(), 'Last acknowledged');
    await page.unrouteAll();
    const next = page.waitForResponse((r) => r.request().method() === 'PUT');
    await notes.fill('Next edit');
    assert.equal((await (await next).json()).version, version + 1);
    await page.getByText(confirmed).waitFor();
    await page.reload();
    assert.equal(await notes.inputValue(), 'Next edit');
});

test('failed history reads retain the latest recovered story and its write version', async (t) => {
    const page = await project(t, 'Strait');
    const url = page.url();
    await page.getByText('Edit premise ↗').click();
    const premise = page.getByLabel('One-sentence premise');
    await premise.fill('First');
    await page.getByText(confirmed).waitFor();
    await page.getByText('2. Brief synopsis').click();
    await page.waitForURL(`${url}/steps/2`);
    await page.getByText('1. Story premise').click();
    await page.waitForURL(`${url}/steps/1`);
    await page.route(
        url,
        async (route) => {
            assert.equal((await (await route.fetch()).json()).version, 3);
            await route.abort();
        },
        { times: 1 },
    );
    await premise.fill('Second');
    await page.getByText('Retry').click();
    await page.getByText(/previous save may have succeeded/i).waitFor();
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByText('Discard edits').click();
    await page.getByText(confirmed).waitFor();
    assert.equal(await premise.inputValue(), 'Second');
    await page.route('**/projects/**', (route) => route.abort());
    for (const step of [2, 1]) {
        const failed = page.waitForEvent('requestfailed', (r) => r.url() === `${url}/steps/${step}`);
        await page.goBack();
        await failed;
    }
    assert.equal(await premise.inputValue(), 'Second');
    await page.getByText(/could not refresh/i).waitFor();
    await page.unrouteAll();
    const save = page.waitForResponse((r) => r.request().method() === 'PUT');
    await premise.fill('Third');
    const response = await save;
    assert.equal(response.request().postDataJSON().version, 3);
    assert.equal((await response.json()).version, 4);
    await page.getByText(confirmed).waitFor();
    await page.reload();
    assert.equal(await premise.inputValue(), 'Third');
});

test('an obsolete history response cannot confirm a failed discard refresh', async (t) => {
    const page = await project(t, 'Tide');
    const url = page.url();
    await page.getByText('Edit premise ↗').click();
    const premise = page.getByLabel('One-sentence premise');
    await premise.fill('Dawn');
    await page.getByText(confirmed).waitFor();
    await page.getByText('2. Brief synopsis').click();
    await page.waitForURL(`${url}/steps/2`);

    const held = Promise.withResolvers();
    let reads = 0;
    await page.route(`${url}/steps/1`, (route) => {
        reads++;
        if (reads === 1) return held.resolve(route);
        if (reads === 2) return route.abort();
        return route.continue();
    });
    await page.goBack();
    const history = await held.promise;
    const old = await history.fetch();
    assert.equal((await old.json()).props.project.version, 2);
    await page.route(
        url,
        async (route) => {
            assert.equal((await (await route.fetch()).json()).version, 3);
            await route.abort();
        },
        { times: 1 },
    );
    await premise.fill('Dusk');
    await page.getByText('Retry').click();
    await page.getByText(/previous save may have succeeded/).waitFor();
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByText('Discard edits').click();
    await page.getByText(/could not refresh/i).waitFor();

    await page.evaluate(() =>
        document.addEventListener('inertia:finish', () => (window.historyFinished = true), { once: true }),
    );
    await history.fulfill({ response: old });
    await page.waitForFunction(() => window.historyFinished);
    assert.equal(await premise.inputValue(), 'Dawn');
    assert.ok(await page.getByText('Using last confirmed version').isVisible());
    await page.getByText('Try again').click();
    await page.getByText(confirmed).waitFor();
    assert.equal(await premise.inputValue(), 'Dusk');
    const next = page.waitForResponse((r) => r.request().method() === 'PUT');
    await premise.fill('Night');
    assert.equal((await next).request().postDataJSON().version, 3);
    assert.equal((await (await next).json()).version, 4);
});

test('a full reload establishes the baseline for older cached steps and recovery', async (t) => {
    const page = await project(t, 'Beacon');
    const url = page.url();
    await page.goto(`${url}/steps/1`);
    const premise = page.getByLabel('One-sentence premise');
    await premise.fill('First');
    await page.getByText(confirmed).waitFor();
    await page.getByText('4. Short synopsis').click();
    await page.waitForURL(`${url}/steps/4`);
    await page.getByText('1. Story premise').click();
    await premise.fill('Second');
    await page.getByText(confirmed).waitFor();
    await page.reload();
    assert.equal(await premise.inputValue(), 'Second');
    await page.route('**/steps/*', (route) => route.abort());
    await page.goBack();
    await page.getByText(/could not refresh/i).waitFor();
    await page.getByLabel('Resolution').fill('Draft ending');
    const failed = page.waitForEvent('requestfailed', (r) => r.url() === `${url}/steps/1`);
    await page.goBack();
    await failed;
    await page.getByText(/could not refresh/i).waitFor();
    assert.equal(await premise.inputValue(), 'Second');
    await page.route(url, (route) => route.abort(), { times: 1 });
    const next = page.waitForRequest((r) => r.method() === 'PUT');
    await premise.fill('Third');
    assert.equal((await next).postDataJSON().version, 3);
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByText('Discard edits').click();
    await page.getByText(/could not refresh/i).waitFor();
    const other = await page.context().newPage();
    await other.goto(`${url}/settings`);
    await other.getByRole('button', { name: 'Delete project' }).click();
    await other.getByText('Confirm deletion').click();
    await other.waitForURL('/');
    await page.getByRole('link', { name: 'Projects' }).click();
    const copy = await page.getByLabel('Unsaved work from Beacon').inputValue();
    assert.ok(copy.includes('Second') && copy.includes('Draft ending'), copy);
});

test('a cached listing cannot declare a newly created project deleted', async (t) => {
    const page = await project(t, 'Harbor');
    const url = page.url();
    await page.getByRole('button', { name: /^4 Short synopsis/ }).click();
    await page.getByLabel('Resolution').fill('Still here');
    await page.goBack();
    await page.waitForURL(url);
    await page.route(`${baseURL}/`, (route) => route.abort(), { times: 1 });
    await page.goBack();
    const copy = page.getByLabel('Unsaved work from Harbor');
    assert.ok((await copy.inputValue()).includes('Still here'));
    await page.getByText(/could not refresh projects/i).waitFor();
    assert.equal(await page.getByText(/no longer available/).count(), 0);
    assert.equal(await page.getByText('Discard local copy').count(), 0);
    await page.getByText('Try again').click();
    await page.getByRole('link', { name: 'Harbor', exact: true }).click();
    await page.getByRole('button', { name: /^4 Short synopsis/ }).click();
    assert.equal(await page.getByLabel('Resolution').inputValue(), 'Still here');
});

test('a settings refresh cannot authorize deletion of a newer project', async (t) => {
    const page = await project(t, 'Breakwater');
    const url = page.url();
    await page.getByRole('button', { name: 'Project settings', exact: true }).click();
    await page.waitForURL(`${url}/settings`);
    await page.getByRole('button', { name: 'Plot' }).click();
    await page.waitForURL(`${url}/steps/1`);
    const other = await page.context().newPage();
    await other.goto(page.url());
    await other.getByLabel('One-sentence premise').fill('Newer work');
    await other.getByText(confirmed).waitFor();
    const held = Promise.withResolvers();
    await page.route(`${url}/settings`, (route) => held.resolve(route), { times: 1 });
    await page.goBack();
    const request = await held.promise;
    const response = await request.fetch();
    assert.equal((await response.json()).props.project.version, 2);
    await page.getByText('Refreshing project…').waitFor();
    const remove = page.getByRole('button', { name: 'Delete project' });
    assert.ok(await remove.isDisabled());
    await request.fulfill({ response });
    await page.getByText(confirmed).waitFor();
    assert.ok(await remove.isEnabled());

    // A same-page visit can also deliver a new version after the dialog opens.
    await other.getByLabel('One-sentence premise').fill('Another revision');
    await other.getByText(confirmed).waitFor();
    const visiting = Promise.withResolvers();
    await page.route(`${url}/settings`, (route) => visiting.resolve(route), { times: 1 });
    await page.getByRole('button', { name: 'Project settings', exact: true }).click();
    const visit = await visiting.promise;
    await remove.click();
    const dialog = page.getByRole('dialog', { name: 'Delete project' });
    await dialog.waitFor();
    await visit.continue();
    await dialog.waitFor({ state: 'hidden' });
    await other.reload();
    assert.equal(await other.getByLabel('One-sentence premise').inputValue(), 'Another revision');
});

test('recovery includes newer story reads alongside an older temporary draft', async (t) => {
    const page = await project(t, 'Lagoon');
    const url = page.url();
    await page.getByText('Edit premise ↗').click();
    await page.getByText('4. Short synopsis').click();
    await page.getByLabel('Resolution').fill('Temporary ending');
    const other = await page.context().newPage();
    await other.goto(`${url}/steps/1`);
    await other.getByLabel('One-sentence premise').fill('New premise');
    await other.getByText(confirmed).waitFor();
    await other.getByText('2. Brief synopsis').click();
    await other.getByLabel('Resolution').fill('New ending');
    await other.getByText(confirmed).waitFor();
    await page.getByText('1. Story premise').click();
    assert.equal(await page.getByLabel('One-sentence premise').inputValue(), 'New premise');
    await other.goto(`${url}/settings`);
    await other.getByRole('button', { name: 'Delete project' }).click();
    await other.getByText('Confirm deletion').click();
    await other.waitForURL('/');
    await page.getByRole('link', { name: 'Projects' }).click();
    const copy = await page.getByLabel('Unsaved work from Lagoon').inputValue();
    for (const text of ['New premise', 'New ending', 'Temporary ending']) assert.ok(copy.includes(text), copy);
});

test('clearing the last temporary section releases the native departure warning', async (t) => {
    await project(t, 'Reef');
    const page = await project(t, 'Shoal');
    await page.getByText('Edit synopsis ↗').click();
    await page.getByText('4. Short synopsis').click();
    await page.waitForURL('**/steps/4');
    const field = page.getByLabel('Resolution');
    await field.click();
    await field.fill('Temporary');
    const warning = page.waitForEvent('dialog');
    await page.evaluate(() => setTimeout(() => location.reload(), 0));
    const dialog = await warning;
    assert.equal(dialog.type(), 'beforeunload');
    await dialog.dismiss();
    assert.equal(await field.inputValue(), 'Temporary');
    const current = page.getByLabel('Current project');
    await current.selectOption({ label: 'Reef' });
    await page.getByText('Edit synopsis ↗').click();
    await page.getByText('4. Short synopsis').click();
    await page.waitForURL('**/steps/4');
    assert.equal(await field.inputValue(), '');
    await field.fill('Other draft');
    await field.fill('');
    assert.ok(await warnsOnExit(page));
    await current.selectOption({ label: 'Shoal' });
    await page.getByText('Edit synopsis ↗').click();
    await page.getByText('4. Short synopsis').click();
    await page.waitForURL('**/steps/4');
    assert.equal(await field.inputValue(), 'Temporary');
    await field.fill('');
    const dialogs = [];
    page.on('dialog', (unexpected) => {
        dialogs.push(unexpected.type());
        return unexpected.accept();
    });
    await page.reload();
    assert.deepEqual(dialogs, []);
    assert.equal(await field.inputValue(), '');
});

test('word counts use the singular for one word in editors and the synopsis total', async (t) => {
    const page = await project(t, 'Sound');
    await page.getByText('Edit premise ↗').click();
    await page.getByText('0 words', { exact: true }).waitFor();
    await page.getByLabel('One-sentence premise').fill('Wave');
    await page.getByText('1 word', { exact: true }).waitFor();
    await page.getByText('2. Brief synopsis').click();
    await page.getByLabel('Resolution').fill('End');
    await page.getByText('1 word', { exact: true }).waitFor();
    await page.getByText(/^1 word ·/).waitFor();
    await page.getByLabel('Initial situation').fill('Start');
    await page.getByText(/^2 words ·/).waitFor();
});

test('deletion locks the workspace until failure or confirmed removal', async (t) => {
    const page = await project(t, 'Ice');
    const url = page.url();
    await page.getByText('Edit premise ↗').click();
    const premise = page.getByLabel('One-sentence premise');
    await premise.fill('Before confirmation');
    await page.getByText(confirmed).waitFor();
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
    await other.getByText(confirmed).waitFor();
    // Reading the newer version must not rebase a pending edit from the first tab.
    await page.getByRole('button', { name: 'Plot' }).click();
    await page.waitForURL(`${url}/steps/1`);
    await page.getByRole('button', { name: 'Project settings' }).click();
    await page.waitForURL(`${url}/settings`);
    assert.equal(await notes.inputValue(), 'Committed');
    const conflict = page.waitForResponse((r) => r.status() === 409);
    await notes.fill('Local');
    assert.equal((await conflict).request().postDataJSON().version, 1);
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
    await other.getByText(confirmed).waitFor();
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
    const literal = await project(t, `Twin (#${ids[0]})`);
    ids.push(literal.url().split('/').pop());
    const labels = await literal.getByLabel('Current project').locator('option').allTextContents();
    assert.equal(new Set(labels).size, labels.length);
    await literal.getByRole('link', { name: 'Projects' }).click();
    const links = literal.getByRole('link', { name: /^Twin/ });
    await links.first().waitFor();
    assert.equal(new Set(await links.allTextContents()).size, 3);
    for (const id of ids) {
        await literal.goto(`/projects/${id}/settings`);
        await button(literal, 'Delete project').click();
        assert.ok((await literal.getByRole('dialog').innerText()).includes(`#${id}`));
        await button(literal, 'Cancel').click();
    }
});

function warnsOnExit(page) {
    return page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
}

test('story survives restart, phone reading, revision, archive and restore', async (t) => {
    const page = await project(t, 'The Estuary');
    const path = new URL(page.url()).pathname;
    await page.getByText('Edit premise ↗').click();
    const premise = page.getByLabel('One-sentence premise');
    await premise.fill('  María ');
    await page.getByText('Unsaved project changes').waitFor();
    assert.ok(await warnsOnExit(page));
    await page.getByText(confirmed).waitFor();
    await page.keyboard.insertText('returns.');
    await page.getByText('2 words', { exact: true }).waitFor();
    await page.getByText('2. Brief synopsis').click();
    await page.waitForURL(`${path}/steps/2`);
    const parts = ['Flood.\n雪', 'The bridge falls.', '', 'A boat arrives.', 'Home.'];
    const inputs = page.locator('main textarea');
    for (const [i, part] of parts.entries()) await inputs.nth(i).fill(part);
    await page.getByLabel('Brief synopsis status').selectOption('Complete');
    await page.getByText(confirmed).waitFor();
    assert.equal(await warnsOnExit(page), false);
    await page.context().close();
    server.kill();
    await once(server, 'exit');
    await start();

    const phone = await listing(t);
    await phone.setViewportSize({ width: 360, height: 800 });
    await phone.goto(`${path}/steps/2`);
    const sections = phone.locator('main textarea');
    for (const [i, part] of parts.entries()) assert.equal(await sections.nth(i).inputValue(), part);
    await phone.getByText('Read continuously').click();
    assert.equal(
        await phone.locator('main p.paper').textContent(),
        'Flood.\n雪 The bridge falls. A boat arrives. Home.',
    );
    const reference = phone.getByRole('button', { name: /Reference/ });
    await reference.click();
    assert.equal(await phone.locator('.right-pane p').textContent(), '  María returns.');
    await reference.click();
    await phone.getByText('4. Short synopsis').click();
    await sections.first().fill('Private short');
    await phone.getByText('6. Extended synopsis').click();
    await phone.waitForURL(`${path}/steps/6`);
    await sections.last().fill('Private extended');
    await phone.getByText('2. Brief synopsis').click();
    await phone.waitForURL(`${path}/steps/2`);
    const save = phone.waitForRequest((r) => r.method() === 'PUT');
    await sections.first().fill('New flood');
    await sections.nth(1).fill('');
    assert.doesNotMatch((await save).postData(), /Private/);
    await phone.getByText(confirmed).waitFor();
    assert.ok(await warnsOnExit(phone));
    assert.equal(await phone.getByLabel('Brief synopsis status').inputValue(), 'Complete');
    await phone.getByText('4. Short synopsis').click();
    await phone.getByText('Brief synopsis · New flood').waitFor();
    assert.equal(await sections.first().inputValue(), 'Private short');
    await phone.getByText('6. Extended synopsis').click();
    await phone.waitForURL(`${path}/steps/6`);
    assert.equal(await sections.last().inputValue(), 'Private extended');
    await phone.reload();
    assert.equal(await sections.last().inputValue(), '');
    await phone.goto(`${path}/settings`);
    for (const name of ['Archive project', 'Restore project']) {
        await phone.getByRole('button', { name }).click();
        await phone.getByText(confirmed).waitFor();
        await phone.reload();
    }
    await phone.goto(`${path}/steps/2`);
    assert.equal(await sections.nth(1).inputValue(), '');
    assert.equal(await sections.last().inputValue(), 'Home.');
    await phone.goto(`${path}/steps/1`);
    assert.equal(await phone.getByLabel('One-sentence premise').inputValue(), '  María returns.');
});

test('late acknowledgement queues newer text and progress for the original project', async (t) => {
    const other = await project(t, 'Island');
    const page = await project(t, 'Channel');
    const url = page.url();
    await page.getByText('Edit synopsis ↗').click();
    const held = Promise.withResolvers();
    await page.route(url, (route) => held.resolve(route), { times: 1 });
    const ending = page.getByLabel('Resolution');
    await ending.fill('Early');
    await page.getByText('Saving project…').waitFor();
    const first = await held.promise;
    const response = await first.fetch();
    assert.equal((await response.json()).version, 2);
    await ending.fill('Later\n');
    await page.getByLabel('Brief synopsis status').selectOption('Skipped');
    await page.getByLabel('Current project').selectOption({ label: 'Island' });
    await page.waitForURL(other.url());
    const next = page.waitForResponse(
        (r) => r.request().method() === 'PUT' && r.url() === url && r.request().postDataJSON().version === 2,
    );
    await first.fulfill({ response });
    const result = await (await next).json();
    assert.equal(result.version, 3);
    assert.equal(result.resolution, 'Later\n');
    assert.equal(result.progress[1], 'Skipped');
    await page.goBack();
    assert.equal(await ending.inputValue(), 'Later\n');
    await page.goForward();
    await page.waitForURL(other.url());
    await page.getByText('Edit synopsis ↗').click();
    assert.equal(await ending.inputValue(), '');
});

test('retry, lost response, competing save and interrupted discard preserve exact story text', async (t) => {
    const page = await project(t, 'Harbour');
    const url = page.url();
    await page.getByText('Edit synopsis ↗').click();
    const field = page.getByLabel('Resolution');
    const text = '  Dawn 🌅\n';
    await page.route(url, (route) => route.abort(), { times: 1 });
    await field.fill(text);
    await page.getByText('Save not confirmed').waitFor();
    assert.equal(await field.inputValue(), text);
    const retry = page.waitForResponse((r) => r.url() === url && r.request().method() === 'PUT');
    await page.getByText('Retry').click();
    assert.equal((await (await retry).json()).version, 2);
    await page.getByText(confirmed).waitFor();
    await page.route(
        url,
        async (route) => {
            assert.equal((await (await route.fetch()).json()).version, 3);
            await route.abort();
        },
        { times: 1 },
    );
    await field.fill('Committed');
    await page.getByText('Retry').click();
    await page.getByText(/previous save may have succeeded/).waitFor();
    const other = await page.context().newPage();
    await other.goto(page.url());
    assert.equal(await other.getByLabel('Resolution').inputValue(), 'Committed');
    await other.getByLabel('Resolution').fill('Elsewhere');
    await other.getByText(confirmed).waitFor();
    const conflict = page.waitForResponse((r) => r.status() === 409);
    await field.fill('Local\n ');
    await conflict;
    await page.getByText('Save failed').waitFor();
    assert.equal(await field.inputValue(), 'Local\n ');
    await page.route(page.url(), (route) => route.abort(), { times: 1 });
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByText('Discard edits').click();
    await page.getByText(/could not refresh/i).waitFor();
    assert.equal(await field.inputValue(), text);
    await page.getByText('Try again').click();
    await page.getByText(confirmed).waitFor();
    assert.equal(await field.inputValue(), 'Elsewhere');
});

const button = (page, name) => page.getByRole('button', { name, exact: true });
const field = (page, name) =>
    page.getByRole(name === 'Viewpoint' || name.endsWith(' status') ? 'combobox' : 'textbox', { name, exact: true });
const saved = (page) => page.getByText(confirmed).waitFor();

async function addCharacter(page, name) {
    await button(page, '+ Add character').click();
    await field(page, 'Character name').fill(name);
    await button(page, 'Create').click();
    await field(page, 'Name').waitFor();
}

async function readProject(page, url) {
    const response = await page.request.get(url);
    assert.equal(response.status(), 200);
    return page.evaluate(
        (html) =>
            JSON.parse(
                new DOMParser().parseFromString(html, 'text/html').querySelector('script[data-page]').textContent,
            ).props.project,
        await response.text(),
    );
}

function worksheets(url) {
    const db = new DatabaseSync(join(dir, 'test.sqlite'), { readOnly: true });
    try {
        return db
            .prepare('SELECT * FROM characters WHERE project_id = ? ORDER BY id')
            .all(Number(url.split('/').pop()))
            .map(({ id: _id, project_id: _project, uuid, ...values }) => ({ id: uuid, ...values }));
    } finally {
        db.close();
    }
}

test('character worksheets survive restart with exact prose and distinct identities', async (t) => {
    const page = await project(t, 'Gulf');
    const url = page.url();
    const path = new URL(url).pathname;
    await page.goto(`${path}/steps/3`);
    await page.getByText(/Add a character to start/).waitFor();
    await addCharacter(page, 'Inés');
    await field(page, 'Role').fill('  Pilot ');
    await saved(page);
    await page.keyboard.insertText('of the fleet');
    await field(page, 'Arc summary').fill('雪\n');
    await saved(page);
    await page.keyboard.insertText('falls.  ');
    await field(page, 'Motivation').fill('Find Inés');
    await field(page, 'Objective').fill('Land');
    await field(page, 'Opposition').fill('Storm');
    await field(page, 'Transformation').fill('Static');
    await field(page, 'Personal synopsis').fill('  Dawn\n\nDusk 🌅\n');
    await field(page, 'Character foundations status').selectOption('Complete');
    await saved(page);
    await field(page, 'Transformation').fill('');
    await addCharacter(page, 'Inés');
    await saved(page);
    const { characters, progress } = await readProject(page, url);
    assert.equal(progress[2], 'Complete');
    assert.equal(characters.length, 2);
    assert.notEqual(characters[0].id, characters[1].id);
    assert.deepEqual(characters[0], {
        id: characters[0].id,
        name: 'Inés',
        role: '  Pilot of the fleet',
        arc_summary: '雪\nfalls.  ',
        motivation: 'Find Inés',
        objective: 'Land',
        opposition: 'Storm',
        transformation: '',
        personal_synopsis: '  Dawn\n\nDusk 🌅\n',
    });
    assert.deepEqual(worksheets(url), characters);
    assert.equal(await warnsOnExit(page), false);
    await page.reload();
    await button(page, 'Inés (2)').click();
    assert.equal(await field(page, 'Role').inputValue(), '');
    await browser.close();
    server.kill();
    await once(server, 'exit');
    await start();
    browser = await chromium.launch({ channel: 'chrome' });
    const phone = await listing(t);
    await phone.setViewportSize({ width: 360, height: 800 });
    await phone.goto(`${path}/steps/3`);
    assert.deepEqual((await readProject(phone, path)).characters, characters);
    assert.deepEqual(worksheets(url), characters);
    for (const [key, value] of Object.entries(characters[0])) {
        if (key === 'id') continue;
        const label = key[0].toUpperCase() + key.slice(1).replaceAll('_', ' ');
        assert.equal(await field(phone, label).inputValue(), value);
    }
    await button(phone, 'Inés (2)').click();
    assert.equal(await field(phone, 'Personal synopsis').inputValue(), '');
});

test('literal and reserved names stay distinct in references, confirmation and viewpoint choices', async (t) => {
    const page = await project(t, 'Mirrors');
    const url = page.url();
    await button(page, 'Characters').click();
    for (const name of ['Sol', 'Sol', 'Sol (1)', 'Unassigned', 'No viewpoint']) await addCharacter(page, name);
    await saved(page);
    const characters = worksheets(url);
    await button(page, 'Scenes').click();
    await button(page, '+ Add scene').click();
    const choices = field(page, 'Viewpoint').locator('option');
    const labels = await choices.allTextContents();
    assert.equal(new Set(labels).size, 6);
    assert.ok(!labels.includes('No viewpoint'));
    await field(page, 'Viewpoint').selectOption(characters[3].id);
    await button(page, 'Open plan ↗').click();
    await page.getByText(`Viewpoint: ${labels[4]}`, { exact: false }).waitFor();
    await button(page, 'Characters').click();
    await button(page, '5. Narratives').click();
    for (const [i, character] of characters.entries()) {
        const label = labels[i + 1];
        await button(page, label).click();
        assert.equal(await field(page, 'Name').inputValue(), character.name);
        await page.locator('.right-pane').getByRole('heading', { name: label, exact: true }).waitFor();
        await button(page, 'Delete character').click();
        assert.ok((await page.getByRole('dialog').innerText()).includes(`Delete ${label} and`));
        await button(page, 'Cancel').click();
    }
    await field(page, 'Name').fill('Sol');
    await saved(page);
    await button(page, 'Scenes').click();
    await button(page, 'Edit').click();
    assert.equal(new Set(await choices.allTextContents()).size, 6);
    assert.equal(await field(page, 'Viewpoint').inputValue(), characters[3].id);
});

test('closed selectors distinguish equivalent Unicode spellings without rewriting them', async (t) => {
    async function checkSelection(select, label) {
        assert.equal(await select.locator('option:checked').textContent(), label);
        const visible = select.locator('..').locator('span');
        assert.equal(await visible.innerText(), label);
        assert.ok(await visible.isVisible());
        assert.ok(
            await visible.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight),
        );
    }
    const first = await project(t, 'Albatross Café');
    const page = await project(t, 'Albatross Cafe\u0301');
    const url = page.url();
    const id = url.split('/').pop();
    await page.setViewportSize({ width: 320, height: 720 });
    const selector = page.getByLabel('Current project');
    for (const projectId of [first.url().split('/').pop(), id]) {
        await selector.selectOption(projectId);
        await page.waitForURL(`/projects/${projectId}`);
        const label = `Albatross Café (#${projectId})`;
        await checkSelection(selector, label);
    }
    assert.equal((await readProject(page, url)).title, 'Albatross Cafe\u0301');
    await page.setViewportSize({ width: 1360, height: 900 });
    await button(page, 'Characters').click();
    const names = ['Éva Alexandra Montague', 'E\u0301va Alexandra Montague'];
    for (const name of names) await addCharacter(page, name);
    await saved(page);
    const characters = worksheets(url);
    assert.deepEqual(
        characters.map((c) => c.name),
        names,
    );
    await button(page, 'Scenes').click();
    await button(page, '+ Add scene').click();
    for (const [i, character] of characters.entries()) {
        const viewpoint = field(page, 'Viewpoint');
        await viewpoint.selectOption(character.id);
        const label = `${names[0]} (${i + 1})`;
        await checkSelection(viewpoint, label);
    }
});

test('titles and names reject invisible input without stripping embedded formatting', async (t) => {
    const page = await project(t, 'White space');
    await button(page, '+ New project').click();
    for (const blank of ['\u2800', '\ufffc', '\ufffc \u200b\ufffc']) {
        await field(page, 'Working title').fill(blank);
        assert.ok(await button(page, 'Create').isDisabled());
    }
    await button(page, 'Cancel').click();
    await button(page, 'Project settings').click();
    await field(page, 'Working title').fill('\u200b');
    await page.getByText('Enter a working title.').waitFor();
    await field(page, 'Working title').fill('Snow\u200bfall');
    await saved(page);
    await button(page, 'Characters').click();
    await button(page, '+ Add character').click();
    for (const blank of [
        '\u0085\ufeff ',
        '\u200b',
        '\u2060\u200d　',
        '\ufe0f\u034f',
        '\u2800',
        ' \u2800\u200b\u2800',
        '\ufffc',
        '\ufffc\ufffc',
        ' \ufffc\u200b',
    ]) {
        await field(page, 'Character name').fill(blank);
        assert.ok(await button(page, 'Create').isDisabled());
    }
    await button(page, 'Cancel').click();
    await addCharacter(page, '雪');
    await saved(page);
    await field(page, 'Name').fill('\u0085');
    await page.getByText('Enter a name for each character in Step 3.').waitFor();
    assert.equal(await field(page, 'Name').inputValue(), '\u0085');
    await field(page, 'Name').fill('雪\u200b星\u2800光');
    await saved(page);
    await page.reload();
    assert.equal(await field(page, 'Name').inputValue(), '雪\u200b星\u2800光');
    assert.equal(await page.getByLabel('Current project').locator('option:checked').textContent(), 'Snow\u200bfall');
});

test('object replacement characters cannot hide a namesake or identify a worksheet alone', async (t) => {
    const page = await project(t, 'Lantern');
    const url = page.url();
    await button(page, 'Characters').click();
    for (const name of ['Ari', 'A\ufffcri']) await addCharacter(page, name);
    await saved(page);
    await page.reload();
    const characters = worksheets(url);
    assert.deepEqual(
        characters.map((c) => c.name),
        ['Ari', 'A\ufffcri'],
    );
    for (const [i, step] of ['3. Foundations', '5. Narratives', '7. Profiles'].entries()) {
        await button(page, step).click();
        await page.waitForURL(`**/steps/${3 + 2 * i}`);
        await button(page, 'A\ufffcri (2)').click();
        await button(page, 'Delete character').click();
        assert.match(await page.getByRole('dialog').innerText(), /Delete A\ufffcri \(2\) and/);
        await button(page, 'Cancel').click();
        await field(page, 'Name').fill('\ufffc');
        await page.getByText('Enter a name for each character in Step 3.').waitFor();
        assert.ok(await button(page, 'Name required').isVisible());
        await field(page, 'Name').fill('A\ufffcri');
        await saved(page);
    }
    await button(page, 'Scenes').click();
    await button(page, '+ Add scene').click();
    const viewpoint = field(page, 'Viewpoint');
    for (const [i, character] of characters.entries()) {
        await viewpoint.selectOption(character.id);
        assert.equal(await viewpoint.locator('..').locator('span').innerText(), `${character.name} (${i + 1})`);
    }
});

test('temporary narratives, profiles and reordered plans follow IDs through rename and removal', async (t) => {
    const page = await project(t, 'Cape');
    const url = page.url();
    await button(page, 'Characters').click();
    await addCharacter(page, 'Dara');
    await field(page, 'Role').fill('Dara steers');
    await addCharacter(page, 'Dara');
    await saved(page);
    const [one, two] = worksheets(url);
    await button(page, 'Dara (1)').click();
    await button(page, '5. Narratives').click();
    await field(page, 'Narrative').fill('Private Dara');
    await button(page, '7. Profiles').click();
    await field(page, 'History').fill('Private history');
    await page.locator('.right-pane').getByText('Private Dara').waitFor();
    await button(page, 'Scenes').click();
    for (const [i, c] of [one, two].entries()) {
        await button(page, '+ Add scene').click();
        await field(page, 'Title').fill(`Private ${i}`);
        await field(page, 'Summary').fill(`Private summary ${i}`);
        assert.deepEqual(await field(page, 'Viewpoint').locator('option').allTextContents(), [
            'Unassigned',
            'Dara (1)',
            'Dara (2)',
        ]);
        await field(page, 'Viewpoint').selectOption(c.id);
        await button(page, 'Open plan ↗').nth(i).click();
        await field(page, 'Scene plan').fill(`Private plan ${i}`);
        await button(page, '8. Scene outline').click();
    }
    await button(page, 'Move up').last().click();
    await button(page, 'Characters').click();
    await button(page, '5. Narratives').click();
    const write = page.waitForRequest((r) => r.method() === 'PUT');
    await field(page, 'Name').fill('Ari');
    assert.doesNotMatch((await write).postData(), /Private/);
    await saved(page);
    assert.deepEqual(worksheets(url), [{ ...one, name: 'Ari' }, two]);
    assert.equal(await field(page, 'Narrative').inputValue(), 'Private Dara');
    await button(page, '7. Profiles').click();
    assert.equal(await field(page, 'History').inputValue(), 'Private history');
    await button(page, 'Scenes').click();
    await button(page, 'Open plan ↗').last().click();
    await page.getByText(/Viewpoint: Ari/).waitFor();
    assert.equal(await field(page, 'Scene plan').inputValue(), 'Private plan 0');
    await button(page, 'Characters').click();
    await button(page, 'Delete character').click();
    await button(page, 'Cancel').click();
    assert.equal(await field(page, 'Role').inputValue(), 'Dara steers');
    const held = Promise.withResolvers();
    await page.route(`${url}/characters/${one.id}`, (route) => held.resolve(route), { times: 1 });
    await button(page, 'Delete character').click();
    await button(page, 'Confirm deletion').click();
    await page.getByText('Deleting character…').waitFor();
    const route = await held.promise;
    await page.goBack();
    await page.waitForURL('**/steps/9');
    await page.getByText('Deleting character…').waitFor();
    assert.equal(await field(page, 'Scene plan').count(), 0);
    await page.goForward();
    await page.waitForURL('**/steps/3');
    await page.getByText('Deleting character…').waitFor();
    await route.continue();
    await saved(page);
    assert.deepEqual(worksheets(url), [two]);
    await addCharacter(page, 'Ari');
    await saved(page);
    assert.notEqual(worksheets(url)[1].id, one.id);
    assert.equal(await field(page, 'Role').inputValue(), '');
    await button(page, '5. Narratives').click();
    assert.equal(await field(page, 'Narrative').inputValue(), '');
    await button(page, 'Scenes').click();
    for (const i of [1, 0]) {
        await button(page, 'Open plan ↗')
            .nth(1 - i)
            .click();
        await page.getByText(i ? /Viewpoint: Dara/ : /Viewpoint: Unassigned/).waitFor();
        await page.locator('main').getByText(`Private summary ${i}`).waitFor();
        assert.equal(await field(page, 'Scene plan').inputValue(), `Private plan ${i}`);
        await button(page, '8. Scene outline').click();
    }
    await page.waitForURL('**/steps/8');
    await page.reload();
    await page.getByText(/^0 scenes/).waitFor();
});

test('a late worksheet acknowledgement preserves newer edits across selection and project changes', async (t) => {
    const other = await project(t, 'Strand');
    const page = await project(t, 'Bay');
    const url = page.url();
    await button(page, 'Characters').click();
    await addCharacter(page, 'Rae');
    await addCharacter(page, 'Kit');
    await saved(page);
    const held = Promise.withResolvers();
    await page.route(url, (route) => held.resolve(route), { times: 1 });
    await field(page, 'Objective').fill('Early');
    await page.getByText('Saving project…').waitFor();
    const first = await held.promise;
    const response = await first.fetch();
    const { version, characters } = await response.json();
    assert.equal(characters[1].objective, 'Early');
    await field(page, 'Objective').fill('Later\n ');
    await button(page, 'Rae').click();
    await field(page, 'Role').fill('Guide');
    await field(page, 'Character foundations status').selectOption('In progress');
    await page.getByLabel('Current project').selectOption({ label: 'Strand' });
    await page.waitForURL(other.url());
    const next = page.waitForResponse(
        (r) => r.url() === url && r.request().method() === 'PUT' && r.request().postDataJSON().version === version,
    );
    await first.fulfill({ response });
    const result = await next;
    assert.equal(result.request().postDataJSON().version, version);
    assert.equal((await result.json()).progress[2], 'In progress');
    assert.deepEqual(worksheets(url), [
        { ...characters[0], role: 'Guide' },
        { ...characters[1], objective: 'Later\n ' },
    ]);
    assert.deepEqual(worksheets(other.url()), []);
    await page.goBack();
    await saved(page);
    assert.equal(await field(page, 'Role').inputValue(), 'Guide');
    await button(page, 'Kit').click();
    assert.equal(await field(page, 'Objective').inputValue(), 'Later\n ');
});

async function loseResponse(page, url) {
    await page.route(
        url,
        async (route) => {
            const response = await route.fetch();
            assert.equal(response.status(), 200);
            await route.abort();
        },
        { times: 1 },
    );
}

async function discardEdits(page) {
    page.once('dialog', (d) => d.accept());
    await button(page, 'Discard edits').click();
}

test('editing a different scene during failed refresh preserves an unconfirmed viewpoint', async (t) => {
    const page = await project(t, 'Headland');
    const url = page.url();
    await button(page, 'Scenes').click();
    await button(page, '+ Add scene').click();
    await field(page, 'Title').fill('First');
    await button(page, 'Characters').click();
    const held = Promise.withResolvers();
    await page.route(url, (route) => held.resolve(route), { times: 1 });
    await addCharacter(page, 'Harbor');
    await button(page, 'Scenes').click();
    await button(page, '+ Add scene').click();
    await field(page, 'Viewpoint').selectOption({ label: 'Harbor' });
    const id = await field(page, 'Viewpoint').inputValue();
    const route = await held.promise;
    assert.equal((await route.fetch()).status(), 200);
    await route.abort();
    await page.getByText('Save not confirmed').waitFor();
    await page.route(page.url(), (r) => r.abort(), { times: 1 });
    await discardEdits(page);
    await page.getByText('Using last confirmed version').waitFor();
    assert.equal(await field(page, 'Viewpoint').inputValue(), id);
    assert.equal(await field(page, 'Viewpoint').locator('option:checked').innerText(), 'Unavailable');
    await button(page, 'Done').click();
    await button(page, 'Edit').first().click();
    await field(page, 'Summary').fill('Another scene');
    await button(page, 'Try again').click();
    await saved(page);
    assert.equal(worksheets(url)[0].id, id);
    await button(page, 'Edit').last().click();
    assert.equal(await field(page, 'Viewpoint').inputValue(), id);
    await button(page, 'Open plan ↗').last().click();
    await page.getByText(/Viewpoint: Harbor/).waitFor();
});

test('recovery keeps worksheet labels when the second namesake was drafted first', async (t) => {
    const page = await project(t, 'Night roads');
    const url = page.url();
    await button(page, 'Characters').click();
    for (const name of ['Way', 'Way', 'Way (1)']) await addCharacter(page, name);
    await saved(page);
    for (const n of [3, 2]) {
        await button(page, `Way (${n})`).click();
        await button(page, '5. Narratives').click();
        await field(page, 'Narrative').fill(`Daybreak\n\nroute ${n}  `);
        await button(page, '7. Profiles').click();
        await field(page, 'History').fill(`Belongs to ${n}`);
    }
    const other = await page.context().newPage();
    await other.goto(`${url}/steps/3`);
    for (const label of ['Way (2)', 'Way']) {
        await button(other, label).click();
        await button(other, 'Delete character').click();
        await button(other, 'Confirm deletion').click();
        await saved(other);
    }
    await button(page, '3. Foundations').click();
    const copy = (n) => field(page, `Temporary writing for Way (${n})`);
    for (const n of [2, 3]) {
        assert.equal(await copy(n).inputValue(), `Narrative: Daybreak\n\nroute ${n}  \n\nHistory: Belongs to ${n}`);
    }
    for (const accept of [false, true]) {
        const message = page.waitForEvent('dialog');
        const click = page
            .locator('section')
            .filter({ has: copy(2) })
            .getByRole('button')
            .click();
        const dialog = await message;
        assert.match(dialog.message(), /for Way \(2\)\?/);
        if (accept) await dialog.accept();
        else await dialog.dismiss();
        await click;
    }
    assert.equal(await copy(2).count(), 0);
    assert.match(await copy(3).inputValue(), /route 3/);
    assert.equal(await field(page, 'Name').inputValue(), 'Way (1)');
});

async function draftedNamesakes(t) {
    const page = await project(t, 'Arbor');
    const url = page.url();
    await button(page, 'Characters').click();
    for (let i = 0; i < 3; i++) await addCharacter(page, 'Way');
    await saved(page);
    const ids = worksheets(url).map((c) => c.id);
    await button(page, '5. Narratives').click();
    for (const n of [1, 2, 3]) {
        await button(page, `Way (${n})`).click();
        await field(page, 'Narrative').fill(`Route ${n}\n\nend  `);
    }
    await button(page, '7. Profiles').click();
    await field(page, 'History').fill('Third past');
    await button(page, '3. Foundations').click();
    await field(page, 'Role').waitFor();
    return { page, url, ids };
}

test('a read behind a failed edit cannot renumber the writer’s recovery copies', async (t) => {
    const { page, url, ids } = await draftedNamesakes(t);
    await page.route(url, (route) => route.abort(), { times: 1 });
    await field(page, 'Role').fill('Unsent');
    await page.getByText('Save not confirmed').waitFor();

    const other = await page.context().newPage();
    await other.goto(`${url}/steps/3`);
    for (const [i, id] of ids.entries()) {
        const removed = other.waitForResponse((r) => r.url() === `${url}/characters/${id}`);
        await button(other, 'Delete character').click();
        await button(other, 'Confirm deletion').click();
        assert.equal((await removed).status(), 200);
        await saved(other);
        if (i === 0) {
            await button(page, '5. Narratives').click();
            await field(page, 'Narrative').waitFor();
            await button(page, 'Way (2)').click();
            assert.equal(await field(page, 'Narrative').inputValue(), 'Route 2\n\nend  ');
        }
    }
    await button(page, '3. Foundations').click();
    await field(page, 'Role').waitFor();
    await discardEdits(page);
    await saved(page);
    await discardSecondWay(page, 2);
    assert.equal(await field(page, 'Temporary writing for Way (1)').inputValue(), 'Narrative: Route 1\n\nend  ');
});

async function discardSecondWay(page, route) {
    const copy = (n) => field(page, `Temporary writing for Way (${n})`);
    const third = 'Narrative: Route 3\n\nend  \n\nHistory: Third past';
    assert.equal(await copy(2).inputValue(), route === 2 ? 'Narrative: Route 2\n\nend  ' : third);
    const prompt = page.waitForEvent('dialog');
    const click = page
        .locator('section')
        .filter({ has: copy(2) })
        .getByRole('button')
        .click();
    const dialog = await prompt;
    assert.match(dialog.message(), /for Way \(2\)\?/);
    await dialog.accept();
    await click;
    assert.equal(await copy(2).count(), 0);
    if (route === 2) assert.equal(await copy(3).inputValue(), third);
}

async function deleteWorksheets(other, url, ids) {
    await other.goto(`${url}/steps/3`);
    for (const id of ids) {
        const removed = other.waitForResponse(`${url}/characters/${id}`);
        await button(other, 'Delete character').click();
        await button(other, 'Confirm deletion').click();
        assert.equal((await removed).status(), 200);
        await saved(other);
    }
}

test('a failed rename renumbers all drafts even without an intervening read', async (t) => {
    const { page, url, ids } = await draftedNamesakes(t);
    await button(page, '5. Narratives').click();
    await button(page, 'Way (1)').click();
    await page.route(url, (route) => route.abort(), { times: 1 });
    await field(page, 'Name').fill('Juniper');
    await page.getByText('Save not confirmed').waitFor();
    for (const [i, label] of ['Juniper', 'Way (1)', 'Way (2)'].entries()) {
        await button(page, label).click();
        assert.equal(await field(page, 'Narrative').inputValue(), `Route ${i + 1}\n\nend  `);
    }
    await deleteWorksheets(await page.context().newPage(), url, ids);
    await discardEdits(page);
    await saved(page);
    await discardSecondWay(page, 3);
    assert.equal(await field(page, 'Temporary writing for Juniper').inputValue(), 'Narrative: Route 1\n\nend  ');
    assert.equal(await field(page, 'Temporary writing for Way (1)').inputValue(), 'Narrative: Route 2\n\nend  ');
});

test('history reads behind the deletion lock cannot relabel surviving drafts', async (t) => {
    const { page, url, ids } = await draftedNamesakes(t);
    const held = Promise.withResolvers();
    await page.route(`${url}/characters/${ids[0]}`, async (route) => {
        held.resolve({ route, response: await route.fetch() });
    });
    await button(page, 'Way (1)').click();
    await button(page, 'Delete character').click();
    await button(page, 'Confirm deletion').click();
    const { route, response } = await held.promise;
    assert.equal(response.status(), 200);
    for (const [step, remaining] of [
        [7, 2],
        [3, 0],
    ]) {
        const read = page.waitForResponse(`${url}/steps/${step}`);
        if (step === 7) await page.goBack();
        else await page.goForward();
        assert.equal((await (await read).json()).props.project.characters.length, remaining);
        await page.getByText('Deleting character…').waitFor();
        if (remaining) await deleteWorksheets(await page.context().newPage(), url, ids.slice(1));
    }
    await route.fulfill({ response });
    await saved(page);
    await discardSecondWay(page, 2);
    assert.equal(await page.locator('main textarea[readonly]').count(), 1);
});

test('missing namesakes have distinct recovery headings and discard prompts', async (t) => {
    const page = await project(t, 'Strays');
    const url = page.url();
    const other = await page.context().newPage();
    await button(page, 'Characters').click();
    for (const text of ['First account', 'Second account']) {
        await addCharacter(page, 'Way');
        await saved(page);
        await button(page, '5. Narratives').click();
        await field(page, 'Narrative').fill(text);
        await other.goto(`${url}/steps/3`);
        await button(other, 'Delete character').click();
        await button(other, 'Confirm deletion').click();
        await saved(other);
        await button(page, '3. Foundations').click();
        await page.getByText('Add a character to start a worksheet, narrative or profile.').waitFor();
    }
    const headings = await page.getByRole('heading', { name: /Temporary writing for Way/ }).allTextContents();
    assert.equal(new Set(headings).size, 2);
    for (const [i, heading] of headings.entries()) {
        const message = page.waitForEvent('dialog');
        const click = button(page, 'Discard temporary writing').nth(i).click();
        const dialog = await message;
        const prompt = dialog.message();
        if (i) await dialog.accept();
        else await dialog.dismiss();
        await click;
        assert.ok(prompt.includes(heading.replace('Temporary writing for ', '')));
    }
    assert.equal(await page.locator('main textarea[readonly]').inputValue(), 'Narrative: First account');
});

test('lost character responses preserve input, never duplicate creation and allow recovery after interrupted discard', async (t) => {
    const page = await project(t, 'Shoals');
    const url = page.url();
    await button(page, 'Characters').click();
    await page.waitForURL('**/steps/3');
    await loseResponse(page, url);
    await addCharacter(page, 'Kit');
    await page.getByText('Save not confirmed').waitFor();
    const [kit] = worksheets(url);
    const retry = page.waitForResponse((r) => r.status() === 409);
    await button(page, 'Retry').click();
    assert.equal((await retry).request().postDataJSON().character_changes[0].id, kit.id);
    await discardEdits(page);
    await saved(page);
    assert.deepEqual(worksheets(url), [kit]);
    await loseResponse(page, url);
    await field(page, 'Role').fill('  Captain\n');
    await page.getByText('Save not confirmed').waitFor();
    await button(page, '5. Narratives').click();
    await field(page, 'Narrative').fill('Private account');
    await button(page, '3. Foundations').click();
    await page.waitForURL('**/steps/3');
    await button(page, 'Retry').click();
    await page.getByText(/previous save may have succeeded/).waitFor();
    await page.route(page.url(), (route) => route.abort(), { times: 1 });
    await discardEdits(page);
    await page.getByText('Using last confirmed version').waitFor();
    assert.equal(await field(page, 'Role').inputValue(), '  Captain\n');
    await button(page, 'Try again').click();
    await saved(page);
    await loseResponse(page, `${url}/characters/${kit.id}`);
    await button(page, 'Delete character').click();
    await button(page, 'Confirm deletion').click();
    await page.getByText(/Character deletion not confirmed/).waitFor();
    const copy = await field(page, 'Local copy').inputValue();
    assert.ok(copy.includes('Private account') && copy.includes('  Captain\n'));
    assert.deepEqual(worksheets(url), []);
    await button(page, 'Load latest changes').click();
    await saved(page);
    assert.match(await field(page, 'Temporary writing for Kit').inputValue(), /Private account/);
    await addCharacter(page, 'Kit');
    await saved(page);
    await button(page, '5. Narratives').click();
    assert.equal(await field(page, 'Narrative').inputValue(), '');
    assert.match(await field(page, 'Temporary writing for Kit · copy 1').inputValue(), /Private account/);
});

test('stale removal and external deletion keep a failed worksheet and its temporary writing copyable', async (t) => {
    const page = await project(t, 'Inlet');
    const url = page.url();
    await button(page, 'Characters').click();
    await addCharacter(page, 'Ann');
    await saved(page);
    await button(page, '5. Narratives').click();
    await field(page, 'Narrative').fill('Private testimony');
    await button(page, 'Delete character').click();
    const other = await page.context().newPage();
    await other.goto(`${url}/steps/1`);
    await field(other, 'One-sentence premise').fill('New story');
    await saved(other);
    await button(page, 'Confirm deletion').click();
    await page.getByText(/Project changed elsewhere/).waitFor();
    await button(page, 'Load latest changes').click();
    await saved(page);
    assert.equal(await field(page, 'Narrative').inputValue(), 'Private testimony');
    await button(page, '3. Foundations').click();
    await page.route(url, (route) => route.abort(), { times: 1 });
    await field(page, 'Personal synopsis').fill('  Failed\nworksheet');
    await page.getByText('Save not confirmed').waitFor();
    await button(other, 'Characters').click();
    await button(other, 'Delete character').click();
    await button(other, 'Confirm deletion').click();
    await saved(other);
    await addCharacter(other, 'Ann');
    await saved(other);
    await button(page, '7. Profiles').click();
    await field(page, 'History').fill('Private past');
    await button(page, 'Retry').click();
    await page.getByText('Save failed').waitFor();
    await button(page, '3. Foundations').click();
    assert.equal(await field(page, 'Personal synopsis').inputValue(), '  Failed\nworksheet');
    assert.equal(worksheets(url)[0].personal_synopsis, '');
    await other.goto(`${url}/settings`);
    await button(other, 'Delete project').click();
    await button(other, 'Confirm deletion').click();
    await other.waitForURL('/');
    await page.getByRole('link', { name: 'Projects' }).click();
    const copy = await field(page, `Unsaved work from Inlet (#${url.split('/').pop()})`).inputValue();
    for (const text of ['Private testimony', 'Private past', '  Failed\nworksheet'])
        assert.ok(copy.includes(text), copy);
});

async function cancelDeparture(page) {
    const warning = page.waitForEvent('dialog');
    await page.evaluate(() => setTimeout(() => location.reload(), 0));
    const dialog = await warning;
    assert.equal(dialog.type(), 'beforeunload');
    await dialog.dismiss();
}

test('only pending, invalid or temporary character writing prompts on departure, even across projects', async (t) => {
    const other = await project(t, 'Point');
    const page = await project(t, 'Cove');
    const url = page.url();
    await button(page, 'Characters').click();
    await addCharacter(page, 'Gio');
    await saved(page);
    const unexpected = [];
    const accept = (dialog) => {
        unexpected.push(dialog.type());
        return dialog.accept();
    };
    page.on('dialog', accept);
    await page.reload();
    page.off('dialog', accept);
    await field(page, 'Name').click();
    await field(page, 'Name').fill('   ');
    await cancelDeparture(page);
    await page.getByText('Save failed').waitFor();
    await cancelDeparture(page);
    assert.equal(await field(page, 'Name').inputValue(), '   ');
    assert.equal(worksheets(url)[0].name, 'Gio');
    await field(page, 'Name').fill('Giovanni');
    await saved(page);
    await button(page, '5. Narratives').click();
    await field(page, 'Narrative').fill('Temporary');
    await cancelDeparture(page);
    await page.getByLabel('Current project').selectOption({ label: 'Point' });
    await page.waitForURL(other.url());
    await cancelDeparture(page);
    await page.getByLabel('Current project').selectOption({ label: 'Cove' });
    await page.waitForURL(url);
    await button(page, 'Characters').click();
    await button(page, '5. Narratives').click();
    assert.equal(await field(page, 'Narrative').inputValue(), 'Temporary');
    await field(page, 'Narrative').fill('');
    await button(page, '7. Profiles').click();
    await field(page, 'History').fill('Temporary profile');
    await cancelDeparture(page);
    await field(page, 'History').fill('');
    page.on('dialog', accept);
    await page.reload();
    assert.deepEqual(unexpected, []);
    assert.equal(await field(page, 'Name').inputValue(), 'Giovanni');
});

test('competing story and worksheet saves reject the stale writer in either order', async (t) => {
    const page = await project(t, 'Banks');
    const url = page.url();
    await button(page, 'Characters').click();
    await addCharacter(page, 'Rey');
    await saved(page);
    const story = await page.context().newPage();
    await story.goto(`${url}/steps/1`);
    const premise = field(story, 'One-sentence premise');
    const role = field(page, 'Role');
    for (const [late, early, input, winner] of [
        [story, page, premise, role],
        [page, story, role, premise],
    ]) {
        const held = Promise.withResolvers();
        await late.route(url, (route) => held.resolve(route), { times: 1 });
        await input.fill('  Stale\n');
        await late.getByText('Saving project…').waitFor();
        const request = await held.promise;
        const version = request.request().postDataJSON().version;
        await winner.fill(early === story ? 'A new premise' : 'A new role');
        await saved(early);
        const stale = late.waitForResponse((r) => r.url() === url && r.status() === 409);
        await request.continue();
        await stale;
        await late.getByText('Save failed').waitFor();
        assert.equal(await input.inputValue(), '  Stale\n');
        const current = await readProject(page, url);
        assert.equal(current.version, version + 1);
        assert.equal(current.premise, early === story ? 'A new premise' : '');
        assert.equal(current.characters[0].role, 'A new role');
        assert.deepEqual(worksheets(url), current.characters);
        await discardEdits(late);
        await saved(late);
    }
});
