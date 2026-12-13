import { Check, Circle } from "lucide-react";
import Input from "./Input.jsx";
import { checkPassword } from "../util/password";

// Password input with the rules ticked off as you type
const PasswordField = ({ value, onChange, label = "Password", autoComplete = "new-password" }) => {
  const rules = checkPassword(value || "");
  return (
    <div className="mb-4">
      <Input value={value} onChange={onChange} label={label} type="password" autoComplete={autoComplete} placeholder="At least 8 characters" />
      <ul className="-mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[13px]" aria-label="Password rules">
        {rules.map((r) => (
          <li key={r.id} className={`flex items-center gap-1.5 ${r.passed ? "text-ok" : "text-pencil"}`}>
            {r.passed ? <Check size={14} aria-hidden="true" /> : <Circle size={10} aria-hidden="true" className="mx-0.5" />}
            {r.label}
            <span className="sr-only">{r.passed ? "(done)" : "(missing)"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default PasswordField;
