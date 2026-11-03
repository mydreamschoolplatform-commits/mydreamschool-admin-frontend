import React, { useState } from 'react';
import { X, HelpCircle, Check, AlertCircle, AlertTriangle } from 'lucide-react';
import { parseBulkQuestions } from '../../../utils/bulkQuestionParser';

const BulkPasteModal = ({ isOpen, onClose, onAddQuestions }) => {
    const [text, setText] = useState('');
    const [parsedResult, setParsedResult] = useState({ questions: [], hasErrors: false });
    const [showPreview, setShowPreview] = useState(false);
    const [showHelp, setShowHelp] = useState(false);

    if (!isOpen) return null;

    const parseText = () => {
        if (!text.trim()) return;
        const result = parseBulkQuestions(text);
        setParsedResult(result);
        setShowPreview(true);
    };

    const parsedQuestions = parsedResult.questions;
    const validQuestions = parsedQuestions.filter(q => q.isValid);
    const errorQuestions = parsedQuestions.filter(q => !q.isValid);
    const questionsWithWarnings = parsedQuestions.filter(q => q.warnings && q.warnings.length > 0);

    const handleConfirm = () => {
        if (validQuestions.length === 0) return;

        // Map to format expected by StepQuestions
        const formatted = validQuestions.map(q => ({
            questionText: q.questionText,
            options: q.options,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation || '',
            type: 'MCQ'
        }));

        onAddQuestions(formatted);
        onClose();

        // Reset state
        setText('');
        setParsedResult({ questions: [], hasErrors: false });
        setShowPreview(false);
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl h-[85vh] flex flex-col">
                {/* Header */}
                <div className="flex justify-between items-center p-4 border-b">
                    <div>
                        <h2 className="text-xl font-semibold text-gray-800">Bulk Add Questions & Explanations</h2>
                        <p className="text-xs text-gray-500">Paste questions, options, answers, and optional multiline explanations</p>
                    </div>
                    <div className="flex items-center space-x-3">
                        <button
                            type="button"
                            onClick={() => setShowHelp(!showHelp)}
                            className="text-blue-600 hover:text-blue-800 text-sm flex items-center font-medium"
                        >
                            <HelpCircle size={16} className="mr-1" /> Format Guide
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="text-gray-400 hover:text-gray-600"
                        >
                            <X size={24} />
                        </button>
                    </div>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-hidden flex flex-col md:flex-row">

                    {/* Input Area */}
                    <div className={`flex-1 p-4 flex flex-col ${showPreview ? 'hidden md:flex md:w-1/2 md:border-r' : 'w-full'}`}>
                        {showHelp && (
                            <div className="bg-blue-50 p-3 rounded mb-3 text-xs text-blue-900 border border-blue-200 overflow-y-auto max-h-48">
                                <p className="font-bold mb-1">Supported Format Guidelines:</p>
                                <ul className="list-disc ml-4 space-y-1 mb-2">
                                    <li>Question numbers: <code>1.</code>, <code>2)</code>, or <code>Q1.</code></li>
                                    <li>Options: <code>A.</code>, <code>B.</code>, <code>C.</code>, <code>D.</code> (or <code>A)</code>, <code>(A)</code>)</li>
                                    <li>Answer: <code>Answer: [A-D]</code> or <code>Ans: [A-D]</code></li>
                                    <li>Explanation (optional): <code>Explanation:</code> or <code>Exp:</code></li>
                                    <li>Multiline explanations and numbered steps (e.g. <code>1. Step</code>) are supported</li>
                                    <li>Examples inside explanations: Use bullet points (e.g. <code>- Example: ...</code>) instead of <code>A. / B. / Answer:</code> to avoid splitting into new questions</li>
                                </ul>
                                <pre className="whitespace-pre-wrap font-mono text-[11px] bg-white p-2 border rounded text-gray-800">
{`1. What is 12 + 5?
A. 15
B. 17
C. 16
D. 18
Answer: B
Explanation: Add 12 and 5 to get 17.
Therefore, the correct answer is 17.

2. To calculate √81:
A. 7
B. 8
C. 9
D. 10
Answer: C
Exp:
1. Find a number whose square is 81.
2. 9 × 9 = 81.
Therefore √81 = 9.`}
                                </pre>
                            </div>
                        )}
                        <textarea
                            className="flex-1 w-full p-4 border rounded font-mono text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                            placeholder="Paste your questions with options, answers, and optional explanations here..."
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                        />
                        <div className="mt-4 flex space-x-2">
                            <button
                                type="button"
                                onClick={parseText}
                                disabled={!text.trim()}
                                className="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 disabled:opacity-50 font-medium"
                            >
                                Parse Questions
                            </button>
                        </div>
                    </div>

                    {/* Preview Area */}
                    {showPreview && (
                        <div className="flex-1 p-4 bg-gray-50 overflow-y-auto w-full md:w-1/2 flex flex-col">
                            {/* Summary Bar */}
                            <div className="flex justify-between items-center mb-3">
                                <div>
                                    <h3 className="font-semibold text-gray-800">
                                        Preview ({parsedQuestions.length} {parsedQuestions.length === 1 ? 'question' : 'questions'})
                                    </h3>
                                    <div className="flex space-x-2 text-xs mt-0.5">
                                        <span className="text-green-700 font-medium">{validQuestions.length} valid</span>
                                        {errorQuestions.length > 0 && (
                                            <span className="text-red-600 font-medium">{errorQuestions.length} with errors</span>
                                        )}
                                        {questionsWithWarnings.length > 0 && (
                                            <span className="text-amber-600 font-medium">{questionsWithWarnings.length} with notices</span>
                                        )}
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setShowPreview(false)}
                                    className="text-xs text-blue-600 font-medium md:hidden"
                                >
                                    Edit Text
                                </button>
                            </div>

                            {/* Status Banners */}
                            {errorQuestions.length > 0 && (
                                <div className="mb-3 p-2.5 bg-red-50 border border-red-200 rounded text-xs text-red-800 flex items-start">
                                    <AlertCircle size={15} className="mr-1.5 flex-shrink-0 mt-0.5 text-red-600" />
                                    <div>
                                        <p className="font-bold">{errorQuestions.length} question(s) contain validation errors.</p>
                                        <p>Invalid questions will not be imported until corrected.</p>
                                    </div>
                                </div>
                            )}

                            {parsedQuestions.length === 0 ? (
                                <div className="text-center text-gray-500 my-auto py-10">
                                    <AlertCircle className="mx-auto mb-2 text-amber-500" size={32} />
                                    <p className="font-medium">No questions detected.</p>
                                    <p className="text-xs text-gray-400 mt-1">Please ensure each question starts with a number (e.g. 1. What is...)</p>
                                </div>
                            ) : (
                                <div className="space-y-4 flex-1">
                                    {parsedQuestions.map((q, idx) => (
                                        <div
                                            key={idx}
                                            className={`bg-white p-3.5 rounded border shadow-sm transition ${
                                                !q.isValid
                                                    ? 'border-red-300 ring-1 ring-red-200'
                                                    : q.warnings.length > 0
                                                    ? 'border-amber-300'
                                                    : 'border-gray-200'
                                            }`}
                                        >
                                            {/* Question Header & Text */}
                                            <div className="flex items-start justify-between mb-2">
                                                <div className="font-semibold text-gray-800 text-sm whitespace-pre-wrap">
                                                    <span className="text-blue-600 font-bold mr-1">{idx + 1}.</span>
                                                    {q.questionText}
                                                </div>
                                                {!q.isValid && (
                                                    <span className="bg-red-100 text-red-700 text-[10px] font-bold px-2 py-0.5 rounded flex-shrink-0 ml-2">
                                                        ERROR
                                                    </span>
                                                )}
                                            </div>

                                            {/* Options */}
                                            <div className="space-y-1 text-xs text-gray-700 my-2 pl-3">
                                                {q.options.filter(opt => opt && opt.trim()).map((opt, oIdx) => {
                                                    const letter = String.fromCharCode(65 + oIdx);
                                                    const isCorrect = opt === q.correctAnswer;
                                                    return (
                                                        <div
                                                            key={oIdx}
                                                            className={`p-1 rounded flex items-center ${
                                                                isCorrect
                                                                    ? 'bg-green-50 text-green-800 font-semibold border border-green-200'
                                                                    : 'text-gray-600'
                                                            }`}
                                                        >
                                                            <span className="font-mono w-5 font-bold">{letter}.</span>
                                                            <span className="flex-1">{opt}</span>
                                                            {isCorrect && (
                                                                <span className="flex items-center text-green-700 text-[11px] font-bold ml-1">
                                                                    <Check size={14} className="mr-0.5" /> Correct
                                                                </span>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>

                                            {/* Explanation */}
                                            {q.explanation && (
                                                <div className="text-xs text-blue-900 bg-blue-50 border border-blue-100 rounded p-2.5 mt-2 whitespace-pre-wrap font-sans">
                                                    <span className="font-bold text-blue-800">Explanation:</span>{' '}
                                                    {q.explanation}
                                                </div>
                                            )}

                                            {/* Validation Warnings */}
                                            {q.warnings && q.warnings.length > 0 && (
                                                <div className="mt-2 space-y-1">
                                                    {q.warnings.map((warn, wIdx) => (
                                                        <div key={wIdx} className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded p-1.5 flex items-start">
                                                            <AlertTriangle size={13} className="mr-1 flex-shrink-0 mt-0.5 text-amber-600" />
                                                            <span>{warn}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}

                                            {/* Validation Errors */}
                                            {q.errors && q.errors.length > 0 && (
                                                <div className="mt-2 space-y-1">
                                                    {q.errors.map((err, eIdx) => (
                                                        <div key={eIdx} className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded p-1.5 flex items-start">
                                                            <AlertCircle size={13} className="mr-1 flex-shrink-0 mt-0.5 text-red-500" />
                                                            <span>{err}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer */}
                {showPreview && parsedQuestions.length > 0 && (
                    <div className="p-4 border-t flex items-center justify-between bg-gray-50">
                        <div className="text-xs text-gray-500">
                            {validQuestions.length === parsedQuestions.length ? (
                                <span className="text-green-700 font-medium flex items-center">
                                    <Check size={14} className="mr-1" /> All {validQuestions.length} questions ready to import
                                </span>
                            ) : (
                                <span>
                                    Importing will add {validQuestions.length} of {parsedQuestions.length} questions ({errorQuestions.length} excluded due to errors).
                                </span>
                            )}
                        </div>
                        <div className="flex space-x-2">
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-4 py-2 border rounded text-gray-600 hover:bg-gray-100 text-sm font-medium"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirm}
                                disabled={validQuestions.length === 0}
                                className="bg-green-600 text-white px-6 py-2 rounded hover:bg-green-700 font-medium text-sm disabled:opacity-50 flex items-center"
                            >
                                <Check size={16} className="mr-1.5" />
                                Add {validQuestions.length} Question{validQuestions.length !== 1 ? 's' : ''}
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default BulkPasteModal;
