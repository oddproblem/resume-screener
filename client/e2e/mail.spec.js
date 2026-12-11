import { test, expect } from '@playwright/test';
import { installFakeApi, callsTo } from './fake-api.js';
import { uploadResumes, runScreening } from './helpers.js';

test('a guest must verify an email before mailing; then selected get next-round and the rest get regret', async ({ page }) => {
  const api = await installFakeApi(page, { scores: { 'Priya Raman': 9, 'Rahul Verma': 4 } });
  await uploadResumes(page, ['priya_resume.txt', 'rahul_resume.txt']);
  await runScreening(page);
  const [priya, rahul] = ['Priya Raman', 'Rahul Verma'].map((n) => api.uploaded.find((c) => c.name === n));

  await page.getByRole('checkbox', { name: 'Move Priya Raman to the next round' }).check();
  await expect(page.getByText('1 selected for the next round')).toBeVisible();

  // Guest clicks MAIL: sign-in opens with the reason, and the demo profile (which cannot send) is not offered
  await page.getByRole('button', { name: /MAIL/ }).click();
  const signIn = page.getByRole('dialog');
  await expect(signIn.getByText(/Sending emails to candidates needs a verified email address/)).toBeVisible();
  await expect(signIn.getByRole('button', { name: 'Instant demo' })).toHaveCount(0);

  await signIn.getByPlaceholder('sarah@company.com').fill('recruiter@acme.dev');
  await signIn.getByRole('button', { name: 'Email me a code' }).click();
  await signIn.getByPlaceholder('••••••').fill('123456'); // submits by itself on the 6th digit

  // The mail window opens straight after sign-in, with the split already worked out
  const mail = page.getByRole('dialog', { name: 'Email candidates' });
  await expect(mail).toBeVisible();
  await expect(mail.getByText(/1 next-round · 1 regret/)).toBeVisible();
  expect(callsTo(api, '/api/mail/send')).toHaveLength(0); // nothing sent before the user confirms

  await mail.getByRole('button', { name: 'Send 2 emails' }).click();
  // Outcome list: who got which email
  await expect(mail.getByRole('listitem').filter({ hasText: 'Priya Raman' })).toContainText('Next round');
  await expect(mail.getByRole('listitem').filter({ hasText: 'Rahul Verma' })).toContainText('Regret');

  expect(api.lastMail.selectedIds).toEqual([priya._id]);
  expect(api.lastMail.rejectedIds).toEqual([rahul._id]);
});

test('a wrong one-time code keeps the user signed out and sends nothing', async ({ page }) => {
  const api = await installFakeApi(page);
  await uploadResumes(page, ['priya_resume.txt']);
  await runScreening(page);

  await page.getByRole('button', { name: /MAIL/ }).click();
  const signIn = page.getByRole('dialog');
  await signIn.getByPlaceholder('sarah@company.com').fill('recruiter@acme.dev');
  await signIn.getByRole('button', { name: 'Email me a code' }).click();
  await signIn.getByPlaceholder('••••••').fill('000000'); // auto-submits

  await expect(signIn.getByText(/Invalid or expired code/)).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Email candidates' })).toHaveCount(0);
  expect(callsTo(api, '/api/mail/send')).toHaveLength(0);
});
