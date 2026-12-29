"use client";

import {
  ArrowTopRightOnSquareIcon,
  ChatBubbleLeftRightIcon,
  FlagIcon,
  LockClosedIcon,
  MegaphoneIcon
} from "@heroicons/react/24/outline";
import { memo, useDeferredValue, useEffect, useMemo, useState } from "react";

import { EmptyState } from "@/components/empty-state";
import { SummaryPanel, type SummaryMetric } from "@/components/summary-panel";
import { ThreadContent, ThreadMeta } from "@/components/thread-content";
import { formatScoreSummary } from "@/lib/format";
import type { CommentGroup, CommentRecord, PaperRecord } from "@/lib/types";

type CommentsPanelProps = {
  comments: CommentGroup[];
  papers?: PaperRecord[];
  totalComments?: number;
};

type CommentFilters = {
  search: string;
  type: string;
};

type CommentTypeBreakdown = [string, number][];
type DisplayCommentGroup = CommentGroup & {
  displayTitle: string;
  overallScoreLabel: string | null;
  postCount: number;
  typeBreakdown: CommentTypeBreakdown;
};

function filterNodes(nodes: CommentRecord[], filters: CommentFilters): CommentRecord[] {
  return nodes.flatMap((node) => {
    const filteredChildren = filterNodes(node.children, filters);
    const searchHit =
      !filters.search ||
      `${node.paperNumber} ${node.content} ${node.role} ${node.type}`.toLowerCase().includes(filters.search);
    const typeHit = filters.type === "all" || node.type === filters.type;
    const includeSelf = searchHit && typeHit;

    if (!includeSelf && filteredChildren.length === 0) {
      return [];
    }

    return [
      {
        ...node,
        children: filteredChildren
      }
    ];
  });
}

function CommentThread({ comment, depth = 0 }: { comment: CommentRecord; depth?: number }) {
  return (
    <article className="thread-node" style={{ marginLeft: `${depth * 20}px` }}>
      <ThreadMeta date={comment.date} link={comment.link}>
        <span className={`thread-type ${commentTypeClassName(comment.type)}`}>{comment.type}</span>
        <span className="thread-role">{comment.role}</span>
      </ThreadMeta>

      <ThreadContent content={comment.content} />

      {comment.children.length > 0 ? (
        <div className="thread-children">
          {comment.children.map((child) => (
            <CommentThread comment={child} depth={depth + 1} key={child.noteId} />
          ))}
        </div>
      ) : null}
    </article>
  );
}

function commentTypeClassName(type: string) {
  const normalizedType = type.toLowerCase();

  if (normalizedType.includes("author-editor")) {
    return "comment-type-author-editor";
  }
  if (normalizedType.includes("review issue")) {
    return "comment-type-review-issue";
  }
  if (normalizedType.includes("program chair")) {
    return "comment-type-program-chair";
  }

  return "comment-type-comment";
}

function countComments(nodes: CommentRecord[]): number {
  return nodes.reduce((total, node) => total + 1 + countComments(node.children), 0);
}

function countCommentTypes(nodes: CommentRecord[], counts = new Map<string, number>()) {
  nodes.forEach((node) => {
    counts.set(node.type, (counts.get(node.type) ?? 0) + 1);
    countCommentTypes(node.children, counts);
  });

  return [...counts.entries()].sort(([leftType], [rightType]) =>
    leftType.localeCompare(rightType, undefined, { sensitivity: "base" })
  );
}

function formatPostCount(count: number) {
  return `${count} ${count === 1 ? "post" : "posts"}`;
}

