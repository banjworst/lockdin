-- Trigger functions live in the public schema, which the Data API exposes as RPC
-- endpoints. Postgres refuses to run trigger functions outside a trigger, but nobody
-- should be able to call them at all. Triggers keep working: Postgres checks EXECUTE
-- only when a trigger is created, not each time it fires.

revoke execute on function
  public.profiles_before_write(),
  public.groups_before_write(),
  public.groups_add_owner_as_admin(),
  public.group_members_enforce_cap(),
  public.connections_before_write()
from public, anon, authenticated;
