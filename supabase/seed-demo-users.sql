-- Alternative to scripts/seed-demo.mjs when you only have the SQL editor:
-- creates the five demo auth users directly. Put the demo password in v_pw first.
do $$
declare
  v_pw text := ':demo_password';
  r record;
  v_id uuid;
begin
  for r in select * from (values
    ('owner@shiftboard.demo', 'Olena Koval'),
    ('manager@shiftboard.demo', 'Max Bondar'),
    ('worker@shiftboard.demo', 'Wes Hrytsenko'),
    ('ira@shiftboard.demo', 'Ira Melnyk'),
    ('taras@shiftboard.demo', 'Taras Lysenko')
  ) as t(email, full_name)
  loop
    select id into v_id from auth.users where email = r.email;
    if v_id is null then
      v_id := gen_random_uuid();
      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change
      ) values (
        '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', r.email,
        extensions.crypt(v_pw, extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', r.full_name), now(), now(),
        '', '', '', ''
      );
      insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), v_id, v_id::text, 'email',
              jsonb_build_object('sub', v_id::text, 'email', r.email, 'email_verified', true), now(), now(), now());
    else
      update auth.users set encrypted_password = extensions.crypt(v_pw, extensions.gen_salt('bf')) where id = v_id;
    end if;
  end loop;
end $$;

select public.reset_demo();
