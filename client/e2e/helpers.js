import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';

const here = path.dirname(fileURLToPath(import.meta.url));
export const fixture = (name) => path.join(here, 'fixtures', name);

/** Replace the built-in samples with uploaded resumes. */
export async function uploadResumes(page, files) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Clear All' }).click();
  await page.locator('input[type="file"]').setInputFiles(files.map(fixture));
  await expect(page.getByText(`Ingested Candidates (${files.length})`)).toBeVisible();
}

export async function runScreening(page) {
  await page.getByRole('button', { name: /Run AI Semantic Fit Analysis/ }).click();
  await expect(page.getByRole('heading', { name: 'Shortlisted Candidates & Semantic Rankings' })).toBeVisible();
}

/** Each result card, in on-screen order. */
export const cardHeadings = (page) =>
  page.locator('main').getByRole('heading', { level: 3 }).filter({ hasNotText: /Target Job|Candidate Batch|AI Semantic|Drop resumes/ });
