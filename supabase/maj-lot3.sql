-- =====================================================================
--  OENISCAN — mise à jour lot 3 : file d'attente + moteur sans IA + banc d'essai
--  À coller EN ENTIER dans Supabase > SQL Editor > New query, puis « Run ».
--  À exécuter une seule fois, après schema.sql (déjà fait chez toi).
-- =====================================================================

-- 1. File d'attente et moteur utilisé ------------------------------------
alter table public.scans add column if not exists moteur text not null default 'ia'
  check (moteur in ('ia', 'local'));
alter table public.scans add column if not exists tentatives int not null default 0;
alter table public.scans add column if not exists prochaine_tentative timestamptz;
alter table public.scans add column if not exists verrou_le timestamptz;

alter table public.scans drop constraint if exists scans_statut_check;
alter table public.scans add constraint scans_statut_check
  check (statut in ('brouillon', 'en_attente', 'en_cours', 'analyse', 'valide', 'erreur'));

create index if not exists scans_file_idx on public.scans (statut, prochaine_tentative);

-- Le moteur sans IA écrit ses résultats depuis le téléphone : il doit pouvoir
-- effacer les anciennes détections d'un de ses scans avant de relire.
drop policy if exists "suppression" on public.detections;
create policy "suppression" on public.detections for delete to authenticated
  using (public.mon_scan(scan_id));
grant delete on public.detections to authenticated;

-- Remet en file les scans bloqués (analyse coupée net, envoi interrompu)
create or replace function public.liberer_scans_bloques() returns void
language sql security definer set search_path = '' as $$
  update public.scans set statut = 'en_attente', verrou_le = null
   where statut = 'en_cours' and verrou_le < now() - interval '5 minutes';
  update public.scans set statut = 'en_attente'
   where statut = 'brouillon' and moteur = 'ia'
     and cree_le < now() - interval '30 minutes'
     and exists (select 1 from public.photos p where p.scan_id = scans.id);
$$;
revoke execute on function public.liberer_scans_bloques() from public, anon, authenticated;

-- Rattrapage : tout ce qui a échoué ou est resté bloqué repart en file
update public.scans s
   set statut = 'en_attente', moteur = 'ia', tentatives = 0,
       prochaine_tentative = null, verrou_le = null, erreur = null
 where s.statut in ('erreur', 'brouillon')
   and exists (select 1 from public.photos p where p.scan_id = s.id);

-- 2. Banc d'essai du moteur sans IA ---------------------------------------
--    Le moteur sans IA relit une bouteille déjà validée et on compare,
--    champ par champ, avec la vérité validée par un humain.
create table if not exists public.evaluations (
  id          bigint generated always as identity primary key,
  scan_id     bigint not null references public.scans(id) on delete cascade,
  version     text not null,                 -- version du moteur sans IA (local-v1…)
  champ       text not null,
  attendu     text,                          -- valeur validée
  lu          text,                          -- valeur lue par le moteur sans IA
  juste       boolean not null,
  evaluateur  uuid not null default auth.uid() references public.profils(id),
  cree_le     timestamptz not null default now(),
  unique (scan_id, version, champ)
);
alter table public.evaluations enable row level security;
create policy "lecture"  on public.evaluations for select to authenticated using (true);
create policy "creation" on public.evaluations for insert to authenticated with check (evaluateur = auth.uid());
create policy "modif"    on public.evaluations for update to authenticated using (true) with check (evaluateur = auth.uid());
grant select, insert, update on public.evaluations to authenticated;
grant all on public.evaluations to service_role;

-- 3. Statistiques, séparées par moteur ------------------------------------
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

create or replace view public.stats_banc with (security_invoker = on) as
select version, champ,
       count(*) as total,
       count(*) filter (where juste) as justes,
       count(distinct scan_id) as nb_scans
  from public.evaluations
 group by version, champ;
grant select on public.stats_banc to authenticated;
