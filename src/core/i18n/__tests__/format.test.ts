import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { formatCompactNumber, formatDate, formatDateTime, formatNumber, formatPercent, formatRelative, formatTime } from '../format.ts';
import { setActiveLanguage, translateIn } from '../translate.ts';

afterEach(() => setActiveLanguage('en'));

// 9 December 2026, 18:30 UTC.
const DATE = new Date('2026-12-09T18:30:00.000Z');

describe('date, time and number formatting per language', () => {
  it('writes the long date the way each language does', () => {
    assert.equal(formatDate(DATE, 'long', 'tr', 'UTC'), '09 Aralık 2026');
    assert.equal(formatDate(DATE, 'long', 'en', 'UTC'), 'December 9, 2026');
  });

  it('follows the active language when none is given', () => {
    setActiveLanguage('tr');
    assert.equal(formatDate(DATE, 'long', undefined, 'UTC'), '09 Aralık 2026');
    setActiveLanguage('en');
    assert.equal(formatDate(DATE, 'long', undefined, 'UTC'), 'December 9, 2026');
  });

  it('formats month names and weekdays in the language', () => {
    assert.match(formatDate(DATE, 'medium', 'tr', 'UTC'), /9 Ara 2026/);
    assert.match(formatDate(DATE, 'medium', 'en', 'UTC'), /Dec 9, 2026/);
    assert.match(formatDate(DATE, 'weekday', 'tr', 'UTC'), /Çar/);
    assert.match(formatDate(DATE, 'weekday', 'en', 'UTC'), /Wed/);
    assert.match(formatDate(DATE, 'monthYear', 'tr', 'UTC'), /Aralık 2026/);
    assert.match(formatDate(DATE, 'monthYear', 'en', 'UTC'), /December 2026/);
  });

  it('keeps the time zone correct: the same instant shows different clock times, and the date can change', () => {
    assert.equal(formatTime(DATE, 'tr', 'UTC'), '18:30');
    assert.equal(formatTime(DATE, 'tr', 'Europe/Istanbul'), '21:30'); // UTC+3
    assert.match(formatTime(DATE, 'en', 'America/New_York'), /1:30\s?PM/); // UTC-5
    // 22:00 UTC is already the next day in Istanbul.
    assert.equal(formatDate('2026-12-09T22:00:00Z', 'long', 'tr', 'Europe/Istanbul'), '10 Aralık 2026');
    assert.equal(formatDate('2026-12-09T22:00:00Z', 'long', 'tr', 'UTC'), '09 Aralık 2026');
  });

  it('combines date and time', () => {
    assert.match(formatDateTime(DATE, 'tr', 'UTC'), /9 Ara 2026.*18:30/);
    assert.match(formatDateTime(DATE, 'en', 'UTC'), /Dec 9, 2026.*6:30\s?PM/);
  });

  it('formats numbers with the language separators', () => {
    assert.equal(formatNumber(1234567.5, undefined, 'en'), '1,234,567.5');
    assert.equal(formatNumber(1234567.5, undefined, 'tr'), '1.234.567,5');
    assert.equal(formatPercent(0.25, 'en'), '25%');
    assert.equal(formatPercent(0.25, 'tr'), '%25');
  });

  it('formats compact counts the same on every engine', () => {
    assert.equal(formatCompactNumber(950, 'en'), '950');
    assert.equal(formatCompactNumber(1200, 'en'), '1.2K');
    assert.equal(formatCompactNumber(1200, 'tr'), '1,2 B');
    assert.equal(formatCompactNumber(2_500_000, 'en'), '2.5M');
    assert.equal(formatCompactNumber(2_500_000, 'tr'), '2,5 Mn');
    assert.equal(formatCompactNumber(3_000_000_000, 'tr'), '3 Mr');
  });

  it('writes dates, times and numbers in Spanish, Portuguese and Indonesian', () => {
    assert.equal(formatDate(DATE, 'long', 'es', 'UTC'), '9 de diciembre de 2026');
    assert.equal(formatDate(DATE, 'long', 'pt', 'UTC'), '9 de dezembro de 2026');
    assert.equal(formatDate(DATE, 'long', 'id', 'UTC'), '9 Desember 2026');
    assert.equal(formatTime(DATE, 'pt', 'UTC'), '18:30');
    assert.equal(formatNumber(1234567.5, undefined, 'pt'), '1.234.567,5');
    assert.equal(formatNumber(1234567.5, undefined, 'id'), '1.234.567,5');
    assert.equal(formatCompactNumber(1200, 'es'), '1.2 mil');
    assert.equal(formatCompactNumber(2_500_000, 'pt'), '2,5 mi');
    assert.equal(formatCompactNumber(2_500_000, 'id'), '2,5 jt');
  });

  it('uses the plural forms of each language; millions in Spanish and Portuguese ("many") take the ordinary plural', () => {
    assert.equal(translateIn('es', 'common.time.ago.days', { count: 1 }), 'hace 1 día');
    for (const lang of ['es', 'pt', 'id', 'fr', 'ru', 'ar', 'hi', 'vi', 'th'] as const) for (const count of [0, 1, 2, 3, 11, 21, 1_000_000]) assert.doesNotMatch(translateIn(lang, 'common.time.ago.days', { count }), /common\./);
  });

  it('writes relative times in the language', () => {
    const now = Date.parse('2026-12-09T12:00:00Z');
    const ago = (ms: number) => new Date(now - ms).toISOString();
    assert.equal(formatRelative(ago(10_000), now, 'en'), 'Just now');
    assert.equal(formatRelative(ago(10_000), now, 'tr'), 'Az önce');
    assert.equal(formatRelative(ago(5 * 60_000), now, 'en'), '5 min. ago');
    assert.equal(formatRelative(ago(5 * 60_000), now, 'tr'), '5 dk önce');
    assert.equal(formatRelative(ago(3 * 3_600_000), now, 'tr'), '3 saat önce');
    assert.equal(formatRelative(ago(86_400_000), now, 'en'), '1 day ago');
    assert.equal(formatRelative(ago(3 * 86_400_000), now, 'en'), '3 days ago');
    assert.equal(formatRelative(new Date(now + 2 * 3_600_000).toISOString(), now, 'tr'), '2 saat sonra');
  });
});
