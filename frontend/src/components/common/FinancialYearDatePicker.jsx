import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { isValidDDMMYYYY } from '@/utils/dateUtils';

/**
 * Timezone-safe date parsing helper that accurately parses both DD/MM/YYYY and YYYY-MM-DD
 * into { year, month, day } where month is 1-indexed (1..12).
 * Validates real calendar days (preventing rollover like 31/02/2026).
 * Falls back safely to the current system date.
 */
export const parseDateParts = (value) => {
    const today = new Date();
    const fallback = {
        year: today.getFullYear(),
        month: today.getMonth() + 1, // 1-12
        day: today.getDate()
    };

    if (!value) return fallback;

    if (value instanceof Date) {
        if (isNaN(value.getTime())) return fallback;
        return {
            year: value.getFullYear(),
            month: value.getMonth() + 1,
            day: value.getDate()
        };
    }

    const str = String(value).trim();
    if (!str) return fallback;

    // Format 1: DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmyMatch) {
        const day = parseInt(dmyMatch[1], 10);
        const month = parseInt(dmyMatch[2], 10);
        const year = parseInt(dmyMatch[3], 10);

        if (month >= 1 && month <= 12 && year >= 1000 && year <= 9999) {
            const isLeap = (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
            const maxDays = [31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
            if (day >= 1 && day <= maxDays[month - 1]) {
                return { year, month, day };
            }
        }
        return fallback;
    }

    // Format 2: YYYY-MM-DD
    const ymdMatch = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (ymdMatch) {
        const year = parseInt(ymdMatch[1], 10);
        const month = parseInt(ymdMatch[2], 10);
        const day = parseInt(ymdMatch[3], 10);

        if (month >= 1 && month <= 12 && year >= 1000 && year <= 9999) {
            const isLeap = (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
            const maxDays = [31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
            if (day >= 1 && day <= maxDays[month - 1]) {
                return { year, month, day };
            }
        }
        return fallback;
    }

    return fallback;
};

/**
 * Helper to format date parts to YYYY-MM-DD
 */
export const formatIsoFromParts = ({ year, month, day }) => {
    const y = String(year).padStart(4, '0');
    const m = String(month).padStart(2, '0');
    const d = String(day).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

/**
 * Helper to format date parts to DD/MM/YYYY
 */
export const formatDisplayFromParts = ({ year, month, day }) => {
    const y = String(year).padStart(4, '0');
    const m = String(month).padStart(2, '0');
    const d = String(day).padStart(2, '0');
    return `${d}/${m}/${y}`;
};

/**
 * Utility to calculate Indian Financial Year bounds from current system date (or baseDate).
 * Indian FY runs strictly from 01 April (year Y) to 31 March (year Y + 1).
 * If month >= 4 (April is 4), FY starts in year Y. Otherwise in year Y - 1.
 */
export const getFinancialYearBounds = (baseDate = new Date()) => {
    const parts = parseDateParts(baseDate);
    const year = parts.year;
    const month = parts.month; // 1-12

    const fyStartYear = month >= 4 ? year : year - 1;
    const fyEndYear = fyStartYear + 1;

    const minDate = `${fyStartYear}-04-01`; // YYYY-MM-DD
    const maxDate = `${fyEndYear}-03-31`;   // YYYY-MM-DD
    const label = `FY ${fyStartYear}-${String(fyEndYear).slice(-2)}`;
    const fullLabel = `FY ${fyStartYear}-${fyEndYear}`;

    return {
        fyStartYear,
        fyEndYear,
        startYear: fyStartYear,
        endYear: fyEndYear,
        minDate,
        maxDate,
        label,
        fullLabel,
        displayMinDate: `01/04/${fyStartYear}`,
        displayMaxDate: `31/03/${fyEndYear}`
    };
};

const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
];

const DAYS_OF_WEEK = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

/**
 * FinancialYearDatePicker
 * An enterprise calendar datepicker tailored for Indian Financial Year bounds:
 * - Automatically derives active FY bounds from the current system date.
 * - Displays active FY in header with start & end boundary hints.
 * - Safely parses both DD/MM/YYYY and YYYY-MM-DD without timezone shift or NaN bugs.
 * - Renders Month and Year title directly beside `< >` navigation buttons.
 * - Renders 7-column calendar day grid with correct leading day offsets and FY range restrictions.
 * - Month navigation clamped strictly between April of startYear and March of endYear.
 * - Disables navigation buttons at FY bounds.
 * - Disables all dates outside the FY.
 * - Supports formatted manual typing (DD/MM/YYYY) and validates against the FY range.
 */
const FinancialYearDatePicker = ({
    value, // Supports YYYY-MM-DD or DD/MM/YYYY
    onChange, // Callback returning ISO 'YYYY-MM-DD'
    label,
    required = false,
    disabled = false,
    error,
    placeholder = 'DD/MM/YYYY',
    className = ''
}) => {
    // 1. Dynamic Financial Year calculation from current system date
    const fy = useMemo(() => getFinancialYearBounds(new Date()), []);

    // 2. Safe parse current value
    const parsedValue = useMemo(() => {
        if (!value) return null;
        return parseDateParts(value);
    }, [value]);

    const isoValue = useMemo(() => {
        if (!parsedValue) return '';
        return formatIsoFromParts(parsedValue);
    }, [parsedValue]);

    const displayValue = useMemo(() => {
        if (!parsedValue) return '';
        return formatDisplayFromParts(parsedValue);
    }, [parsedValue]);

    // Local typed text for manual editing
    const [typedText, setTypedText] = useState(displayValue);
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef(null);

    useEffect(() => {
        setTypedText(displayValue);
    }, [displayValue]);

    // 3. View state for month (1..12) and year
    const getInitialView = () => {
        if (parsedValue) {
            const iso = formatIsoFromParts(parsedValue);
            if (iso >= fy.minDate && iso <= fy.maxDate) {
                return { viewYear: parsedValue.year, viewMonth: parsedValue.month };
            }
        }
        const todayParts = parseDateParts(new Date());
        const todayIso = formatIsoFromParts(todayParts);
        if (todayIso >= fy.minDate && todayIso <= fy.maxDate) {
            return { viewYear: todayParts.year, viewMonth: todayParts.month };
        }
        return { viewYear: fy.fyStartYear, viewMonth: 4 }; // April
    };

    const [{ viewYear, viewMonth }, setViewMonthYear] = useState(getInitialView);

    // Reset view month when popup opens
    useEffect(() => {
        if (isOpen) {
            setViewMonthYear(getInitialView());
        }
    }, [isOpen]);

    // Close popover on outside click
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isOpen]);

    // 4. Month Navigation Clamping:
    // FY Start is April (month 4) of fyStartYear
    const isAtStartBoundary = viewYear === fy.fyStartYear && viewMonth === 4;
    // FY End is March (month 3) of fyEndYear
    const isAtEndBoundary = viewYear === fy.fyEndYear && viewMonth === 3;

    const handlePrevMonth = (e) => {
        e.stopPropagation();
        if (isAtStartBoundary) return;
        setViewMonthYear(prev => {
            if (prev.viewMonth === 1) {
                return { viewYear: prev.viewYear - 1, viewMonth: 12 };
            }
            return { viewYear: prev.viewYear, viewMonth: prev.viewMonth - 1 };
        });
    };

    const handleNextMonth = (e) => {
        e.stopPropagation();
        if (isAtEndBoundary) return;
        setViewMonthYear(prev => {
            if (prev.viewMonth === 12) {
                return { viewYear: prev.viewYear + 1, viewMonth: 1 };
            }
            return { viewYear: prev.viewYear, viewMonth: prev.viewMonth + 1 };
        });
    };

    // 5. Calendar grid calculation:
    // Leading empty cells for first weekday + day cells (1..daysInMonth)
    const { leadingEmptyCount, daysList } = useMemo(() => {
        const firstWeekday = new Date(viewYear, viewMonth - 1, 1).getDay(); // 0: Sunday .. 6: Saturday
        const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();

        const days = [];
        const mStr = String(viewMonth).padStart(2, '0');

        for (let day = 1; day <= daysInMonth; day++) {
            const dStr = String(day).padStart(2, '0');
            const cellIso = `${viewYear}-${mStr}-${dStr}`;
            const isWithinFY = cellIso >= fy.minDate && cellIso <= fy.maxDate;

            days.push({
                day,
                iso: cellIso,
                isDisabled: !isWithinFY,
                isSelected: cellIso === isoValue,
                isToday: cellIso === formatIsoFromParts(parseDateParts(new Date()))
            });
        }

        return { leadingEmptyCount: firstWeekday, daysList: days };
    }, [viewYear, viewMonth, fy.minDate, fy.maxDate, isoValue]);

    // Handle day selection
    const handleSelectDay = (cell) => {
        if (cell.isDisabled || !cell.iso || disabled) return;
        onChange(cell.iso);
        const parts = parseDateParts(cell.iso);
        setTypedText(formatDisplayFromParts(parts));
        setIsOpen(false);
    };

    // Handle manual typing
    const handleTextChange = (e) => {
        let val = e.target.value.replace(/[^0-9/]/g, '');
        if (val.length > 10) val = val.slice(0, 10);
        setTypedText(val);

        if (val.length === 10 && isValidDDMMYYYY(val)) {
            const parts = parseDateParts(val);
            const iso = formatIsoFromParts(parts);
            if (iso >= fy.minDate && iso <= fy.maxDate) {
                onChange(iso);
                setViewMonthYear({ viewYear: parts.year, viewMonth: parts.month });
            }
        }
    };

    // Handle blur: commit valid date or rollback if outside range or malformed
    const handleTextBlur = () => {
        if (!typedText) {
            onChange('');
            return;
        }
        if (isValidDDMMYYYY(typedText)) {
            const parts = parseDateParts(typedText);
            const iso = formatIsoFromParts(parts);
            if (iso >= fy.minDate && iso <= fy.maxDate) {
                onChange(iso);
                return;
            }
        }
        setTypedText(displayValue);
    };

    return (
        <div className={`relative flex flex-col font-['Plus_Jakarta_Sans'] ${className}`} ref={containerRef}>
            {label && (
                <label className="block text-[13px] font-bold text-[#374151] mb-1.5">
                    {label} {required && <span className="text-red-500">*</span>}
                </label>
            )}

            {/* Input Trigger */}
            <div
                className={`relative flex items-center w-full h-[42px] bg-white border rounded-[10px] px-3.5 transition-all shadow-xs ${
                    disabled
                        ? 'bg-gray-50 text-gray-400 border-gray-200 cursor-not-allowed'
                        : error
                        ? 'border-red-500 ring-1 ring-red-500/20'
                        : isOpen
                        ? 'border-[#073318] ring-2 ring-[#073318]/10'
                        : 'border-[#E5E7EB] hover:border-gray-400 focus-within:border-[#073318]'
                }`}
            >
                <input
                    type="text"
                    disabled={disabled}
                    placeholder={placeholder}
                    value={typedText}
                    onChange={handleTextChange}
                    onBlur={handleTextBlur}
                    onFocus={() => {
                        if (!disabled) setIsOpen(true);
                    }}
                    className="w-full h-full bg-transparent text-[14px] text-[#111827] font-medium outline-none placeholder:text-gray-400 disabled:cursor-not-allowed"
                />

                <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                        if (!disabled) setIsOpen(prev => !prev);
                    }}
                    className="p-1 -mr-1 text-gray-400 hover:text-[#073318] transition-colors disabled:pointer-events-none"
                    title={`Financial Year: ${fy.label}`}
                >
                    <CalendarIcon size={18} strokeWidth={2} />
                </button>
            </div>

            {/* Calendar Popover */}
            {isOpen && !disabled && (
                <div className="absolute left-0 top-[calc(100%+6px)] z-50 w-[310px] sm:w-[320px] bg-white border border-[#E5E7EB] rounded-[16px] shadow-[0_12px_40px_rgba(0,0,0,0.12)] p-4 animate-in fade-in zoom-in-95 duration-150 select-none">
                    {/* Financial Year Badge Header */}
                    <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#F3F4F6]">
                        <div className="flex flex-col">
                            <span className="text-[10px] uppercase tracking-wider font-bold text-gray-400">Financial Year</span>
                            <span className="text-[14px] font-black text-[#073318] tracking-tight">{fy.label}</span>
                        </div>
                        <div className="text-right">
                            <span className="text-[10px] font-semibold text-gray-400 block">Valid Range</span>
                            <span className="text-[11px] font-bold text-gray-700 font-mono">
                                {fy.displayMinDate} – {fy.displayMaxDate}
                            </span>
                        </div>
                    </div>

                    {/* Month & Year Title & Navigation Controls */}
                    <div className="flex items-center justify-between mb-3 px-1">
                        <span className="text-[14px] font-bold text-[#111827]">
                            {MONTH_NAMES[viewMonth - 1]} {viewYear}
                        </span>

                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={handlePrevMonth}
                                disabled={isAtStartBoundary}
                                className={`w-7 h-7 flex items-center justify-center rounded-[8px] border transition-colors ${
                                    isAtStartBoundary
                                        ? 'border-gray-100 text-gray-300 cursor-not-allowed bg-gray-50'
                                        : 'border-[#E5E7EB] text-gray-600 hover:bg-gray-100 hover:text-[#111827]'
                                }`}
                                title={isAtStartBoundary ? `Cannot navigate before April ${fy.fyStartYear}` : 'Previous month'}
                            >
                                <ChevronLeft size={16} />
                            </button>

                            <button
                                type="button"
                                onClick={handleNextMonth}
                                disabled={isAtEndBoundary}
                                className={`w-7 h-7 flex items-center justify-center rounded-[8px] border transition-colors ${
                                    isAtEndBoundary
                                        ? 'border-gray-100 text-gray-300 cursor-not-allowed bg-gray-50'
                                        : 'border-[#E5E7EB] text-gray-600 hover:bg-gray-100 hover:text-[#111827]'
                                }`}
                                title={isAtEndBoundary ? `Cannot navigate after March ${fy.fyEndYear}` : 'Next month'}
                            >
                                <ChevronRight size={16} />
                            </button>
                        </div>
                    </div>

                    {/* Day of Week Headers */}
                    <div className="grid grid-cols-7 gap-1 text-center mb-1">
                        {DAYS_OF_WEEK.map((d) => (
                            <span key={d} className="text-[11px] font-bold text-gray-400 py-1">
                                {d}
                            </span>
                        ))}
                    </div>

                    {/* Days Grid (7 columns: leading empty offset + day cells) */}
                    <div className="grid grid-cols-7 gap-1">
                        {/* Leading empty offset cells */}
                        {Array.from({ length: leadingEmptyCount }).map((_, idx) => (
                            <div key={`empty-${idx}`} className="h-8" />
                        ))}

                        {/* Calendar days (1..daysInMonth) */}
                        {daysList.map((cell) => (
                            <button
                                key={`day-${cell.iso}`}
                                type="button"
                                disabled={cell.isDisabled}
                                onClick={() => handleSelectDay(cell)}
                                className={`h-8 rounded-[8px] text-[13px] font-bold transition-all flex items-center justify-center ${
                                    cell.isSelected
                                        ? 'bg-[#14452F] text-white shadow-xs'
                                        : cell.isDisabled
                                        ? 'text-gray-300 bg-gray-50/50 cursor-not-allowed line-through decoration-gray-300'
                                        : 'text-[#111827] hover:bg-emerald-50 hover:text-[#14452F]'
                                } ${cell.isToday && !cell.isSelected ? 'border border-[#14452F] text-[#14452F]' : ''}`}
                                title={
                                    cell.isDisabled
                                        ? 'Date falls outside current financial year'
                                        : cell.iso
                                }
                            >
                                {cell.day}
                            </button>
                        ))}
                    </div>

                    {/* Quick Selection Footer */}
                    <div className="mt-3 pt-2.5 border-t border-[#F3F4F6] flex items-center justify-between text-[11px]">
                        <button
                            type="button"
                            onClick={() => {
                                const todayParts = parseDateParts(new Date());
                                const todayIso = formatIsoFromParts(todayParts);
                                if (todayIso >= fy.minDate && todayIso <= fy.maxDate) {
                                    onChange(todayIso);
                                    setTypedText(formatDisplayFromParts(todayParts));
                                    setViewMonthYear({ viewYear: todayParts.year, viewMonth: todayParts.month });
                                    setIsOpen(false);
                                }
                            }}
                            className="font-bold text-[#073318] hover:underline"
                        >
                            Today
                        </button>
                        <button
                            type="button"
                            onClick={() => setIsOpen(false)}
                            className="font-medium text-gray-500 hover:text-gray-800"
                        >
                            Close
                        </button>
                    </div>
                </div>
            )}

            {error && (
                <span className="text-[12px] font-medium text-red-500 mt-1">
                    *{error}
                </span>
            )}
        </div>
    );
};

export default FinancialYearDatePicker;
