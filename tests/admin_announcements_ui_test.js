import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    resolveSchoolAdminActiveSchool,
    getTeacherAssignedSubjectOptions,
    getTeacherAllowedClassOptions,
    buildTargetAudiencePayload,
    formatTargetAudienceDisplay,
    extractApiErrorMessage
} from '../src/utils/announcementTargeting.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Admin Announcements UI Contract Suite', () => {
    const adminAnnSrc = fs.readFileSync(
        path.resolve(__dirname, '../src/pages/Announcements/AdminAnnouncementsPage.jsx'),
        'utf8'
    );

    it('supports Normal, Important, and Urgent priority options and badges', () => {
        assert.ok(adminAnnSrc.includes('<option value="Urgent">Urgent</option>'));
        assert.ok(adminAnnSrc.includes("ann.priority === 'Urgent'"));
    });

    it('supports optional IST expiresAt scheduling using dateUtils helpers', () => {
        assert.ok(adminAnnSrc.includes("from '../../utils/dateUtils'"));
        assert.ok(adminAnnSrc.includes('toUtcIsoString'));
        assert.ok(adminAnnSrc.includes('toLocalDatetimeInputString'));
        assert.ok(adminAnnSrc.includes("data.append('expiresAt'"));
    });

    it('serializes targetAudience type cleanly without writing Custom enum values', () => {
        assert.ok(adminAnnSrc.includes("data.append('targetAudience[type]', targetAudience.type)"));
        assert.equal(adminAnnSrc.includes("visualTargetType = 'Custom'"), false);
    });

    it('preserves existing Live Sessions and announcement CRUD endpoints', () => {
        assert.ok(adminAnnSrc.includes('/announcements/create/teacher'));
        assert.ok(adminAnnSrc.includes('/announcements/create/admin'));
        assert.ok(adminAnnSrc.includes('/live-sessions/admin/all'));
    });

    it('locks School Admin scope to own active school and hides Global/school selector', () => {
        assert.ok(adminAnnSrc.includes('!isTeacher && !isSchoolAdmin'));
        assert.ok(adminAnnSrc.includes('!isTeacher && isSchoolAdmin'));

        const schoolAId = '507f1f77bcf86cd799439011';
        const schoolBId = '507f1f77bcf86cd799439012';
        const schools = [
            { _id: schoolAId, name: 'QA School A', schoolCode: 'QASA', source: 'registry', isActive: true },
            { _id: schoolBId, name: 'QA School B', schoolCode: 'QASB', source: 'registry', isActive: true }
        ];
        const schoolAdminA = { role: 'School Admin', schoolId: schoolAId, schoolName: 'QA School A' };
        const ownSchool = resolveSchoolAdminActiveSchool(schoolAdminA, schools, true);
        assert.equal(ownSchool?._id, schoolAId);

        // Even if stale state holds Global or another schoolId, payload locks to School Admin's active school
        const { payload, error } = buildTargetAudiencePayload({
            user: schoolAdminA,
            formData: { targetType: 'Global', targetSchoolId: schoolBId, targetClass: '9', targetSubjectId: '' },
            ownSchool
        });
        assert.equal(error, null);
        assert.deepEqual(payload, { type: 'School', schoolId: schoolAId, class: '9' });

        // Unassigned or inactive school fails closed
        const inactiveSchoolResult = resolveSchoolAdminActiveSchool(
            { role: 'School Admin', schoolId: '507f1f77bcf86cd799439099' },
            schools,
            true
        );
        assert.equal(inactiveSchoolResult, null);
    });

    it('restricts Teacher targeting to assigned subjects and valid classes without All Classes option', () => {
        assert.ok(adminAnnSrc.includes("isTeacher ? 'Class (Required)' : 'Class Filter (Optional)'"));
        assert.ok(adminAnnSrc.includes("<option value=\"\">-- Select Class --</option>"));
        assert.ok(adminAnnSrc.includes("required={isTeacher}"));

        const mathId = '607f1f77bcf86cd799439021';
        const sciId = '607f1f77bcf86cd799439022';
        const subjects = [
            { _id: mathId, name: 'Mathematics' },
            { _id: sciId, name: 'Science' }
        ];
        const teacher = {
            role: 'Teacher',
            assignedSubjects: [{ subjectId: mathId, classes: [9, 10] }]
        };

        assert.deepEqual(getTeacherAssignedSubjectOptions(teacher, subjects).map((s) => s._id), [mathId]);
        assert.deepEqual(getTeacherAllowedClassOptions(teacher, mathId), [9, 10]);

        const missingClass = buildTargetAudiencePayload({
            user: teacher,
            formData: { targetSubjectId: mathId, targetClass: '' }
        });
        assert.equal(missingClass.payload, null);
        assert.match(missingClass.error, /valid class/i);

        const unassignedSubject = buildTargetAudiencePayload({
            user: teacher,
            formData: { targetSubjectId: sciId, targetClass: '9' }
        });
        assert.equal(unassignedSubject.payload, null);

        const validTeacher = buildTargetAudiencePayload({
            user: teacher,
            formData: { targetSubjectId: mathId, targetClass: '9' }
        });
        assert.equal(validTeacher.error, null);
        assert.deepEqual(validTeacher.payload, { type: 'Subject', subjectId: mathId, class: '9' });
    });

    it('renders Target column according to targetAudience.type without false Global labels', () => {
        const mathId = '607f1f77bcf86cd799439021';
        const schoolAId = '507f1f77bcf86cd799439011';
        const subjects = [{ _id: mathId, name: 'Mathematics' }];
        const schools = [{ _id: schoolAId, name: 'QA School A' }];

        assert.deepEqual(formatTargetAudienceDisplay({ type: 'Global' }, { schools, subjects }), {
            type: 'Global',
            primaryText: 'Global',
            details: [],
            isSchoolScoped: false
        });
        assert.deepEqual(formatTargetAudienceDisplay({ type: 'Class', class: '9' }, { schools, subjects }), {
            type: 'Class',
            primaryText: 'Class 9',
            details: [],
            isSchoolScoped: false
        });
        assert.deepEqual(
            formatTargetAudienceDisplay(
                { type: 'Subject', subjectId: { _id: mathId, name: 'Mathematics' }, class: '9' },
                { schools, subjects }
            ),
            {
                type: 'Subject',
                primaryText: 'Subject: Mathematics',
                details: ['Class 9'],
                isSchoolScoped: false
            }
        );
        assert.deepEqual(
            formatTargetAudienceDisplay(
                { type: 'School', schoolId: { _id: schoolAId, name: 'QA School A' }, class: '9' },
                { schools, subjects }
            ),
            {
                type: 'School',
                primaryText: 'School: QA School A',
                details: ['Class 9'],
                isSchoolScoped: true
            }
        );
    });

    it('displays backend delete error message cleanly when deletion fails', () => {
        assert.ok(adminAnnSrc.includes('extractApiErrorMessage'));
        assert.ok(adminAnnSrc.includes('setDeleteError(errorMessage)'));
        assert.equal(
            extractApiErrorMessage({
                response: { data: { message: 'Access Denied: Announcement belongs to another school.' } },
                message: 'Request failed with status code 403'
            }),
            'Access Denied: Announcement belongs to another school.'
        );
    });
});
