"use client";

import { CheckCircleIcon, ChevronDownIcon } from "@heroicons/react/20/solid";
import { ArrowPathIcon, ArrowRightStartOnRectangleIcon, ClockIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { FocusEvent, useEffect, useEffectEvent, useRef, useState } from "react";

import { VenuePicker } from "@/components/venue-picker";
import { formatLastSync } from "@/lib/format";
import type { VenueOption, ViewerInfo } from "@/lib/types";

type AccountMenuProps = {
  viewer: ViewerInfo;
  venueId: string;
  venues: VenueOption[];
  recentVenueIds: string[];
  lastSyncedAt?: string;
  isBusy: boolean;
  isLoadingDashboard: boolean;
  isLoggingOut: boolean;
  onLoadOrRefresh: (venueId: string) => void;
  onLogout: () => void;
};

const ACCOUNT_POPOVER_ID = "account-venue-popover";

export function AccountMenu({
  viewer,
  venueId,
  venues,
  recentVenueIds,
  lastSyncedAt,
  isBusy,
  isLoadingDashboard,
  isLoggingOut,
  onLoadOrRefresh,
  onLogout
}: AccountMenuProps) {
  const [menuState, setMenuState] = useState<"closed" | "open" | "confirm-logout">("closed");
  const isOpen = menuState !== "closed";
  const confirmingLogout = menuState === "confirm-logout";
  const [venueDraft, setVenueDraft] = useState(venueId);
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const refreshRef = useRef<HTMLButtonElement>(null);
  const logoutRef = useRef<HTMLButtonElement>(null);

  const viewerName = viewer.fullname.trim() || viewer.id;

  useEffect(() => {
    setVenueDraft(venueId);
  }, [venueId]);

  function cancelLogout() {
    setMenuState("open");
    logoutRef.current?.focus();
  }

  function handleLogoutClick() {
    if (!confirmingLogout) {
      setMenuState("confirm-logout");
      return;
    }
    popoverRef.current?.focus({ preventScroll: true });
    setMenuState("open");
    onLogout();
  }

  const handleEscape = useEffectEvent(() => {
    if (confirmingLogout) {
      cancelLogout();
    } else {
      closeAccountMenu();
    }
  });

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    if (refreshRef.current && !refreshRef.current.disabled) {
      refreshRef.current.focus();
    } else if (logoutRef.current && !logoutRef.current.disabled) {
      logoutRef.current.focus();
    } else {
      popoverRef.current?.focus();
    }

    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) {
        setMenuState("closed");
      }
    }

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape") {
        return;
      }
      event.preventDefault();
      handleEscape();
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  function handleAccountBlur(event: FocusEvent<HTMLDivElement>) {
    const nextTarget = event.relatedTarget;
    if (nextTarget instanceof Node && containerRef.current?.contains(nextTarget)) {
      return;
    }
    setMenuState("closed");
  }

  function closeAccountMenu() {
    setMenuState("closed");
    triggerRef.current?.focus();
  }

  function selectVenue(nextVenueId: string) {
    closeAccountMenu();
    onLoadOrRefresh(nextVenueId);
  }

  return (
    <div className="account-menu" onBlur={handleAccountBlur} ref={containerRef}>
      <button
        aria-controls={isOpen ? ACCOUNT_POPOVER_ID : undefined}
        aria-description="Signed in"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className="account-menu-trigger"
        onClick={() => setMenuState(isOpen ? "closed" : "open")}
        ref={triggerRef}
        type="button"
      >
        <CheckCircleIcon aria-hidden="true" className="account-menu-status" />
        <span className="account-menu-name" title={viewerName}>{viewerName}</span>
        <ChevronDownIcon aria-hidden="true" className="account-menu-chevron" />
      </button>

      {isOpen ? (
        <section
          aria-label="Account and venue settings"
          className="account-menu-popover"
          id={ACCOUNT_POPOVER_ID}
          ref={popoverRef}
          role="dialog"
          tabIndex={-1}
        >
          {venueId ? (
            <>
              <button
                className="primary-button account-menu-load"
                disabled={isBusy}
                onClick={() => selectVenue(venueId)}
                ref={refreshRef}
                type="button"
              >
                <ArrowPathIcon aria-hidden="true" />
                {isLoadingDashboard ? "Loading..." : "Load / Refresh"}
              </button>
              {lastSyncedAt ? (
                <div className="account-menu-sync">
                  <ClockIcon aria-hidden="true" />
                  Last sync: <time dateTime={lastSyncedAt}>{formatLastSync(lastSyncedAt)}</time>
                </div>
              ) : null}
              <div className="account-menu-divider" />
              <p className="eyebrow">Switch venue</p>
              <VenuePicker
                currentVenueId={venueId}
                draft={venueDraft}
                isBusy={isBusy}
                onDraftChange={setVenueDraft}
                onSelect={selectVenue}
                recentVenueIds={recentVenueIds}
                venues={venues}
              />
              <div className="account-menu-divider" />
            </>
          ) : null}

          <div
            className="account-menu-logout-actions"
            // Keep focus in the popover until the click handler moves it, including in Safari.
            onMouseDown={(event) => event.preventDefault()}
          >
            {confirmingLogout ? (
              <button autoFocus className="secondary-button" onClick={cancelLogout} type="button">
                <XMarkIcon aria-hidden="true" />
                Cancel
              </button>
            ) : null}
            <button
              className="account-menu-logout"
              disabled={isLoggingOut}
              onClick={handleLogoutClick}
              ref={logoutRef}
              type="button"
            >
              <ArrowRightStartOnRectangleIcon aria-hidden="true" />
              {isLoggingOut ? "Logging out..." : confirmingLogout ? "Confirm logout" : "Logout"}
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
