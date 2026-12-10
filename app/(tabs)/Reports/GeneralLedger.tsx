import ModuleStatusScreen from "@/components/ModuleStatusScreen";

export default function GeneralLedgerScreen() {
  return <ModuleStatusScreen title="General Ledger" endpoint="/api/report/general-ledger" description="Data loaded from the MVC API." />;
}
