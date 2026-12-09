import { useSearchParams } from "react-router";

/** The page number from ?page=, 1 when it is missing or not a positive whole number. */
export const usePageParam = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Number(searchParams.get("page"));
  const current = Number.isInteger(page) && page > 0 ? page : 1;
  const setPage = (next: number) => setSearchParams(next > 1 ? { page: String(next) } : {});
  return [current, setPage] as const;
};
