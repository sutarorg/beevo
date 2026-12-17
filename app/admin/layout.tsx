import WorkspaceShell from "@/components/workspace/WorkspaceShell";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <WorkspaceShell>{children}</WorkspaceShell>;
}
