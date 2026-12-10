import ModuleStatusScreen from "@/components/ModuleStatusScreen";

export default function TrialBalanceScreen() {
  return <ModuleStatusScreen title="Trial Balance" endpoint="/api/report/trial-balance" description="Data loaded from the MVC API." />;
}
