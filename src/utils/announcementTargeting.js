export const DEFAULT_CLASS_OPTIONS = [6, 7, 8, 9, 10];

const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

export const extractIdString = (value) => {
    if (!value) return '';
    if (typeof value === 'object' && value._id) return String(value._id).trim();
    return String(value).trim();
};

export const normalizeClassOption = (value) => {
    if (value === null || value === undefined) return '';
    const cleaned = String(value).trim().replace(/^class\s+/i, '').trim();
    return cleaned;
};

/**
 * Resolves the active registered school for a logged-in School Admin.
 * Returns null (fail-closed) when no single active registered school can be verified.
 */
export const resolveSchoolAdminActiveSchool = (user, schools = [], schoolsLoaded = false) => {
    if (!user || user.role !== 'School Admin') return null;

    const candidateId = extractIdString(user.schoolId);
    if (candidateId) {
        if (!OBJECT_ID_REGEX.test(candidateId)) return null;

        const matchedById = schools.find((s) => s && String(s._id) === candidateId);
        if (matchedById) {
            if (matchedById.isActive === true && matchedById.source !== 'dynamic') {
                return {
                    _id: String(matchedById._id),
                    name: matchedById.name,
                    schoolCode: matchedById.schoolCode || ''
                };
            }
            return null;
        }

        if (schoolsLoaded) {
            return null;
        }

        return {
            _id: candidateId,
            name: (typeof user.schoolName === 'string' && user.schoolName.trim()) || 'Assigned School',
            schoolCode: ''
        };
    }

    const rawName = typeof user.schoolName === 'string' ? user.schoolName.trim() : '';
    const normalized = rawName.toLowerCase();
    if (!normalized || normalized === 'all schools' || normalized === 'global') {
        return null;
    }

    const exactMatches = schools.filter(
        (s) =>
            s &&
            s.isActive === true &&
            s.source !== 'dynamic' &&
            OBJECT_ID_REGEX.test(String(s._id)) &&
            String(s.name || '').trim().toLowerCase() === normalized
    );

    if (exactMatches.length !== 1) return null;

    return {
        _id: String(exactMatches[0]._id),
        name: exactMatches[0].name,
        schoolCode: exactMatches[0].schoolCode || ''
    };
};

/**
 * Extracts unique subject IDs assigned to a Teacher from user.assignedSubjects.
 */
export const getTeacherAssignedSubjectIds = (user) => {
    if (!user || !Array.isArray(user.assignedSubjects)) return [];
    const seen = new Set();
    const ids = [];
    for (const entry of user.assignedSubjects) {
        const id = extractIdString(entry?.subjectId);
        if (id && !seen.has(id)) {
            seen.add(id);
            ids.push(id);
        }
    }
    return ids;
};

/**
 * Filters full subjects list to only subjects assigned to the Teacher.
 */
export const getTeacherAssignedSubjectOptions = (user, subjects = []) => {
    if (!user || user.role !== 'Teacher') return subjects;
    const assignedSet = new Set(getTeacherAssignedSubjectIds(user));
    return subjects.filter((sub) => sub && assignedSet.has(extractIdString(sub._id)));
};

/**
 * Returns valid numeric class options for a Teacher (scoped to selectedSubjectId if provided).
 * Empty entry.classes means all default classes are allowed for that subject.
 */
export const getTeacherAllowedClassOptions = (user, selectedSubjectId = '') => {
    if (!user || user.role !== 'Teacher') return DEFAULT_CLASS_OPTIONS;
    if (!Array.isArray(user.assignedSubjects) || user.assignedSubjects.length === 0) return [];

    const targetSubId = extractIdString(selectedSubjectId);
    const relevantEntries = targetSubId
        ? user.assignedSubjects.filter((entry) => extractIdString(entry?.subjectId) === targetSubId)
        : user.assignedSubjects;

    if (relevantEntries.length === 0) return [];

    const classSet = new Set();
    let allowsAll = false;

    for (const entry of relevantEntries) {
        if (!entry) continue;
        if (!Array.isArray(entry.classes) || entry.classes.length === 0) {
            allowsAll = true;
        } else {
            for (const c of entry.classes) {
                const parsed = parseInt(normalizeClassOption(c), 10);
                if (!Number.isNaN(parsed)) {
                    classSet.add(parsed);
                }
            }
        }
    }

    if (allowsAll) {
        DEFAULT_CLASS_OPTIONS.forEach((c) => classSet.add(c));
    }

    return Array.from(classSet).sort((a, b) => a - b);
};

/**
 * Builds and validates the targetAudience payload aligned with backend RBAC rules.
 * Returns { payload, error }.
 */
