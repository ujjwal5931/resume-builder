// Same rules as the server (StrongPassword.java)
export const PASSWORD_RULES = [
  { id: "length", label: "8 to 64 characters", test: (p) => p.length >= 8 && p.length <= 64 },
  { id: "upper", label: "An uppercase letter", test: (p) => /[A-Z]/.test(p) },
  { id: "lower", label: "A lowercase letter", test: (p) => /[a-z]/.test(p) },
  { id: "digit", label: "A number", test: (p) => /[0-9]/.test(p) },
  { id: "special", label: "A symbol, like ! @ # $", test: (p) => /[^A-Za-z0-9\s]/.test(p) },
];

export const checkPassword = (password = "") =>
  PASSWORD_RULES.map((rule) => ({ ...rule, passed: rule.test(password) }));

export const isStrongPassword = (password = "") => checkPassword(password).every((r) => r.passed);
