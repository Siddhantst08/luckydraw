import type { FieldInput } from "./types";

export const blankField = (): FieldInput => ({ name: "", allowDuplicates: false, excludeOwn: false, options: ["", ""], own: {} });
export const TRIP_TEMPLATE = (): FieldInput[] => [
  { name: "Cuisine", allowDuplicates: false, excludeOwn: true, options: ["", ""], own: {} },
  { name: "City", allowDuplicates: true, excludeOwn: false, options: ["", ""], own: {} },
];
