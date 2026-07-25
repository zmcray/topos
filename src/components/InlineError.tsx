import { AlertTriangle } from "lucide-react";

import type { AppError } from "../app-helpers";

export function InlineError({ error }: { error: AppError }) {
  return (
    <div className="inline-error">
      <AlertTriangle size={16} />
      <span>
        <strong>{error.code}</strong> {error.message}
      </span>
    </div>
  );
}
