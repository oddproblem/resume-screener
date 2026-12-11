import { test, expect } from '@playwright/test';
import { installFakeApi, callsTo } from './fake-api.js';
import { uploadResumes, runScreening, cardHeadings, fixture } from './helpers.js';

test('uploaded resumes are scored and ranked best-first, with the right data sent to the API', async ({ page }) => {
  const api = await installFakeApi(page, { scores: { 'Priya Raman': 9, 'Rahul Verma': 3 } });
  await uploadResumes(page, ['rahul_resume.txt', 'priya_resume.txt']);
  await runScreening(page);

  // Ranked by score, highest first, regardless of upload order
  await expect(cardHeadings(page)).toHaveText(['Priya Raman', 'Rahul Verma']);
  await expect(page.getByText('9/10')).toBeVisible();
  await expect(page.getByText('3/10')).toBeVisible();

  // What the UI sent: both stored IDs (no resume text re-sent), the JD, blind mode off
  const run = callsTo(api, '/api/screening/run');
  expect(run).toHaveLength(1);
  expect(run[0].body.candidateIds.sort()).toEqual(api.uploaded.map((c) => c._id).sort());
  expect(run[0].body.candidates).toEqual([]);
  expect(run[0].body.jobDescription).toContain('React');
  expect(run[0].body.blind).toBe(false);
});

test('blind screening flag reaches the API when ticked', async ({ page }) => {
  const api = await installFakeApi(page);
  await uploadResumes(page, ['priya_resume.txt']);
  await page.getByRole('checkbox', { name: /Blind screening/ }).check();
  await runScreening(page);
  expect(api.lastScreening.blind).toBe(true);
});

test('when every LLM fails, the user is told scores are offline estimates', async ({ page }) => {
  await installFakeApi(page, { screeningFails: true });
  await uploadResumes(page, ['priya_resume.txt', 'rahul_resume.txt']);
  await runScreening(page);

  await expect(page.getByText(/AI scoring was unavailable/)).toBeVisible();
  await expect(page.getByText(/offline keyword estimates/)).toBeVisible();
  // Results still render, each marked as a keyword estimate rather than an AI score
  await expect(cardHeadings(page)).toHaveCount(2);
  await expect(page.getByTitle(/keyword-based estimate/)).toHaveCount(2);
});

test('if the server is down, .txt resumes are parsed in the browser and flagged as not saved', async ({ page }) => {
  await installFakeApi(page, { uploadFails: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'Clear All' }).click();
  await page.locator('input[type="file"]').setInputFiles(fixture('priya_resume.txt'));

  await expect(page.getByText(/Upload failed: Database unavailable/)).toBeVisible();
  await expect(page.getByText(/Parsed 1 text file\(s\) locally \(not saved, cannot be mailed\)/)).toBeVisible();
  await expect(page.getByText('Ingested Candidates (1)')).toBeVisible();
});
