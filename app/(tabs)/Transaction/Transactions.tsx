import ModuleStatusScreen from "@/components/ModuleStatusScreen";

export default function TransactionsScreen() {
  return <ModuleStatusScreen title="Transactions" endpoint="/api/transaction" description="Data loaded from the MVC API." />;
}
