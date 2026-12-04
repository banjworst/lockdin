-- Tests for step 4: username invites, invite links, admin handoff, and empty groups.
-- Run with `npm run test:db` (needs Docker running for the local Supabase stack).
begin;

create extension if not exists pgtap with schema extensions;

select plan(39);

-- Arrange: Ana (admin), Ben, Cleo, Dev, Eli. Ana creates a group.
insert into auth.users (id, email) values
  ('a1000000-0000-0000-0000-000000000001', 'ana@test.dev'),
  ('b1000000-0000-0000-0000-000000000002', 'ben@test.dev'),
  ('c1000000-0000-0000-0000-000000000003', 'cleo@test.dev'),
  ('d1000000-0000-0000-0000-000000000004', 'dev@test.dev'),
  ('e1000000-0000-0000-0000-000000000005', 'eli@test.dev');

insert into public.profiles (id, username, display_name, timezone) values
  ('a1000000-0000-0000-0000-000000000001', 'ana', 'Ana', 'UTC'),
  ('b1000000-0000-0000-0000-000000000002', 'ben', 'Ben', 'UTC'),
  ('c1000000-0000-0000-0000-000000000003', 'cleo', 'Cleo', 'UTC'),
  ('d1000000-0000-0000-0000-000000000004', 'dev', 'Dev', 'UTC'),
  ('e1000000-0000-0000-0000-000000000005', 'eli', 'Eli', 'UTC');

-- Switches the simulated signed-in user. Rolled back with the test.
create function public.test_act_as(user_id uuid) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated')::text,
    true
  );
$$;
grant execute on function public.test_act_as(uuid) to authenticated;

-- Fixed group id makes the tests readable; created as Ana so triggers run normally.
reset role;
insert into public.groups (id, name, timezone, owner_id)
values ('99999999-0000-0000-0000-000000000001', 'Gym Squad', 'UTC', 'a1000000-0000-0000-0000-000000000001');

set local role authenticated;

-- ---- Username invites ---------------------------------------------------------
select public.test_act_as('a1000000-0000-0000-0000-000000000001');

select lives_ok(
  $$ select public.invite_to_group('99999999-0000-0000-0000-000000000001', '  BEN ') $$,
  'an admin can invite by username (case and spaces ignored)'
);

select throws_ok(
  $$ select public.invite_to_group('99999999-0000-0000-0000-000000000001', 'ben') $$,
  'LDDUP', null, 'inviting the same person twice is rejected'
);

select is(
  public.invite_to_group('99999999-0000-0000-0000-000000000001', 'nobody_here'),
  null,
  'inviting an unknown username sends nothing (null, so the attempt still counts toward the rate limit)'
);

select throws_ok(
  $$ select public.invite_to_group('99999999-0000-0000-0000-000000000001', 'ana') $$,
  'LDMEM', null, 'inviting an existing member is rejected'
);

select results_eq(
  $$ select username from public.group_pending_invites('99999999-0000-0000-0000-000000000001') $$,
  $$ values ('ben'::text) $$,
  'an admin can see pending invites by username'
);

select results_eq(
  $$ select username from public.profiles order by username $$,
  $$ values ('ana'::text) $$,
  'inviting someone does not reveal their profile'
);

select public.test_act_as('c1000000-0000-0000-0000-000000000003');

select throws_ok(
  $$ select public.invite_to_group('99999999-0000-0000-0000-000000000001', 'dev') $$,
  'LDPRM', null, 'a non-member cannot invite people'
);

select throws_ok(
  $$ select * from public.group_pending_invites('99999999-0000-0000-0000-000000000001') $$,
  'LDPRM', null, 'a non-member cannot see pending invites'
);

select is_empty(
  $$ select * from public.my_group_invites() $$,
  'someone without invites sees none'
);

select throws_ok(
  $$ select public.accept_group_invite(
       (select id from public.group_invites limit 1)
     ) $$,
  'LDNIV', null, 'nobody can accept an invite meant for someone else'
);

select public.test_act_as('b1000000-0000-0000-0000-000000000002');

select results_eq(
  $$ select group_name, member_count, inviter_display_name from public.my_group_invites() $$,
  $$ values ('Gym Squad'::text, 1, 'Ana'::text) $$,
  'the invitee sees the group name, size, and who invited them'
);

