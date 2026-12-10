import ModuleStatusScreen from "@/components/ModuleStatusScreen";

export default function CashFlowReportScreen() {
  return <ModuleStatusScreen title="Cash Flow Report" endpoint="/api/report/cash-flow" description="Data loaded from the MVC API." />;
}
