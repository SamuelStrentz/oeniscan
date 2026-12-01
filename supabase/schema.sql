-- =====================================================================
--  OENISCAN — schéma de la base centralisée (lot 1)
--  À coller EN ENTIER dans Supabase > SQL Editor > New query, puis « Run ».
--  À n'exécuter qu'une seule fois, sur un projet vide, puis lancer maj-lot3.sql et cron.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------

-- Les testeurs (créés automatiquement à la création d'un compte)
create table public.profils (
  id      uuid primary key references auth.users(id) on delete cascade,
  pseudo  text not null,
  cree_le timestamptz not null default now()
);

-- Une bouteille scannée
create table public.scans (
  id                    bigint generated always as identity primary key,
  auteur                uuid not null default auth.uid() references public.profils(id) on delete cascade,
  statut                text not null default 'brouillon'
                        check (statut in ('brouillon', 'analyse', 'valide', 'erreur')),
  sans_contre_etiquette boolean not null default false,
  texte_brut            jsonb,          -- tout le texte lu, photo par photo
  modele                text,           -- modèle d'IA utilisé
  tokens_entree         int,
  tokens_sortie         int,
  erreur                text,
  cree_le               timestamptz not null default now(),
  analyse_le            timestamptz,
  valide_le             timestamptz
);

-- Les photos d'un scan (1 à 3 par face)
create table public.photos (
  id      bigint generated always as identity primary key,
  scan_id bigint not null references public.scans(id) on delete cascade,
  face    text not null check (face in ('avant', 'arriere')),
  rang    smallint not null check (rang between 1 and 3),
  chemin  text not null,
  unique (scan_id, face, rang)
);

-- LA table d'apprentissage : chaque champ détecté par le moteur,
-- avec ce qu'il a lu, sa confiance, et ce que l'humain a validé ou corrigé.
create table public.detections (
  id              bigint generated always as identity primary key,
  scan_id         bigint not null references public.scans(id) on delete cascade,
  champ           text not null,               -- ex. domaine, millesime, mention_bio…
  valeur_detectee text,                        -- ce que le moteur a lu
  confiance       numeric(3,2),                -- 0.00 à 1.00
  photo_source    text,                        -- avant-1, arriere-2, deduit…
  hors_schema     boolean not null default false, -- true = champ absent de la table vins
  valeur_finale   text,                        -- la valeur après vérification humaine
  statut          text not null default 'a_verifier'
                  check (statut in ('a_verifier', 'valide', 'corrige', 'ajoute')),
  cree_le         timestamptz not null default now(),
  maj_le          timestamptz,
  maj_par         uuid references public.profils(id)
);
create index detections_scan_idx   on public.detections(scan_id);
create index detections_statut_idx on public.detections(statut);

-- La fiche vin validée, au format de la table vins d'Œnoleptica
-- (+ les colonnes vigneron, à plat)
create table public.vins (
  id_vin          bigint generated always as identity primary key,
  scan_id         bigint not null unique references public.scans(id) on delete cascade,
  domaine         text,
  cuvee           text,
  cru             text,
  appellation     text,
  millesime       int,
  couleur         text,
  cepage          text,
  volume_alcool   numeric,
  format          text,
  vigneron_prenom text,
  vigneron_nom    text,
  adresse         text,
  cp              text,
  ville           text,
  departement     text,
  region          text,
  pays            text,
  maj_le          timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. Création automatique du profil à la création d'un compte
-- ---------------------------------------------------------------------
create function public.creer_profil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profils (id, pseudo)
  values (new.id, split_part(new.email, '@', 1))
  on conflict do nothing;
  return new;
end $$;

create trigger nouveau_profil
  after insert on auth.users
  for each row execute function public.creer_profil();

-- Rattrapage si des comptes existaient déjà
insert into public.profils (id, pseudo)
select id, split_part(email, '@', 1) from auth.users
on conflict do nothing;

-- ---------------------------------------------------------------------
-- 3. Sécurité : tout le monde lit tout, chacun ne modifie que ses scans
-- ---------------------------------------------------------------------
create function public.mon_scan(p bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.scans where id = p and auteur = auth.uid())
$$;

alter table public.profils    enable row level security;
alter table public.scans      enable row level security;
alter table public.photos     enable row level security;
alter table public.detections enable row level security;
alter table public.vins       enable row level security;

create policy "lecture"     on public.profils for select to authenticated using (true);
create policy "mon profil"  on public.profils for update to authenticated using (id = auth.uid());

create policy "lecture"     on public.scans for select to authenticated using (true);
create policy "creation"    on public.scans for insert to authenticated with check (auteur = auth.uid());
create policy "modif"       on public.scans for update to authenticated using (auteur = auth.uid());
create policy "suppression" on public.scans for delete to authenticated using (auteur = auth.uid());

create policy "lecture"     on public.photos for select to authenticated using (true);
create policy "creation"    on public.photos for insert to authenticated with check (public.mon_scan(scan_id));
create policy "suppression" on public.photos for delete to authenticated using (public.mon_scan(scan_id));

create policy "lecture"     on public.detections for select to authenticated using (true);
create policy "creation"    on public.detections for insert to authenticated with check (public.mon_scan(scan_id));
create policy "modif"       on public.detections for update to authenticated using (public.mon_scan(scan_id));

create policy "lecture"     on public.vins for select to authenticated using (true);
create policy "creation"    on public.vins for insert to authenticated with check (public.mon_scan(scan_id));
create policy "modif"       on public.vins for update to authenticated using (public.mon_scan(scan_id));

-- ---------------------------------------------------------------------
-- 4. Stockage des photos (bucket privé « etiquettes »)
--    Chemin : <id utilisateur>/<id scan>/<face>-<rang>.jpg
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('etiquettes', 'etiquettes', false)
on conflict do nothing;

create policy "etiquettes lecture" on storage.objects for select to authenticated
  using (bucket_id = 'etiquettes');
create policy "etiquettes envoi" on storage.objects for insert to authenticated
  with check (bucket_id = 'etiquettes' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "etiquettes suppression" on storage.objects for delete to authenticated
  using (bucket_id = 'etiquettes' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------
-- 5. Validation d'un scan (appelée par l'appli)
--    p_champs = [{ "id": 12, "champ": "domaine", "valeur": "...", "hors_schema": false }, …]
--    id absent = champ ajouté à la main.
-- ---------------------------------------------------------------------
create function public.en_nombre(t text) returns numeric
language plpgsql immutable as $$
begin
  return nullif(regexp_replace(replace(t, ',', '.'), '[^0-9.]', '', 'g'), '')::numeric;
exception when others then
  return null;
end $$;

create function public.valider_scan(p_scan bigint, p_champs jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  r jsonb;
  v text;
begin
  if not public.mon_scan(p_scan) then
    raise exception 'Ce scan ne t''appartient pas';
  end if;

  for r in select * from jsonb_array_elements(p_champs) loop
    v := nullif(btrim(r->>'valeur'), '');
    if (r->>'id') is not null then
      update public.detections d
         set valeur_finale = v,
             statut = case
                        when d.valeur_detectee is null then 'ajoute'
                        when v is not distinct from nullif(btrim(d.valeur_detectee), '') then 'valide'
                        else 'corrige'
                      end,
             maj_le = now(),
             maj_par = auth.uid()
       where d.id = (r->>'id')::bigint and d.scan_id = p_scan;
    elsif v is not null then
      insert into public.detections (scan_id, champ, valeur_finale, statut, hors_schema, maj_le, maj_par)
      values (p_scan, lower(btrim(r->>'champ')), v, 'ajoute',
              coalesce((r->>'hors_schema')::boolean, false), now(), auth.uid());
    end if;
  end loop;

  insert into public.vins (scan_id, domaine, cuvee, cru, appellation, millesime, couleur, cepage,
                           volume_alcool, format, vigneron_prenom, vigneron_nom, adresse, cp,
                           ville, departement, region, pays)
  select p_scan,
         max(valeur_finale) filter (where champ = 'domaine'),
         max(valeur_finale) filter (where champ = 'cuvee'),
         max(valeur_finale) filter (where champ = 'cru'),
         max(valeur_finale) filter (where champ = 'appellation'),
         substring(max(valeur_finale) filter (where champ = 'millesime') from '\d{4}')::int,
         max(valeur_finale) filter (where champ = 'couleur'),
         max(valeur_finale) filter (where champ = 'cepage'),
         public.en_nombre(max(valeur_finale) filter (where champ = 'volume_alcool')),
         max(valeur_finale) filter (where champ = 'format'),
         max(valeur_finale) filter (where champ = 'vigneron_prenom'),
         max(valeur_finale) filter (where champ = 'vigneron_nom'),
         max(valeur_finale) filter (where champ = 'adresse'),
         max(valeur_finale) filter (where champ = 'cp'),
         max(valeur_finale) filter (where champ = 'ville'),
         max(valeur_finale) filter (where champ = 'departement'),
         max(valeur_finale) filter (where champ = 'region'),
         max(valeur_finale) filter (where champ = 'pays')
    from public.detections
   where scan_id = p_scan
  on conflict (scan_id) do update set
         domaine = excluded.domaine, cuvee = excluded.cuvee, cru = excluded.cru,
         appellation = excluded.appellation, millesime = excluded.millesime,
         couleur = excluded.couleur, cepage = excluded.cepage,
         volume_alcool = excluded.volume_alcool, format = excluded.format,
         vigneron_prenom = excluded.vigneron_prenom, vigneron_nom = excluded.vigneron_nom,
         adresse = excluded.adresse, cp = excluded.cp, ville = excluded.ville,
         departement = excluded.departement, region = excluded.region,
         pays = excluded.pays, maj_le = now();

  update public.scans
     set statut = 'valide', valide_le = coalesce(valide_le, now())
   where id = p_scan;
end $$;

-- ---------------------------------------------------------------------
-- 6. Statistiques : taux de correction par champ sur les 50 derniers scans validés
-- ---------------------------------------------------------------------
create view public.stats_champs with (security_invoker = on) as
with derniers as (
  select id from public.scans
   where statut = 'valide'
   order by valide_le desc
   limit 50
)
select d.champ,
       count(*) as total,
       count(*) filter (where d.statut in ('corrige', 'ajoute')) as corrections,
       round(100.0 * count(*) filter (where d.statut in ('corrige', 'ajoute')) / count(*), 1) as taux
  from public.detections d
  join derniers on derniers.id = d.scan_id
 where not d.hors_schema
 group by d.champ;

-- ---------------------------------------------------------------------
-- 7. Droits d'accès à l'API (obligatoires sur les projets créés depuis mai 2026)
-- ---------------------------------------------------------------------
grant usage on schema public to authenticated, service_role;

grant select, update                 on public.profils    to authenticated;
grant select, insert, update, delete on public.scans      to authenticated;
grant select, insert, delete         on public.photos     to authenticated;
grant select, insert, update         on public.detections to authenticated;
grant select, insert, update         on public.vins       to authenticated;
grant select                         on public.stats_champs to authenticated;

grant execute on function public.valider_scan(bigint, jsonb) to authenticated;
grant execute on function public.mon_scan(bigint)            to authenticated;
grant execute on function public.en_nombre(text)             to authenticated;

grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
