import ModuleStatusScreen from "@/components/ModuleStatusScreen";

export default function ARAgingScreen() {
  return <ModuleStatusScreen title="AR Aging" endpoint="/api/report/ar-aging" description="Data loaded from the MVC API." />;
}
