-- =====================================================================
--  OENISCAN — relance automatique de la file d'attente (toutes les 10 min)
--  AVANT DE LANCER : remplace les 2 valeurs en MAJUSCULES ci-dessous.
--   - VOTRE-PROJET : l'identifiant de ton projet (le début de l'URL Supabase)
--   - VOTRE_SECRET_CRON : un mot de passe inventé, le même que le secret
--     CRON_SECRET ajouté dans Edge Functions > Secrets
--  Puis : SQL Editor > New query > coller > Run. Gratuit (pg_cron + pg_net).
-- =====================================================================
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.unschedule('oeniscan-file-attente')
 where exists (select 1 from cron.job where jobname = 'oeniscan-file-attente');

select cron.schedule('oeniscan-file-attente', '*/10 * * * *', $$
  select public.liberer_scans_bloques();
  select net.http_post(
    url     := 'https://oeniscan.supabase.co/functions/v1/analyser',
    headers := '{"Content-Type": "application/json", "x-cron-secret": "VOTRE_SECRET_CRON"}'::jsonb,
    body    := '{"mode": "file"}'::jsonb
  );
$$);

-- Pour vérifier que ça tourne :
--   select * from cron.job_run_details order by start_time desc limit 5;
