/**
 * Bulk Question and Explanation Parser for MyDreamSchool Exam Wizard
 * 
 * Supports:
 * - Legacy MCQ formats with options A-D and Answer / Ans labels
 * - Optional single-line and multiline explanations (Explanation: / Exp:)
 * - Numbered steps inside explanations (e.g. "1. Step", "2) Step") without falsely creating new questions
 * - Unicode, mathematical symbols (e.g. √, ×, ², ±), punctuation, and line breaks
 * - Clear validation flags for missing text, options, or answer mappings
 * - Preserves administrator's chosen answer while flagging explanation/answer discrepancies
 */

export const QUESTION_START_REGEX = /^(?:Q(?:uestion)?\s*)?(\d+)[\.:\)\s]\s*(.+)/i;
export const OPTION_REGEX = /^(?:([A-Da-d])[\.:\)]|\(([A-Da-d])\))\s+(.+)/;
export const ANSWER_REGEX = /^(?:Ans|Answer|Correct(?: Answer)?)(?:[:\-\s]+)(.*)/i;
export const EXPLANATION_REGEX = /^(?:Explanation|Exp)(?:[:\-\s]+)(.*)/i;

/**
 * Checks whether a line matching questionStartRegex is genuinely the start of a new question,
 * by verifying if options or an answer field follow before another question candidate.
 */
export function isGenuineQuestionStart(lines, startIndex) {
    for (let j = startIndex + 1; j < lines.length && j < startIndex + 50; j++) {
        const nextLine = lines[j].trim();
        if (!nextLine) continue;

        if (OPTION_REGEX.test(nextLine) || ANSWER_REGEX.test(nextLine)) {
            return true;
        }

        // If another candidate question line appears before any option or answer,
        // then the candidate at startIndex was just a numbered step (e.g. 1. Step, 2. Step)
        if (QUESTION_START_REGEX.test(nextLine)) {
            return false;
        }
    }
    return false;
}