select is_empty($$ select 1 from public.groups $$, 'an invitee cannot see the group itself before joining');

select results_eq(
  $$ select public.accept_group_invite((select invite_id from public.my_group_invites())) $$,
  $$ values ('99999999-0000-0000-0000-000000000001'::uuid) $$,
  'the invitee can accept'
);

select results_eq(
  $$ select role from public.group_members where user_id = 'b1000000-0000-0000-0000-000000000002' $$,
  $$ values ('member'::text) $$,
  'accepting makes them a regular member'
);

select is_empty($$ select * from public.my_group_invites() $$, 'an accepted invite is used up');

-- Declining
select public.test_act_as('a1000000-0000-0000-0000-000000000001');
select from public.invite_to_group('99999999-0000-0000-0000-000000000001', 'cleo');
select public.test_act_as('c1000000-0000-0000-0000-000000000003');

select results_eq(
  $$ delete from public.group_invites returning invitee_id $$,
  $$ values ('c1000000-0000-0000-0000-000000000003'::uuid) $$,
  'the invitee can decline'
);

-- ---- Invite links ---------------------------------------------------------------
select public.test_act_as('b1000000-0000-0000-0000-000000000002');

select throws_ok(
  $$ select public.reset_group_invite_link('99999999-0000-0000-0000-000000000001') $$,
  'LDPRM', null, 'a regular member cannot create an invite link'
);

select public.test_act_as('a1000000-0000-0000-0000-000000000001');

select matches(
  public.reset_group_invite_link('99999999-0000-0000-0000-000000000001'),
  '^[A-Za-z0-9_-]{24}$',
  'an admin can create a 24-character URL-safe invite link'
);

select public.test_act_as('b1000000-0000-0000-0000-000000000002');

select is_empty($$ select token from public.group_invite_links $$, 'regular members cannot read the link token');

select public.test_act_as('c1000000-0000-0000-0000-000000000003');

select is_empty(
  $$ select token from public.group_invite_links $$,
  'an outsider cannot read the link token'
);

reset role;
-- Hand the token to the test users the way a shared link would. Rolled back with the test.
create table public.test_link_token as
  select token from public.group_invite_links where group_id = '99999999-0000-0000-0000-000000000001';
grant select on public.test_link_token to authenticated;
set local role authenticated;
select public.test_act_as('c1000000-0000-0000-0000-000000000003');

select results_eq(
  $$ select group_name, member_count, is_member, is_expired
     from public.preview_group_invite_link((select token from public.test_link_token)) $$,
  $$ values ('Gym Squad'::text, 2, false, false) $$,
  'someone with the link can preview the group before joining'
);

select is_empty(
  $$ select * from public.preview_group_invite_link('not-a-real-token-123456') $$,
  'a bad link previews nothing'
);

select throws_ok(
  $$ select public.join_group_with_link('not-a-real-token-123456') $$,
  'LDTOK', null, 'a bad link cannot be used to join'
);

select results_eq(
  $$ select public.join_group_with_link((select token from public.test_link_token)) $$,
  $$ values ('99999999-0000-0000-0000-000000000001'::uuid) $$,
  'someone with the link can join'
);

-- Expiry: a link lasts 24 hours.
reset role;

select results_eq(
  $$ select expires_at - created_at from public.group_invite_links
     where group_id = '99999999-0000-0000-0000-000000000001' $$,
  $$ values (interval '24 hours') $$,
  'an invite link lasts 24 hours'
);

update public.group_invite_links
set expires_at = now() - interval '1 minute'
where group_id = '99999999-0000-0000-0000-000000000001';

set local role authenticated;
select public.test_act_as('e1000000-0000-0000-0000-000000000005');

select results_eq(
  $$ select is_expired from public.preview_group_invite_link((select token from public.test_link_token)) $$,
  $$ values (true) $$,
  'an expired link previews as expired'
);

select throws_ok(
  $$ select public.join_group_with_link((select token from public.test_link_token)) $$,
  'LDEXP', null, 'an expired link cannot be used to join'
);

