import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
    SCHOOL_TIMEZONE,
    toISTDateKey,
    matchesISTDateFilter,
    formatExamScheduledDateTimeIST,
} from '../src/utils/dateUtils.js';
import {
    DEFAULT_EXAM_LANGUAGE,
    resolveExamLanguage,
    createDefaultExamFormData,
    buildExamFormDataFromSource,
} from '../src/utils/examFormState.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const examsListSrc = fs.readFileSync(path.resolve(__dirname, '../src/pages/exams/ExamsList.jsx'), 'utf8');
const examTableSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/exams/ExamTable.jsx'), 'utf8');
const createExamSrc = fs.readFileSync(path.resolve(__dirname, '../src/pages/exams/CreateExam.jsx'), 'utf8');

describe('Scheduled Exams Step 4 — Admin Schedule UI Consistency Suite', () => {
    it('1. IST date filtering maps calendar dates consistently in Asia/Kolkata regardless of browser timezone', () => {
        assert.equal(SCHOOL_TIMEZONE, 'Asia/Kolkata');

        // 2026-10-18T18:30:00.000Z === 2026-10-19 00:00 IST (crosses midnight in IST while still Oct 18 in UTC/US)
        const justAfterIstMidnight = '2026-10-18T18:30:00.000Z';
        // 2026-10-18T18:29:59.000Z === 2026-10-18 23:59:59 IST
        const justBeforeIstMidnight = '2026-10-18T18:29:59.000Z';

        assert.equal(toISTDateKey(justAfterIstMidnight), '2026-10-19');
        assert.equal(toISTDateKey(justBeforeIstMidnight), '2026-10-18');
        assert.equal(toISTDateKey('2026-10-19'), '2026-10-19');

        assert.equal(matchesISTDateFilter(justAfterIstMidnight, '2026-10-19'), true);
        assert.equal(matchesISTDateFilter(justAfterIstMidnight, '2026-10-18'), false);
        assert.equal(matchesISTDateFilter(justBeforeIstMidnight, '2026-10-18'), true);
        assert.equal(matchesISTDateFilter(justBeforeIstMidnight, '2026-10-19'), false);

        // ExamsList contract: uses matchesISTDateFilter and removes browser-local .toDateString()
        assert.ok(examsListSrc.includes('matchesISTDateFilter(exam.startTime || exam.createdAt, filters.date)'));
        assert.equal(examsListSrc.includes('.toDateString('), false);
    });

    it('2. ExamTable displays exam.startTime in IST without falling back to formattedStartTime or createdAt', () => {
        // 2026-10-18T14:00:00.000Z === 18 Oct 2026, 07:30 PM IST
        const scheduledFormatted = formatExamScheduledDateTimeIST('2026-10-18T14:00:00.000Z');
        assert.match(scheduledFormatted, /18 Oct 2026/i);
        assert.match(scheduledFormatted, /0?7:30\s*PM\s*IST$/);

        // Date rollover between UTC and IST: 2026-10-18T18:45:00.000Z === 19 Oct 2026, 12:15 AM IST
        const midnightIstFormatted = formatExamScheduledDateTimeIST('2026-10-18T18:45:00.000Z');
        assert.match(midnightIstFormatted, /19 Oct 2026/i);
        assert.match(midnightIstFormatted, /12:15\s*AM\s*IST$/);

        // ExamTable source contract
        assert.ok(examTableSrc.includes('formatExamScheduledDateTimeIST(exam.startTime)'));
        assert.equal(examTableSrc.includes('formattedStartTime'), false);
        assert.equal(examTableSrc.includes('createdAt'), false);
    });

    it('3. Missing, null, or invalid startTime shows Unscheduled instead of createdAt or Invalid Date', () => {
        assert.equal(formatExamScheduledDateTimeIST(null), 'Unscheduled');
        assert.equal(formatExamScheduledDateTimeIST(undefined), 'Unscheduled');
        assert.equal(formatExamScheduledDateTimeIST(''), 'Unscheduled');
        assert.equal(formatExamScheduledDateTimeIST('invalid-date'), 'Unscheduled');
    });

    it('4. Editing an existing exam preserves exam.language and IST startTime', () => {
        const teluguExam = {
            _id: 'ex-edit-1',
            title: 'Telugu Grammar Test',
            instructions: 'Read carefully',
            subject: { _id: 'sub-tel', name: 'Telugu' },
            section: 'Chapters',
            patternType: 4,
            language: 'Telugu',
            duration: 45,
            scopes: { classes: ['9'], medium: ['Telugu'], schools: ['Global'] },
            startTime: '2026-10-18T14:00:00.000Z',
            patternSourceUrl: '',
            questions: [{ questionText: 'Q1', correctAnswer: 'A' }],
            version: 2,
            attemptCount: 3,
        };

        const editState = buildExamFormDataFromSource(teluguExam, true);
        assert.equal(editState.language, 'Telugu');
        assert.equal(editState.title, 'Telugu Grammar Test');
        assert.equal(editState.startTime, '2026-10-18T19:30');
        assert.equal(editState.parentExamId, null);
        assert.equal(editState.version, 2);
        assert.equal(editState.attemptCount, 3);
    });

    it('5. Duplicating an existing exam preserves exam.language and increments version metadata', () => {
        const teluguExam = {
            _id: 'ex-dup-1',
            title: 'Telugu Grammar Test',
            instructions: 'Read carefully',
            subject: 'sub-tel',
            section: 'Chapters',
            patternType: 4,
            language: 'Telugu',
            duration: 45,
            scopes: { classes: ['9'], medium: ['Telugu'], schools: ['Global'] },
            startTime: '2026-10-18T14:00:00.000Z',
            patternSourceUrl: '',
            questions: [{ questionText: 'Q1', correctAnswer: 'A' }],
            version: 1,
        };

        const dupState = buildExamFormDataFromSource(teluguExam, false);
        assert.equal(dupState.language, 'Telugu');
        assert.equal(dupState.title, 'Telugu Grammar Test (v2)');
        assert.equal(dupState.parentExamId, 'ex-dup-1');
        assert.equal(dupState.version, 2);
        assert.equal(dupState.startTime, '2026-10-18T19:30');
    });

    it('6. New exams default to English and missing/blank source language falls back safely to English', () => {
        assert.equal(DEFAULT_EXAM_LANGUAGE, 'English');
        const defaultForm = createDefaultExamFormData();
        assert.equal(defaultForm.language, 'English');
        assert.equal(resolveExamLanguage(undefined), 'English');
        assert.equal(resolveExamLanguage(null), 'English');
        assert.equal(resolveExamLanguage('   '), 'English');
        assert.equal(resolveExamLanguage('Telugu'), 'Telugu');

        const legacyNoLang = buildExamFormDataFromSource({ _id: 'ex-1', title: 'Old', subject: 's1', section: 'Introduction', patternType: 4, duration: 30 }, true);
        assert.equal(legacyNoLang.language, 'English');

        assert.ok(createExamSrc.includes('createDefaultExamFormData'));
        assert.ok(createExamSrc.includes('buildExamFormDataFromSource(exam, isEditMode)'));
    });

    if (!process.env.TEST_ADMIN_TZ_RUNNER) {
        it('7. Multi-timezone verification executes identically across UTC, Asia/Kolkata, America/New_York, Europe/London, Asia/Tokyo', () => {
            const testFile = fileURLToPath(import.meta.url);
            const timezones = ['UTC', 'Asia/Kolkata', 'America/New_York', 'Europe/London', 'Asia/Tokyo'];

            for (const tz of timezones) {
                const res = spawnSync(process.execPath, ['--test', testFile], {
                    env: { ...process.env, TZ: tz, TEST_ADMIN_TZ_RUNNER: tz },
                    encoding: 'utf8',
                });
                assert.equal(res.status, 0, `Suite failed under TZ=${tz}:\n${res.stderr || res.stdout}`);
            }
        });
    }
});
