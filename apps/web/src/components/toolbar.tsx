"use client";

import { ExclamationTriangleIcon } from "@heroicons/react/20/solid";

import { AccountMenu } from "@/components/account-menu";
import { VersionUpdateNotice } from "@/components/version-update-notice";
import { joinClasses } from "@/lib/format";
import type { TabKey, VenueOption, VenueStage, ViewerInfo } from "@/lib/types";

type ToolbarProps = {
  viewer: ViewerInfo | null;
  venueId: string;
  venueName: string;
  venues: VenueOption[];
  recentVenueIds: string[];
  lastSyncedAt?: string;
  dismissedWarning?: { count: number; onReopen: () => void };
  isBusy: boolean;
  isLoadingDashboard: boolean;
  isLoggingOut: boolean;
  onLogout: () => void;
  onLoadOrRefresh: (venueId: string) => void;
  tabs: Array<{ key: TabKey; label: string }>;
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
  showTabs: boolean;
  venueStage?: VenueStage;
};

export function Toolbar({
  viewer,
  venueId,
  venueName,
  venues,
  recentVenueIds,
  lastSyncedAt,
  dismissedWarning,
  isBusy,
  isLoadingDashboard,
  isLoggingOut,
  onLogout,
  onLoadOrRefresh,
  tabs,
  activeTab,
  onTabChange,
  showTabs,
  venueStage
}: ToolbarProps) {
  return (
    <div className="toolbar-shell">
      <div className="brand-title-row">
        <h1>
          <img alt="ACL Rolling Review — SAC Tool" src="/sac-tool.png" width={280} height={68} />
        </h1>
        {venueStage ? (
          <div className="brand-venue-context">
            <span className={joinClasses("status-chip", venueStage === "ARR Stage" ? "arr-stage" : "commitment-stage")}>
              {venueStage}
              <strong title={venueId}>{venueName}</strong>
            </span>
          </div>
        ) : null}
        {dismissedWarning ? (
          <button
            aria-label={`Reopen access warning for ${dismissedWarning.count} ${dismissedWarning.count === 1 ? "paper" : "papers"}`}
            autoFocus
            className="status-chip paper-access-badge"
            onClick={dismissedWarning.onReopen}
            title="Reopen access warning"
            type="button"
          >
            <ExclamationTriangleIcon aria-hidden="true" />
            {dismissedWarning.count}
          </button>
        ) : null}
        <VersionUpdateNotice />
      </div>

      <div className="toolbar-utility">
        {showTabs ? (
          <nav className="tab-strip toolbar-tab-strip" role="tablist">
            {tabs.map((tab) => (
              <button
                aria-selected={activeTab === tab.key}
                className={joinClasses("tab-button", activeTab === tab.key && "active")}
                key={tab.key}
                onClick={() => onTabChange(tab.key)}
                role="tab"
                type="button"
              >
                {tab.label}
              </button>
            ))}
          </nav>
        ) : null}
        {viewer ? (
          <AccountMenu
            isBusy={isBusy}
            isLoadingDashboard={isLoadingDashboard}
            isLoggingOut={isLoggingOut}
            lastSyncedAt={lastSyncedAt}
            onLoadOrRefresh={onLoadOrRefresh}
            onLogout={onLogout}
            recentVenueIds={recentVenueIds}
            venueId={venueId}
            venues={venues}
            viewer={viewer}
          />
        ) : null}
      </div>
    </div>
  );
}
