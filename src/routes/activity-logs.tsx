import { createFileRoute } from "@tanstack/react-router";
import { ActivityLogsView } from "@/components/activity-logs-view";
import { pageHead } from "@/lib/page-head";

export const Route = createFileRoute("/activity-logs")({
  head: () =>
    pageHead(
      "Activity Logs",
      "Monitor immutable server-generated showroom employee activity and audit diffs.",
    ),
  component: ActivityLogsPage,
});

function ActivityLogsPage() {
  return <ActivityLogsView />;
}
