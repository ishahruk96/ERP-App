import ModuleStatusScreen from "@/components/ModuleStatusScreen";

export default function AdjustmentsScreen() {
  return <ModuleStatusScreen title="Adjustments" endpoint="/api/transaction/adjustments" description="Data loaded from the MVC API." />;
}
