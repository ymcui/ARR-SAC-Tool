"use client";

import { ArrowRightIcon } from "@heroicons/react/20/solid";
import { EnvelopeIcon, LockClosedIcon } from "@heroicons/react/24/outline";
import { FormEvent, useState } from "react";

type LoginPanelProps = {
  isBusy: boolean;
  error: string | null;
  onLogin: (username: string, password: string) => Promise<void>;
};

export function LoginPanel({ isBusy, error, onLogin }: LoginPanelProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    try {
      await onLogin(username.trim(), password);
    } finally {
      setPassword("");
    }
  }

  return (
    <section aria-busy={isBusy} aria-label="Sign in" className="login-panel">
      <div className="login-panel-intro">
        <img alt="" src="/review-workspace.webp" width={304} height={144} />
        <h2>Your SAC Workspace</h2>
        <p className="login-panel-copy">
          Track reviews, compare scores,
          <br />
          and follow up on alerts.
        </p>
      </div>

      <form className="login-form" onSubmit={handleSubmit}>
        <label className="field">
          <span>
            <EnvelopeIcon aria-hidden="true" />
            OpenReview email
          </span>
          <input
            autoComplete="username"
            disabled={isBusy}
            name="username"
            onChange={(event) => setUsername(event.target.value)}
            placeholder="you@example.com"
            required
            type="email"
            value={username}
          />
        </label>

        <label className="field">
          <span>
            <LockClosedIcon aria-hidden="true" />
            Password
          </span>
          <input
            autoComplete="current-password"
            disabled={isBusy}
            name="password"
            onChange={(event) => setPassword(event.target.value)}
            placeholder="OpenReview password"
            required
            type="password"
            value={password}
          />
        </label>

        {error ? <p className="error-banner compact" role="alert">{error}</p> : null}
        <button className="primary-button login-submit" disabled={isBusy} type="submit">
          {isBusy ? "Signing in..." : "Sign in"}
          {!isBusy && <ArrowRightIcon aria-hidden="true" />}
        </button>
        <p className="login-security-note">
          <LockClosedIcon aria-hidden="true" />
          <span>Credentials are sent to OpenReview via HTTPS.</span>
        </p>
      </form>
    </section>
  );
}
