import { AlertTriangle, Save } from "lucide-react";

import type { AppError } from "../app-helpers";
import {
  CICERO_CLAUDE_CODE_DEFAULT_MODEL,
  CICERO_CLAUDE_CODE_PROVIDER,
  type CiceroProviderState
} from "../domain/cicero-live";

export function CiceroSetupScreen({
  providerState,
  provider,
  model,
  apiKey,
  settingsStatus,
  settingsError,
  onProviderChange,
  onModelChange,
  onApiKeyChange,
  onSaveSettings
}: {
  providerState: CiceroProviderState;
  provider: string;
  model: string;
  apiKey: string;
  settingsStatus: "idle" | "saving" | "saved";
  settingsError?: AppError;
  onProviderChange(value: string): void;
  onModelChange(value: string): void;
  onApiKeyChange(value: string): void;
  onSaveSettings(): void;
}) {
  return (
    <section className="setup-workspace" aria-label="Cicero setup">
      <header className="setup-hero">
        <div>
          <span className="eyebrow">Setup</span>
          <h1>Cicero provider</h1>
          <p>Configure the local provider used by live stage counsel. The working surface only shows provider status.</p>
        </div>
        <div className={`provider-state ${providerState.status}`}>
          <strong>{providerState.status === "configured" ? "Provider configured" : "Provider missing"}</strong>
          <span>{providerState.message}</span>
        </div>
      </header>

      <form
        className="provider-settings setup-provider-card"
        aria-label="Cicero provider settings"
        onSubmit={(event) => {
          event.preventDefault();
          onSaveSettings();
        }}
      >
        <label>
          <span>Provider</span>
          <input
            aria-label="Provider"
            value={CICERO_CLAUDE_CODE_PROVIDER}
            placeholder={CICERO_CLAUDE_CODE_PROVIDER}
            readOnly
            onChange={(event) => onProviderChange(event.currentTarget.value)}
          />
        </label>
        <label>
          <span>Model</span>
          <input
            aria-label="Model"
            value={model}
            placeholder={CICERO_CLAUDE_CODE_DEFAULT_MODEL}
            onChange={(event) => onModelChange(event.currentTarget.value)}
          />
        </label>
        <div className="provider-note">
          <strong>Claude Code login</strong>
          <span>Topos uses your local Claude Code login. Run `claude /status` in Terminal to confirm subscription auth.</span>
        </div>
        <button type="submit" className="primary-action" disabled={settingsStatus === "saving"}>
          <Save size={15} />
          Save provider
        </button>
        {settingsStatus === "saved" ? <small>Provider saved locally.</small> : null}
        {settingsError ? (
          <div className="inline-error">
            <AlertTriangle size={16} />
            <span>
              <strong>{settingsError.code}</strong> {settingsError.message}
            </span>
          </div>
        ) : null}
      </form>
    </section>
  );
}
