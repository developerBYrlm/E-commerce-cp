import { useEffect, useState } from "react";
import { BD_PHONE_DIGITS, BD_PHONE_PREFIX, extractLocalPhoneDigits, formatBdPhone } from "../../../shared/phoneUtils";

/**
 * Unified Bangladesh phone input: displays a fixed "+88" prefix badge and lets
 * the user enter only the 11 local digits (e.g. 017XXXXXXXX).
 * Emits/submits canonical "+8801XXXXXXXXX" (or "" when empty).
 * Works in controlled mode (value + onChange), uncontrolled FormData mode (name + defaultValue),
 * and react-hook-form Controller mode.
 */
export default function BangladeshPhoneInput({
  id,
  name,
  value,
  defaultValue = "",
  onChange,
  onBlur,
  required = false,
  disabled = false,
  placeholder = "01XXXXXXXXX",
  size = "md",
  className = "",
  wrapperClassName = "",
  showCounter = true,
  rightSlot = null,
}) {
  const isControlled = value !== undefined;
  const [innerDigits, setInnerDigits] = useState(() => extractLocalPhoneDigits(defaultValue));

  useEffect(() => {
    if (!isControlled) {
      setInnerDigits(extractLocalPhoneDigits(defaultValue));
    }
  }, [defaultValue, isControlled]);

  const digits = isControlled ? extractLocalPhoneDigits(value) : innerDigits;
  const fullValue = formatBdPhone(digits);

  function handleDigitsChange(event) {
    const nextDigits = extractLocalPhoneDigits(event.target.value);
    if (!isControlled) {
      setInnerDigits(nextDigits);
    }
    if (onChange) {
      onChange(nextDigits ? `${BD_PHONE_PREFIX}${nextDigits}` : "");
    }
  }

  const sizeClasses =
    size === "sm"
      ? "h-8 min-h-8 text-xs"
      : "h-12 min-h-12 text-sm";

  const badgeSizeClasses =
    size === "sm"
      ? "px-2.5 text-[11px]"
      : "px-3 text-xs sm:text-sm";

  return (
    <div className={`w-full min-w-0 ${wrapperClassName}`}>
      <div
        className={`flex w-full min-w-0 items-stretch overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-forest focus-within:outline focus-within:outline-2 focus-within:outline-offset-0 focus-within:outline-forest/20 dark:border-slate-700 dark:bg-slate-800 ${sizeClasses} ${className}`}
      >
        <span
          aria-hidden="true"
          className={`flex shrink-0 select-none items-center border-r border-slate-200 bg-slate-100 font-extrabold tracking-wide text-forest dark:border-slate-700 dark:bg-slate-900 dark:text-lime ${badgeSizeClasses}`}
        >
          {BD_PHONE_PREFIX}
        </span>
        <input
          id={id}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={BD_PHONE_DIGITS + 4}
          minLength={required ? BD_PHONE_DIGITS : undefined}
          pattern={required || digits.length > 0 ? `[0-9]{${BD_PHONE_DIGITS}}` : undefined}
          title={`Enter ${BD_PHONE_DIGITS} digits after +88`}
          required={required}
          disabled={disabled}
          value={digits}
          onChange={handleDigitsChange}
          onBlur={onBlur}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent px-3 font-semibold tracking-wide text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400 disabled:cursor-not-allowed disabled:opacity-60 dark:text-white"
        />
        {rightSlot ? (
          <div className="flex shrink-0 items-center pr-2.5">{rightSlot}</div>
        ) : showCounter && digits.length > 0 && digits.length < BD_PHONE_DIGITS ? (
          <span className="flex shrink-0 items-center pr-3 text-[10px] font-bold tabular-nums text-amber-600">
            {digits.length}/{BD_PHONE_DIGITS}
          </span>
        ) : null}
      </div>
      {name ? <input type="hidden" name={name} value={fullValue} /> : null}
    </div>
  );
}
