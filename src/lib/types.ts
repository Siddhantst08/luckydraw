export const MAX_FIELDS = 7;

export type Group = { id: string; name: string; moderator_code: string; created_at: string };
export type Friend = {
  id: string; group_id: string; name: string; nationality: string;
  own_cuisine: string | null; login_code: string; created_at: string;
};
export type Draw = { id: string; group_id: string; name: string; assigned_at: string | null; created_at: string };
/** One wheel of a draw (e.g. "Cuisine", "City", "Movie"). */
export type Field = { id: string; draw_id: string; name: string; allow_duplicates: boolean; exclude_own: boolean; sort: number };
export type DrawOption = { id: string; draw_id: string; field_id: string; label: string; sort: number };
export type FieldOwn = { field_id: string; friend_id: string; value: string };
export type DrawResult = { id: string; draw_id: string; friend_id: string; spun_at: string | null };
export type Pick = { id: string; result_id: string; draw_id: string; field_id: string; option_id: string | null; label: string };

/** Editor/form shapes. `own` is keyed by a friend key (client row key when creating, friend id when editing). */
export type FieldInput = { name: string; allowDuplicates: boolean; excludeOwn: boolean; options: string[]; own: Record<string, string> };
export type DrawInput = { name: string; fields: FieldInput[] };
export type FriendInput = { name: string; nationality: string };
