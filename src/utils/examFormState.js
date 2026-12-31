import { toLocalDatetimeInputString } from './dateUtils.js';

export const DEFAULT_EXAM_LANGUAGE = 'English';

export function resolveExamLanguage(language) {
    if (typeof language === 'string' && language.trim().length > 0) {
        return language.trim();
    }
    return DEFAULT_EXAM_LANGUAGE;
}

export function createDefaultExamFormData() {
    return {
        title: '',
        instructions: '',
        subject: '',
        section: '',
        patternType: '', // 1-6
        language: DEFAULT_EXAM_LANGUAGE,
        duration: 60,
        scopes: {
            classes: [],
            medium: ['English'], // Default
            schools: ['Global'] // Default
        },
        startTime: '',
        patternSourceUrl: '',
        questions: [],
        // Internal tracking
        parentExamId: null,
        version: 1,
    };
}

export function buildExamFormDataFromSource(exam, isEditMode = false) {
    return {
        title: isEditMode ? exam.title : `${exam.title} (v${(exam.version || 1) + 1})`,
        instructions: exam.instructions || '',
        subject: exam.subject?._id || exam.subject, // Handle populated
        section: exam.section,
        patternType: exam.patternType,
        language: resolveExamLanguage(exam.language),
        duration: exam.duration,
        scopes: exam.scopes || { classes: [], medium: [], schools: [] },
        startTime: toLocalDatetimeInputString(exam.startTime), // Convert UTC ISO to IST YYYY-MM-DDTHH:mm for edit
        patternSourceUrl: exam.patternSourceUrl,
        videoMetadata: exam.videoMetadata || null,
        questions: exam.questions || [],
        parentExamId: isEditMode ? null : exam._id, // Only for versioning
        version: isEditMode ? exam.version : (exam.version || 1) + 1,
        attemptCount: exam.attemptCount || 0 // Set from API
    };
}
