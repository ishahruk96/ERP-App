import ModuleStatusScreen from "@/components/ModuleStatusScreen";

export default function IncomeStatementScreen() {
  return <ModuleStatusScreen title="Income Statement" endpoint="/api/report/income-statement" description="Data loaded from the MVC API." />;
}