export function parseBulkQuestions(rawText) {
    if (!rawText || !rawText.trim()) {
        return { questions: [], hasErrors: false };
    }

    // Split text into lines, trimming trailing whitespace while keeping line content
    const lines = rawText.split(/\r?\n/).map(l => l.trim());

    const questions = [];
    let currentQ = null;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line) continue;

        const qStartMatch = line.match(QUESTION_START_REGEX);

        // Check if this line is a genuine new question
        if (qStartMatch) {
            let isGenuine = false;

            if (!currentQ) {
                isGenuine = true;
            } else if (currentQ.isParsingExplanation) {
                // Inside an explanation: only a genuine question start (followed by options/answer)
                // before another numbered item can break out of the explanation.
                isGenuine = isGenuineQuestionStart(lines, i);
            } else if (currentQ.rawAnswer || currentQ.rawAnswerText) {
                // Current question already has an answer and no explanation was started.
                // The next numbered line is the start of the next question.
                isGenuine = true;
            } else if (currentQ.options.length > 0) {
                // Current question has options but no answer yet.
                // If options/answer follow this candidate, the previous question was missing its answer.
                isGenuine = isGenuineQuestionStart(lines, i);
            } else {
                // Current question has no options and no answer yet (e.g. statements in question text).
                // Do not break out unless candidate has a higher question number followed by options.
                const candidateNum = parseInt(qStartMatch[1], 10);
                const currentNum = parseInt(currentQ.number, 10);
                if (!isNaN(candidateNum) && !isNaN(currentNum) && candidateNum > currentNum) {
                    isGenuine = isGenuineQuestionStart(lines, i);
                } else {
                    isGenuine = false;
                }
            }

            if (isGenuine) {
                if (currentQ) {
                    questions.push(currentQ);
                }
                currentQ = {
                    number: qStartMatch[1],
                    questionText: qStartMatch[2].trim(),
                    options: [],
                    correctAnswer: '',
                    rawAnswer: '',
                    rawAnswerText: '',
                    explanation: '',
                    isParsingExplanation: false,
                    type: 'MCQ'
                };
                continue;
            }
        }

        // If no active question yet, skip line
        if (!currentQ) continue;

        // Check for Option line (only before Answer / Explanation)
        const optMatch = line.match(OPTION_REGEX);
        if (optMatch && !currentQ.rawAnswer && !currentQ.rawAnswerText && !currentQ.isParsingExplanation) {
            const key = (optMatch[1] || optMatch[2]).toUpperCase();
            const val = optMatch[3].trim();
            currentQ.options.push({ key, value: val });
            continue;
        }

        // Check for Answer line
        const ansMatch = line.match(ANSWER_REGEX);
        if (ansMatch && !currentQ.isParsingExplanation) {
            const ansContent = ansMatch[1].trim();
            const letterMatch = ansContent.match(/^(?:Option\s+)?\(?([A-Da-d])[\)\.]?/i);
            if (letterMatch) {
                currentQ.rawAnswer = letterMatch[1].toUpperCase();
            } else {
                currentQ.rawAnswerText = ansContent;
            }
            continue;
        }

        // Check for Explanation start
        const expMatch = line.match(EXPLANATION_REGEX);
        if (expMatch) {
            currentQ.isParsingExplanation = true;
            const initialText = expMatch[1].trim();
            if (initialText) {
                currentQ.explanation = initialText;
            }
            continue;
        }

        // Multiline Continuation:
        if (currentQ.isParsingExplanation) {
            // Append line to explanation, preserving line breaks
            currentQ.explanation = currentQ.explanation
                ? `${currentQ.explanation}\n${line}`
                : line;
            continue;
        }

        // If we haven't seen an option yet, append to question text (multiline question text)
        if (currentQ.options.length === 0 && !currentQ.rawAnswer && !currentQ.rawAnswerText) {
            currentQ.questionText = `${currentQ.questionText}\n${line}`;
            continue;
        }

        // If we are in options and line is not an answer, append to last option (multiline option)
        if (currentQ.options.length > 0 && !currentQ.rawAnswer && !currentQ.rawAnswerText) {
            const lastOpt = currentQ.options[currentQ.options.length - 1];
            lastOpt.value = `${lastOpt.value}\n${line}`;
            continue;
        }
    }

    if (currentQ) {
        questions.push(currentQ);
    }

    // Finalize and Validate
    let hasAnyErrors = false;

    const finalized = questions.map((q, idx) => {
        const errors = [];
        const warnings = [];

        // Map answer
        let correctOpt = null;
        if (q.rawAnswer) {
            correctOpt = q.options.find(o => o.key === q.rawAnswer);
        } else if (q.rawAnswerText) {
            correctOpt = q.options.find(o => o.value.trim().toLowerCase() === q.rawAnswerText.toLowerCase());
        }

        const plainOptions = q.options.map(o => o.value);
        while (plainOptions.length < 4) {
            plainOptions.push('');
        }

        const actualCorrectAnswer = correctOpt ? correctOpt.value : '';

        // Validation Checks
        if (!q.questionText || !q.questionText.trim()) {
            errors.push('Question text is missing.');
        }

        const nonEmptyOptions = plainOptions.filter(o => o && o.trim());
        if (nonEmptyOptions.length < 2) {
            errors.push('At least 2 options are required.');
        }

        if (!actualCorrectAnswer) {
            if (q.rawAnswer) {
                errors.push(`Selected answer "${q.rawAnswer}" does not match any provided option.`);
            } else if (q.rawAnswerText) {
                errors.push(`Specified answer "${q.rawAnswerText}" does not match any provided option value.`);
            } else {
                errors.push('No correct answer detected. Please specify "Answer: [A-D]".');
            }
        }

        // Check for duplicate options
        const uniqueOptions = new Set(nonEmptyOptions.map(o => o.toLowerCase()));
        if (uniqueOptions.size < nonEmptyOptions.length) {
            warnings.push('Duplicate option values detected.');
        }

        // Check for potential explanation/answer discrepancy warning
        if (q.explanation && actualCorrectAnswer) {
            // Check 1: Explanation explicitly names a different option letter (e.g., "correct answer is B")
            const letterMismatch = q.explanation.match(/(?:correct answer is|answer is|correct option is|option)\s+([A-D])\b/i);
            if (letterMismatch && q.rawAnswer && letterMismatch[1].toUpperCase() !== q.rawAnswer.toUpperCase()) {
                warnings.push(
                    `Notice: Explanation mentions Option ${letterMismatch[1].toUpperCase()}, but Answer is set to Option ${q.rawAnswer}.`
                );
            }

            // Check 2: Explanation explicitly mentions another option's value as the correct answer
            for (const opt of q.options) {
                if (!opt.value || opt.key === q.rawAnswer) continue;
                const escapedVal = opt.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const valRegex = new RegExp(`(?:correct answer is|answer is|result is|equal to|gives)\\s+${escapedVal}\\b`, 'i');
                if (valRegex.test(q.explanation)) {
                    warnings.push(
                        `Notice: Explanation indicates correct answer may be "${opt.value}" (Option ${opt.key}), but Answer is set to Option ${q.rawAnswer} ("${actualCorrectAnswer}").`
                    );
                    break;
                }
            }
        }

        if (errors.length > 0) {
            hasAnyErrors = true;
        }

        return {
            number: idx + 1,
            originalNumber: q.number,
            questionText: q.questionText.trim(),
            options: plainOptions,
            correctAnswer: actualCorrectAnswer,
            rawAnswer: q.rawAnswer || (correctOpt ? correctOpt.key : ''),
            explanation: (q.explanation || '').trim(),
            type: 'MCQ',
            errors,
            warnings,
            isValid: errors.length === 0
        };
    });

    return {
        questions: finalized,
        hasErrors: hasAnyErrors
    };
}
