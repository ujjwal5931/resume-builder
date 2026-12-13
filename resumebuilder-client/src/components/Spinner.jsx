import { Loader2 } from "lucide-react";

const Spinner = ({ size = 28, label = "Loading" }) => (
  <span role="status" className="inline-flex items-center gap-2 text-pencil">
    <Loader2 className="animate-spin" size={size} aria-hidden="true" />
    <span className="sr-only">{label}</span>
  </span>
);

export default Spinner;
