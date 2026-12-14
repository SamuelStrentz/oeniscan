-- =====================================================================
--  OENISCAN 1.0 — mise à jour de la base (appli Android, lecture ML Kit)
--  À coller EN ENTIER dans Supabase > SQL Editor > New query, puis « Run ».
--  Sans risque : le script peut être relancé, et il fonctionne que la mise à jour
--  du lot 3 ait été faite ou non. Tes scans, photos et corrections sont conservés.
-- =====================================================================

-- 1. Colonnes de suivi ------------------------------------------------------
alter table public.scans add column if not exists moteur text not null default 'local';
alter table public.scans alter column moteur set default 'local';
alter table public.scans add column if not exists tentatives int not null default 0;
alter table public.scans add column if not exists prochaine_tentative timestamptz;
alter table public.scans add column if not exists verrou_le timestamptz;
alter table public.scans add column if not exists ia_statut text;   -- affinage IA : null = pas demandé

alter table public.scans drop constraint if exists scans_moteur_check;
alter table public.scans add constraint scans_moteur_check check (moteur in ('ia', 'local'));
alter table public.scans drop constraint if exists scans_statut_check;
alter table public.scans add constraint scans_statut_check
  check (statut in ('brouillon', 'en_attente', 'en_cours', 'analyse', 'valide', 'erreur'));
alter table public.scans drop constraint if exists scans_ia_statut_check;
alter table public.scans add constraint scans_ia_statut_check
  check (ia_statut is null or ia_statut in ('en_attente', 'en_cours', 'fait', 'echec', 'annule'));

create index if not exists scans_file_idx on public.scans (auteur, statut, ia_statut, prochaine_tentative);

-- 2. Fin de la file côté serveur (lot 3) : c'est désormais l'appli qui relance ------
do $$
begin
  perform cron.unschedule('oeniscan-file-attente');
exception when others then null;  -- pas de tâche planifiée (ou pg_cron absent) : rien à faire
end $$;
drop function if exists public.liberer_scans_bloques();

-- 3. Le téléphone écrit lui-même ses lectures : droit d'effacer les anciennes ----
drop policy if exists "suppression" on public.detections;
create policy "suppression" on public.detections for delete to authenticated
  using (public.mon_scan(scan_id));
grant delete on public.detections to authenticated;

-- 4. Rattrapage des scans bloqués ----------------------------------------------
--    Ils seront relus par ML Kit à la prochaine ouverture de l'appli, et ceux qui
--    attendaient l'IA garderont leur demande d'affinage.
update public.scans s
   set ia_statut = 'en_attente', tentatives = 0, prochaine_tentative = null
 where s.statut in ('erreur', 'brouillon', 'en_attente', 'en_cours')
   and s.moteur = 'ia' and s.ia_statut is null
   and exists (select 1 from public.photos p where p.scan_id = s.id);
update public.scans s
   set statut = 'en_attente', verrou_le = null, erreur = null
 where s.statut in ('erreur', 'brouillon', 'en_cours')
   and exists (select 1 from public.photos p where p.scan_id = s.id);

-- 5. Banc d'essai du moteur sans IA ---------------------------------------------
create table if not exists public.evaluations (
  id          bigint generated always as identity primary key,
  scan_id     bigint not null references public.scans(id) on delete cascade,
  version     text not null,
  champ       text not null,
  attendu     text,
  lu          text,
  juste       boolean not null,
  evaluateur  uuid not null default auth.uid() references public.profils(id),
  cree_le     timestamptz not null default now(),
  unique (scan_id, version, champ)
);
alter table public.evaluations enable row level security;
drop policy if exists "lecture"  on public.evaluations;
drop policy if exists "creation" on public.evaluations;
drop policy if exists "modif"    on public.evaluations;
create policy "lecture"  on public.evaluations for select to authenticated using (true);
create policy "creation" on public.evaluations for insert to authenticated with check (evaluateur = auth.uid());
create policy "modif"    on public.evaluations for update to authenticated using (true) with check (evaluateur = auth.uid());
grant select, insert, update on public.evaluations to authenticated;
grant all on public.evaluations to service_role;

-- 6. Statistiques ------------------------------------------------------------------
drop view if exists public.stats_champs;
create view public.stats_champs with (security_invoker = on) as
with derniers as (
  select id, moteur,
         row_number() over (partition by moteur order by valide_le desc) as rang
    from public.scans
   where statut = 'valide'
)
select d2.moteur,
       d.champ,
       count(*) as total,
       count(*) filter (where d.statut in ('corrige', 'ajoute')) as corrections,
       round(100.0 * count(*) filter (where d.statut in ('corrige', 'ajoute')) / count(*), 1) as taux
  from public.detections d
  join derniers d2 on d2.id = d.scan_id and d2.rang <= 50
 where not d.hors_schema
 group by d2.moteur, d.champ;
grant select on public.stats_champs to authenticated;

drop view if exists public.stats_banc;
create view public.stats_banc with (security_invoker = on) as
select version, champ,
       count(*) as total,
       count(*) filter (where juste) as justes,
       count(distinct scan_id) as nb_scans
  from public.evaluations
 group by version, champ;
grant select on public.stats_banc to authenticated;

grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
