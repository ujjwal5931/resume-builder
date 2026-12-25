import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

// One labelled field. Works for text, email, password, month and textarea.
const Input = ({ value, onChange, label, placeholder, type = "text", textarea = false, hint: givenHint, error, rows = 4, autoComplete, maxLength, name }) => {
  const [showPassword, setShowPassword] = useState(false);
  const id = useId();
  // A month field shows nothing for a date with only a year (common after an import), so say it below
  const onlyYear = type === "month" && /^\d{4}$/.test(value || "");
  const hint = onlyYear ? `Your resume says ${value}. Pick a month to change it.` : givenHint;
  const hintId = hint || error ? `${id}-hint` : undefined;

  return (
    <div className="mb-4">
      {label && (
        <label htmlFor={id} className="field-label">
          {label}
        </label>
      )}

      {textarea ? (
        <textarea
          id={id}
          name={name}
          className="field resize-y min-h-[96px]"
          rows={rows}
          placeholder={placeholder}
          value={value || ""}
          maxLength={maxLength}
          aria-describedby={hintId}
          aria-invalid={error ? "true" : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <div className="relative">
          <input
            id={id}
            name={name}
            type={type === "password" ? (showPassword ? "text" : "password") : type}
            placeholder={placeholder}
            className={`field ${type === "password" ? "pr-11" : ""}`}
            value={value || ""}
            maxLength={maxLength}
            autoComplete={autoComplete}
            aria-describedby={hintId}
            aria-invalid={error ? "true" : undefined}
            onChange={(e) => onChange(e.target.value)}
          />
          {type === "password" && (
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded text-pencil hover:text-ink cursor-pointer"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          )}
        </div>
      )}

      {(error || hint) && (
        <p id={hintId} className={`field-hint ${error ? "!text-danger" : ""}`}>
          {error || hint}
        </p>
      )}
    </div>
  );
};

export default Input;
