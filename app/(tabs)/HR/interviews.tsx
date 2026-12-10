import ModuleStatusScreen from "@/components/ModuleStatusScreen";

export default function interviewsScreen() {
  return <ModuleStatusScreen title="Interviews" endpoint="/api/hr/interviews" description="Data loaded from the MVC API." />;
}
