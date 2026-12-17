// S1 Property dashboard (TRD 11.2). Placeholder until the property endpoints exist.
import { useHealth } from "@/api/health";
import { ApiError } from "@/types/apiResponse.type";

export default function PropertyDashboard() {
  const { data, error, isLoading } = useHealth();
  return (
    <main className="p-6">
      <h1 className="text-2xl font-semibold text-brand">Turn Gap Finder</h1>
      {isLoading && <p>Checking API...</p>}
      {data && <p>API {data.status} ({data.service}). Data loaded: {String(data.data_loaded)}</p>}
      {error && (
        <p className="text-failure">
          API unreachable: {error.message}
          {error instanceof ApiError && error.requestId ? ` (request_id ${error.requestId})` : ""}
        </p>
      )}
    </main>
  );
}