export const buildTargetAudiencePayload = ({
    user,
    formData,
    ownSchool = null,
    activeTab = 'announcements'
}) => {
    const role = user?.role;
    const cleanClass = normalizeClassOption(formData?.targetClass);
    const cleanSubjectId = extractIdString(formData?.targetSubjectId);

    if (role === 'Teacher') {
        if (!cleanSubjectId) {
            return { payload: null, error: 'Please select an assigned subject.' };
        }
        const assignedIds = new Set(getTeacherAssignedSubjectIds(user));
        if (!assignedIds.has(cleanSubjectId)) {
            return { payload: null, error: 'You are not assigned to this subject.' };
        }
        if (!cleanClass || !/^\d+$/.test(cleanClass)) {
            return { payload: null, error: 'Please select a valid class.' };
        }
        const allowedClasses = getTeacherAllowedClassOptions(user, cleanSubjectId);
        if (!allowedClasses.includes(parseInt(cleanClass, 10))) {
            return { payload: null, error: 'You are not assigned to this class for the selected subject.' };
        }
        return {
            payload: {
                type: 'Subject',
                subjectId: cleanSubjectId,
                class: cleanClass
            },
            error: null
        };
    }

    if (role === 'School Admin') {
        if (!ownSchool?._id || !OBJECT_ID_REGEX.test(ownSchool._id)) {
            return { payload: null, error: 'School Admin has no active registered school assignment.' };
        }

        if (activeTab === 'live') {
            if (cleanSubjectId && cleanClass) {
                return {
                    payload: {
                        type: 'Subject',
                        schoolId: ownSchool._id,
                        class: cleanClass,
                        subjectId: cleanSubjectId
                    },
                    error: null
                };
            }
            if (cleanClass) {
                return {
                    payload: {
                        type: 'Class',
                        schoolId: ownSchool._id,
                        class: cleanClass
                    },
                    error: null
                };
            }
        }

        return {
            payload: {
                type: 'School',
                schoolId: ownSchool._id,
                ...(cleanClass && { class: cleanClass }),
                ...(cleanSubjectId && { subjectId: cleanSubjectId })
            },
            error: null
        };
    }

    if (formData?.targetType === 'School') {
        const cleanSchoolId = extractIdString(formData?.targetSchoolId);
        if (!cleanSchoolId) {
            return { payload: null, error: 'Please select a School' };
        }
        if (!OBJECT_ID_REGEX.test(cleanSchoolId)) {
            return {
                payload: null,
                error: `Cannot target "${cleanSchoolId}" directly because it hasn't been officially registered in the School Registry yet. Please go to Schools -> Register it first.`
            };
        }
        return {
            payload: {
                type: 'School',
                schoolId: cleanSchoolId,
                ...(cleanClass && { class: cleanClass }),
                ...(cleanSubjectId && { subjectId: cleanSubjectId })
            },
            error: null
        };
    }

    if (cleanClass) {
        return {
            payload: {
                type: 'Class',
                class: cleanClass,
                ...(cleanSubjectId && { subjectId: cleanSubjectId })
            },
            error: null
        };
    }

    if (cleanSubjectId) {
        return {
            payload: {
                type: 'Subject',
                subjectId: cleanSubjectId
            },
            error: null
        };
    }

    return { payload: { type: 'Global' }, error: null };
};

/**
 * Formats an announcement's targetAudience for display in the Admin table.
 * Never falls back to "Global" merely because schoolId is absent.
 */
export const formatTargetAudienceDisplay = (targetAudience, { schools = [], subjects = [] } = {}) => {
    const ta = targetAudience || {};
    const schoolIdStr = extractIdString(ta.schoolId);
    const subjectIdStr = extractIdString(ta.subjectId);
    const cleanClass = normalizeClassOption(ta.class);

    const resolvedType =
        ta.type ||
        (schoolIdStr ? 'School' : cleanClass ? 'Class' : subjectIdStr ? 'Subject' : 'Global');

    const schoolName =
        ta.schoolId?.name ||
        (schoolIdStr ? schools.find((s) => extractIdString(s?._id) === schoolIdStr)?.name : null) ||
        (schoolIdStr ? 'Specific School' : null);

    const subjectName =
        ta.subjectId?.name ||
        (subjectIdStr ? subjects.find((s) => extractIdString(s?._id) === subjectIdStr)?.name : null) ||
        (subjectIdStr ? 'Subject' : null);

    const classLabel = cleanClass ? `Class ${cleanClass}` : null;

    if (resolvedType === 'School') {
        const details = [];
        if (classLabel) details.push(classLabel);
        if (subjectName) details.push(subjectName);
        return {
            type: 'School',
            primaryText: schoolName ? `School: ${schoolName}` : 'School',
            details,
            isSchoolScoped: true
        };
    }

    if (resolvedType === 'Class') {
        const details = [];
        if (schoolName) details.push(schoolName);
        if (subjectName) details.push(subjectName);
        return {
            type: 'Class',
            primaryText: classLabel || 'Class',
            details,
            isSchoolScoped: Boolean(schoolIdStr)
        };
    }

    if (resolvedType === 'Subject') {
        const details = [];
        if (schoolName) details.push(schoolName);
        if (classLabel) details.push(classLabel);
        return {
            type: 'Subject',
            primaryText: subjectName ? `Subject: ${subjectName}` : 'Subject',
            details,
            isSchoolScoped: Boolean(schoolIdStr)
        };
    }

    const details = [];
    if (schoolName) details.push(schoolName);
    if (classLabel) details.push(classLabel);
    if (subjectName) details.push(subjectName);
    return {
        type: 'Global',
        primaryText: 'Global',
        details,
        isSchoolScoped: false
    };
};

export const extractApiErrorMessage = (err, fallback = 'Operation failed') => {
    const serverMsg = err?.response?.data?.message;
    if (typeof serverMsg === 'string' && serverMsg.trim()) {
        return serverMsg.trim();
    }
    const errMsg = err?.message;
    if (typeof errMsg === 'string' && errMsg.trim()) {
        return errMsg.trim();
    }
    return fallback;
};
