"use client";

import { ArrowRightIcon } from "@heroicons/react/20/solid";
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
    <section
      aria-busy={isBusy}
      aria-labelledby="login-panel-title"
      className="login-panel"
    >
      <div className="login-panel-intro">
        <div>
          <div className="login-panel-header">
            <span aria-hidden="true" className="login-panel-mark">
              <svg viewBox="0 0 36 36">
                <rect fill="none" height="27" rx="6" stroke="currentColor" strokeWidth="2" width="25" x="5.5" y="4.5" />
                <path d="M11 12h14M11 17h9" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2" />
                <circle cx="24.5" cy="24" fill="currentColor" r="5.5" />
                <path d="m22.1 24 1.6 1.7 3.2-3.7" fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
              </svg>
            </span>
            <h2 id="login-panel-title">Sign in</h2>
          </div>
          <p className="login-panel-copy">
            Use your OpenReview account to access your assigned venues.
          </p>
        </div>

        <p className="login-security-note">
          <svg aria-hidden="true" viewBox="0 0 20 20">
            <rect fill="none" height="9" rx="2.2" stroke="currentColor" strokeWidth="1.6" width="12" x="4" y="8" />
            <path d="M6.8 8V6.2a3.2 3.2 0 0 1 6.4 0V8" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
            <circle cx="10" cy="12.5" fill="currentColor" r="1" />
          </svg>
          <span>Credentials are sent to the official OpenReview API over HTTPS.</span>
        </p>
      </div>

      <form className="login-form" onSubmit={handleSubmit}>
        <label className="field">
          <span>OpenReview email</span>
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
          <span>Password</span>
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
      </form>
    </section>
  );
}
