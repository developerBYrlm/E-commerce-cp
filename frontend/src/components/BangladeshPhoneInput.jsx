import { useEffect, useId, useState } from "react";
import { BD_PHONE_DIGITS, BD_PHONE_PREFIX, stripBdPrefixDigits } from "../../../shared/phoneUtils";

/**
 * Unified Bangladesh phone input: displays a fixed "+88" prefix badge and a
 * blank input for exactly 11 local digits (no placeholder or repeated "88" prefix bug).
 * Highlights the box in red whenever entered digits are fewer than or more than 11.
 * Emits/submits "+88" + entered digits (or "" when empty).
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
  placeholder = "",
  size = "md",
  className = "",
  wrapperClassName = "",
  showCounter = true,
  rightSlot = null,
}) {
  const autoId = useId();
  const inputId = id || `bd-phone-${autoId}`;
  const isControlled = value !== undefined;
  const [innerDigits, setInnerDigits] = useState(() => stripBdPrefixDigits(defaultValue));

  useEffect(() => {
    if (!isControlled) {
      setInnerDigits(stripBdPrefixDigits(defaultValue));
    }
  }, [defaultValue, isControlled]);

  const digits = isControlled ? stripBdPrefixDigits(value) : innerDigits;
  const fullValue = digits ? `${BD_PHONE_PREFIX}${digits}` : "";
  const isInvalidLength = digits.length > 0 && digits.length !== BD_PHONE_DIGITS;
  const isValidLength = digits.length === BD_PHONE_DIGITS;

  function handleDigitsChange(event) {
    const raw = event.target.value;
    const nextDigits = stripBdPrefixDigits(raw);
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

  const borderClasses = isInvalidLength
    ? "border-red-500 ring-2 ring-red-500/20 focus-within:border-red-500 focus-within:outline focus-within:outline-2 focus-within:outline-offset-0 focus-within:outline-red-500/20 dark:border-red-500"
    : isValidLength
      ? "border-emerald-500 focus-within:border-emerald-600 focus-within:outline focus-within:outline-2 focus-within:outline-offset-0 focus-within:outline-emerald-500/20 dark:border-emerald-500"
      : "border-slate-300 focus-within:border-forest focus-within:outline focus-within:outline-2 focus-within:outline-offset-0 focus-within:outline-forest/20 dark:border-slate-700";

  const badgeStateClasses = isInvalidLength
    ? "border-red-200 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-950/50 dark:text-red-300"
    : "border-slate-200 bg-slate-100 text-forest dark:border-slate-700 dark:bg-slate-900 dark:text-lime";

  return (
    <div className={`w-full min-w-0 ${wrapperClassName}`}>
      <div
        className={`flex w-full min-w-0 items-stretch overflow-hidden rounded-xl border bg-white transition-colors dark:bg-slate-800 ${borderClasses} ${sizeClasses} ${className}`}
      >
        <span
          aria-hidden="true"
          className={`flex shrink-0 select-none items-center border-r font-extrabold tracking-wide transition-colors ${badgeStateClasses} ${badgeSizeClasses}`}
        >
          {BD_PHONE_PREFIX}
        </span>
        <input
          id={inputId}
          name={name ? `${name}-local` : `bd-phone-${autoId}`}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={20}
          minLength={required ? BD_PHONE_DIGITS : undefined}
          pattern={required || digits.length > 0 ? `[0-9]{${BD_PHONE_DIGITS}}` : undefined}
          title={`Enter exactly ${BD_PHONE_DIGITS} digits after +88`}
          aria-invalid={isInvalidLength ? "true" : "false"}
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
        ) : showCounter && digits.length > 0 ? (
          <span
            className={`flex shrink-0 items-center pr-3 text-[10px] font-extrabold tabular-nums ${
              isInvalidLength ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {digits.length}/{BD_PHONE_DIGITS}
          </span>
        ) : null}
      </div>
      {isInvalidLength ? (
        <p className="mt-1 text-[11px] font-semibold text-red-600 dark:text-red-400">
          {digits.length < BD_PHONE_DIGITS
            ? `Enter ${BD_PHONE_DIGITS} digits after +88 (${BD_PHONE_DIGITS - digits.length} more needed)`
            : `Too many digits (${digits.length}/${BD_PHONE_DIGITS}) — must be exactly ${BD_PHONE_DIGITS} digits after +88`}
        </p>
      ) : null}
      {name ? <input type="hidden" name={name} value={fullValue} /> : null}
    </div>
  );
}