export const CommentsPanel = memo(function CommentsPanel({ comments, papers = [], totalComments }: CommentsPanelProps) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [expandedPaperIds, setExpandedPaperIds] = useState<Set<string>>(() => new Set());
  const deferredSearch = useDeferredValue(search.trim().toLowerCase());

  const paperById = useMemo(() => new Map(papers.map((paper) => [paper.paperId, paper])), [papers]);

  const commentTypeCounts = useMemo(
    () => new Map(countCommentTypes(comments.flatMap((group) => group.items))),
    [comments]
  );
  const types = useMemo(() => [...commentTypeCounts.keys()], [commentTypeCounts]);
  const availableCommentCount = useMemo(
    () => [...commentTypeCounts.values()].reduce((total, count) => total + count, 0),
    [commentTypeCounts]
  );

  useEffect(() => {
    if (typeFilter !== "all" && !types.includes(typeFilter)) {
      setTypeFilter("all");
    }
  }, [typeFilter, types]);

  const filteredGroups = useMemo<DisplayCommentGroup[]>(
    () =>
      comments
        .map((group) => {
          const paper = paperById.get(group.paperId);
          const items = filterNodes(group.items, {
            search: deferredSearch,
            type: typeFilter
          });
          return {
            ...group,
            displayTitle: (group.paperTitle || "").trim() || `Paper ${group.paperNumber}`,
            overallScoreLabel: paper ? `Overall ${formatScoreSummary(paper.overallAssessment)}` : null,
            items,
            postCount: countComments(items),
            typeBreakdown: countCommentTypes(items)
          };
        })
        .filter((group) => group.items.length > 0),
    [comments, deferredSearch, paperById, typeFilter]
  );

  const isEmptyDataset = comments.length === 0;
  const resolvedTotalComments = totalComments ?? availableCommentCount;
  const metrics: SummaryMetric[] = [
    {
      label: "Papers with posts", icon: <ChatBubbleLeftRightIcon />, tone: "blue",
      value: comments.length, total: comments.length <= papers.length ? papers.length : undefined,
      help: "Assigned papers with at least one post. The other cards count posts and replies. All four totals stay the same when you filter the list."
    },
    {
      label: "Review issues", icon: <FlagIcon />, tone: "amber",
      value: commentTypeCounts.get("Review Issue") ?? 0, total: availableCommentCount
    },
    {
      label: "Confidential", icon: <LockClosedIcon />, tone: "teal",
      value: (commentTypeCounts.get("Author-Editor Confidential") ?? 0) + (commentTypeCounts.get("Confidential Comment") ?? 0),
      total: availableCommentCount,
      help: "Includes both Author-Editor Confidential and Confidential Comment posts."
    },
    {
      label: "Program chairs", icon: <MegaphoneIcon />, tone: "violet",
      value: commentTypeCounts.get("Program Chairs") ?? 0, total: availableCommentCount
    }
  ];

  function togglePaperThread(paperId: string) {
    setExpandedPaperIds((currentIds) => {
      const nextIds = new Set(currentIds);

      if (nextIds.has(paperId)) {
        nextIds.delete(paperId);
      } else {
        nextIds.add(paperId);
      }

      return nextIds;
    });
  }

  return (
    <SummaryPanel summaryLabel="Comments summary" metrics={metrics}>
      <div className="section-header comments-panel-header">
        <div>
          <p className="eyebrow">Exception handling</p>
          <div className="panel-title-row">
            <h2>Comments</h2>
            <span aria-label={`${resolvedTotalComments} comments`} className="title-count-pill">
              {resolvedTotalComments}
            </span>
          </div>
        </div>
        <div className="comments-header-controls">
          <label className="field compact comments-type-field">
            <span className="sr-only">Type</span>
            <select onChange={(event) => setTypeFilter(event.target.value)} value={typeFilter}>
              <option value="all">All types ({availableCommentCount})</option>
              {types.map((type) => (
                <option key={type} value={type}>
                  {type} ({commentTypeCounts.get(type) ?? 0})
                </option>
              ))}
            </select>
          </label>

          <label className="field compact comments-search-field">
            <span className="sr-only">Search</span>
            <input
              aria-label="Search comments"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Paper number, type, or content"
              value={search}
            />
          </label>
        </div>
      </div>

      {isEmptyDataset ? (
        <EmptyState
          title="No comments need attention."
          description="Program Chair comments, confidential comments, and issue reports will appear here when they are available."
        />
      ) : null}

      {!isEmptyDataset && filteredGroups.length === 0 ? (
        <EmptyState
          title="No comments match the current filters."
          description="Try a broader search term or switch back to all comment types."
        />
      ) : null}

      <div className="comment-groups">
        {filteredGroups.map((group) => {
          const expanded = expandedPaperIds.has(group.paperId);

          return (
            <section className="paper-thread" key={group.paperId}>
              <div className="paper-thread-header">
                <div>
                  <p className="eyebrow paper-thread-eyebrow">
                    <span>Paper {group.paperNumber}</span>
                    {group.overallScoreLabel ? (
                      <span className="paper-thread-score-context">{group.overallScoreLabel}</span>
                    ) : null}
                    <span className="paper-thread-breakdown" aria-label="Comment type breakdown">
                      {group.typeBreakdown.map(([type, count]) => (
                        <span
                          className={`paper-thread-breakdown-item ${commentTypeClassName(type)}`}
                          key={type}
                        >
                          {type}: {count}
                        </span>
                      ))}
                    </span>
                  </p>
                  <h3 className="paper-thread-title">
                    <button
                      aria-label={`Paper ${group.paperNumber} ${group.displayTitle} ${formatPostCount(group.postCount)}`}
                      aria-expanded={expanded}
                      className="paper-thread-toggle"
                      onClick={() => togglePaperThread(group.paperId)}
                      type="button"
                    >
                      {group.displayTitle}
                    </button>
                  </h3>
                </div>
                <span className="paper-thread-summary">
                  {expanded ? (
                    <a className="paper-thread-forum-link" href={group.forumUrl} rel="noreferrer" target="_blank">
                      Open forum
                      <ArrowTopRightOnSquareIcon aria-hidden="true" />
                    </a>
                  ) : null}
                  <span>{formatPostCount(group.postCount)}</span>
                  <span aria-hidden="true" className="paper-thread-caret">
                    {expanded ? "↑" : "↓"}
                  </span>
                </span>
              </div>

              {expanded ? (
                <div className="collapsible-shell">
                  <div className="collapsible-inner">
                    <div className="paper-thread-body">
                      <div className="thread-list">
                        {group.items.map((item) => (
                          <CommentThread comment={item} key={item.noteId} />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
    </SummaryPanel>
  );
});
