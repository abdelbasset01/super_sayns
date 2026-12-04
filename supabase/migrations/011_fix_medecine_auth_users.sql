-- =====================================================================
-- Migration 011 : Réparer les comptes auth.users Médecine
-- Corrige "Database error querying schema" (colonnes string NULL +
-- absence d'entrée dans auth.identities)
-- =====================================================================

do $$
declare
  v_acc record;
  v_uid uuid;
begin
  -- Supprimer les profils/utilisateurs incomplets créés par la 010
  delete from public.profiles
   where id in (
     select id from auth.users
      where lower(email) in ('doyen.medecine@demo.dz', 'chef.medecine@demo.dz')
   );

  delete from auth.identities
   where lower(identity_data->>'email') in ('doyen.medecine@demo.dz', 'chef.medecine@demo.dz');

  delete from auth.users
   where lower(email) in ('doyen.medecine@demo.dz', 'chef.medecine@demo.dz');

  for v_acc in
    select * from (values
      ('doyen.medecine@demo.dz', 'Doyen – Faculté de Médecine'),
      ('chef.medecine@demo.dz',  'Chef de Département – Médecine générale')
    ) as t(email, full_name)
  loop
    v_uid := gen_random_uuid();

    insert into auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      confirmation_token,
      recovery_token,
      email_change_token_new,
      email_change,
      email_change_token_current,
      phone_change,
      phone_change_token,
      reauthentication_token,
      raw_app_meta_data,
      raw_user_meta_data,
      is_super_admin,
      created_at,
      updated_at
    ) values (
      '00000000-0000-0000-0000-000000000000',
      v_uid,
      'authenticated',
      'authenticated',
      v_acc.email,
      extensions.crypt('Demo2026!', extensions.gen_salt('bf')),
      now(),
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', v_acc.full_name, 'email', v_acc.email, 'email_verified', true),
      false,
      now(),
      now()
    );

    insert into auth.identities (
      id,
      user_id,
      provider_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    ) values (
      gen_random_uuid(),
      v_uid,
      v_uid::text,
      jsonb_build_object('sub', v_uid::text, 'email', v_acc.email, 'email_verified', true, 'phone_verified', false),
      'email',
      now(),
      now(),
      now()
    );

    perform public.ensure_profile(v_uid, v_acc.email, jsonb_build_object('full_name', v_acc.full_name));
  end loop;
end $$;
