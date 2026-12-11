import { test, expect } from '@playwright/test';
import { installFakeApi, callsTo } from './fake-api.js';
import { uploadResumes, runScreening } from './helpers.js';

test('background check cannot run without consent, and consent is asked again for every run', async ({ page }) => {
  const api = await installFakeApi(page);
  await uploadResumes(page, ['priya_resume.txt']);
  await runScreening(page);
  const priyaId = api.uploaded[0]._id;

  await page.getByRole('button', { name: 'Background check' }).click();
  const run = page.getByRole('button', { name: 'Run check' });
  const consent = page.getByRole('checkbox', { name: /has agreed to it/ });

  await expect(run).toBeDisabled();
  await expect(consent).not.toBeChecked();
  expect(callsTo(api, `/api/osint/${priyaId}`)).toHaveLength(0);

  await consent.check();
  await run.click();
  await expect(page.getByText('Scripted OSINT summary.')).toBeVisible();

  const posts = callsTo(api, `/api/osint/${priyaId}`);
  expect(posts).toHaveLength(1);
  expect(posts[0].body).toEqual({ consent: true });

  // Consent resets after the run, so a re-run needs it again
  await expect(consent).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Re-run' })).toBeDisabled();
});
