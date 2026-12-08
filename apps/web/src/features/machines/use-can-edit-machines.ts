import { staff } from "@/app/navigation";
import { useMe } from "@/features/session/use-me";

/**
 * Staff roles create and edit machines; technicians only read (docs/design/machine-detail.svg).
 * The API enforces the same rule (permissions.ts): this only keeps the UI clean.
 */
export const useCanEditMachines = () => {
  const { data } = useMe();
  return data ? (staff as readonly string[]).includes(data.role) : false;
};
