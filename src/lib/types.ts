export type Group = { id: string; name: string; moderator_code: string; created_at: string };
export type Friend = {
  id: string; group_id: string; name: string; nationality: string;
  own_cuisine: string | null; login_code: string; created_at: string;
};
export type Draw = {
  id: string; group_id: string; name: string; exclude_own: boolean;
  assigned_at: string | null; created_at: string;
};
export type DrawOption = { id: string; draw_id: string; kind: "cuisine" | "city"; label: string; sort: number };
export type DrawResult = {
  id: string; draw_id: string; friend_id: string;
  cuisine_option_id: string | null; city_option_id: string | null;
  cuisine: string; city: string; spun_at: string | null;
};
export type DrawInput = { name: string; cuisines: string[]; cities: string[]; excludeOwn: boolean };
export type FriendInput = { name: string; nationality: string; cuisine: string };
