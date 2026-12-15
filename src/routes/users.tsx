import { createFileRoute } from "@tanstack/react-router";
import { UserManagementView } from "@/components/user-management-view";
import { pageHead } from "@/lib/page-head";

export const Route = createFileRoute("/users")({
  head: () =>
    pageHead("User Management", "Manage showroom employees, roles, and module permissions."),
  component: UsersPage,
});

function UsersPage() {
  return <UserManagementView />;
}
