"use client";

import { ArrowRightIcon, CheckIcon, ChevronDownIcon } from "@heroicons/react/20/solid";
import {
  ClipboardDocumentCheckIcon,
  ClockIcon,
  DocumentMagnifyingGlassIcon,
  DocumentTextIcon,
  PencilSquareIcon
} from "@heroicons/react/24/outline";
import { useEffect, useRef, useState } from "react";

import { VenueIdCombobox } from "@/components/venue-id-combobox";
import { VenueIdHelp } from "@/components/venue-id-help";
import type { VenueOption } from "@/lib/types";

const STAGES = [
  { name: "ARR Stage", key: "arr", Icon: DocumentTextIcon },
  { name: "Commitment Stage", key: "commitment", Icon: ClipboardDocumentCheckIcon }
] as const;

type VenuePickerProps = {
  venues: VenueOption[];
  recentVenueIds: string[];
  isBusy: boolean;
  onSelect: (venueId: string) => void;
  currentVenueId?: string;
  draft: string;
  onDraftChange: (value: string) => void;
};

export function VenuePicker({
  venues, recentVenueIds, isBusy, onSelect, currentVenueId, draft, onDraftChange
}: VenuePickerProps) {
  const [manual, setManual] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const prefix = currentVenueId ? "account" : "chooser";
  const inputId = `${prefix}-venue-id`;
  const preferredId = currentVenueId ?? recentVenueIds[0];
  const groups = STAGES.map((stage) => ({
    ...stage,
    items: venues
      .filter((venue) => venue.stage === stage.name)
      .sort((a, b) => Number(b.venueId === preferredId) - Number(a.venueId === preferredId))
  })).filter((group) => group.items.length > 0);

  // Keep the current workspace visible at the top of the compact account menu.
  if (currentVenueId && groups[1]?.items[0].venueId === currentVenueId) {
    groups.reverse();
  }

  useEffect(() => {
    if (manual) input.current?.focus({ preventScroll: !currentVenueId });
  }, [manual, currentVenueId]);

  function renderVenueCard(venue: VenueOption, headingId: string) {
    const current = venue.venueId === currentVenueId;
    const lastUsed = !currentVenueId && venue.venueId === preferredId;
    return (
      <li key={venue.venueId}>
        <button
          aria-current={current ? "true" : undefined}
          aria-describedby={headingId}
          className={lastUsed ? "venue-option venue-option-recent" : "venue-option"}
          disabled={isBusy || current}
          onClick={() => onSelect(venue.venueId)}
          title={venue.venueId}
          type="button"
        >
          <span className="venue-option-name">
            <strong>{venue.name}</strong>
            {lastUsed ? (
              <small>
                <ClockIcon aria-hidden="true" />
                Last used
              </small>
            ) : null}
          </span>
          <span className="venue-role" title="OpenReview role">{venue.role}</span>
          {current ? <CheckIcon aria-hidden="true" /> : <ArrowRightIcon aria-hidden="true" />}
        </button>
      </li>
    );
  }

  const stages = groups.length > 0 ? (
    <div className="venue-stages">
      {groups.map(({ name, key, Icon, items }) => {
        const headingId = `${prefix}-${key}-title`;
        return (
          <section aria-labelledby={headingId} className={`venue-stage venue-stage-${key}`} key={key}>
            <div className="venue-stage-header">
              {currentVenueId ? <Icon aria-hidden="true" /> : null}
              <div className="venue-stage-title">
                <h3 id={headingId}>{name}</h3>
                <span className="title-count-pill">{items.length}</span>
              </div>
              {!currentVenueId ? <img alt="" src={`/venue-${key}.webp`} width={160} height={80} /> : null}
            </div>
            <ul className="venue-options" role="list">
              {items.map((venue) => renderVenueCard(venue, headingId))}
            </ul>
          </section>
        );
      })}
    </div>
  ) : null;

  return (
    <div className="venue-picker">
      {stages}
      <button
        aria-expanded={manual}
        className="venue-manual-toggle"
        disabled={isBusy}
        onClick={() => setManual(!manual)}
        type="button"
      >
        <PencilSquareIcon aria-hidden="true" strokeWidth={1.9} />
        Enter venue ID manually
        <ChevronDownIcon aria-hidden="true" className="venue-manual-chevron" />
      </button>
      {manual ? (
        <form
          className="venue-manual-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (draft.trim() && !isBusy) onSelect(draft.trim());
          }}
        >
          <div className="field">
            <div className="field-label-row">
              <label className={currentVenueId ? undefined : "sr-only"} htmlFor={inputId}>
                <span>Venue ID</span>
              </label>
              <VenueIdHelp tooltipId={`${inputId}-help`} />
            </div>
            <VenueIdCombobox
              disabled={isBusy}
              inputId={inputId}
              inputRef={input}
              listboxId={`${prefix}-recent-venue-ids`}
              onChange={onDraftChange}
              recentVenueIds={recentVenueIds}
              required
              value={draft}
            />
          </div>
          <button className="primary-button" disabled={isBusy || !draft.trim()} type="submit">
            Load venue
          </button>
        </form>
      ) : null}
    </div>
  );
}

type VenueChooserProps = Pick<VenuePickerProps, "recentVenueIds" | "isBusy" | "onSelect"> & {
  venues: VenueOption[] | null;
  error: string | null;
  loadError: string | null;
  onRetry: () => void;
  initialDraft: string;
};

export function VenueChooser({ venues, error, loadError, onRetry, initialDraft, ...picker }: VenueChooserProps) {
  const [draft, setDraft] = useState(initialDraft);
  const findingVenues = venues === null;
  return (
    <section
      className={venues?.length ? "venue-chooser" : "venue-chooser panel"}
      aria-labelledby={findingVenues ? undefined : "venue-chooser-title"}
    >
      {!findingVenues ? (
        <div className="section-header">
          <div>
            <p className="eyebrow">OpenReview workspace</p>
            <h2 id="venue-chooser-title">Choose a venue</h2>
          </div>
        </div>
      ) : null}
      {loadError ? <div className="error-banner" role="alert">{loadError}</div> : null}
      {findingVenues ? (
        <p className="workspace-loading" role="status" aria-atomic="true">
          <span className="workspace-loading-icon" aria-hidden="true">
            <DocumentMagnifyingGlassIcon />
          </span>
          Finding your venues…
        </p>
      ) : (
        <>
          {venues.length === 0 ? (
            <div className="venue-discovery-status">
              <p role={error ? "alert" : "status"}>
                {error || "No matching venues found. You can still enter a venue ID."}
              </p>
              <button className="secondary-button" type="button" disabled={picker.isBusy} onClick={onRetry}>
                Retry
              </button>
            </div>
          ) : null}
          <VenuePicker {...picker} venues={venues} draft={draft} onDraftChange={setDraft} />
        </>
      )}
    </section>
  );
}
