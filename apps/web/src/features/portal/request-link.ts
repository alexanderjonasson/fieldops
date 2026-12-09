/** The "Request service" panel, with a machine preselected when it is given. */
export const requestLink = (machineId?: string) =>
  machineId ? `/portal/request?machine=${encodeURIComponent(machineId)}` : "/portal/request";