select public.test_act_as('a1000000-0000-0000-0000-000000000001');
select from public.reset_group_invite_link('99999999-0000-0000-0000-000000000001');

select results_eq(
  $$ select expires_at > now() + interval '23 hours' from public.group_invite_links
     where group_id = '99999999-0000-0000-0000-000000000001' $$,
  $$ values (true) $$,
  'replacing a link starts a fresh 24 hours'
);

select public.test_act_as('d1000000-0000-0000-0000-000000000004');

select throws_ok(
  $$ select public.join_group_with_link((select token from public.test_link_token)) $$,
  'LDTOK', null, 'replacing the link revokes the old one'
);

-- ---- Admin rules and handoff ------------------------------------------------------
-- Members now, in join order: Ana (admin), Ben, Cleo.
select public.test_act_as('a1000000-0000-0000-0000-000000000001');

select throws_ok(
  $$ update public.group_members set role = 'member'
     where user_id = 'a1000000-0000-0000-0000-000000000001' $$,
  'LDADM', null, 'the only admin cannot demote themselves'
);

select lives_ok(
  $$ delete from public.group_members where user_id = 'a1000000-0000-0000-0000-000000000001' $$,
  'the only admin can still leave'
);

reset role;

select results_eq(
  $$ select user_id, role, admin_handoff_from_name from public.group_members
     where group_id = '99999999-0000-0000-0000-000000000001' and role = 'admin' $$,
  $$ values ('b1000000-0000-0000-0000-000000000002'::uuid, 'admin'::text, 'Ana'::text) $$,
  'when the last admin leaves, the earliest-joined member becomes admin with a notice'
);

set local role authenticated;
select public.test_act_as('b1000000-0000-0000-0000-000000000002');

select lives_ok(
  $$ select public.dismiss_admin_handoff_notice('99999999-0000-0000-0000-000000000001') $$,
  'the new admin can dismiss the notice'
);

select results_eq(
  $$ select admin_handoff_at is null from public.group_members
     where user_id = 'b1000000-0000-0000-0000-000000000002' $$,
  $$ values (true) $$,
  'dismissing clears the notice'
);

-- Account deletion: Ben (now the only admin) deletes his account.
reset role;
delete from auth.users where id = 'b1000000-0000-0000-0000-000000000002';

select results_eq(
  $$ select user_id, role, admin_handoff_at is not null, admin_handoff_from_name
     from public.group_members where group_id = '99999999-0000-0000-0000-000000000001' $$,
  $$ values ('c1000000-0000-0000-0000-000000000003'::uuid, 'admin'::text, true, null::text) $$,
  'when the last admin deletes their account, the next member becomes admin with a notice'
);

select results_eq(
  $$ select count(*)::int from public.groups where id = '99999999-0000-0000-0000-000000000001' $$,
  $$ values (1) $$,
  'the group survives its creator and admins deleting their accounts'
);

-- Last member leaves: the group is deleted.
set local role authenticated;
select public.test_act_as('c1000000-0000-0000-0000-000000000003');
delete from public.group_members where user_id = 'c1000000-0000-0000-0000-000000000003';
reset role;

select is_empty(
  $$ select 1 from public.groups where id = '99999999-0000-0000-0000-000000000001' $$,
  'a group is deleted when its last member leaves'
);

-- Deleting a group as an admin cleans up without handing off.
insert into public.groups (id, name, timezone, owner_id)
values ('99999999-0000-0000-0000-000000000002', 'Run Club', 'UTC', 'd1000000-0000-0000-0000-000000000004');
insert into public.group_members (group_id, user_id)
values ('99999999-0000-0000-0000-000000000002', 'e1000000-0000-0000-0000-000000000005');

set local role authenticated;
select public.test_act_as('e1000000-0000-0000-0000-000000000005');

select is_empty(
  $$ delete from public.groups where id = '99999999-0000-0000-0000-000000000002' returning id $$,
  'a regular member cannot delete the group'
);

select public.test_act_as('d1000000-0000-0000-0000-000000000004');

select results_eq(
  $$ delete from public.groups where id = '99999999-0000-0000-0000-000000000002' returning name $$,
  $$ values ('Run Club'::text) $$,
  'an admin can delete the group, members and all'
);

reset role;
select * from finish();
rollback;
