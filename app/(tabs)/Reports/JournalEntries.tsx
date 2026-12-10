import ModuleStatusScreen from "@/components/ModuleStatusScreen";

export default function JournalEntriesScreen() {
  return <ModuleStatusScreen title="Journal Entries" endpoint="/api/report/journal-entries" description="Data loaded from the MVC API." />;
}
