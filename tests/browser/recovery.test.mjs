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

const confirmed = 'Steps 1–2, details and progress saved';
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
