import { ArrowTopRightOnSquareIcon, ArrowUpTrayIcon, CheckIcon, ClipboardDocumentIcon } from "@heroicons/react/20/solid";
import { useEffect, useRef, useState } from "react";

import {
  GITHUB_REPOSITORY_URL,
  LATEST_VERSION_URL,
  LOCAL_APP_VERSION,
  isVersionBehind
} from "@/lib/version";

type PackageVersionResponse = {
  version?: unknown;
  embedded?: unknown;
};

export function VersionUpdateNotice() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [channel, setChannel] = useState<"pypi" | "github" | "colab" | null>(null);
  const [update, setUpdate] = useState<{ version: string; embedded: boolean } | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function checkVersion() {
      try {
        const response = await fetch(LATEST_VERSION_URL, {
          cache: "no-store",
          credentials: "omit"
        });

        if (!response.ok) {
          return;
        }

        const payload = (await response.json()) as PackageVersionResponse;
        if (typeof payload.version !== "string") {
          return;
        }

        if (isMounted && isVersionBehind(LOCAL_APP_VERSION, payload.version)) {
          setUpdate({ version: payload.version, embedded: payload.embedded === true });
        }
      } catch {
        // Version checks should never interrupt the dashboard.
      }
    }

    void checkVersion();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (channel && !dialog.current?.open) {
      dialog.current?.showModal();
    }
  }, [channel]);

  if (!update) {
    return null;
  }

  const latestVersion = update.version;
  const releases = `${GITHUB_REPOSITORY_URL}/releases`;
  const wheel = `arr_sac_tool-${latestVersion}-py3-none-any.whl`;
  const useGitHub = channel === "github";
  const source = useGitHub
    ? `${releases}/download/v${latestVersion}/${wheel}`
    : `"arr-sac-tool>=${latestVersion}"`;

  return (
    <>
      <button
        aria-haspopup="dialog"
        aria-label={`Update available: local version v${LOCAL_APP_VERSION}, latest version v${latestVersion}`}
        className="status-chip update-available"
        onClick={() => setChannel(update.embedded ? "colab" : "pypi")}
        type="button"
      >
        <ArrowUpTrayIcon aria-hidden="true" className="update-icon" />
        Update available: v{latestVersion}
      </button>
      <dialog
        aria-labelledby="update-title"
        className="update-guide"
        onClose={() => setChannel(null)}
        ref={dialog}
      >
        <header>
          <h2 id="update-title">Update ARR SAC Tool</h2>
          <span>v{LOCAL_APP_VERSION} → <strong>v{latestVersion}</strong></span>
        </header>
        {channel === "colab" ? (
          <>
            <p>Sign out and run the <strong>Stop</strong> cell in this notebook.</p>
            <p>
              <a
                href={`https://colab.research.google.com/github/ymcui/ARR-SAC-Tool/blob/v${latestVersion}/notebooks/arr_sac_tool.ipynb`}
                rel="noreferrer"
                target="_blank"
              >
                Open v{latestVersion} in Colab <ArrowTopRightOnSquareIcon aria-hidden="true" className="update-icon" />
              </a>
              {" "}and run the <strong>Install</strong> and <strong>Start</strong> cells in the new notebook.
            </p>
          </>
        ) : (
          <>
            <p>Press <kbd>Ctrl+C</kbd> to stop the dashboard, then run this in the same terminal.</p>
            {channel && <UpgradeCommand key={source} command={`python -m pip install -U ${source}`} />}
            <p>Restart with <code>arr-sac-tool</code>.</p>
            <p className="update-source">
              {useGitHub ? `This command uses the GitHub wheel for v${latestVersion}. ` : `Can’t find v${latestVersion} on PyPI? `}
              <button type="button" onClick={() => setChannel(useGitHub ? "pypi" : "github")}>
                {useGitHub ? "Use PyPI" : "Use GitHub instead"}
              </button>
            </p>
          </>
        )}
        <footer>
          <a href={`${releases}/tag/v${latestVersion}`} rel="noreferrer" target="_blank">
            View release notes <ArrowTopRightOnSquareIcon aria-hidden="true" className="update-icon" />
          </a>
          <button className="secondary-button" onClick={() => dialog.current?.close()} type="button">Close</button>
        </footer>
      </dialog>
    </>
  );
}

function UpgradeCommand({ command }: { command: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  const CopyIcon = status === "copied" ? CheckIcon : ClipboardDocumentIcon;

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(command);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <>
      <div className="update-command">
        <code>{command}</code>
        <button className="primary-button" onClick={copyCommand} type="button">
          <CopyIcon aria-hidden="true" className="update-icon" />
          <span aria-live="polite">{status === "copied" ? "Copied" : "Copy"}</span>
        </button>
      </div>
      {status === "failed" ? <p role="status">Select the command above and copy it manually.</p> : null}
    </>
  );
}
