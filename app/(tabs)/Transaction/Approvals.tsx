import ModuleStatusScreen from "@/components/ModuleStatusScreen";

export default function ApprovalsScreen() {
  return <ModuleStatusScreen title="Approvals" endpoint="/api/transaction/pending-approvals" description="Data loaded from the MVC API." />;
}
