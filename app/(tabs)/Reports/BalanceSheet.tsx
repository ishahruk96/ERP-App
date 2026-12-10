import ModuleStatusScreen from "@/components/ModuleStatusScreen";

export default function BalanceSheetScreen() {
  return <ModuleStatusScreen title="Balance Sheet" endpoint="/api/report/balance-sheet" description="Data loaded from the MVC API." />;
}
