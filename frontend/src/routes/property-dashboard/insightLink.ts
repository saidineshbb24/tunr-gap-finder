/**
 * Insight links come from the API as API paths (TRD 10), e.g.
 * "/properties/BUCK01/turns?neighborhood=Lakeside&step=Flooring". Map them to the screen that shows that view.
 */
export function insightToRoute(link: string, keep: URLSearchParams): string {
  const [path, query = ""] = link.split("?");
  const params = new URLSearchParams(keep);
  new URLSearchParams(query).forEach((v, k) => {
    if (k === "neighborhood" || k === "step") params.append(k, v);
    else params.set(k, v);
  });
  const s = params.toString();
  if (path.endsWith("/resources")) return `/resources${s ? `?${s}` : ""}`;
  return `/${s ? `?${s}` : ""}#turns`;
}
