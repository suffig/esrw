-- Datenmodell fuer den Mitgliederbereich.
--
-- Einmal im Supabase-Dashboard unter "SQL Editor" einfuegen und ausfuehren
-- (siehe ANLEITUNG.md, Schritt 10). Kann gefahrlos mehrfach laufen.
--
-- Grundsatz: Jeder Nutzer sieht und aendert ausschliesslich seine eigenen
-- Zeilen. Das erzwingt die Datenbank selbst (Row Level Security), nicht
-- die Webseite - auch wer den anonymen Schluessel aus dem Quelltext kopiert,
-- kommt an fremde Daten nicht heran.

-- ------------------------------------------------------------- Profil

create table if not exists public.profile (
  id            uuid primary key references auth.users (id) on delete cascade,
  slug          text,                       -- Person aus daten.json ("lindquast-rene")
  name          text,
  heimat        text,                       -- Adresse, nur fuer die km-Schaetzung
  heimat_lat    double precision,
  heimat_lon    double precision,
  km_satz       numeric(5,2) not null default 0.30,
  angelegt      timestamptz not null default now(),
  geaendert     timestamptz not null default now()
);

alter table public.profile enable row level security;

drop policy if exists "eigenes Profil lesen"     on public.profile;
drop policy if exists "eigenes Profil anlegen"   on public.profile;
drop policy if exists "eigenes Profil aendern"   on public.profile;
drop policy if exists "eigenes Profil loeschen"  on public.profile;

create policy "eigenes Profil lesen"    on public.profile for select using (auth.uid() = id);
create policy "eigenes Profil anlegen"  on public.profile for insert with check (auth.uid() = id);
create policy "eigenes Profil aendern"  on public.profile for update using (auth.uid() = id);
create policy "eigenes Profil loeschen" on public.profile for delete using (auth.uid() = id);

-- ----------------------------------------------------------- Einsaetze
--
-- Eine Zeile je Spiel und Nutzer: was gefahren wurde, was es gab, was es
-- gekostet hat. Die Spieldaten selbst (Paarung, Halle, ...) werden mit
-- gespeichert, damit die Abrechnung auch dann stimmt, wenn das Spiel spaeter
-- aus daten.json verschwindet.

create table if not exists public.einsaetze (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  kennung       text not null,              -- beginn|paarung, stabil je Spiel
  beginn        timestamptz not null,
  liga          text,
  paarung       text,
  halle         text,
  rolle         text,
  km            numeric(7,1),               -- gefahrene Kilometer, hin und zurueck
  km_satz       numeric(5,2),               -- Satz zum Zeitpunkt der Erfassung
  verguetung    numeric(8,2),               -- erhaltene Spielleitungsgebuehr
  auslagen      numeric(8,2),               -- Parken, Fahrkarte, Sonstiges
  bezahlt       boolean not null default false,
  notiz         text,
  geaendert     timestamptz not null default now(),
  unique (user_id, kennung)
);

create index if not exists einsaetze_user_beginn on public.einsaetze (user_id, beginn desc);

alter table public.einsaetze enable row level security;

drop policy if exists "eigene Einsaetze lesen"    on public.einsaetze;
drop policy if exists "eigene Einsaetze anlegen"  on public.einsaetze;
drop policy if exists "eigene Einsaetze aendern"  on public.einsaetze;
drop policy if exists "eigene Einsaetze loeschen" on public.einsaetze;

create policy "eigene Einsaetze lesen"    on public.einsaetze for select using (auth.uid() = user_id);
create policy "eigene Einsaetze anlegen"  on public.einsaetze for insert with check (auth.uid() = user_id);
create policy "eigene Einsaetze aendern"  on public.einsaetze for update using (auth.uid() = user_id);
create policy "eigene Einsaetze loeschen" on public.einsaetze for delete using (auth.uid() = user_id);

-- --------------------------------------------- Ergaenzungen (Version 2)
--
-- Gefahrlos mehrfach ausfuehrbar: 'add column if not exists'.

-- Kilometermodell je Nutzer und gespeicherte Strecken zu den Hallen
alter table public.profile add column if not exists km_modell   text not null default 'einfach';
alter table public.profile add column if not exists satz_einfach numeric(5,2) not null default 0.38;
alter table public.profile add column if not exists satz_hinrueck numeric(5,2) not null default 0.30;
alter table public.profile add column if not exists strecken    jsonb not null default '{}'::jsonb;

-- Je Spiel: vor Ort ausgefallen (50 %), landesverbandsuebergreifend (Zuschlag)
alter table public.einsaetze add column if not exists ausgefallen   boolean not null default false;
alter table public.einsaetze add column if not exists uebergreifend boolean not null default false;

comment on column public.einsaetze.km is 'einfache Strecke Wohnung -> Halle in km';
comment on column public.profile.strecken is 'Cache: Hallenname -> {km, art, am}';

-- "geaendert" automatisch mitfuehren
create or replace function public.setze_geaendert()
returns trigger language plpgsql as $$
begin
  new.geaendert := now();
  return new;
end $$;

drop trigger if exists profile_geaendert on public.profile;
create trigger profile_geaendert before update on public.profile
  for each row execute function public.setze_geaendert();

drop trigger if exists einsaetze_geaendert on public.einsaetze;
create trigger einsaetze_geaendert before update on public.einsaetze
  for each row execute function public.setze_geaendert();

-- --------------------------------------------- Ergaenzungen (Version 3)
--
-- Tauschboerse, Verfuegbarkeiten, Push-Abos, Belege. Wieder mehrfach
-- ausfuehrbar. Neu ist eine zweite Art von Regel: Zeilen, die ALLE
-- angemeldeten Mitglieder lesen duerfen (Gesuche, Angebote, Sperren) -
-- schreiben darf weiterhin nur, wem die Zeile gehoert.

-- Belege an Auslagen: Liste von Pfaden im Storage-Bucket 'belege'
alter table public.einsaetze add column if not exists belege jsonb not null default '[]'::jsonb;

-- ---- Tauschboerse: Gesuche ------------------------------------------
create table if not exists public.gesuche (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  slug      text not null,               -- wer sucht (Person aus daten.json)
  name      text not null,               -- Anzeigename, Kopie aus dem Profil
  kennung   text not null,               -- beginn|paarung des Spiels
  beginn    timestamptz not null,
  liga      text, paarung text, halle text, rolle text,
  text      text,                        -- freier Hinweis
  status    text not null default 'offen' check (status in ('offen','erledigt')),
  angelegt  timestamptz not null default now(),
  geaendert timestamptz not null default now(),
  unique (user_id, kennung)
);
create index if not exists gesuche_status_beginn on public.gesuche (status, beginn);
alter table public.gesuche enable row level security;
drop policy if exists "Gesuche lesen (alle Mitglieder)" on public.gesuche;
drop policy if exists "eigene Gesuche anlegen"  on public.gesuche;
drop policy if exists "eigene Gesuche aendern"  on public.gesuche;
drop policy if exists "eigene Gesuche loeschen" on public.gesuche;
create policy "Gesuche lesen (alle Mitglieder)" on public.gesuche for select to authenticated using (true);
create policy "eigene Gesuche anlegen"  on public.gesuche for insert with check (auth.uid() = user_id);
create policy "eigene Gesuche aendern"  on public.gesuche for update using (auth.uid() = user_id);
create policy "eigene Gesuche loeschen" on public.gesuche for delete using (auth.uid() = user_id);
drop trigger if exists gesuche_geaendert on public.gesuche;
create trigger gesuche_geaendert before update on public.gesuche
  for each row execute function public.setze_geaendert();

-- ---- Tauschboerse: Angebote ("ich kann") ------------------------------
create table if not exists public.angebote (
  id        uuid primary key default gen_random_uuid(),
  gesuch_id uuid not null references public.gesuche (id) on delete cascade,
  user_id   uuid not null references auth.users (id) on delete cascade,
  slug      text not null,
  name      text not null,
  text      text,
  angelegt  timestamptz not null default now(),
  unique (gesuch_id, user_id)
);
alter table public.angebote enable row level security;
drop policy if exists "Angebote lesen (alle Mitglieder)" on public.angebote;
drop policy if exists "eigene Angebote anlegen"  on public.angebote;
drop policy if exists "eigene Angebote loeschen" on public.angebote;
create policy "Angebote lesen (alle Mitglieder)" on public.angebote for select to authenticated using (true);
create policy "eigene Angebote anlegen"  on public.angebote for insert with check (auth.uid() = user_id);
create policy "eigene Angebote loeschen" on public.angebote for delete using (auth.uid() = user_id);

-- ---- Verfuegbarkeiten -------------------------------------------------
-- 'nein' = nicht verfuegbar, 'gern' = haette gern ein Spiel
create table if not exists public.sperren (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  slug      text not null,
  datum     date not null,
  status    text not null default 'nein' check (status in ('nein','gern')),
  grund     text,
  angelegt  timestamptz not null default now(),
  unique (user_id, datum)
);
create index if not exists sperren_datum on public.sperren (datum);
alter table public.sperren enable row level security;
drop policy if exists "Sperren lesen (alle Mitglieder)" on public.sperren;
drop policy if exists "eigene Sperren anlegen"  on public.sperren;
drop policy if exists "eigene Sperren aendern"  on public.sperren;
drop policy if exists "eigene Sperren loeschen" on public.sperren;
create policy "Sperren lesen (alle Mitglieder)" on public.sperren for select to authenticated using (true);
create policy "eigene Sperren anlegen"  on public.sperren for insert with check (auth.uid() = user_id);
create policy "eigene Sperren aendern"  on public.sperren for update using (auth.uid() = user_id);
create policy "eigene Sperren loeschen" on public.sperren for delete using (auth.uid() = user_id);

-- ---- Push-Abos --------------------------------------------------------
-- Nur der Besitzer sieht seine Zeilen. Der Versand laeuft im GitHub-
-- Workflow mit dem service_role-Schluessel, der die Regeln umgeht - deshalb
-- liegt der ausschliesslich als GitHub-Secret, nie im Browser.
create table if not exists public.push_abos (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  endpoint  text not null unique,
  p256dh    text not null,
  auth      text not null,
  geraet    text,
  angelegt  timestamptz not null default now()
);
alter table public.push_abos enable row level security;
drop policy if exists "eigene Push-Abos lesen"    on public.push_abos;
drop policy if exists "eigene Push-Abos anlegen"  on public.push_abos;
drop policy if exists "eigene Push-Abos aendern"  on public.push_abos;
drop policy if exists "eigene Push-Abos loeschen" on public.push_abos;
create policy "eigene Push-Abos lesen"    on public.push_abos for select using (auth.uid() = user_id);
create policy "eigene Push-Abos anlegen"  on public.push_abos for insert with check (auth.uid() = user_id);
create policy "eigene Push-Abos aendern"  on public.push_abos for update using (auth.uid() = user_id);
create policy "eigene Push-Abos loeschen" on public.push_abos for delete using (auth.uid() = user_id);

-- ---- Belege (Storage) -------------------------------------------------
-- Privater Bucket; jeder darf nur in seinen eigenen Ordner (<user_id>/...)
insert into storage.buckets (id, name, public) values ('belege', 'belege', false)
  on conflict (id) do nothing;
drop policy if exists "eigene Belege lesen"     on storage.objects;
drop policy if exists "eigene Belege hochladen" on storage.objects;
drop policy if exists "eigene Belege loeschen"  on storage.objects;
create policy "eigene Belege lesen" on storage.objects for select
  using (bucket_id = 'belege' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "eigene Belege hochladen" on storage.objects for insert
  with check (bucket_id = 'belege' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "eigene Belege loeschen" on storage.objects for delete
  using (bucket_id = 'belege' and (storage.foldername(name))[1] = auth.uid()::text);

-- ======================================================================
-- v4: Hallen-Wiki, Gespann-Kontakt, Fahrgemeinschaft, private Spielnotizen
-- ======================================================================

-- Hallen-Wiki: Hinweise je Halle (Parken, Kabine, Schluessel). Lesen alle
-- Mitglieder, aendern nur der Verfasser.
create table if not exists public.hallen_notizen (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  slug      text not null,
  name      text not null,
  halle     text not null,
  text      text not null,
  angelegt  timestamptz not null default now(),
  geaendert timestamptz not null default now()
);
create index if not exists hallen_notizen_halle on public.hallen_notizen (halle);
alter table public.hallen_notizen enable row level security;
drop policy if exists "Hallenhinweise lesen (alle Mitglieder)" on public.hallen_notizen;
drop policy if exists "eigene Hallenhinweise anlegen"  on public.hallen_notizen;
drop policy if exists "eigene Hallenhinweise aendern"  on public.hallen_notizen;
drop policy if exists "eigene Hallenhinweise loeschen" on public.hallen_notizen;
create policy "Hallenhinweise lesen (alle Mitglieder)" on public.hallen_notizen for select to authenticated using (true);
create policy "eigene Hallenhinweise anlegen"  on public.hallen_notizen for insert with check (auth.uid() = user_id);
create policy "eigene Hallenhinweise aendern"  on public.hallen_notizen for update using (auth.uid() = user_id);
create policy "eigene Hallenhinweise loeschen" on public.hallen_notizen for delete using (auth.uid() = user_id);
drop trigger if exists hallen_notizen_geaendert on public.hallen_notizen;
create trigger hallen_notizen_geaendert before update on public.hallen_notizen
  for each row execute function public.setze_geaendert();

-- Gespann-Kontakt: freiwillig freigegebene Telefonnummer. Eine Zeile = Opt-in;
-- loeschen = zurueckziehen. Sichtbar fuer alle angemeldeten Mitglieder.
create table if not exists public.kontakte (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  slug      text not null,
  name      text not null,
  telefon   text not null,
  hinweis   text,
  geaendert timestamptz not null default now()
);
alter table public.kontakte enable row level security;
drop policy if exists "Kontakte lesen (alle Mitglieder)" on public.kontakte;
drop policy if exists "eigenen Kontakt anlegen"  on public.kontakte;
drop policy if exists "eigenen Kontakt aendern"  on public.kontakte;
drop policy if exists "eigenen Kontakt loeschen" on public.kontakte;
create policy "Kontakte lesen (alle Mitglieder)" on public.kontakte for select to authenticated using (true);
create policy "eigenen Kontakt anlegen"  on public.kontakte for insert with check (auth.uid() = user_id);
create policy "eigenen Kontakt aendern"  on public.kontakte for update using (auth.uid() = user_id);
create policy "eigenen Kontakt loeschen" on public.kontakte for delete using (auth.uid() = user_id);

-- Fahrgemeinschaft je Spiel: "Ich fahre ab Iserlohn, 2 Plaetze"
create table if not exists public.mitfahrten (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  slug      text not null,
  name      text not null,
  kennung   text not null,
  beginn    timestamptz not null,
  text      text not null,
  angelegt  timestamptz not null default now(),
  unique (user_id, kennung)
);
create index if not exists mitfahrten_kennung on public.mitfahrten (kennung);
alter table public.mitfahrten enable row level security;
drop policy if exists "Mitfahrten lesen (alle Mitglieder)" on public.mitfahrten;
drop policy if exists "eigene Mitfahrten anlegen"  on public.mitfahrten;
drop policy if exists "eigene Mitfahrten aendern"  on public.mitfahrten;
drop policy if exists "eigene Mitfahrten loeschen" on public.mitfahrten;
create policy "Mitfahrten lesen (alle Mitglieder)" on public.mitfahrten for select to authenticated using (true);
create policy "eigene Mitfahrten anlegen"  on public.mitfahrten for insert with check (auth.uid() = user_id);
create policy "eigene Mitfahrten aendern"  on public.mitfahrten for update using (auth.uid() = user_id);
create policy "eigene Mitfahrten loeschen" on public.mitfahrten for delete using (auth.uid() = user_id);

-- Private Spielnotizen: nur der Besitzer
create table if not exists public.spielnotizen (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  kennung   text not null,
  beginn    timestamptz not null,
  liga      text, paarung text, halle text,
  text      text not null,
  geaendert timestamptz not null default now(),
  unique (user_id, kennung)
);
alter table public.spielnotizen enable row level security;
drop policy if exists "eigene Spielnotizen lesen"    on public.spielnotizen;
drop policy if exists "eigene Spielnotizen anlegen"  on public.spielnotizen;
drop policy if exists "eigene Spielnotizen aendern"  on public.spielnotizen;
drop policy if exists "eigene Spielnotizen loeschen" on public.spielnotizen;
create policy "eigene Spielnotizen lesen"    on public.spielnotizen for select using (auth.uid() = user_id);
create policy "eigene Spielnotizen anlegen"  on public.spielnotizen for insert with check (auth.uid() = user_id);
create policy "eigene Spielnotizen aendern"  on public.spielnotizen for update using (auth.uid() = user_id);
create policy "eigene Spielnotizen loeschen" on public.spielnotizen for delete using (auth.uid() = user_id);
drop trigger if exists spielnotizen_geaendert on public.spielnotizen;
create trigger spielnotizen_geaendert before update on public.spielnotizen
  for each row execute function public.setze_geaendert();

-- Erinnerungs-Push (Spieltag, Abfahrt): welche Nachrichten schon raus sind,
-- damit der halbstuendliche Lauf nichts doppelt schickt. Schreibt nur der
-- Workflow (service_role); Mitglieder sehen nur ihre eigenen Zeilen.
create table if not exists public.push_gesendet (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  schluessel text not null,           -- z.B. "spieltag|<kennung>" oder "abfahrt|<kennung>"
  gesendet  timestamptz not null default now(),
  unique (user_id, schluessel)
);
alter table public.push_gesendet enable row level security;
drop policy if exists "eigene Push-Historie lesen" on public.push_gesendet;
create policy "eigene Push-Historie lesen" on public.push_gesendet for select using (auth.uid() = user_id);

-- ======================================================================
-- v5: Freischaltung, Admin, Konto loeschen, Beleg-Limits
-- ======================================================================

-- Neue Konten sind gesperrt, bis der Admin (du) sie freischaltet. Gemeinsame
-- Tabellen (Tauschboerse, Verfuegbarkeit, Hallen-Wiki, Kontakte, Mitfahrten)
-- sehen nur Freigeschaltete. Eigene Daten (Abrechnung, Notizen, Belege)
-- gehen weiterhin sofort.
alter table public.profile add column if not exists freigeschaltet boolean not null default false;
alter table public.profile add column if not exists admin boolean not null default false;
alter table public.profile add column if not exists email text;

-- Hilfsfunktionen fuer die Zugriffsregeln. security definer, damit sie das
-- Profil lesen duerfen, ohne dass die Profil-Regeln selbst im Weg stehen.
create or replace function public.ist_freigeschaltet()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select freigeschaltet or admin from public.profile where id = auth.uid()), false);
$$;
create or replace function public.ist_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select admin from public.profile where id = auth.uid()), false);
$$;
revoke all on function public.ist_freigeschaltet() from public;
revoke all on function public.ist_admin() from public;
grant execute on function public.ist_freigeschaltet() to authenticated;
grant execute on function public.ist_admin() to authenticated;

-- Admin darf alle Profile sehen (Name, E-Mail, Status) und freischalten.
-- Die Spalten admin/freigeschaltet kann ein Nutzer fuer sich selbst nicht
-- setzen: der Trigger unten stellt sie zurueck.
drop policy if exists "Admin liest alle Profile" on public.profile;
drop policy if exists "Admin schaltet frei"     on public.profile;
create policy "Admin liest alle Profile" on public.profile for select using (public.ist_admin());
create policy "Admin schaltet frei"     on public.profile for update using (public.ist_admin());

create or replace function public.profil_schutz()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() ist null im SQL Editor, fuer service_role und in Triggern
  -- aus dem Auth-System - die duerfen alles. Nur echte Nutzer werden gebremst.
  if auth.uid() is not null and not public.ist_admin() then
    -- Normale Nutzer behalten, was der Admin gesetzt hat
    if tg_op = 'UPDATE' then
      new.freigeschaltet := old.freigeschaltet;
      new.admin := old.admin;
    else
      new.freigeschaltet := false;
      new.admin := false;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists profil_schutz on public.profile;
create trigger profil_schutz before insert or update on public.profile
  for each row execute function public.profil_schutz();

-- Gemeinsame Tabellen: lesen und schreiben nur freigeschaltet
drop policy if exists "Gesuche lesen (alle Mitglieder)" on public.gesuche;
create policy "Gesuche lesen (alle Mitglieder)" on public.gesuche for select to authenticated using (public.ist_freigeschaltet());
drop policy if exists "eigene Gesuche anlegen" on public.gesuche;
create policy "eigene Gesuche anlegen" on public.gesuche for insert with check (auth.uid() = user_id and public.ist_freigeschaltet());

drop policy if exists "Angebote lesen (alle Mitglieder)" on public.angebote;
create policy "Angebote lesen (alle Mitglieder)" on public.angebote for select to authenticated using (public.ist_freigeschaltet());
drop policy if exists "eigene Angebote anlegen" on public.angebote;
create policy "eigene Angebote anlegen" on public.angebote for insert with check (auth.uid() = user_id and public.ist_freigeschaltet());

drop policy if exists "Sperren lesen (alle Mitglieder)" on public.sperren;
create policy "Sperren lesen (alle Mitglieder)" on public.sperren for select to authenticated using (public.ist_freigeschaltet());
drop policy if exists "eigene Sperren anlegen" on public.sperren;
create policy "eigene Sperren anlegen" on public.sperren for insert with check (auth.uid() = user_id and public.ist_freigeschaltet());

drop policy if exists "Hallenhinweise lesen (alle Mitglieder)" on public.hallen_notizen;
create policy "Hallenhinweise lesen (alle Mitglieder)" on public.hallen_notizen for select to authenticated using (public.ist_freigeschaltet());
drop policy if exists "eigene Hallenhinweise anlegen" on public.hallen_notizen;
create policy "eigene Hallenhinweise anlegen" on public.hallen_notizen for insert with check (auth.uid() = user_id and public.ist_freigeschaltet());

drop policy if exists "Kontakte lesen (alle Mitglieder)" on public.kontakte;
create policy "Kontakte lesen (alle Mitglieder)" on public.kontakte for select to authenticated using (public.ist_freigeschaltet());
drop policy if exists "eigenen Kontakt anlegen" on public.kontakte;
create policy "eigenen Kontakt anlegen" on public.kontakte for insert with check (auth.uid() = user_id and public.ist_freigeschaltet());

drop policy if exists "Mitfahrten lesen (alle Mitglieder)" on public.mitfahrten;
create policy "Mitfahrten lesen (alle Mitglieder)" on public.mitfahrten for select to authenticated using (public.ist_freigeschaltet());
drop policy if exists "eigene Mitfahrten anlegen" on public.mitfahrten;
create policy "eigene Mitfahrten anlegen" on public.mitfahrten for insert with check (auth.uid() = user_id and public.ist_freigeschaltet());

-- Konto selbst loeschen: entfernt Belege und den Auth-Nutzer; alle Tabellen
-- haengen per "on delete cascade" daran.
create or replace function public.konto_loeschen()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'nicht angemeldet';
  end if;
  delete from storage.objects where bucket_id = 'belege' and (storage.foldername(name))[1] = auth.uid()::text;
  delete from auth.users where id = auth.uid();
end;
$$;
revoke all on function public.konto_loeschen() from public;
grant execute on function public.konto_loeschen() to authenticated;

-- Belege: nur Bilder und PDF, hoechstens 10 MB - serverseitig erzwungen
update storage.buckets
   set file_size_limit = 10485760,
       allowed_mime_types = array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf']
 where id = 'belege';

-- Einmalig: dich selbst zum Admin machen - siehe v6 unten (die Profilzeile
-- entsteht dort automatisch mit dem Konto).

-- ======================================================================
-- v6: Profilzeile entsteht mit dem Konto
-- ======================================================================
-- Bisher gab es die Profilzeile erst, wenn jemand in der App seinen Namen
-- gespeichert hatte - vorher lief das Admin-SQL ins Leere und die Person
-- fehlte in der Freischaltungsliste. Jetzt legt das Auth-System sie an.
create or replace function public.neues_konto()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profile (id, email) values (new.id, new.email)
    on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;
drop trigger if exists konto_angelegt on auth.users;
create trigger konto_angelegt after insert or update of email on auth.users
  for each row execute function public.neues_konto();

-- Bestehende Konten nachtragen (E-Mail mitnehmen)
insert into public.profile (id, email)
  select id, email from auth.users
  on conflict (id) do update set email = excluded.email;

-- ----------------------------------------------------------------------
-- Einmalig: dich selbst zum Admin machen. E-Mail anpassen, ausfuehren.
-- Geht sofort nach der Registrierung, auch ohne Namen in der App.
-- ----------------------------------------------------------------------
-- update public.profile set admin = true, freigeschaltet = true
--  where email = 'deine@adresse.de';
--
-- Pruefen:
-- select email, slug, admin, freigeschaltet from public.profile;

-- ======================================================================
-- v7: Ankuendigungen, Obmann-Adresse, Gesuche automatisch erledigt
-- ======================================================================

-- Ankuendigungen vom Admin an alle Mitglieder (Lehrgang, Regeltest, Sitzung)
create table if not exists public.ankuendigungen (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  name      text not null,
  titel     text not null,
  text      text not null,
  wichtig   boolean not null default false,
  bis       date,                              -- danach ausgeblendet (optional)
  push      boolean not null default false,    -- auch als Push an alle
  push_gesendet timestamptz,                   -- vom Workflow gesetzt
  angelegt  timestamptz not null default now(),
  geaendert timestamptz not null default now()
);
alter table public.ankuendigungen enable row level security;
drop policy if exists "Ankuendigungen lesen"    on public.ankuendigungen;
drop policy if exists "Admin schreibt Ankuendigungen"  on public.ankuendigungen;
drop policy if exists "Admin aendert Ankuendigungen"   on public.ankuendigungen;
drop policy if exists "Admin loescht Ankuendigungen"   on public.ankuendigungen;
create policy "Ankuendigungen lesen" on public.ankuendigungen for select to authenticated using (public.ist_freigeschaltet());
create policy "Admin schreibt Ankuendigungen" on public.ankuendigungen for insert with check (public.ist_admin() and auth.uid() = user_id);
create policy "Admin aendert Ankuendigungen"  on public.ankuendigungen for update using (public.ist_admin());
create policy "Admin loescht Ankuendigungen"  on public.ankuendigungen for delete using (public.ist_admin());
drop trigger if exists ankuendigungen_geaendert on public.ankuendigungen;
create trigger ankuendigungen_geaendert before update on public.ankuendigungen
  for each row execute function public.setze_geaendert();

-- E-Mail des Obmanns fuer die Monatsabrechnung per Mail (je Nutzer, frei)
alter table public.profile add column if not exists obmann_email text;

-- Gesuche: wann erledigt, und ob die Helfer schon benachrichtigt wurden
alter table public.gesuche add column if not exists erledigt_am timestamptz;
alter table public.gesuche add column if not exists gemeldet boolean not null default false;

-- ======================================================================
-- v8: Termine, Tausch vereinbaren
-- ======================================================================

-- Ankuendigungen mit Datum (Lehrgang, Regeltest, Sitzung) - erscheinen auf
-- der Startseite als "Naechste Termine", Push am Vortag
alter table public.ankuendigungen add column if not exists termin date;
alter table public.ankuendigungen add column if not exists erinnert timestamptz;

-- Tauschboerse: ein Angebot annehmen -> "vereinbart", Obmann bekommt Mail
alter table public.gesuche drop constraint if exists gesuche_status_check;
alter table public.gesuche add constraint gesuche_status_check check (status in ('offen','vereinbart','erledigt'));
alter table public.gesuche add column if not exists vereinbart_mit uuid;
alter table public.gesuche add column if not exists vereinbart_name text;
alter table public.gesuche add column if not exists vereinbart_gemeldet boolean not null default false;

-- ======================================================================
-- v9: Gespann-Notizen, Einstellungen im Konto, Test-Push je Geraet
-- ======================================================================

-- Kurze Nachrichten am Spiel, nur fuer das Gespann. Wer dazugehoert, steht
-- in gespann (Slugs aus daten.json, inkl. Verfasser) - die Regel prueft den
-- eigenen Slug aus dem Profil dagegen.
create table if not exists public.spielkommentare (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  slug      text not null,
  name      text not null,
  kennung   text not null,
  beginn    timestamptz not null,
  paarung   text,
  gespann   text[] not null default '{}',
  text      text not null,
  gemeldet  boolean not null default false,
  angelegt  timestamptz not null default now()
);
create index if not exists spielkommentare_kennung on public.spielkommentare (kennung);
alter table public.spielkommentare enable row level security;
create or replace function public.mein_slug()
returns text language sql stable security definer set search_path = public as $$
  select slug from public.profile where id = auth.uid();
$$;
revoke all on function public.mein_slug() from public;
grant execute on function public.mein_slug() to authenticated;
drop policy if exists "Gespann liest Kommentare"  on public.spielkommentare;
drop policy if exists "eigene Kommentare anlegen"  on public.spielkommentare;
drop policy if exists "eigene Kommentare loeschen" on public.spielkommentare;
create policy "Gespann liest Kommentare" on public.spielkommentare for select to authenticated
  using (public.ist_freigeschaltet() and (user_id = auth.uid() or public.mein_slug() = any (gespann)));
create policy "eigene Kommentare anlegen" on public.spielkommentare for insert
  with check (auth.uid() = user_id and public.ist_freigeschaltet());
create policy "eigene Kommentare loeschen" on public.spielkommentare for delete using (auth.uid() = user_id);

-- Einstellungen (Schrift, Farbe, Karten-App, kompakt) im Konto, damit sie
-- auf allen Geraeten gleich sind
alter table public.profile add column if not exists einstellungen jsonb;

-- Test-Push an ein bestimmtes Geraet: die App legt eine Zeile an, der
-- Workflow schickt und loescht sie wieder
create table if not exists public.push_test (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  abo_id    uuid not null references public.push_abos (id) on delete cascade,
  angelegt  timestamptz not null default now()
);
alter table public.push_test enable row level security;
drop policy if exists "eigene Tests anlegen" on public.push_test;
drop policy if exists "eigene Tests lesen"   on public.push_test;
create policy "eigene Tests anlegen" on public.push_test for insert with check (auth.uid() = user_id);
create policy "eigene Tests lesen"   on public.push_test for select using (auth.uid() = user_id);

-- ======================================================================
-- v10: Funktionen an- und abschaltbar (Admin -> Funktionen)
-- ======================================================================
-- Eine Zeile je Funktion; fehlt die Zeile, gilt der Standard aus der App.
-- Lesen darf jeder (auch ohne Login, damit die Leiste unten stimmt),
-- schreiben nur Admins.
create table if not exists public.funktionen (
  schluessel text primary key,
  aktiv      boolean not null default true,
  geaendert  timestamptz not null default now()
);
alter table public.funktionen enable row level security;
drop policy if exists "Funktionen lesen"    on public.funktionen;
drop policy if exists "Admin schaltet"      on public.funktionen;
drop policy if exists "Admin legt an"       on public.funktionen;
create policy "Funktionen lesen" on public.funktionen for select to anon, authenticated using (true);
create policy "Admin schaltet"   on public.funktionen for update to authenticated using (public.ist_admin()) with check (public.ist_admin());
create policy "Admin legt an"    on public.funktionen for insert to authenticated with check (public.ist_admin());
grant select on public.funktionen to anon, authenticated;
grant insert, update on public.funktionen to authenticated;
-- Tauschboerse und Verfuegbarkeit starten abgeschaltet
insert into public.funktionen (schluessel, aktiv) values ('tausch', false), ('frei', false)
  on conflict (schluessel) do nothing;

-- ======================================================================
-- v11: Monatsabschluss in der Abrechnung
-- ======================================================================
-- "abgerechnet" = Monatsabrechnung ist raus (E-Mail), "bezahlt" = Geld da.
-- Der Workflow erinnert am Monatsende an nicht abgeschlossene Spiele.
alter table public.einsaetze add column if not exists abgerechnet boolean not null default false;

-- ======================================================================
-- v12: Spiele vom Admin korrigieren (Halle, Zeit, Hinweis, Absage)
-- ======================================================================
-- Eine Zeile je Spiel (Kennung = Original-Beginn|Paarung wie in der App).
-- Der Workflow liest sie beim Bauen der Kalender, die App sofort.
create table if not exists public.spiel_korrekturen (
  kennung     text primary key,
  halle       text,                       -- Hallenname aus venues.json, null = unveraendert
  beginn      timestamptz,                -- neuer Anstoss, null = unveraendert
  treffpunkt  timestamptz,                -- null = Vorlauf vor dem (neuen) Anstoss
  hinweis     text,
  abgesagt    boolean not null default false,
  von         text,
  geaendert   timestamptz not null default now()
);
alter table public.spiel_korrekturen enable row level security;
drop policy if exists "Korrekturen lesen"   on public.spiel_korrekturen;
drop policy if exists "Admin korrigiert"    on public.spiel_korrekturen;
drop policy if exists "Admin legt an"       on public.spiel_korrekturen;
drop policy if exists "Admin loescht"       on public.spiel_korrekturen;
create policy "Korrekturen lesen" on public.spiel_korrekturen for select to anon, authenticated using (true);
create policy "Admin korrigiert"  on public.spiel_korrekturen for update to authenticated using (public.ist_admin()) with check (public.ist_admin());
create policy "Admin legt an"     on public.spiel_korrekturen for insert to authenticated with check (public.ist_admin());
create policy "Admin loescht"     on public.spiel_korrekturen for delete to authenticated using (public.ist_admin());
grant select on public.spiel_korrekturen to anon, authenticated;
grant insert, update, delete on public.spiel_korrekturen to authenticated;

-- ======================================================================
-- v13: Spiele anlegen, Hallen/Vereine pflegen, Termin-Antworten,
--      offizielle Hallen-Hinweise
-- ======================================================================
-- Spiele, die auf esrw.de fehlen (Freundschaftsspiele, Turniere, Lehrgaenge)
create table if not exists public.spiele_manuell (
  id          uuid primary key default gen_random_uuid(),
  beginn      timestamptz not null,
  treffpunkt  timestamptz,
  liga        text,
  paarung     text not null,
  halle       text,
  hinweis     text,
  besetzung   jsonb not null default '[]',   -- [{"name": "Nachname, Vorname", "rolle": "SR|HSR|LSR"}]
  von         text,
  angelegt    timestamptz not null default now()
);
alter table public.spiele_manuell enable row level security;
drop policy if exists "manuelle Spiele lesen" on public.spiele_manuell;
drop policy if exists "Admin legt Spiele an"  on public.spiele_manuell;
drop policy if exists "Admin aendert Spiele"  on public.spiele_manuell;
drop policy if exists "Admin loescht Spiele"  on public.spiele_manuell;
create policy "manuelle Spiele lesen" on public.spiele_manuell for select to anon, authenticated using (true);
create policy "Admin legt Spiele an"  on public.spiele_manuell for insert to authenticated with check (public.ist_admin());
create policy "Admin aendert Spiele"  on public.spiele_manuell for update to authenticated using (public.ist_admin()) with check (public.ist_admin());
create policy "Admin loescht Spiele"  on public.spiele_manuell for delete to authenticated using (public.ist_admin());

-- Hallen und Vereine, die in venues.json fehlen
create table if not exists public.hallen_extra (
  name      text primary key,
  adresse   text,
  lat       double precision,
  lon       double precision,
  von       text,
  angelegt  timestamptz not null default now()
);
create table if not exists public.vereine_extra (
  verein    text primary key,               -- Vereins- oder Ortsname, wie er auf esrw.de steht
  halle     text not null,                  -- Hallenname (venues.json oder hallen_extra)
  von       text,
  angelegt  timestamptz not null default now()
);
alter table public.hallen_extra  enable row level security;
alter table public.vereine_extra enable row level security;
drop policy if exists "Hallen lesen"        on public.hallen_extra;
drop policy if exists "Admin pflegt Hallen" on public.hallen_extra;
drop policy if exists "Vereine lesen"        on public.vereine_extra;
drop policy if exists "Admin pflegt Vereine" on public.vereine_extra;
create policy "Hallen lesen"        on public.hallen_extra  for select to anon, authenticated using (true);
create policy "Admin pflegt Hallen" on public.hallen_extra  for all to authenticated using (public.ist_admin()) with check (public.ist_admin());
create policy "Vereine lesen"        on public.vereine_extra for select to anon, authenticated using (true);
create policy "Admin pflegt Vereine" on public.vereine_extra for all to authenticated using (public.ist_admin()) with check (public.ist_admin());

-- Zu-/Absagen zu Terminen (Ankuendigungen mit Datum)
create table if not exists public.termin_antworten (
  id               uuid primary key default gen_random_uuid(),
  ankuendigung_id  uuid not null references public.ankuendigungen (id) on delete cascade,
  user_id          uuid not null references auth.users (id) on delete cascade,
  slug             text,
  name             text,
  antwort          text not null check (antwort in ('ja', 'nein')),
  geaendert        timestamptz not null default now(),
  unique (ankuendigung_id, user_id)
);
alter table public.termin_antworten enable row level security;
drop policy if exists "Antworten lesen"    on public.termin_antworten;
drop policy if exists "eigene Antwort"     on public.termin_antworten;
create policy "Antworten lesen" on public.termin_antworten for select to authenticated using (public.ist_freigeschaltet());
create policy "eigene Antwort"  on public.termin_antworten for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id and public.ist_freigeschaltet());

-- Offizielle Hallen-Hinweise: vom Admin markiert, stehen oben und im Kalender
alter table public.hallen_notizen add column if not exists offiziell boolean not null default false;
drop policy if exists "offizielle Hinweise lesen"  on public.hallen_notizen;
drop policy if exists "Admin markiert Hinweise"    on public.hallen_notizen;
drop policy if exists "Admin loescht Hinweise"     on public.hallen_notizen;
create policy "offizielle Hinweise lesen" on public.hallen_notizen for select to anon using (offiziell);
create policy "Admin markiert Hinweise"   on public.hallen_notizen for update to authenticated using (public.ist_admin()) with check (public.ist_admin());
create policy "Admin loescht Hinweise"    on public.hallen_notizen for delete to authenticated using (public.ist_admin());

-- ======================================================================
-- v14: Kilometermodell/Verpflegung in der Abrechnung, private Spiele,
--      Telefonliste, Mitfahrt suchen/bieten, Spiele-Archiv in der DB
-- ======================================================================
alter table public.einsaetze add column if not exists verpflegung numeric(6,2);      -- Verpflegungsmehraufwand je Spiel
alter table public.einsaetze add column if not exists privat boolean not null default false;  -- selbst eingetragen, nur fuer die Abrechnung
alter table public.profile  add column if not exists verpflegung_modus text not null default 'aus';  -- aus | auto | immer
alter table public.mitfahrten add column if not exists art text not null default 'biete';    -- biete | suche

-- Telefonliste des Betreibers (Verbandsliste) - sichtbar fuer freigeschaltete Mitglieder
create table if not exists public.telefonliste (
  slug      text primary key,
  name      text,
  telefon   text not null,
  von       text,
  geaendert timestamptz not null default now()
);
alter table public.telefonliste enable row level security;
drop policy if exists "Telefonliste lesen"  on public.telefonliste;
drop policy if exists "Admin pflegt Liste"  on public.telefonliste;
create policy "Telefonliste lesen" on public.telefonliste for select to authenticated using (public.ist_freigeschaltet());
create policy "Admin pflegt Liste" on public.telefonliste for all to authenticated using (public.ist_admin()) with check (public.ist_admin());

-- Alle Spiele aller Personen, dauerhaft. Der Workflow schreibt sie mit dem
-- Service-Schluessel bei jedem Lauf (Archiv + aktuelles Datenfenster);
-- die App liest je Person daraus, wenn das Archiv der Webseite nicht reicht.
create table if not exists public.spiele_archiv (
  kennung    text primary key,             -- Beginn|Paarung wie in der App
  beginn     timestamptz not null,
  liga       text,
  paarung    text,
  halle      text,
  system     integer,
  besetzung  jsonb not null default '[]',  -- [{"name","slug","rolle"}]
  slugs      text[] not null default '{}',
  saison     text,
  manuell    boolean not null default false,
  stand      timestamptz not null default now()
);
create index if not exists spiele_archiv_slugs on public.spiele_archiv using gin (slugs);
create index if not exists spiele_archiv_beginn on public.spiele_archiv (beginn);
alter table public.spiele_archiv enable row level security;
drop policy if exists "Archiv lesen" on public.spiele_archiv;
create policy "Archiv lesen" on public.spiele_archiv for select to authenticated using (true);

-- ======================================================================
-- v15: Wohnort fuer Fahrgemeinschaften (freiwillig, grob)
-- ======================================================================
-- Nur Ortsname und Lage auf etwa einen Kilometer gerundet - keine Adresse.
-- Jeder traegt sich selbst ein (Einstellungen -> Profil) und kann es
-- jederzeit zuruecknehmen; sichtbar fuer freigeschaltete Mitglieder.
create table if not exists public.wohnorte (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  slug      text not null,
  ort       text,
  lat       double precision not null,
  lon       double precision not null,
  geaendert timestamptz not null default now()
);
alter table public.wohnorte enable row level security;
drop policy if exists "Wohnorte lesen"   on public.wohnorte;
drop policy if exists "eigener Wohnort"  on public.wohnorte;
create policy "Wohnorte lesen"  on public.wohnorte for select to authenticated using (public.ist_freigeschaltet());
create policy "eigener Wohnort" on public.wohnorte for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ======================================================================
-- v16: Mitfahrt-Push
-- ======================================================================
alter table public.mitfahrten add column if not exists gemeldet boolean not null default false;

-- ======================================================================
-- v17: Ankuendigungen an Einzelne oder Gruppen
-- ======================================================================
-- an_slugs leer = alle; sonst sehen nur die genannten (und Admins) die Ankuendigung
alter table public.ankuendigungen add column if not exists an_slugs text[];
drop policy if exists "Ankuendigungen lesen" on public.ankuendigungen;
create policy "Ankuendigungen lesen" on public.ankuendigungen for select to authenticated
  using (public.ist_freigeschaltet() and (an_slugs is null or public.mein_slug() = any (an_slugs) or public.ist_admin()));

-- ======================================================================
-- v18: Aufraeumen - Abrechnung kennt keinen Status mehr
-- ======================================================================
-- "bezahlt"/"abgerechnet" waren dasselbe und werden nicht mehr geschrieben.
-- Wer die alten Werte noch braucht, exportiert vorher die Tabelle.
-- Fassung 351: nur die alte Ja/Nein-Spalte. Seit v41 heisst die
-- Haken-Spalte wieder "bezahlt" (Zeitpunkt); ohne diese Bedingung nahm
-- jedes Einspielen alle Haken mit (siehe v79).
do $$ begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'einsaetze'
                and column_name = 'bezahlt' and data_type = 'boolean') then
    alter table public.einsaetze drop column bezahlt;
  end if;
end $$;
alter table public.einsaetze drop column if exists abgerechnet;
-- Alte Push-Schluessel der Monatsende-Erinnerung (heisst jetzt "steuer|<Jahr>")
delete from public.push_gesendet where schluessel like 'abrechnung|%';

-- ======================================================================
-- v19: Rechnungen (Gebuehrenabrechnung als PDF)
-- ======================================================================
-- Vereinsadressen teilen sich alle Freigeschalteten: wer eine Adresse
-- eintraegt, erspart sie allen anderen. Geaendert wird selten, darum reicht
-- ein Eintrag je Verein.
create table if not exists public.vereine_adressen (
  verein      text primary key,
  name        text,
  strasse     text,
  plz_ort     text,
  angelegt_von uuid references auth.users(id) on delete set null,
  geaendert   timestamptz not null default now()
);
alter table public.vereine_adressen enable row level security;
drop policy if exists "Vereinsadressen lesen"  on public.vereine_adressen;
drop policy if exists "Vereinsadressen pflegen" on public.vereine_adressen;
create policy "Vereinsadressen lesen"   on public.vereine_adressen for select to authenticated using (public.ist_freigeschaltet());
create policy "Vereinsadressen pflegen" on public.vereine_adressen for all    to authenticated using (public.ist_freigeschaltet()) with check (public.ist_freigeschaltet());

-- Geschriebene Rechnungen: nur fuer einen selbst, damit die Nummern
-- fortlaufen und man spaeter nachsehen kann, was wann abgerechnet wurde.
create table if not exists public.rechnungen (
  id         bigserial primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  nummer     text not null,
  datum      date not null default current_date,
  verein     text,
  betrag     numeric(8,2),
  kennungen  text[],
  angelegt   timestamptz not null default now()
);
create index if not exists rechnungen_user_idx on public.rechnungen (user_id, datum desc);
alter table public.rechnungen enable row level security;
drop policy if exists "eigene Rechnungen" on public.rechnungen;
create policy "eigene Rechnungen" on public.rechnungen for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ======================================================================
-- v20: Zugang - was ohne Konto sichtbar ist, und was nicht
-- ======================================================================
-- In der App sind ohne Anmeldung nur noch der Spielplan und die Startseite
-- einer Person zu sehen. Die Anzeige allein schuetzt nichts, darum hier die
-- Regeln dazu. Grundsatz:
--
--   * Ohne Anmeldung (Rolle anon) darf nur gelesen werden, was ohnehin auf
--     esrw.de steht: Schalter der Funktionen, Korrekturen und selbst
--     angelegte Spiele, Hallen und Vereine, offizielle Hallenhinweise.
--   * Angemeldet, aber noch nicht freigeschaltet: nur die eigenen Sachen.
--   * Freigeschaltet: dazu das, was die Gruppe teilt (Tausch, Hallenwiki,
--     Kontakte, Mitfahrten, Wohnorte, Telefonliste, Vereinsadressen).
--
-- Das Spielearchiv war bisher fuer jedes angemeldete Konto vollstaendig
-- lesbar. Jetzt gilt: freigeschaltet sieht alles, wer noch wartet, sieht
-- nur die eigenen Spiele.
drop policy if exists "Archiv lesen" on public.spiele_archiv;
create policy "Archiv lesen" on public.spiele_archiv for select to authenticated
  using (public.ist_freigeschaltet() or public.mein_slug() = any (slugs));

-- Zur Kontrolle: diese Abfrage zeigt, wer was lesen darf. Sollte hier eine
-- Tabelle mit persoenlichen Daten und Rolle "anon" auftauchen, ist etwas
-- falsch.
--
--   select schemaname, tablename, policyname, roles, cmd
--     from pg_policies
--    where schemaname = 'public' and cmd in ('SELECT', 'ALL')
--    order by tablename, policyname;
--
-- Erwartet mit anon: funktionen, spiel_korrekturen, spiele_manuell,
-- hallen_extra, vereine_extra, hallen_notizen (nur offiziell).

-- ======================================================================
-- v21: Tresor - Schluessel fuer die verschluesselten Daten
-- ======================================================================
-- Die Dateien in docs/ (daten.json, archiv.json, protokoll.json, die
-- Saison-Dateien) liegen nur noch als .bin dort: AES-256-GCM. Den
-- Schluessel bekommt die App hier - und diese Tabelle liest nur, wer
-- freigeschaltet ist. Ohne Anmeldung ist an den Daten nichts zu holen,
-- auch nicht ueber die Adresse der Datei.
--
-- Einen Schluessel erzeugen:   python tresor.py --neu
-- Denselben Wert eintragen als GitHub-Secret DATEN_SCHLUESSEL und hier:
create table if not exists public.tresor (
  id         integer primary key default 1,
  schluessel text not null,
  geaendert  timestamptz not null default now(),
  constraint tresor_nur_eine_zeile check (id = 1)
);
alter table public.tresor enable row level security;
drop policy if exists "Tresor lesen"  on public.tresor;
drop policy if exists "Admin pflegt Tresor" on public.tresor;
create policy "Tresor lesen"        on public.tresor for select to authenticated using (public.ist_freigeschaltet());
create policy "Admin pflegt Tresor" on public.tresor for all    to authenticated using (public.ist_admin()) with check (public.ist_admin());

-- insert into public.tresor (id, schluessel) values (1, 'HIER_DER_WERT')
--   on conflict (id) do update set schluessel = excluded.schluessel, geaendert = now();
--
-- Schluessel wechseln: neuen Wert erzeugen, hier eintragen, als Secret
-- hinterlegen - beim naechsten Lauf werden die Dateien damit geschrieben.
-- Die App merkt am fehlgeschlagenen Entschluesseln, dass sie den neuen
-- Schluessel holen muss.

-- ======================================================================
-- v22: Rechnungen merken sich ihre Felder
-- ======================================================================
-- Damit sich dasselbe PDF jederzeit neu bauen laesst, ohne es irgendwo
-- abzulegen: ein paar hundert Zeichen je Rechnung statt einer Datei.
alter table public.rechnungen add column if not exists felder jsonb;

-- ======================================================================
-- v23: "offiziell" bei Hallen-Hinweisen bleibt beim Betreiber
-- ======================================================================
-- Die Aenderungsregel aus v4 ("eigene Hallenhinweise aendern") deckt die
-- ganze Zeile ab - auch die Spalte "offiziell", die erst v13 dazugebracht
-- hat. Mehrere Regeln fuer denselben Befehl gelten mit ODER, die Regel
-- "Admin markiert Hinweise" bremst also niemanden. Damit konnte jedes
-- freigeschaltete Mitglied seinen eigenen Hinweis als offiziell markieren -
-- und offizielle Hinweise darf jeder lesen, auch ohne Anmeldung. Ein
-- Trigger nach dem Muster von profil_schutz haelt die Spalte fest,
-- solange kein Admin schreibt; den Text darf der Verfasser weiter aendern.
create or replace function public.hallennotiz_schutz()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() ist null im SQL Editor und fuer service_role - die duerfen alles
  if auth.uid() is not null and not public.ist_admin() then
    if tg_op = 'UPDATE' then
      new.offiziell := old.offiziell;
    else
      new.offiziell := false;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists hallennotiz_schutz on public.hallen_notizen;
create trigger hallennotiz_schutz before insert or update on public.hallen_notizen
  for each row execute function public.hallennotiz_schutz();

-- ======================================================================
-- v24: Anschriften der Kollegen, geprüfte Vereinsadressen
-- ======================================================================
-- Wer seine Nummer freigibt, darf auch seine Anschrift dazulegen - beides
-- freiwillig, beides jederzeit wieder loeschbar. Die vom Betreiber
-- gepflegte Liste bekommt dasselbe Feld.
alter table public.kontakte     add column if not exists anschrift text;
alter table public.telefonliste add column if not exists anschrift text;

-- Vereinsadressen sind Vorschlaege, bis ein Admin sie geprueft hat.
-- Danach stehen sie fest: aendern und loeschen darf sie nur noch der
-- Betreiber. So kann eine falsche Anschrift nicht stillschweigend eine
-- gepruefte ueberschreiben, und trotzdem kann jeder Kollege eine
-- Anschrift beisteuern.
alter table public.vereine_adressen add column if not exists verifiziert boolean not null default false;
alter table public.vereine_adressen add column if not exists von text;
alter table public.vereine_adressen add column if not exists geprueft_am timestamptz;

drop policy if exists "Vereinsadressen pflegen"  on public.vereine_adressen;
drop policy if exists "Vereinsadressen anlegen"  on public.vereine_adressen;
drop policy if exists "Vereinsadressen aendern"  on public.vereine_adressen;
drop policy if exists "Vereinsadressen loeschen" on public.vereine_adressen;
create policy "Vereinsadressen anlegen"  on public.vereine_adressen for insert to authenticated
  with check (public.ist_freigeschaltet());
create policy "Vereinsadressen aendern"  on public.vereine_adressen for update to authenticated
  using (public.ist_admin() or (public.ist_freigeschaltet() and not verifiziert))
  with check (public.ist_admin() or public.ist_freigeschaltet());
create policy "Vereinsadressen loeschen" on public.vereine_adressen for delete to authenticated
  using (public.ist_admin() or (public.ist_freigeschaltet() and not verifiziert));

-- "verifiziert" setzt nur der Betreiber - wie bei profil_schutz und
-- hallennotiz_schutz haelt ein Trigger die Spalte fest.
create or replace function public.vereinsadresse_schutz()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.ist_admin() then
    if tg_op = 'UPDATE' then
      new.verifiziert := old.verifiziert;
      new.geprueft_am := old.geprueft_am;
    else
      new.verifiziert := false;
      new.geprueft_am := null;
    end if;
  end if;
  new.geaendert := now();
  return new;
end;
$$;
drop trigger if exists vereinsadresse_schutz on public.vereine_adressen;
create trigger vereinsadresse_schutz before insert or update on public.vereine_adressen
  for each row execute function public.vereinsadresse_schutz();

-- ======================================================================
-- v25: Einladungen, ausgefallene Spiele, Konten entfernen
-- ======================================================================
-- Ein Konto kann der Betreiber nicht selbst anlegen - das Passwort gehoert
-- dem Kollegen, und die Einladung per API braeuchte den geheimen
-- service_role-Schluessel, der nicht in die App gehoert. Stattdessen legt
-- er die Einladung vor: Wer sich mit dieser Adresse registriert, ist
-- sofort freigeschaltet und traegt den hinterlegten Namen.
create table if not exists public.einladungen (
  email        text primary key,
  slug         text,
  name         text,
  freischalten boolean not null default true,
  admin        boolean not null default false,
  von          text,
  angelegt     timestamptz not null default now(),
  eingeloest_am timestamptz
);
alter table public.einladungen enable row level security;
drop policy if exists "Admin pflegt Einladungen" on public.einladungen;
create policy "Admin pflegt Einladungen" on public.einladungen for all to authenticated
  using (public.ist_admin()) with check (public.ist_admin());

-- Der Trigger vom Kontoanlegen holt die Einladung ab. Er laeuft als
-- security definer, sieht die Tabelle also auch ohne Regel fuer den neuen
-- Nutzer.
create or replace function public.neues_konto()
returns trigger language plpgsql security definer set search_path = public as $$
declare e public.einladungen%rowtype;
begin
  select * into e from public.einladungen where lower(email) = lower(new.email);
  insert into public.profile (id, email, slug, name, freigeschaltet, admin)
    values (new.id, new.email, e.slug, e.name,
            coalesce(e.freischalten, false), coalesce(e.admin, false))
    on conflict (id) do update set email = excluded.email,
      slug  = coalesce(public.profile.slug, excluded.slug),
      name  = coalesce(public.profile.name, excluded.name),
      freigeschaltet = public.profile.freigeschaltet or excluded.freigeschaltet,
      admin = public.profile.admin or excluded.admin;
  if e.email is not null then
    update public.einladungen set eingeloest_am = now() where email = e.email;
  end if;
  return new;
end;
$$;
drop trigger if exists konto_angelegt on auth.users;
create trigger konto_angelegt after insert or update of email on auth.users
  for each row execute function public.neues_konto();

-- Ein Konto ganz loeschen kann nur das Auth-System (Dashboard). Der
-- Betreiber kann aber die Profilzeile entfernen: damit ist das Konto
-- wieder unbekannt, sieht nichts mehr und taucht als neue Registrierung
-- wieder auf, sobald sich jemand damit anmeldet.
drop policy if exists "Admin entfernt Profile" on public.profile;
create policy "Admin entfernt Profile" on public.profile for delete to authenticated
  using (public.ist_admin() and auth.uid() <> id);

-- Spiele, die auf esrw.de stehen, aber ausgefallen sind: Kollegen melden
-- sie, der Betreiber entscheidet. Geloescht wird nichts - das Spiel
-- bekommt in spiel_korrekturen die Marke "geloescht" und verschwindet
-- damit aus der App.
alter table public.spiel_korrekturen add column if not exists geloescht boolean not null default false;

create table if not exists public.spiel_meldungen (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null references auth.users (id) on delete cascade,
  slug     text,
  name     text,
  kennung  text not null,
  beginn   timestamptz,
  paarung  text,
  grund    text,
  angelegt timestamptz not null default now(),
  unique (user_id, kennung)
);
alter table public.spiel_meldungen enable row level security;
drop policy if exists "Meldungen lesen"    on public.spiel_meldungen;
drop policy if exists "eigene Meldung"     on public.spiel_meldungen;
drop policy if exists "Meldung wegraeumen" on public.spiel_meldungen;
create policy "Meldungen lesen"    on public.spiel_meldungen for select to authenticated
  using (public.ist_freigeschaltet());
create policy "eigene Meldung"     on public.spiel_meldungen for insert to authenticated
  with check (auth.uid() = user_id and public.ist_freigeschaltet());
create policy "Meldung wegraeumen" on public.spiel_meldungen for delete to authenticated
  using (auth.uid() = user_id or public.ist_admin());


-- ======================================================================
-- v26: Namensliste fuer die Registrierung
-- ======================================================================
-- Die Einteilungen liegen verschluesselt, und den Schluessel bekommt nur,
-- wer freigeschaltet ist. Wer sich gerade erst registriert, kann seinen
-- Namen also gar nicht aus den Daten waehlen - und der Betreiber sieht in
-- der Freischaltung nur "(ohne Namen)". Darum diese eine Tabelle: nur
-- Slug und Name, sonst nichts. Dieselben Namen stehen oeffentlich auf
-- esrw.de; Einteilungen, Hallen und Zeiten bleiben im Tresor.
create table if not exists public.personen_liste (
  slug      text primary key,
  name      text not null,
  geaendert timestamptz not null default now()
);
alter table public.personen_liste enable row level security;
drop policy if exists "Namen lesen"       on public.personen_liste;
drop policy if exists "Admin pflegt Namen" on public.personen_liste;
create policy "Namen lesen"        on public.personen_liste for select to anon, authenticated using (true);
create policy "Admin pflegt Namen" on public.personen_liste for all to authenticated
  using (public.ist_admin()) with check (public.ist_admin());


-- ======================================================================
-- v27: Kontoanlegen - Name aus der Registrierung, sichere Schreibweise
-- ======================================================================
-- Ersetzt die Fassung aus v25. Zwei Gruende:
--
-- 1. In "on conflict do update" spricht man die vorhandene Zeile mit dem
--    unqualifizierten Tabellennamen an. "public.profile.slug" ist dort
--    nicht erlaubt - der Trigger waere beim Registrieren gescheitert, und
--    mit ihm die Registrierung. Jetzt: erst anlegen, dann aktualisieren.
-- 2. Den Namen waehlt man schon im Registrierungsformular. Er faehrt als
--    Metadatum am Konto mit (options.data beim signUp) und steht damit in
--    der Freischaltungsliste, auch wenn der Bestaetigungslink auf einem
--    anderen Geraet geoeffnet wird.
--
-- Reihenfolge, wenn mehreres vorliegt: was schon im Profil steht, dann die
-- Einladung des Betreibers, dann die eigene Wahl.
create or replace function public.neues_konto()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  e       public.einladungen%rowtype;
  m_slug  text;
  m_name  text;
begin
  select * into e from public.einladungen where lower(email) = lower(new.email);
  m_slug := nullif(new.raw_user_meta_data ->> 'slug', '');
  m_name := nullif(new.raw_user_meta_data ->> 'name', '');

  insert into public.profile (id, email) values (new.id, new.email)
    on conflict (id) do nothing;

  update public.profile p
     set email          = new.email,
         slug           = coalesce(p.slug, e.slug, m_slug),
         name           = coalesce(p.name, e.name, m_name),
         freigeschaltet = p.freigeschaltet or coalesce(e.freischalten, false),
         admin          = p.admin or coalesce(e.admin, false)
   where p.id = new.id;

  if e.email is not null then
    update public.einladungen set eingeloest_am = now() where email = e.email;
  end if;
  return new;
end;
$$;
drop trigger if exists konto_angelegt on auth.users;
create trigger konto_angelegt after insert or update of email on auth.users
  for each row execute function public.neues_konto();

-- Bestehende Konten ohne Namen nachtragen, soweit eine Einladung vorliegt
-- Nur wo sich wirklich etwas aendert: der Trigger profile_geaendert
-- stempelt jedes update, und die Sicherungsprobe vom 13.12.2026 fand 22
-- Profile ohne Kuerzel, die bei jedem Einspielen "geaendert" wurden.
update public.profile p
   set slug = coalesce(p.slug, e.slug), name = coalesce(p.name, e.name)
  from public.einladungen e
 where lower(e.email) = lower(p.email) and p.slug is null
   and (e.slug is not null or (p.name is null and e.name is not null));


-- ======================================================================
-- v28: Spielzeiten und Modi je Liga
-- ======================================================================
-- Zum Nachschlagen an der Bande: Drittellaengen, Pausen, Verlaengerung,
-- Penaltyschiessen und Besonderheiten je Liga. Lesen darf jeder
-- Angemeldete, pflegen nur der Betreiber. Eine Startfassung liegt als
-- Datei in der App (docs/spielzeiten.json); von dort laesst sie sich im
-- Adminbereich uebernehmen.
create table if not exists public.spielzeiten (
  liga          text primary key,
  gruppe        text,
  spielzeit     text,
  pause         text,
  verlaengerung text,
  penalty       text,
  hinweis       text,
  quelle        text,
  reihenfolge   int  not null default 100,
  geaendert     timestamptz not null default now()
);
alter table public.spielzeiten enable row level security;
drop policy if exists "Spielzeiten lesen"  on public.spielzeiten;
drop policy if exists "Admin pflegt Zeiten" on public.spielzeiten;
create policy "Spielzeiten lesen"   on public.spielzeiten for select to authenticated using (true);
create policy "Admin pflegt Zeiten" on public.spielzeiten for all    to authenticated
  using (public.ist_admin()) with check (public.ist_admin());


-- ======================================================================
-- v29: Profilbild, Rufname, Sichtbarkeit je Angabe
-- ======================================================================
-- Das Bild liegt zweimal: in "profile" die eigene Fassung (nur fuer einen
-- selbst lesbar, bleibt erhalten, auch wenn man es gerade nicht zeigt) und
-- in "kontakte" die Fassung, die die freigeschalteten Kollegen sehen. Die
-- Bilder sind klein gerechnet (128 Pixel, JPEG), darum reicht eine Spalte.
--
-- "telefon" darf jetzt leer sein: wer nur ein Bild oder die Anschrift
-- zeigen moechte, soll dafuer keine Nummer hinterlegen muessen.
alter table public.profile  add column if not exists bild    text;
alter table public.profile  add column if not exists rufname text;
alter table public.kontakte add column if not exists bild    text;
alter table public.kontakte add column if not exists rufname text;
alter table public.kontakte alter column telefon drop not null;


-- ======================================================================
-- v30: Rechnungsdaten in eine eigene Spalte
-- ======================================================================
-- Verein, Schiedsrichternummer, Steuernummer und Nummernkreis lagen bisher
-- in "einstellungen" - demselben Feld, in das die App ihre Anzeige-
-- Einstellungen schreibt. Die App schickte dabei immer das ganze Feld neu,
-- ohne den Abschnitt "rechnung" zu kennen: ein Tipp auf Schriftgroesse
-- oder Farbe hat die Rechnungsdaten geloescht. Deshalb eine eigene Spalte,
-- die nur die Rechnungsmaske beschreibt.
alter table public.profile add column if not exists rechnung jsonb;

-- Einmalig das uebernehmen, was noch da ist.
update public.profile
   set rechnung = einstellungen -> 'rechnung'
 where rechnung is null
   and einstellungen ? 'rechnung';


-- ======================================================================
-- v31: Gespann je Spiel vom Betreiber
-- ======================================================================
-- Steht auf esrw.de das falsche Gespann, kann der Betreiber es in der App
-- aendern. Die Aenderung liegt hier und gewinnt gegen jeden neuen Lauf -
-- solange, bis er auf der Spielseite "Wieder von esrw.de" tippt, was
-- dieses Feld wieder leert.
--
-- Form: [{"name": "Muster, Max", "slug": "muster-max", "rolle": "SR"}, ...]
-- Rolle ist "SR", "HSR" oder "LSR"; ab drei Offiziellen zaehlt sie.
alter table public.spiel_korrekturen add column if not exists besetzung jsonb;


-- ======================================================================
-- v32: Ein Name gehoert genau einem Konto
-- ======================================================================
-- Bisher konnte jeder in seinem Profil einen beliebigen Namen aus der
-- Liste waehlen und ihn spaeter wieder wechseln - auch einen, der schon
-- jemandem gehoert. Damit stimmten Abrechnung und Statistik nicht mehr.
--
-- Ab hier gilt: den Namen waehlt man einmal bei der Registrierung, und
-- danach aendert ihn nur der Betreiber (Admin -> Freischaltung).

-- 1. Doppelte Namen aufloesen. Der aelteste Eintrag behaelt den Namen,
--    die anderen stehen beim Betreiber als "ohne Namen" und werden von
--    Hand zugeordnet.
with doppelt as (
  select id,
         row_number() over (partition by slug order by angelegt nulls last, id) as nr
    from public.profile
   where slug is not null
)
update public.profile p
   set slug = null, name = null
  from doppelt d
 where d.id = p.id and d.nr > 1;

-- 2. Ab jetzt laesst die Datenbank keinen Namen zweimal zu.
create unique index if not exists profile_slug_eindeutig
  on public.profile (slug) where slug is not null;

-- 3. Beim Registrieren nur einen freien Namen uebernehmen. Waere er
--    vergeben, scheiterte sonst die ganze Registrierung am Index.
create or replace function public.neues_konto()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  e       public.einladungen%rowtype;
  m_slug  text;
  m_name  text;
  w_slug  text;
  w_name  text;
begin
  select * into e from public.einladungen where lower(email) = lower(new.email);
  m_slug := nullif(new.raw_user_meta_data ->> 'slug', '');
  m_name := nullif(new.raw_user_meta_data ->> 'name', '');

  insert into public.profile (id, email) values (new.id, new.email)
    on conflict (id) do nothing;

  -- Einladung des Betreibers geht vor der eigenen Wahl
  w_slug := coalesce(e.slug, m_slug);
  w_name := coalesce(e.name, m_name);
  if w_slug is not null and exists (
       select 1 from public.profile x where x.slug = w_slug and x.id <> new.id) then
    w_slug := null; w_name := null;      -- schon vergeben: der Betreiber klaert das
  end if;

  update public.profile p
     set email          = new.email,
         slug           = coalesce(p.slug, w_slug),
         name           = coalesce(p.name, w_name),
         freigeschaltet = p.freigeschaltet or coalesce(e.freischalten, false),
         admin          = p.admin or coalesce(e.admin, false)
   where p.id = new.id;

  if e.email is not null then
    update public.einladungen set eingeloest_am = now() where email = e.email;
  end if;
  return new;
end;
$$;

-- 4. Der Name bleibt, sobald er steht - aendern darf ihn nur der Betreiber.
create or replace function public.profil_schutz()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.ist_admin() then
    if tg_op = 'UPDATE' then
      new.freigeschaltet := old.freigeschaltet;
      new.admin := old.admin;
      -- Einmal gewaehlt, gehoert der Name zum Konto
      if old.slug is not null then
        new.slug := old.slug;
        new.name := old.name;
      end if;
    else
      new.freigeschaltet := false;
      new.admin := false;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists profil_schutz on public.profile;
create trigger profil_schutz before insert or update on public.profile
  for each row execute function public.profil_schutz();


-- ======================================================================
-- v33: Alte Konten auf den Stand neuer bringen, dazu eine Selbstpruefung
-- ======================================================================
-- Wer sich frueh registriert hat, musste seinen Namen noch nicht angeben -
-- er stand danach mit "ohne Namen" in der Freischaltungsliste, und
-- Abrechnung wie Statistik fanden nichts. Seinen Namen kennt die
-- Datenbank aber trotzdem: er steckt in allem, was er seitdem angelegt
-- hat - Gesuchen, Sperrtagen, Mitfahrten, Gespann-Nachrichten,
-- Hallen-Hinweisen, seinem Kontakteintrag, seinem Wohnort, seinen
-- Termin-Antworten. Dieser Abschnitt traegt ihn von dort nach.
--
-- Vorsichtig: nur, wenn ueberall derselbe Name steht und ihn nicht schon
-- ein anderes Konto hat. Bleibt jemand uebrig, ordnet der Betreiber ihn
-- wie bisher von Hand zu (Admin -> Freischaltung -> "Name zuordnen").

-- 1. E-Mail nachtragen, falls sie noch fehlt
insert into public.profile (id, email)
  select id, email from auth.users
  on conflict (id) do update set email = coalesce(public.profile.email, excluded.email);

-- 2. Namen aus den eigenen Eintraegen zurueckholen
with kandidaten as (
            select user_id, slug from public.gesuche          where slug is not null
  union all select user_id, slug from public.sperren          where slug is not null
  union all select user_id, slug from public.mitfahrten       where slug is not null
  union all select user_id, slug from public.spielkommentare  where slug is not null
  union all select user_id, slug from public.hallen_notizen   where slug is not null
  union all select user_id, slug from public.kontakte         where slug is not null
  union all select user_id, slug from public.wohnorte         where slug is not null
  union all select user_id, slug from public.termin_antworten where slug is not null
), eindeutig as (
  select user_id, min(slug) as slug
    from kandidaten
   group by user_id
  having count(distinct slug) = 1
)
update public.profile p
   set slug = e.slug
  from eindeutig e
 where p.id = e.user_id
   and p.slug is null
   and not exists (select 1 from public.profile x where x.slug = e.slug and x.id <> p.id);

-- 3. Schreibweise des Namens aus der Namensliste ergaenzen
update public.profile p
   set name = l.name
  from public.personen_liste l
 where p.slug = l.slug
   and (p.name is null or p.name = '');

-- 4. Der Kontakteintrag fuer die Kollegen zeigt denselben Namen
update public.kontakte k
   set name = p.name
  from public.profile p
 where k.user_id = p.id
   and p.name is not null and p.name <> ''
   and coalesce(k.name, '') <> p.name;

-- 5. In der oeffentlichen Namensliste steht jetzt auch, welcher Name schon
--    zu einem Konto gehoert. Nur das - kein Name, keine Adresse, nichts
--    Persoenliches. Die Registrierung bietet vergebene Namen erst gar
--    nicht mehr an, statt sie stillschweigend zu verwerfen. Gepflegt wird
--    die Spalte vom Betreiber, sobald er die App offen hat.
alter table public.personen_liste add column if not exists vergeben boolean not null default false;

-- ----------------------------------------------------------------------
-- Selbstpruefung. Die drei Abfragen sagen, ob v32 wirklich drin ist -
-- Trigger, Funktion und Index stehen nicht in der Tabellenuebersicht des
-- Dashboards, man sieht sie nur so.
--
-- (a) Trigger am Profil (erwartet: profil_schutz, profile_geaendert):
--     select tgname from pg_trigger
--      where tgrelid = 'public.profile'::regclass and not tgisinternal;
--
-- (b) Beide Funktionen vorhanden (erwartet: 2 Zeilen):
--     select proname from pg_proc
--      where pronamespace = 'public'::regnamespace
--        and proname in ('profil_schutz', 'neues_konto');
--
-- (c) Ein Name nur einmal (erwartet: profile_slug_eindeutig):
--     select indexname from pg_indexes
--      where schemaname = 'public' and tablename = 'profile';
--
-- (d) Wer hat noch keinen Namen? Die ordnest du von Hand zu:
--     select email, slug, name, freigeschaltet from public.profile
--      where slug is null order by angelegt;
-- ----------------------------------------------------------------------


-- ======================================================================
-- v34: Obmann-Konten brauchen keinen Namen
-- ======================================================================
-- Seit v32 gehoert zu jedem Konto ein Name aus der Einteilung. Fuer die
-- Obmaenner stimmt das nicht: sie pfeifen nicht selbst und stehen
-- deshalb in keiner Einteilung. Sie bekommen ein eigenes Kennzeichen und
-- bleiben ohne Namen - in der Freischaltungsliste steht dann "Obmann"
-- statt "ohne Namen", und die App verlangt in ihrem Profil keinen.
--
-- Wer Obmann ist, entscheidet der Betreiber (Admin -> Freischaltung).
-- Bei der Registrierung kann man es angeben; es ist nur ein Vorschlag,
-- geaendert wird es wie "Admin" und "freigeschaltet" nur vom Betreiber.
alter table public.profile add column if not exists obmann boolean not null default false;

-- Der Schutz gilt fuer das neue Kennzeichen genauso: selbst setzen geht
-- nicht, sonst koennte sich jeder der Namenspflicht entziehen.
create or replace function public.profil_schutz()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.ist_admin() then
    if tg_op = 'UPDATE' then
      new.freigeschaltet := old.freigeschaltet;
      new.admin := old.admin;
      new.obmann := old.obmann;
      -- Einmal gewaehlt, gehoert der Name zum Konto
      if old.slug is not null then
        new.slug := old.slug;
        new.name := old.name;
      end if;
    else
      new.freigeschaltet := false;
      new.admin := false;
      new.obmann := false;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists profil_schutz on public.profile;
create trigger profil_schutz before insert or update on public.profile
  for each row execute function public.profil_schutz();

-- Bei der Registrierung mitgeschickt: "obmann" statt eines Namens.
create or replace function public.neues_konto()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  e        public.einladungen%rowtype;
  m_slug   text;
  m_name   text;
  m_obmann boolean;
  w_slug   text;
  w_name   text;
begin
  select * into e from public.einladungen where lower(email) = lower(new.email);
  m_slug   := nullif(new.raw_user_meta_data ->> 'slug', '');
  m_name   := nullif(new.raw_user_meta_data ->> 'name', '');
  m_obmann := coalesce((new.raw_user_meta_data ->> 'obmann')::boolean, false);

  insert into public.profile (id, email) values (new.id, new.email)
    on conflict (id) do nothing;

  -- Einladung des Betreibers geht vor der eigenen Wahl
  w_slug := coalesce(e.slug, m_slug);
  w_name := coalesce(e.name, m_name);
  if w_slug is not null and exists (
       select 1 from public.profile x where x.slug = w_slug and x.id <> new.id) then
    w_slug := null; w_name := null;      -- schon vergeben: der Betreiber klaert das
  end if;

  update public.profile p
     set email          = new.email,
         slug           = coalesce(p.slug, w_slug),
         name           = coalesce(p.name, w_name),
         obmann         = p.obmann or m_obmann,
         freigeschaltet = p.freigeschaltet or coalesce(e.freischalten, false),
         admin          = p.admin or coalesce(e.admin, false)
   where p.id = new.id;

  if e.email is not null then
    update public.einladungen set eingeloest_am = now() where email = e.email;
  end if;
  return new;
end;
$$;
drop trigger if exists konto_angelegt on auth.users;
create trigger konto_angelegt after insert or update of email on auth.users
  for each row execute function public.neues_konto();


-- ======================================================================
-- v35: Kommen die Push-Nachrichten an?
-- ======================================================================
-- Bisher stand das nur im Protokoll des Workflows, und dort schaut
-- niemand nach. push_senden.py schreibt jetzt nach jedem Lauf eine Zeile
-- mit Zahlen - keine Namen, keine Adressen, nur wie viele Geraete
-- angemeldet waren, wie viele Nachrichten rausgingen, wie viele Abos
-- tot waren (App geloescht, Berechtigung entzogen) und wie oft es
-- schiefging. Lesen darf das nur der Betreiber.
--
-- Die Tabelle haelt sich selbst klein: beim Schreiben raeumt der Lauf
-- alles weg, was aelter als 30 Tage ist.
create table if not exists public.push_lauf (
  id        bigserial primary key,
  zeitpunkt timestamptz not null default now(),
  geraete   integer not null default 0,
  gesendet  integer not null default 0,
  tot       integer not null default 0,
  fehler    integer not null default 0,
  hinweis   text
);
create index if not exists push_lauf_zeit on public.push_lauf (zeitpunkt desc);
alter table public.push_lauf enable row level security;
drop policy if exists "Admin liest Push-Laeufe" on public.push_lauf;
create policy "Admin liest Push-Laeufe" on public.push_lauf for select to authenticated
  using (public.ist_admin());


-- ======================================================================
-- v36: Durchsicht der Zugriffsregeln
-- ======================================================================
-- Einmal alle Tabellen gegeneinander gelesen. Vier Stellen waren offen,
-- eine war zu eng. Der Rest ist so, wie er sein soll.

-- 1. Der Namensschutz aus v32 liess sich umgehen: wer seine eigene
--    Profilzeile loescht und neu anlegt, faengt bei "slug is null" an und
--    darf sich dann einen anderen Namen nehmen. Die App loescht das eigene
--    Profil nie - das Konto raeumt konto_loeschen() ab (security definer,
--    loescht in auth.users, der Rest faellt per Kaskade), und Zeilen
--    anderer entfernt der Betreiber. Die Regel braucht es also nicht.
drop policy if exists "eigenes Profil loeschen" on public.profile;

-- 2. Offizielle Hallen-Hinweise blieben fuer ihren Verfasser aenderbar.
--    Der Trigger hielt nur das Haekchen "offiziell" fest, nicht den Text -
--    wer einmal uebernommen wurde, konnte hinterher schreiben, was er
--    wollte, und das stand ohne Anmeldung auf der Hallenseite.
create or replace function public.hallennotiz_schutz()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() ist null im SQL Editor und fuer service_role - die duerfen alles
  if auth.uid() is not null and not public.ist_admin() then
    if tg_op = 'UPDATE' then
      new.offiziell := old.offiziell;
      if old.offiziell then          -- einmal uebernommen, dann fest
        new.text := old.text;
        new.halle := old.halle;
        new.user_id := old.user_id;
      end if;
    else
      new.offiziell := false;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists hallennotiz_schutz on public.hallen_notizen;
create trigger hallennotiz_schutz before insert or update on public.hallen_notizen
  for each row execute function public.hallennotiz_schutz();

-- Aendern darf nur, wer freigeschaltet ist - wie beim Lesen. Loeschen
-- bleibt offen, damit man eigene Hinweise zurueckziehen kann.
drop policy if exists "eigene Hallenhinweise aendern" on public.hallen_notizen;
create policy "eigene Hallenhinweise aendern" on public.hallen_notizen for update
  using (auth.uid() = user_id and public.ist_freigeschaltet());

-- 3. Zu eng: offizielle Hinweise sah nur die Rolle "anon". Ein angemeldetes,
--    noch nicht freigeschaltetes Konto sah damit weniger als ein Besucher
--    ohne Konto.
drop policy if exists "offizielle Hinweise lesen" on public.hallen_notizen;
create policy "offizielle Hinweise lesen" on public.hallen_notizen for select
  to anon, authenticated using (offiziell);

-- 4. Profilbilder: die App rechnet sie auf 128 Pixel und legt sie als
--    data:-URL ab. Die Datenbank erzwang das nicht - man haette eine
--    fremde Adresse eintragen koennen, die dann bei jedem Kollegen
--    nachgeladen wird (und dabei dessen IP-Adresse verraet).
--    "not valid" prueft nur neue Zeilen; die alten sind aus der App und
--    passen ohnehin.
alter table public.kontakte drop constraint if exists kontakte_bild_form;
alter table public.kontakte add constraint kontakte_bild_form
  check (bild is null or (bild like 'data:image/%' and length(bild) < 100000)) not valid;
alter table public.profile drop constraint if exists profile_bild_form;
alter table public.profile add constraint profile_bild_form
  check (bild is null or (bild like 'data:image/%' and length(bild) < 100000)) not valid;
alter table public.kontakte drop constraint if exists kontakte_rufname_laenge;
alter table public.kontakte add constraint kontakte_rufname_laenge
  check (rufname is null or length(rufname) <= 60) not valid;

-- 5. Test-Push: geprueft wurde nur, dass die Zeile einem selbst gehoert,
--    nicht das Geraet. Mit der UUID eines fremden Abos haette man es
--    klingeln lassen koennen.
drop policy if exists "eigene Tests anlegen" on public.push_test;
create policy "eigene Tests anlegen" on public.push_test for insert
  with check (auth.uid() = user_id
    and exists (select 1 from public.push_abos a where a.id = abo_id and a.user_id = auth.uid()));


-- ======================================================================
-- v37: Protokoll der Sicherungen
-- ======================================================================
-- Der Free Plan von Supabase sichert nichts. sicherung.py zieht deshalb
-- einmal am Tag alle Tabellen und legt sie verschluesselt im Repository
-- ab. Damit man in der App sieht, ob das laeuft, schreibt es hier eine
-- Zeile je Lauf - nur Zahlen, keine Inhalte.
create table if not exists public.sicherung_lauf (
  id          bigserial primary key,
  zeitpunkt   timestamptz not null default now(),
  tabellen    int not null default 0,      -- wie viele Tabellen gelesen wurden
  zeilen      int not null default 0,      -- wie viele Zeilen insgesamt
  bytes       bigint not null default 0,   -- Groesse der verschluesselten Datei
  fehler      text                          -- Tabellen, die nicht lesbar waren
);
alter table public.sicherung_lauf enable row level security;
-- Schreiben tut nur der Workflow (service_role, umgeht RLS). Lesen darf
-- nur der Betreiber - sonst stuende dort, wie viele Zeilen jede Tabelle hat.
drop policy if exists "Sicherungslauf lesen" on public.sicherung_lauf;
create policy "Sicherungslauf lesen" on public.sicherung_lauf for select
  using (public.ist_admin());


-- ======================================================================
-- v38: Korrekturen und manuelle Spiele nur noch fuer Freigeschaltete
-- ======================================================================
-- Beide Tabellen waren fuer jeden lesbar, auch ohne Konto - und in ihnen
-- steht mit der Besetzung, wer wann wo pfeift. Das war die letzte
-- Ausnahme von der Tresor-Idee: die Einteilungen selbst liegen in docs/
-- verschluesselt, und den Schluessel gibt es nur fuer Freigeschaltete
-- ("Tresor lesen"). Wer die Korrekturen ohne Konto lesen konnte, bekam
-- also Namen zu sehen, die ihm der Tresor gerade verwehrte.
--
-- Es kostet nichts: ohne Freischaltung laesst sich daten.json.bin nicht
-- oeffnen, der Spielplan ist dann ohnehin leer - eine Korrektur dazu hat
-- niemandem genuetzt. Die Kalender-Dateien bleiben unberuehrt, die baut
-- der Workflow mit dem service_role-Schluessel, der RLS umgeht.
drop policy if exists "Korrekturen lesen" on public.spiel_korrekturen;
create policy "Korrekturen lesen" on public.spiel_korrekturen for select
  to authenticated using (public.ist_freigeschaltet());

drop policy if exists "manuelle Spiele lesen" on public.spiele_manuell;
create policy "manuelle Spiele lesen" on public.spiele_manuell for select
  to authenticated using (public.ist_freigeschaltet());

-- Zur Probe (im SQL-Editor als anon ausfuehrbar machen ist muehsam -
-- einfacher in der App: abmelden, Spielplan bleibt leer, das war vorher
-- schon so):
--   select count(*) from public.spiel_korrekturen;   -- als Admin: Zahl


-- ======================================================================
-- v39: Der Obmann darf mehr als ein SR, aber nicht alles
-- ======================================================================
-- Bisher gab es zwei Stufen: freigeschaltet und Betreiber. Wer einteilt,
-- brauchte fuer jede Korrektur den Betreiber. Jetzt gibt es dazwischen
-- den Obmann - mit Rechten, die der Betreiber je Person ankreuzt.
--
-- Die Trennlinie: der Obmann arbeitet mit den Einteilungen, der
-- Betreiber mit der App und den Konten. Freischaltung, Funktionen,
-- Push-Gesundheit, Speicher und Sicherung bleiben beim Betreiber -
-- das sind Entscheidungen ueber Zugang und Betrieb, nicht ueber Spiele.

alter table public.profile add column if not exists obmann_rechte text[] not null default '{}';
comment on column public.profile.obmann_rechte is
  'Was dieser Obmann darf: korrekturen, spiele, ankuendigungen, stammdaten';

-- Nur wer freigeschaltet und als Obmann gekennzeichnet ist, kann Rechte
-- haben. Der Betreiber darf immer alles - sonst muesste er sich selbst
-- Haekchen setzen.
create or replace function public.obmann_darf(recht text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select p.admin or (p.obmann and (p.freigeschaltet or p.admin) and recht = any(p.obmann_rechte))
      from public.profile p where p.id = auth.uid()), false);
$$;
revoke all on function public.obmann_darf(text) from public;
grant execute on function public.obmann_darf(text) to authenticated;

-- Die Rechte setzt nur der Betreiber - sonst koennte sich jeder selbst
-- zum Obmann machen. Gleiches Muster wie fuer admin und freigeschaltet.
create or replace function public.profil_schutz()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.ist_admin() then
    if tg_op = 'UPDATE' then
      new.freigeschaltet := old.freigeschaltet;
      new.admin := old.admin;
      new.obmann := old.obmann;
      new.obmann_rechte := old.obmann_rechte;
      -- Einmal gewaehlt, gehoert der Name zum Konto
      if old.slug is not null then
        new.slug := old.slug;
        new.name := old.name;
      end if;
    else
      new.freigeschaltet := false;
      new.admin := false;
      new.obmann := false;
      new.obmann_rechte := '{}';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists profil_schutz on public.profile;
create trigger profil_schutz before insert or update on public.profile
  for each row execute function public.profil_schutz();

-- ---- Recht "korrekturen": Einteilungen aendern, auch das Gespann
drop policy if exists "Admin korrigiert"   on public.spiel_korrekturen;
drop policy if exists "Admin legt an"      on public.spiel_korrekturen;
drop policy if exists "Admin loescht"      on public.spiel_korrekturen;
drop policy if exists "Korrektur aendern"  on public.spiel_korrekturen;
drop policy if exists "Korrektur anlegen"  on public.spiel_korrekturen;
drop policy if exists "Korrektur loeschen" on public.spiel_korrekturen;
create policy "Korrektur aendern" on public.spiel_korrekturen for update to authenticated
  using (public.obmann_darf('korrekturen')) with check (public.obmann_darf('korrekturen'));
create policy "Korrektur anlegen" on public.spiel_korrekturen for insert to authenticated
  with check (public.obmann_darf('korrekturen'));
create policy "Korrektur loeschen" on public.spiel_korrekturen for delete to authenticated
  using (public.obmann_darf('korrekturen'));

-- ---- Recht "spiele": Spiele von Hand anlegen, Ausfaelle abarbeiten
drop policy if exists "Admin legt Spiele an"  on public.spiele_manuell;
drop policy if exists "Admin aendert Spiele"  on public.spiele_manuell;
drop policy if exists "Admin loescht Spiele"  on public.spiele_manuell;
drop policy if exists "Spiele anlegen"        on public.spiele_manuell;
drop policy if exists "Spiele aendern"        on public.spiele_manuell;
drop policy if exists "Spiele loeschen"       on public.spiele_manuell;
create policy "Spiele anlegen"  on public.spiele_manuell for insert to authenticated
  with check (public.obmann_darf('spiele'));
create policy "Spiele aendern"  on public.spiele_manuell for update to authenticated
  using (public.obmann_darf('spiele')) with check (public.obmann_darf('spiele'));
create policy "Spiele loeschen" on public.spiele_manuell for delete to authenticated
  using (public.obmann_darf('spiele'));

drop policy if exists "Meldungen lesen"    on public.spiel_meldungen;
drop policy if exists "Meldung wegraeumen" on public.spiel_meldungen;
create policy "Meldungen lesen" on public.spiel_meldungen for select to authenticated
  using (auth.uid() = user_id or public.obmann_darf('spiele'));
create policy "Meldung wegraeumen" on public.spiel_meldungen for delete to authenticated
  using (auth.uid() = user_id or public.obmann_darf('spiele'));

-- ---- Recht "ankuendigungen": Nachrichten und Termine
drop policy if exists "Admin schreibt Ankuendigungen" on public.ankuendigungen;
drop policy if exists "Admin aendert Ankuendigungen"  on public.ankuendigungen;
drop policy if exists "Admin loescht Ankuendigungen"  on public.ankuendigungen;
drop policy if exists "Ankuendigung schreiben" on public.ankuendigungen;
drop policy if exists "Ankuendigung aendern"   on public.ankuendigungen;
drop policy if exists "Ankuendigung loeschen"  on public.ankuendigungen;
create policy "Ankuendigung schreiben" on public.ankuendigungen for insert to authenticated
  with check (public.obmann_darf('ankuendigungen') and auth.uid() = user_id);
create policy "Ankuendigung aendern"   on public.ankuendigungen for update to authenticated
  using (public.obmann_darf('ankuendigungen'));
create policy "Ankuendigung loeschen"  on public.ankuendigungen for delete to authenticated
  using (public.obmann_darf('ankuendigungen'));

-- ---- Recht "stammdaten": Telefonliste, Hallen, Vereine, Spielzeiten
-- Die Regeln heissen noch "Admin pflegt ..." - der Name bleibt, damit
-- diese Datei idempotent bleibt und nichts doppelt entsteht.
drop policy if exists "Admin pflegt Hallen"  on public.hallen_extra;
create policy "Admin pflegt Hallen"  on public.hallen_extra  for all to authenticated
  using (public.obmann_darf('stammdaten')) with check (public.obmann_darf('stammdaten'));
drop policy if exists "Admin pflegt Vereine" on public.vereine_extra;
create policy "Admin pflegt Vereine" on public.vereine_extra for all to authenticated
  using (public.obmann_darf('stammdaten')) with check (public.obmann_darf('stammdaten'));
drop policy if exists "Admin pflegt Liste"   on public.telefonliste;
create policy "Admin pflegt Liste"   on public.telefonliste  for all to authenticated
  using (public.obmann_darf('stammdaten')) with check (public.obmann_darf('stammdaten'));
drop policy if exists "Admin pflegt Zeiten"  on public.spielzeiten;
create policy "Admin pflegt Zeiten"  on public.spielzeiten   for all to authenticated
  using (public.obmann_darf('stammdaten')) with check (public.obmann_darf('stammdaten'));

-- Vereinsadressen sind ein Sonderfall: anlegen darf jeder Freigeschaltete,
-- und was der Betreiber geprueft hat ("verifiziert"), ist danach fest.
-- Hier tritt der Obmann an die Stelle des Betreibers, sonst bleibt alles.
drop policy if exists "Vereinsadressen aendern"  on public.vereine_adressen;
drop policy if exists "Vereinsadressen loeschen" on public.vereine_adressen;
create policy "Vereinsadressen aendern"  on public.vereine_adressen for update to authenticated
  using (public.obmann_darf('stammdaten') or (public.ist_freigeschaltet() and not verifiziert))
  with check (public.obmann_darf('stammdaten') or public.ist_freigeschaltet());
create policy "Vereinsadressen loeschen" on public.vereine_adressen for delete to authenticated
  using (public.obmann_darf('stammdaten') or (public.ist_freigeschaltet() and not verifiziert));

create or replace function public.vereinsadresse_schutz()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.obmann_darf('stammdaten') then
    if tg_op = 'UPDATE' then
      new.verifiziert := old.verifiziert;
      new.geprueft_am := old.geprueft_am;
    else
      new.verifiziert := false;
      new.geprueft_am := null;
    end if;
  end if;
  new.geaendert := now();
  return new;
end;
$$;
drop trigger if exists vereinsadresse_schutz on public.vereine_adressen;
create trigger vereinsadresse_schutz before insert or update on public.vereine_adressen
  for each row execute function public.vereinsadresse_schutz();

-- Offizielle Hallen-Hinweise: das Haekchen setzt jetzt auch ein Obmann
-- mit Stammdaten-Recht. Nach der Uebernahme bleibt der Text fest (v36).
create or replace function public.hallennotiz_schutz()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.obmann_darf('stammdaten') then
    if tg_op = 'UPDATE' then
      new.offiziell := old.offiziell;
      if old.offiziell then
        new.text := old.text;
        new.halle := old.halle;
        new.user_id := old.user_id;
      end if;
    else
      new.offiziell := false;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists hallennotiz_schutz on public.hallen_notizen;
create trigger hallennotiz_schutz before insert or update on public.hallen_notizen
  for each row execute function public.hallennotiz_schutz();

-- Zum Nachsehen: wer darf gerade was?
--   select coalesce(name, email) as wer, admin, obmann, obmann_rechte
--     from public.profile where admin or obmann order by admin desc, name;
-- Rechte setzen (geht auch in der App unter Admin -> Freischaltung):
--   update public.profile
--      set obmann = true, obmann_rechte = '{korrekturen,spiele}'
--    where slug = 'muster-max';


-- ======================================================================
-- v40: Rechte gehoeren zum Konto, nicht zur Rolle
-- ======================================================================
-- v39 haengte die Rechte am Obmann-Kennzeichen. Das war zu eng: auch ein
-- Schiedsrichter, der weiter selbst pfeift, kann etwas uebernehmen - ein
-- Lehrwart die Spielzeiten, ein Beobachter den Blick ins ganze Archiv.
-- Das Kennzeichen "obmann" bedeutet jetzt nur noch, was es urspruenglich
-- hiess: pfeift nicht selbst, braucht keinen Namen. Wer was darf, steht
-- in der Spalte "rechte".
--
-- Bekannte Rechte:
--   korrekturen     Einteilungen aendern, auch das Gespann
--   spiele          Spiele von Hand anlegen, Ausfaelle abarbeiten
--   ankuendigungen  Nachrichten an alle, Termine
--   stammdaten      Telefonliste, Hallen, Vereine, Spielzeiten
--   archiv          alle Spiele aller Kollegen sehen (nur Oberflaeche)
--   freischalten    neue Konten freischalten, Einladungen anlegen
--   funktionen      Funktionen der App an- und ausschalten

do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'profile'
                and column_name = 'obmann_rechte')
     and not exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'profile'
                and column_name = 'rechte') then
    alter table public.profile rename column obmann_rechte to rechte;
  end if;
end $$;
alter table public.profile add column if not exists rechte text[] not null default '{}';
comment on column public.profile.rechte is
  'Zusatzrechte: korrekturen, spiele, ankuendigungen, stammdaten, archiv, freischalten, funktionen';

-- Kein "obmann" mehr in der Bedingung: freigeschaltet reicht, der Rest
-- steht in der Liste. Der Betreiber darf immer alles.
create or replace function public.darf_recht(recht text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select p.admin or ((p.freigeschaltet or p.admin) and recht = any(p.rechte))
      from public.profile p where p.id = auth.uid()), false);
$$;
revoke all on function public.darf_recht(text) from public;
grant execute on function public.darf_recht(text) to authenticated;

-- Der alte Name aus v39 bleibt als Weiterleitung stehen, damit Regeln,
-- die noch darauf zeigen, weiter greifen.
create or replace function public.obmann_darf(recht text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.darf_recht(recht);
$$;
revoke all on function public.obmann_darf(text) from public;
grant execute on function public.obmann_darf(text) to authenticated;

-- Wer freischalten darf, ist deshalb noch lange kein Betreiber: an einer
-- fremden Zeile darf sich NUR "freigeschaltet" bewegen. Name, Anschrift,
-- Rechnungsdaten und die Rechte selbst bleiben, wie sie waren.
create or replace function public.profil_schutz()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  frei_neu boolean;
begin
  if auth.uid() is not null and not public.ist_admin() then
    if tg_op = 'UPDATE' then
      if auth.uid() <> new.id then
        frei_neu := new.freigeschaltet;
        new := old;
        if public.darf_recht('freischalten') then
          new.freigeschaltet := frei_neu;
        end if;
        return new;
      end if;
      new.freigeschaltet := old.freigeschaltet;
      new.admin := old.admin;
      new.obmann := old.obmann;
      new.rechte := old.rechte;
      -- Einmal gewaehlt, gehoert der Name zum Konto
      if old.slug is not null then
        new.slug := old.slug;
        new.name := old.name;
      end if;
    else
      new.freigeschaltet := false;
      new.admin := false;
      new.obmann := false;
      new.rechte := '{}';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists profil_schutz on public.profile;
create trigger profil_schutz before insert or update on public.profile
  for each row execute function public.profil_schutz();

-- ---- Recht "freischalten"
drop policy if exists "Admin liest alle Profile" on public.profile;
drop policy if exists "Admin schaltet frei"     on public.profile;
create policy "Admin liest alle Profile" on public.profile for select
  using (public.ist_admin() or public.darf_recht('freischalten'));
create policy "Admin schaltet frei"     on public.profile for update
  using (public.ist_admin() or public.darf_recht('freischalten'));

drop policy if exists "Admin pflegt Einladungen" on public.einladungen;
create policy "Admin pflegt Einladungen" on public.einladungen for all to authenticated
  using (public.darf_recht('freischalten')) with check (public.darf_recht('freischalten'));

-- ---- Recht "funktionen"
drop policy if exists "Admin schaltet" on public.funktionen;
drop policy if exists "Admin legt an"  on public.funktionen;
create policy "Admin schaltet" on public.funktionen for update to authenticated
  using (public.darf_recht('funktionen')) with check (public.darf_recht('funktionen'));
create policy "Admin legt an"  on public.funktionen for insert to authenticated
  with check (public.darf_recht('funktionen'));

-- "archiv" braucht keine eigene Regel: spiele_archiv ist fuer
-- Freigeschaltete ohnehin ganz lesbar (v23), die App filtert nur auf die
-- eigenen Spiele. Das Recht schaltet diesen Filter ab.

-- In v39 hing "alle Spiele sehen" daran, dass ueberhaupt ein Recht
-- gesetzt war. Jetzt ist es ein eigenes - wer schon eines hatte, behaelt
-- den Blick ins Archiv.
-- Fassung 351: ausgeschaltet. Das lief einmal, als v40 neu war; bei
-- jedem weiteren Einspielen gab es das Recht auch dem wieder, dem der
-- Betreiber es inzwischen genommen hatte.
--   update public.profile
--      set rechte = array_append(rechte, 'archiv')
--    where rechte <> '{}' and not ('archiv' = any(rechte));

-- Zum Nachsehen: wer darf was?
--   select coalesce(name, email) as wer, admin, obmann, rechte
--     from public.profile where admin or obmann or rechte <> '{}'
--    order by admin desc, name;
-- Rechte setzen (geht auch in der App unter Admin -> Freischaltung):
--   update public.profile set rechte = '{korrekturen,archiv}'
--    where slug = 'muster-max';


-- ======================================================================
-- v41: Wann ist ein Spiel abgehakt?
-- ======================================================================
-- Die Abrechnung wusste bisher nur, ob ein Betrag erfasst ist. Was davon
-- schon beim Verein war und was noch aussteht, stand nirgends. Mit der
-- Rechnung ist das Spiel praktisch durch - also setzt die App die Marke
-- beim Erzeugen der Rechnung selbst, und von Hand geht es auch.
alter table public.einsaetze add column if not exists bezahlt timestamptz;
comment on column public.einsaetze.bezahlt is
  'Wann abgehakt. Wird beim Erzeugen einer Rechnung gesetzt, laesst sich von Hand setzen und zuruecknehmen.';

-- Die Rechnung merkt sich ausserdem, was sie erzeugt hat - damit sie am
-- Spiel haengt und sich von dort neu laden laesst (die Spalte "felder"
-- gibt es seit v20, "kennungen" seit v18; hier nur der Vollstaendigkeit
-- halber, falls eine aeltere Datenbank sie noch nicht hat).
alter table public.rechnungen add column if not exists felder jsonb;
alter table public.rechnungen add column if not exists kennungen text[];


-- ======================================================================
-- v42: Zustimmung, bevor die Abrechnung aufgeht
-- ======================================================================
-- Die Abrechnung rechnet Betraege aus und baut ein PDF. Das ist eine
-- Hilfe beim Rechnen, keine Steuerberatung - und wer sie benutzt, soll
-- das einmal gelesen und bestaetigt haben. Der Zeitpunkt wird
-- festgehalten, damit nachvollziehbar ist, wer wann zugestimmt hat.
alter table public.profile add column if not exists abrechnung_ok timestamptz;
alter table public.profile add column if not exists abrechnung_ok_fassung int;
comment on column public.profile.abrechnung_ok is
  'Wann der Hinweis zur Abrechnung bestaetigt wurde (null = noch nicht).';
comment on column public.profile.abrechnung_ok_fassung is
  'Welche Fassung des Textes bestaetigt wurde - aendert sie sich, wird neu gefragt.';

-- Die Spalten gehoeren dem Konto selbst; der Trigger profil_schutz haelt
-- nur admin/obmann/rechte/freigeschaltet fest, diese hier nicht - also
-- kann jeder fuer sich bestaetigen, aber nicht fuer andere.

-- ======================================================================
-- v43: Mindestantrittsstaerken
-- ======================================================================
-- Wie viele Spieler eine Mannschaft mindestens stellen muss, steht in den
-- Bestimmungen "Nachwuchs" des EHV NRW. In der Halle hat die niemand
-- dabei. Dieselbe Bauart wie die Spielzeiten: der Betreiber pflegt sie,
-- lesen darf sie jeder Angemeldete.
create table if not exists public.antrittsstaerken (
  liga          text primary key,
  gruppe        text,                -- "Nachwuchs", "Senioren", ...
  feldspieler   text,                -- "8" oder "8 + Torwart"
  torwart       text,                -- "ja", "nein", "ohne moeglich"
  wartezeit     text,                -- wie lange gewartet wird
  folge         text,                -- was passiert, wenn es nicht reicht
  hinweis       text,
  quelle        text,
  reihenfolge   int  not null default 100,
  geaendert     timestamptz not null default now()
);
alter table public.antrittsstaerken enable row level security;
drop policy if exists "Antrittsstaerken lesen"  on public.antrittsstaerken;
drop policy if exists "Admin pflegt Staerken"   on public.antrittsstaerken;
create policy "Antrittsstaerken lesen" on public.antrittsstaerken for select to authenticated using (true);
create policy "Admin pflegt Staerken"  on public.antrittsstaerken for all    to authenticated
  using (public.darf_recht('stammdaten')) with check (public.darf_recht('stammdaten'));


-- ======================================================================
-- v44: Abo je Saison - die Technik, noch ohne Bezahlung
-- ======================================================================
-- Vorbereitung, nichts weiter: die App sperrt damit noch nichts. Es gibt
-- nur eine Stelle, an der steht, bis wann ein Konto bezahlt hat, und der
-- Betreiber kann das von Hand setzen. Erst wenn ein Zahlungsanbieter
-- dranhaengt (und die rechtlichen Sachen stehen - AGB, Widerruf,
-- Impressum, Datenschutz), wird daraus ein echtes Abo.
--
-- Wichtig fuer spaeter: eine Zahlung darf NIE aus der App heraus
-- eingetragen werden koennen. Der Zahlungsanbieter meldet sie an einen
-- Server (Webhook), der mit dem service_role-Schluessel schreibt. Darum
-- darf hier niemand ausser dem Betreiber schreiben.
create table if not exists public.abo (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  saison      text,                        -- "2026/27"
  bezahlt_bis date,                        -- bis wann freigeschaltet
  betrag      numeric(8,2),
  quelle      text,                        -- "von Hand", spaeter z.B. "stripe"
  referenz    text,                        -- Beleg-/Vorgangsnummer des Anbieters
  hinweis     text,
  angelegt    timestamptz not null default now(),
  geaendert   timestamptz not null default now()
);
alter table public.abo enable row level security;

-- Jeder sieht seinen eigenen Stand (dafuer ist er ja da), schreiben darf
-- nur der Betreiber. Kein Recht aus v40 oeffnet das - wer abrechnet,
-- entscheidet nicht ueber Zahlungen.
drop policy if exists "eigenes Abo lesen" on public.abo;
drop policy if exists "Abo lesen (Betreiber)" on public.abo;
drop policy if exists "Abo pflegen" on public.abo;
create policy "eigenes Abo lesen"   on public.abo for select to authenticated
  using (auth.uid() = user_id or public.ist_admin());
create policy "Abo pflegen"         on public.abo for all    to authenticated
  using (public.ist_admin()) with check (public.ist_admin());

-- Hilfsfunktion fuer spaeter: zahlt dieses Konto gerade?
-- Noch nutzt sie niemand - sie steht hier, damit die Regel an einer
-- Stelle liegt, wenn es so weit ist.
create or replace function public.abo_aktiv()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select a.bezahlt_bis >= current_date from public.abo a where a.user_id = auth.uid()), false)
    or coalesce((select admin from public.profile where id = auth.uid()), false);
$$;
revoke all on function public.abo_aktiv() from public;
grant execute on function public.abo_aktiv() to authenticated;

-- Von Hand eintragen (geht auch in der App unter Admin -> Abo):
--   insert into public.abo (user_id, saison, bezahlt_bis, betrag, quelle)
--   select id, '2026/27', '2027-06-30', 12.00, 'von Hand'
--     from public.profile where slug = 'muster-max'
--   on conflict (user_id) do update
--     set saison = excluded.saison, bezahlt_bis = excluded.bezahlt_bis,
--         betrag = excluded.betrag, quelle = excluded.quelle, geaendert = now();


-- ======================================================================
-- v45: Antrittsstaerken je Saison, Einsatz in niedrigerer Altersklasse
-- ======================================================================
-- v43 kannte nur eine Fassung. Die Bestimmungen gelten aber je Saison und
-- aendern sich (die 1b-Teams brauchen 2027/28 einen Spieler mehr). Also
-- gehoert die Saison zum Schluessel.
--
-- Quelle: Eishockeyverband NRW e.V., Durchfuehrungsbestimmungen
-- 2026/2027 - Anhang 4 -, Stand 13.05.2026.

-- Die alte Tabelle aus v43 hatte nur "liga" als Schluessel. Steht noch
-- nichts drin, kann sie einfach neu entstehen; sonst wandert der Inhalt
-- in die laufende Saison.
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'antrittsstaerken'
                and column_name = 'liga')
     and not exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'antrittsstaerken'
                and column_name = 'saison') then
    alter table public.antrittsstaerken add column saison text not null default '2026/27';
    alter table public.antrittsstaerken drop constraint if exists antrittsstaerken_pkey;
    alter table public.antrittsstaerken add primary key (saison, liga);
  end if;
end $$;

create table if not exists public.antrittsstaerken (
  saison        text not null,
  liga          text not null,
  gruppe        text,
  feldspieler   text,
  torwart       text,
  wartezeit     text,
  folge         text,
  hinweis       text,
  quelle        text,
  reihenfolge   int  not null default 100,
  geaendert     timestamptz not null default now(),
  primary key (saison, liga)
);
alter table public.antrittsstaerken enable row level security;
drop policy if exists "Antrittsstaerken lesen"  on public.antrittsstaerken;
drop policy if exists "Admin pflegt Staerken"   on public.antrittsstaerken;
create policy "Antrittsstaerken lesen" on public.antrittsstaerken for select to authenticated using (true);
create policy "Admin pflegt Staerken"  on public.antrittsstaerken for all    to authenticated
  using (public.darf_recht('stammdaten')) with check (public.darf_recht('stammdaten'));

-- Startfassung. "do nothing" statt "do update": was der Betreiber selbst
-- geaendert hat, bleibt stehen, auch wenn diese Datei neu laeuft.
insert into public.antrittsstaerken (saison, liga, gruppe, feldspieler, torwart, reihenfolge) values
  ('2026/27', 'U20', 'Nachwuchs', '10 Feldspieler', '1', 10),
  ('2026/27', 'U17', 'Nachwuchs', '10 Feldspieler', '1', 20),
  ('2026/27', 'U15 Regionalliga A', 'Nachwuchs', '9 Feldspieler', '1', 30),
  ('2026/27', 'U15 Regionalliga B', 'Nachwuchs', '13 Feldspieler', '2', 40),
  ('2026/27', 'U15 Regionalliga B (1b Teams)', 'Nachwuchs', '11 Feldspieler', '2', 50),
  ('2026/27', 'U15 Landesliga', 'Nachwuchs', '10 Feldspieler', '2', 60),
  ('2026/27', 'U15 Bezirksliga', 'Nachwuchs', '10 Feldspieler', '1', 70),
  ('2026/27', 'U13 Regionalliga A', 'Nachwuchs', '9 Feldspieler', '1', 80),
  ('2026/27', 'U13 Regionalliga B', 'Nachwuchs', '13 Feldspieler', '2', 90),
  ('2026/27', 'U13 Regionalliga B (1b Teams)', 'Nachwuchs', '11 Feldspieler', '2', 100),
  ('2026/27', 'U13 Landesliga', 'Nachwuchs', '10 Feldspieler', '2', 110),
  ('2026/27', 'U13 Bezirksliga', 'Nachwuchs', '10 Feldspieler', '1', 120),
  ('2027/28', 'U20', 'Nachwuchs', '10 Feldspieler', '1', 10),
  ('2027/28', 'U17', 'Nachwuchs', '10 Feldspieler', '1', 20),
  ('2027/28', 'U15 Regionalliga A', 'Nachwuchs', '9 Feldspieler', '1', 30),
  ('2027/28', 'U15 Regionalliga B', 'Nachwuchs', '13 Feldspieler', '2', 40),
  ('2027/28', 'U15 Regionalliga B (1b Teams)', 'Nachwuchs', '12 Feldspieler', '2', 50),
  ('2027/28', 'U15 Landesliga', 'Nachwuchs', '10 Feldspieler', '2', 60),
  ('2027/28', 'U15 Bezirksliga', 'Nachwuchs', '10 Feldspieler', '1', 70),
  ('2027/28', 'U13 Regionalliga A', 'Nachwuchs', '9 Feldspieler', '1', 80),
  ('2027/28', 'U13 Regionalliga B', 'Nachwuchs', '13 Feldspieler', '2', 90),
  ('2027/28', 'U13 Regionalliga B (1b Teams)', 'Nachwuchs', '12 Feldspieler', '2', 100),
  ('2027/28', 'U13 Landesliga', 'Nachwuchs', '10 Feldspieler', '2', 110),
  ('2027/28', 'U13 Bezirksliga', 'Nachwuchs', '10 Feldspieler', '1', 120)
on conflict (saison, liga) do nothing;

update public.antrittsstaerken
   set quelle = 'DFBest. 2026/2027 - Anhang 4 - v1.00, Stand 13.05.2026'
 where quelle is null;

-- ---- Einsatz in der naechst niedrigeren Altersklasse
-- Art. 51 Ziff. 8 SpO in der Fassung der Durchfuehrungsbestimmungen:
-- welcher Jahrgang darf eine Klasse tiefer spielen.
create table if not exists public.einsatz_klassen (
  was           text primary key,          -- "U15 in U13"
  saison_a      text,                      -- was in 2026/27 gilt
  saison_b      text,                      -- was in 2027/28 gilt
  hinweis       text,
  reihenfolge   int  not null default 100,
  geaendert     timestamptz not null default now()
);
alter table public.einsatz_klassen enable row level security;
drop policy if exists "Einsatzklassen lesen" on public.einsatz_klassen;
drop policy if exists "Admin pflegt Einsatz" on public.einsatz_klassen;
create policy "Einsatzklassen lesen" on public.einsatz_klassen for select to authenticated using (true);
create policy "Admin pflegt Einsatz" on public.einsatz_klassen for all    to authenticated
  using (public.darf_recht('stammdaten')) with check (public.darf_recht('stammdaten'));

-- Nur in eine leere Tabelle: seit v75 ist der Schluessel (saison, was),
-- und ein "on conflict (was)" gaebe es nicht mehr. Lief die Datei in
-- einer spaeteren Saison noch einmal durch, kaemen sonst die Werte von
-- 2026/27 als neue Saison herein.
do $$ begin
  if not exists (select 1 from public.einsatz_klassen) then
    insert into public.einsatz_klassen (was, saison_a, saison_b, reihenfolge) values
      ('U9 in U7', null, null, 10),
      ('U11 in U9', null, null, 20),
      ('U13 in U11', null, null, 30),
      ('U15 in U13', 'Junger Jahrgang', null, 40),
      ('U17 in U15', 'Junger/ alter Jahrgang', 'Junger/ alter Jahrgang', 50),
      ('U20 in U17', 'Junger/ mittlerer Jahrgang', 'Junger/ mittlerer Jahrgang', 60),
      ('Frauen in U20', '1./ 2. Senioren-Jahrgang', '1./ 2. Senioren-Jahrgang', 70);
  end if;
end $$;


-- ======================================================================
-- v46: Der Schalter fuer das Abo - steht auf aus
-- ======================================================================
-- Ist er an, kommt ohne bezahltes Abo niemand mehr an die Daten: die
-- Pruefung haengt in ist_freigeschaltet(), und daran haengt praktisch
-- alles - Tresor, Archiv, Abrechnung, Kontakte, Tauschboerse.
--
-- ACHTUNG beim Einschalten: wer dann nicht in der Tabelle "abo" steht,
-- ist sofort draussen. Erst eintragen, dann schalten. Der Betreiber
-- (admin) kommt immer durch, sonst koennte man sich selbst aussperren.
create table if not exists public.abo_einstellungen (
  id              int primary key default 1,
  aktiv           boolean not null default false,
  saison          text,
  preis           numeric(8,2),
  schonfrist_tage int not null default 21,
  hinweis         text,
  geaendert       timestamptz not null default now(),
  constraint abo_einstellungen_eine_zeile check (id = 1)
);
insert into public.abo_einstellungen (id) values (1) on conflict (id) do nothing;
alter table public.abo_einstellungen enable row level security;
-- Lesen duerfen alle Angemeldeten (die App muss wissen, ob sie sperrt
-- und was es kostet), schalten nur der Betreiber.
drop policy if exists "Abo-Einstellungen lesen"  on public.abo_einstellungen;
drop policy if exists "Abo-Einstellungen setzen" on public.abo_einstellungen;
create policy "Abo-Einstellungen lesen"  on public.abo_einstellungen for select to authenticated using (true);
create policy "Abo-Einstellungen setzen" on public.abo_einstellungen for all    to authenticated
  using (public.ist_admin()) with check (public.ist_admin());

create or replace function public.abo_pflicht()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select aktiv from public.abo_einstellungen where id = 1), false);
$$;
revoke all on function public.abo_pflicht() from public;
grant execute on function public.abo_pflicht() to authenticated;

-- Bezahlt - mit Schonfrist. Die Schonfrist steht in den Einstellungen,
-- damit nicht mitten in der Saison jemand auf der Strasse steht, weil
-- eine Ueberweisung drei Tage braucht.
create or replace function public.abo_aktiv()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select admin from public.profile where id = auth.uid()), false)
      or coalesce((
           select a.bezahlt_bis + coalesce(
                    (select schonfrist_tage from public.abo_einstellungen where id = 1), 21)
                  >= current_date
             from public.abo a where a.user_id = auth.uid()), false);
$$;

-- Hier wird es scharf: solange abo_pflicht() aus ist, aendert sich nichts.
create or replace function public.ist_freigeschaltet()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select freigeschaltet or admin from public.profile where id = auth.uid()), false)
     and (not public.abo_pflicht() or public.abo_aktiv());
$$;

-- Zum Ein- und Ausschalten (geht auch in der App unter Admin -> Abo):
--   update public.abo_einstellungen set aktiv = true, geaendert = now() where id = 1;
-- Zum Nachsehen, wer dann draussen waere:
--   select p.name, a.bezahlt_bis
--     from public.profile p left join public.abo a on a.user_id = p.id
--    where p.freigeschaltet and not p.admin
--      and (a.bezahlt_bis is null or a.bezahlt_bis < current_date);

-- ======================================================================
-- v47: Kennungen ohne Reststrich
-- ======================================================================
-- esrw.de laesst hin und wieder einen Trennstrich stehen ("Herner EV 1b -").
-- Bis zum 08.10.2026 ging der ungefiltert in die Kennung "beginn|paarung"
-- ein. Seither raeumt verein_sauber() ihn weg - die App bildet also eine
-- andere Kennung als die, unter der aeltere Zeilen gespeichert sind, und
-- die finden sich nicht mehr wieder. Spuerbar waere das als: eine
-- Korrektur des Betreibers verschwindet, ein bereits abgerechnetes Spiel
-- fragt nochmal nach der Abrechnung, eine Erinnerung kommt zweimal.
--
-- Betroffen war genau ein Spiel von 144. Dieser Abschnitt hat die
-- gespeicherten Kennungen einmal nachgezogen.
--
-- Nur der Strich am Ende: am Anfang kam keiner vor, und ein Regex ueber
-- den Heimverein waere unnoetig riskant.

-- Fassung 351: Der Umschreibe-Teil ist raus. Er lief bei jedem Einspielen
-- wieder und loeschte dabei Zeilen, sobald es eine Kennung mit und ohne
-- Strich gab. Seit der Registratur (v51) ist die Kennung eines Spiels
-- fest; umgeschrieben wird nur noch ueber spiele_zusammenfuehren(). Der
-- alte Text steht in der Historie (git log -S kennung_sauber).


-- ======================================================================
-- v48: Woher ein Wert in der Abrechnung stammt
-- ======================================================================
-- Die App traegt Kilometer und Verguetung von selbst ein (Route, eigene
-- Regel, Luftlinie, Gebuehrenordnung). Bisher sah ein gerechneter Wert
-- genauso aus wie ein selbst eingetippter - beim Einreichen beim Verein
-- ist das ein Unterschied.
--
-- herkunft haelt je Feld fest, woher der Wert kommt:
--   {"km": "route" | "luftlinie" | "regel", "verguetung": "ordnung" | "regel"}
-- Ein Feld, das jemand von Hand aendert, verliert seinen Eintrag - was
-- nicht drinsteht, gilt als bestaetigt. Die App schickt die Spalte nur
-- mit, wenn sie gefuellt ist; ohne diesen Abschnitt laeuft sie weiter,
-- nur ohne den Vermerk.
alter table public.einsaetze add column if not exists herkunft jsonb;

-- Zugriffsregeln der Tabelle gelten unveraendert fuer die neue Spalte:
-- lesen, anlegen, aendern und loeschen nur die eigenen Zeilen.


-- ======================================================================
-- v49: Das neue Design fuer alle
-- ======================================================================
-- Das neue Design lag bisher nur im localStorage des Betreibers - ein
-- Schalter fuer ein Geraet. Fuer alle gilt es, wenn es in der Tabelle
-- "funktionen" steht: die darf jeder lesen, schreiben darf nur ein
-- Admin. Genau dieser Zuschnitt wird gebraucht, deshalb keine neue
-- Tabelle und keine neue Regel - nur eine weitere Zeile.
--
-- Die Leseregel schliesst anon ein, die App nutzt das hier aber nicht:
-- ohne Sitzung zeigt sie nur den Anmeldeschirm und liest die Tabelle
-- gar nicht. Gemeint sind die Mitglieder.
--
--   schluessel = 'design', aktiv = true  ->  neues Design fuer alle
--
-- Die App kennt daneben eine Ausnahme je Geraet ("neu" / "alt" im
-- localStorage), die diese Zeile ueberstimmt. Sie ist zum Ansehen
-- gedacht und nur fuer Admins erreichbar.
--
-- Standard ist aus: ohne diesen Abschnitt - und ohne die Zeile - bleibt
-- alles beim bisherigen Design.
insert into public.funktionen (schluessel, aktiv) values ('design', false)
  on conflict (schluessel) do nothing;


-- ======================================================================
-- v50: Das neue Design ist die Voreinstellung
-- ======================================================================
-- v49 hat die Zeile mit aktiv = false angelegt, weil das Design damals
-- noch im Aufbau war. Es ist fertig und gemessen: keine Tippflaeche
-- unter 30 Pixeln, kein Knopf ohne Namen fuer die Sprachausgabe, kein
-- waagerechter Ueberlauf auf zehn Ansichten bei 375 px.
--
-- Die App behandelt eine fehlende Zeile seit Fassung 178 als "an". Wer
-- diesen Abschnitt nie eingespielt hat, braucht also nichts zu tun.
-- Wer v49 eingespielt hat, hat eine Zeile mit false - die zieht dieser
-- Abschnitt nach. Danach bleibt der Schalter unter Betreiber der Weg
-- zurueck; ein spaeteres Abschalten ueberschreibt das hier nicht, weil
-- der Abschnitt nur einmal von Hand laeuft.
-- Fassung 352: "do nothing" statt "do update". Der Abschnitt laeuft
-- eben nicht nur einmal - jedes Einspielen schaltete den Schalter wieder
-- an und setzte "geaendert" neu (gefunden beim Bau des Waechters, v80). Die
-- App liest "design" seit Fassung 204 nicht mehr.
insert into public.funktionen (schluessel, aktiv) values ('design', true)
  on conflict (schluessel) do nothing;


-- ======================================================================
-- v51: Die Spielkennung haelt still (Registratur)
-- ======================================================================
-- Die Kennung eines Spiels ist "beginn|paarung". "paarung" ist nicht die
-- Rohangabe von esrw.de, sondern unsere Auslegung davon: die Pipeline
-- zerlegt den Begegnungstext in Heim und Gast und raeumt ihn auf. Aendern
-- wir daran etwas, bekommt dasselbe Spiel eine andere Kennung - und
-- alles, was daran haengt, zeigt ins Leere: einsaetze (Kilometer,
-- Verguetung, bezahlt-Marke), gesuche, mitfahrten, spielnotizen,
-- spielkommentare, spiel_meldungen, rechnungen.kennungen,
-- spiel_korrekturen, spiele_archiv, push_gesendet. Zehn Tabellen.
--
-- Genau das ist der Reststrich-Vorfall: "U17 I: Herner EV 1b -" (mit
-- Gedankenstrich) ergab vorher "Herner EV 1b -" und nachher "Herner EV
-- 1b". Ein Spiel, zwei Kennungen. venues.json hat damit nichts zu tun,
-- das bestimmt nur die Halle.
--
-- Diese Tabelle haelt fest, welche Kennung ein Spiel bei der ersten
-- Sichtung bekam. "quelle" ist der SHA1 ueber Zeitstempel und die ROHE
-- Begegnung, so wie sie auf der Seite steht - daran drehen wir nicht.
-- Danach gilt die eingetragene Kennung, egal was aus beginn|paarung
-- heute wuerde.
--
-- Umgeschluesselt wird nichts. Der erste Lauf fuellt die Tabelle aus
-- historie.json, deren "paarung" die vom letzten Lauf ist - also genau
-- die Kennung, unter der die Eintraege der Kollegen schon liegen. Der
-- erste Lauf ist deshalb ein Nullschritt, und eine Sicherung vorher
-- braucht es nicht: es wird nichts veraendert, nur festgehalten.
--
-- Nicht abgedeckt: aendert esrw.de selbst etwas - den Anstoss (18:30 ->
-- 19:00) oder die Schreibweise der Begegnung -, ist es eine neue Quelle
-- und damit eine neue Kennung. Das laesst sich nicht trennen; woran
-- sollte ein Spiel sonst wiedererkannt werden. Tagesgenau zu schluesseln
-- waere jedenfalls schlimmer: am 03.10.2026 stand "U17 I: Duesseldorfer
-- EG - ESC Dresden" zweimal auf der Seite, und aus zwei Spielen duerfen
-- nicht eines und aus zwei Abrechnungen nicht eine werden.
create table if not exists public.spiel_kennungen (
  quelle     text primary key,            -- SHA1("<beginn-iso>|<begegnung>")
  kennung    text not null,               -- die App-Kennung, ab jetzt fest
  begegnung  text,                        -- Rohtext von esrw.de, zum Nachsehen
  beginn     text,                        -- ISO-8601 mit Zeitzone, zum Nachsehen
  erstmals   timestamptz not null default now()
);
create index if not exists spiel_kennungen_kennung on public.spiel_kennungen (kennung);
alter table public.spiel_kennungen enable row level security;
-- Geschrieben wird nur vom Workflow (Service-Schluessel, umgeht RLS) -
-- deshalb keine Schreibregel. Lesen duerfen Freigeschaltete: die Zeilen
-- verraten nichts, was nicht ohnehin im Spielplan steht, und wer einer
-- verschwundenen Abrechnung nachgeht, braucht sie.
drop policy if exists "Kennungen lesen" on public.spiel_kennungen;
create policy "Kennungen lesen" on public.spiel_kennungen for select to authenticated
  using (public.ist_freigeschaltet());


-- ======================================================================
-- v52: Gebuehrensaetze pflegen, ohne das Repository anzufassen
-- ======================================================================
-- Die Saetze stehen in docs/gebuehren.json, abgetippt aus der
-- Gebuehrenordnung. Aendert der ESRW etwas, musste der Betreiber bisher
-- die Datei im Repository bearbeiten und veroeffentlichen.
--
-- Diese Tabelle haelt Abweichungen davon - je Zeile ein Pfad in die
-- Datei und der neue Wert:
--
--   pfad                       wert
--   senioren.RL.HSR            165
--   kilometer.satz_einfach     0.40
--
-- Bewusst so und nicht als Kopie der ganzen Ordnung:
--   * Die Datei bleibt die Vorgabe und bleibt im Repository nachlesbar.
--     Eine leere Tabelle heisst "es gilt die Ordnung".
--   * Jede Zeile hier ist eine sichtbare Abweichung. Die Oberflaeche
--     zeigt sie als solche an und nimmt sie mit einem Griff zurueck
--     (Zeile loeschen) - das ist wichtig, weil diese Zahlen ueber
--     sollBetrag() direkt auf Rechnungen an Vereine gehen. Ein Tippfehler
--     ist hier kein Schoenheitsfehler.
--   * Neue Posten in der Datei erscheinen von selbst in der Oberflaeche,
--     ohne Schema-Aenderung.
--
-- Gelesen wird sie von beiden Seiten, sonst laufen sie auseinander: die
-- App rechnet die Abrechnung damit, und esrw_ical.py schreibt dieselbe
-- Gebuehr in daten.json (Spielseite). Stand jeweils beim naechsten Lauf.
create table if not exists public.gebuehren_saetze (
  pfad       text primary key,          -- Pfad in gebuehren.json, z.B. "senioren.RL.HSR"
  wert       numeric not null,
  von        text,
  geaendert  timestamptz not null default now()
);
alter table public.gebuehren_saetze enable row level security;
drop policy if exists "Gebuehren lesen"  on public.gebuehren_saetze;
drop policy if exists "Gebuehren pflegen" on public.gebuehren_saetze;
-- Lesen: alle Freigeschalteten - sie rechnen damit ihre eigene Abrechnung.
create policy "Gebuehren lesen" on public.gebuehren_saetze for select to authenticated
  using (public.ist_freigeschaltet());
-- Schreiben: nur der Betreiber. Es gibt bewusst kein Recht, das man
-- delegieren kann - eine falsche Zahl hier steht auf jeder Rechnung.
create policy "Gebuehren pflegen" on public.gebuehren_saetze for all to authenticated
  using (public.ist_admin()) with check (public.ist_admin());


-- ======================================================================
-- v53: Betriebseinstellungen der Pipeline
-- ======================================================================
-- Vorlauf, Spieldauer und wie weit zurueck gelesen wird stehen in
-- config.json im Repository. Zum Aendern musste der Betreiber die Datei
-- bearbeiten und veroeffentlichen.
--
-- Diese Tabelle haelt Abweichungen davon, je Zeile ein Schluessel und
-- eine Zahl. Gleiches Muster wie gebuehren_saetze (v52): die Datei bleibt
-- die Vorgabe, eine leere Tabelle heisst "es gilt config.json", und jede
-- Zeile ist eine sichtbare Abweichung, die sich zuruecknehmen laesst.
--
-- Nur Zahlen, und nur die drei betrieblichen. Die Quell-Adressen von
-- esrw.de, die Namenslisten und das Ausgabeverzeichnis bleiben in der
-- Datei: eine vertippte Adresse legt den ganzen Lauf lahm, und so etwas
-- gehoert nicht auf ein Handy. Die Pipeline nimmt deshalb nur Zeilen an,
-- deren Schluessel auf ihrer Liste steht - eine andere Zeile wird
-- gemeldet und uebersprungen, nicht angewandt.
--
-- Gelesen wird sie nur von esrw_ical.py. Die App zeigt die geltenden
-- Werte aus daten.json an und schreibt hier hinein; wirksam wird eine
-- Aenderung mit dem naechsten stuendlichen Lauf.
create table if not exists public.betrieb_einstellungen (
  schluessel text primary key,          -- vorlauf_minuten, spieldauer_minuten, vergangene_tage
  wert       numeric not null,
  von        text,
  geaendert  timestamptz not null default now()
);
alter table public.betrieb_einstellungen enable row level security;
drop policy if exists "Betrieb lesen"  on public.betrieb_einstellungen;
drop policy if exists "Betrieb pflegen" on public.betrieb_einstellungen;
-- Lesen: Freigeschaltete, damit die Oberflaeche die Abweichung anzeigen kann.
create policy "Betrieb lesen" on public.betrieb_einstellungen for select to authenticated
  using (public.ist_freigeschaltet());
-- Schreiben: nur der Betreiber. Das wirkt auf die Termine aller Kollegen.
create policy "Betrieb pflegen" on public.betrieb_einstellungen for all to authenticated
  using (public.ist_admin()) with check (public.ist_admin());


-- ======================================================================
-- v54: Zahlungseingang zu einer geschriebenen Rechnung
-- ======================================================================
-- Bisher endete der Weg mit der Rechnung. Die Marke "bezahlt" an einem
-- Einsatz (Tabelle einsaetze) wird von rechnungErzeugen() gesetzt, sobald
-- die Rechnung geschrieben ist - sie heisst also "abgerechnet", nicht
-- "Geld da". Der Kommentar im Code sagt es selbst: "fuer dich erledigt".
--
-- Damit gab es nirgends eine Antwort auf die Frage, die am Ende zaehlt:
-- welcher Verein hat noch nicht gezahlt. Seit dem Rechnungslauf
-- (Fassung 179) entstehen fuenf Rechnungen in einem Zug statt einer -
-- das Verfolgen wird dadurch wichtiger, nicht unwichtiger.
--
-- Eine Spalte reicht: null = offen, ein Datum = an dem Tag war das Geld
-- da. Gepflegt wird sie von dem, dem die Rechnung gehoert; die
-- Zugriffsregel "eigene Rechnungen" (for all) deckt das schon ab.
alter table public.rechnungen add column if not exists gezahlt_am date;


-- ======================================================================
-- v55: Doppelt angelegte Spiele zusammenfuehren
-- ======================================================================
-- Wird ein Spiel verlegt und die Pipeline erkennt es nicht als Verlegung,
-- entsteht ein zweites Spiel. Dann steht dieselbe Begegnung am selben Tag
-- zweimal da, mit verschiedenen Anstosszeiten - und die Kilometer, die
-- Verguetung und die Notizen haengen an der falschen Zeit.
--
-- Bis hierher gab es keinen Weg zurueck: "geloescht" liess sich nur
-- setzen, wenn jemand das Spiel vorher ueber die Spielseite als
-- ausgefallen gemeldet hatte. Fuer ein Phantom im Archiv ging das nicht.
--
-- Zwei Teile:
--
--   spiel_zusammen           haelt fest, dass eine Kennung in Wahrheit
--                            eine andere ist. Die Pipeline liest das und
--                            bildet die Kennung von da an nur noch
--                            einmal - damit faellt die Doppelung nicht
--                            wieder an.
--   spiele_zusammenfuehren() haengt um, was am falschen Spiel haengt.
--
-- Das Umhaengen braucht security definer: "einsaetze" und die uebrigen
-- Tabellen lassen nur die eigenen Zeilen zu, der Betreiber kaeme an die
-- Eintraege der Kollegen sonst nicht heran. Genau deshalb prueft die
-- Funktion selbst, dass nur ein Admin sie aufrufen darf.
create table if not exists public.spiel_zusammen (
  alt        text primary key,          -- diese Kennung gibt es nicht mehr
  neu        text not null,             -- sie ist in Wahrheit diese
  von        text,
  geaendert  timestamptz not null default now()
);
create index if not exists spiel_zusammen_neu on public.spiel_zusammen (neu);
alter table public.spiel_zusammen enable row level security;
drop policy if exists "Zusammen lesen"  on public.spiel_zusammen;
drop policy if exists "Zusammen pflegen" on public.spiel_zusammen;
create policy "Zusammen lesen" on public.spiel_zusammen for select to authenticated
  using (public.ist_freigeschaltet());
create policy "Zusammen pflegen" on public.spiel_zusammen for all to authenticated
  using (public.ist_admin()) with check (public.ist_admin());

-- Haengt alles um, was an der alten Kennung haengt, und haelt die
-- Zuordnung fest. Die Reihenfolge ist ueberall dieselbe wie im Abschnitt
-- v47: erst die Zeile wegnehmen, die am Ziel schon existiert (sonst
-- verletzt das Umschreiben die Eindeutigkeit), dann umschreiben.
create or replace function public.spiele_zusammenfuehren(p_alt text, p_neu text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  ergebnis jsonb := '{}'::jsonb;
  n int;
begin
  if not public.ist_admin() then
    raise exception 'Nur der Betreiber darf Spiele zusammenfuehren.';
  end if;
  if p_alt is null or p_neu is null or p_alt = p_neu then
    raise exception 'Alte und neue Kennung muessen verschieden und gesetzt sein.';
  end if;

  -- Tabellen mit unique (user_id, kennung)
  delete from public.einsaetze a where a.kennung = p_alt
    and exists (select 1 from public.einsaetze b where b.user_id = a.user_id and b.kennung = p_neu);
  update public.einsaetze set kennung = p_neu where kennung = p_alt;
  get diagnostics n = row_count; ergebnis := ergebnis || jsonb_build_object('einsaetze', n);

  delete from public.gesuche a where a.kennung = p_alt
    and exists (select 1 from public.gesuche b where b.user_id = a.user_id and b.kennung = p_neu);
  update public.gesuche set kennung = p_neu where kennung = p_alt;
  get diagnostics n = row_count; ergebnis := ergebnis || jsonb_build_object('gesuche', n);

  delete from public.mitfahrten a where a.kennung = p_alt
    and exists (select 1 from public.mitfahrten b where b.user_id = a.user_id and b.kennung = p_neu);
  update public.mitfahrten set kennung = p_neu where kennung = p_alt;
  get diagnostics n = row_count; ergebnis := ergebnis || jsonb_build_object('mitfahrten', n);

  delete from public.spielnotizen a where a.kennung = p_alt
    and exists (select 1 from public.spielnotizen b where b.user_id = a.user_id and b.kennung = p_neu);
  update public.spielnotizen set kennung = p_neu where kennung = p_alt;
  get diagnostics n = row_count; ergebnis := ergebnis || jsonb_build_object('notizen', n);

  delete from public.spiel_meldungen a where a.kennung = p_alt
    and exists (select 1 from public.spiel_meldungen b where b.user_id = a.user_id and b.kennung = p_neu);
  update public.spiel_meldungen set kennung = p_neu where kennung = p_alt;

  -- Ohne Eindeutigkeit je Nutzer: alles umschreiben
  update public.spielkommentare set kennung = p_neu where kennung = p_alt;
  get diagnostics n = row_count; ergebnis := ergebnis || jsonb_build_object('kommentare', n);

  -- Rechnungen fuehren die Kennungen als Feld
  update public.rechnungen
     set kennungen = array_replace(kennungen, p_alt, p_neu)
   where kennungen @> array[p_alt];
  get diagnostics n = row_count; ergebnis := ergebnis || jsonb_build_object('rechnungen', n);

  -- Push-Merker tragen "praefix|kennung"
  update public.push_gesendet set schluessel = replace(schluessel, p_alt, p_neu)
   where schluessel like '%' || p_alt;

  -- Korrektur des alten Spiels nur uebernehmen, wenn das neue keine hat
  delete from public.spiel_korrekturen where kennung = p_alt
    and exists (select 1 from public.spiel_korrekturen b where b.kennung = p_neu);
  update public.spiel_korrekturen set kennung = p_neu where kennung = p_alt;

  -- Die Archivzeile des Phantoms kann weg: der naechste Lauf schreibt die
  -- des bleibenden Spiels ohnehin neu.
  delete from public.spiele_archiv where kennung = p_alt;

  insert into public.spiel_zusammen (alt, neu, von)
       values (p_alt, p_neu, coalesce((select name from public.profile where id = auth.uid()), 'Betreiber'))
  on conflict (alt) do update set neu = excluded.neu, geaendert = now();

  -- Eine Kette alt -> mitte -> neu zu einem Schritt machen, damit die
  -- Pipeline nicht mehrfach aufloesen muss.
  update public.spiel_zusammen set neu = p_neu where neu = p_alt;

  return ergebnis;
end $$;
revoke all on function public.spiele_zusammenfuehren(text, text) from public;
grant execute on function public.spiele_zusammenfuehren(text, text) to authenticated;


-- ======================================================================
-- v56: Zusammenfuehren verschmilzt, statt wegzuwerfen
-- ======================================================================
-- Der Abschnitt v55 hat bei jeder Tabelle mit unique (user_id, kennung)
-- erst die Zeile am Ziel gesucht und die alte dann geloescht. Hat ein
-- Kollege an BEIDEN Ansetzungen etwas eingetragen - der Normalfall, wenn
-- er das Spiel vor und nach der Verlegung geoeffnet hat -, war der
-- Eintrag am Phantom damit weg. Stand dort die bezahlt-Marke, der Betrag
-- oder die Kilometer, sind sie verloren gegangen. Genau das ist
-- passiert, und es ist der unangenehmste Fehler in dieser App: stiller
-- Verlust an einer Stelle, an der Geld steht.
--
-- Richtig ist verschmelzen: was am Ziel leer ist, kommt von der alten
-- Zeile; was dort schon steht, bleibt stehen. Erst danach faellt die
-- alte Zeile weg. coalesce() macht genau das.
--
-- Dazu spiel_anhang(): zaehlt, was an einer Kennung haengt - damit die
-- Oberflaeche vor dem Zusammenfuehren zeigen kann, worum es geht. Auch
-- das braucht security definer, sonst saehe der Betreiber nur sein
-- eigenes.
create or replace function public.spiele_zusammenfuehren(p_alt text, p_neu text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  ergebnis jsonb := '{}'::jsonb;
  n int;
begin
  if not public.ist_admin() then
    raise exception 'Nur der Betreiber darf Spiele zusammenfuehren.';
  end if;
  if p_alt is null or p_neu is null or p_alt = p_neu then
    raise exception 'Alte und neue Kennung muessen verschieden und gesetzt sein.';
  end if;

  -- Einsaetze: erst verschmelzen, dann die alte Zeile weg. Jedes Feld
  -- einzeln - was am Ziel fehlt, kommt von der alten Zeile.
  update public.einsaetze z set
      km            = coalesce(z.km, a.km),
      km_satz       = coalesce(z.km_satz, a.km_satz),
      verguetung    = coalesce(z.verguetung, a.verguetung),
      auslagen      = coalesce(z.auslagen, a.auslagen),
      verpflegung   = coalesce(z.verpflegung, a.verpflegung),
      bezahlt       = coalesce(z.bezahlt, a.bezahlt),
      abgerechnet   = z.abgerechnet or a.abgerechnet,
      ausgefallen   = z.ausgefallen or a.ausgefallen,
      uebergreifend = z.uebergreifend or a.uebergreifend,
      notiz         = coalesce(nullif(z.notiz, ''), a.notiz),
      belege        = case when coalesce(array_length(z.belege, 1), 0) > 0
                           then z.belege else a.belege end
    from public.einsaetze a
   where z.kennung = p_neu and a.kennung = p_alt and a.user_id = z.user_id;
  delete from public.einsaetze a where a.kennung = p_alt
    and exists (select 1 from public.einsaetze b where b.user_id = a.user_id and b.kennung = p_neu);
  update public.einsaetze set kennung = p_neu where kennung = p_alt;
  get diagnostics n = row_count; ergebnis := ergebnis || jsonb_build_object('einsaetze', n);

  -- Notizen: zwei Texte gehen nicht ineinander - beide behalten.
  update public.spielnotizen z set text = a.text || E'\n\n' || z.text
    from public.spielnotizen a
   where z.kennung = p_neu and a.kennung = p_alt and a.user_id = z.user_id
     and a.text is not null and a.text <> '' and a.text <> z.text;
  delete from public.spielnotizen a where a.kennung = p_alt
    and exists (select 1 from public.spielnotizen b where b.user_id = a.user_id and b.kennung = p_neu);
  update public.spielnotizen set kennung = p_neu where kennung = p_alt;
  get diagnostics n = row_count; ergebnis := ergebnis || jsonb_build_object('notizen', n);

  -- Hier gibt es nichts zu verschmelzen: ein Gesuch oder eine Mitfahrt
  -- ist entweder da oder nicht.
  delete from public.gesuche a where a.kennung = p_alt
    and exists (select 1 from public.gesuche b where b.user_id = a.user_id and b.kennung = p_neu);
  update public.gesuche set kennung = p_neu where kennung = p_alt;
  get diagnostics n = row_count; ergebnis := ergebnis || jsonb_build_object('gesuche', n);

  delete from public.mitfahrten a where a.kennung = p_alt
    and exists (select 1 from public.mitfahrten b where b.user_id = a.user_id and b.kennung = p_neu);
  update public.mitfahrten set kennung = p_neu where kennung = p_alt;
  get diagnostics n = row_count; ergebnis := ergebnis || jsonb_build_object('mitfahrten', n);

  delete from public.spiel_meldungen a where a.kennung = p_alt
    and exists (select 1 from public.spiel_meldungen b where b.user_id = a.user_id and b.kennung = p_neu);
  update public.spiel_meldungen set kennung = p_neu where kennung = p_alt;

  -- Ohne Eindeutigkeit je Nutzer: alles umschreiben
  update public.spielkommentare set kennung = p_neu where kennung = p_alt;
  get diagnostics n = row_count; ergebnis := ergebnis || jsonb_build_object('kommentare', n);

  update public.rechnungen
     set kennungen = array_replace(kennungen, p_alt, p_neu)
   where kennungen @> array[p_alt];
  get diagnostics n = row_count; ergebnis := ergebnis || jsonb_build_object('rechnungen', n);

  update public.push_gesendet set schluessel = replace(schluessel, p_alt, p_neu)
   where schluessel like '%' || p_alt;

  delete from public.spiel_korrekturen where kennung = p_alt
    and exists (select 1 from public.spiel_korrekturen b where b.kennung = p_neu);
  update public.spiel_korrekturen set kennung = p_neu where kennung = p_alt;

  delete from public.spiele_archiv where kennung = p_alt;

  insert into public.spiel_zusammen (alt, neu, von)
       values (p_alt, p_neu, coalesce((select name from public.profile where id = auth.uid()), 'Betreiber'))
  on conflict (alt) do update set neu = excluded.neu, geaendert = now();
  update public.spiel_zusammen set neu = p_neu where neu = p_alt;

  return ergebnis;
end $$;
revoke all on function public.spiele_zusammenfuehren(text, text) from public;
grant execute on function public.spiele_zusammenfuehren(text, text) to authenticated;

-- Was haengt an dieser Kennung? Zahlen, keine Inhalte - der Betreiber
-- soll sehen, worum es geht, nicht was die Kollegen eingetragen haben.
create or replace function public.spiel_anhang(p_kennung text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'einsaetze',  (select count(*) from public.einsaetze       where kennung = p_kennung),
    'bezahlt',    (select count(*) from public.einsaetze       where kennung = p_kennung and bezahlt is not null),
    'mit_betrag', (select count(*) from public.einsaetze       where kennung = p_kennung and verguetung is not null),
    'notizen',    (select count(*) from public.spielnotizen    where kennung = p_kennung),
    'mitfahrten', (select count(*) from public.mitfahrten      where kennung = p_kennung),
    'gesuche',    (select count(*) from public.gesuche         where kennung = p_kennung),
    'kommentare', (select count(*) from public.spielkommentare where kennung = p_kennung),
    'rechnungen', (select count(*) from public.rechnungen      where kennungen @> array[p_kennung]))
$$;
revoke all on function public.spiel_anhang(text) from public;
grant execute on function public.spiel_anhang(text) to authenticated;


-- ======================================================================
-- v57: Zweifelsfaelle aus der Paarung sichtbar machen
-- ======================================================================
-- kennungen_paaren() paart ein verschwundenes Spiel nur dann mit einem
-- neuen, wenn die Zuordnung in beide Richtungen eindeutig ist. Sonst
-- wird nicht geraten - die Folge waere eine Abrechnung am falschen
-- Spiel. Bisher blieb so ein Fall nur als Zeile auf stderr zurueck und
-- landete im Workflow-Protokoll, das niemand liest; sichtbar wurde er
-- erst Wochen spaeter als doppeltes Spiel in der Abrechnung.
--
-- Hier stehen sie jetzt. Der Betreiber sieht im Pflege-Bereich, was die
-- Pipeline nicht entscheiden konnte, und entscheidet selbst - entweder
-- zusammenfuehren oder als eigenstaendiges Spiel abhaken.
create table if not exists public.spiel_zweifel (
  kennung    text primary key,
  beginn     timestamptz,
  liga       text,
  paarung    text,
  -- Die moeglichen Vorgaenger: [{"kennung": "...", "beginn": "..."}, ...]
  kandidaten jsonb not null default '[]'::jsonb,
  erkannt    timestamptz not null default now(),
  erledigt   boolean not null default false,
  geaendert  timestamptz not null default now()
);
alter table public.spiel_zweifel enable row level security;

-- Lesen darf, wer freigeschaltet ist - im Pflege-Bereich sieht es
-- ohnehin nur der Betreiber, aber die Zeile verraet nichts Privates.
drop policy if exists "Zweifel lesen" on public.spiel_zweifel;
create policy "Zweifel lesen" on public.spiel_zweifel for select to authenticated
  using (public.ist_freigeschaltet());
-- Abhaken und loeschen darf nur der Betreiber.
drop policy if exists "Zweifel pflegen" on public.spiel_zweifel;
create policy "Zweifel pflegen" on public.spiel_zweifel for all to authenticated
  using (public.ist_admin()) with check (public.ist_admin());
-- Die Pipeline schreibt mit dem Service-Schluessel und umgeht RLS.


-- ======================================================================
-- v58: Dokumente am Spiel (Spielberichte, Zusatzmeldungen)
-- ======================================================================
--
-- Gewuenscht: "Ebenso soll man dokumente an die spiele heften koennen
-- (Spielberichte, Zusatzmeldungen usw)."
--
-- Anders als ein Beleg in der Abrechnung ist ein Spielbericht nichts
-- Privates: das Gespann hat ihn gemeinsam erlebt, und der Betreiber
-- braucht ihn. Die Sichtbarkeit folgt deshalb spielkommentare (v4) -
-- das Feld gespann haelt die Slugs fest, die dazugehoeren.
--
-- Der Verfasser bleibt, wer hochgeladen hat; nur er und der Betreiber
-- duerfen loeschen. Niemand aendert ein fremdes Dokument.
create table if not exists public.spiel_dokumente (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  slug      text not null,
  name      text not null,                      -- wer es hochgeladen hat
  kennung   text not null,
  beginn    timestamptz not null,
  paarung   text,
  gespann   text[] not null default '{}',       -- Slugs, die lesen duerfen
  pfad      text not null unique,               -- Pfad im Bucket "dokumente"
  titel     text not null,                      -- Dateiname zum Anzeigen
  art       text not null default 'sonstiges',  -- spielbericht | zusatzmeldung | sonstiges
  groesse   bigint,
  angelegt  timestamptz not null default now()
);
create index if not exists spiel_dokumente_kennung on public.spiel_dokumente (kennung);
alter table public.spiel_dokumente enable row level security;

drop policy if exists "Gespann liest Dokumente"   on public.spiel_dokumente;
drop policy if exists "eigene Dokumente anlegen"  on public.spiel_dokumente;
drop policy if exists "eigene Dokumente loeschen" on public.spiel_dokumente;
-- Lesen: der Verfasser, wer im Gespann stand, und der Betreiber - und
-- nur, wer ueberhaupt freigeschaltet ist.
create policy "Gespann liest Dokumente" on public.spiel_dokumente for select to authenticated
  using (public.ist_freigeschaltet()
         and (user_id = auth.uid() or public.mein_slug() = any (gespann) or public.ist_admin()));
create policy "eigene Dokumente anlegen" on public.spiel_dokumente for insert
  with check (auth.uid() = user_id and public.ist_freigeschaltet());
create policy "eigene Dokumente loeschen" on public.spiel_dokumente for delete to authenticated
  using (auth.uid() = user_id or public.ist_admin());

-- ---- Dokumente (Storage) ---------------------------------------------
-- Privater Bucket. Hochgeladen wird in den eigenen Ordner (<user_id>/...)
-- wie bei den Belegen; gelesen wird aber nach derselben Regel wie die
-- Tabellenzeile, denn das Gespann soll an fremde Ordner heran. Deshalb
-- fragt die Lese-Regel die Tabelle - der Ordnername allein wuerde das
-- nicht hergeben.
insert into storage.buckets (id, name, public) values ('dokumente', 'dokumente', false)
  on conflict (id) do nothing;
update storage.buckets
   set file_size_limit = 20971520,
       allowed_mime_types = array['application/pdf','image/jpeg','image/png','image/webp','image/heic','image/heif',
                                  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                                  'text/plain']
 where id = 'dokumente';

drop policy if exists "Spieldokumente lesen"     on storage.objects;
drop policy if exists "Spieldokumente hochladen" on storage.objects;
drop policy if exists "Spieldokumente loeschen"  on storage.objects;
create policy "Spieldokumente lesen" on storage.objects for select to authenticated
  using (bucket_id = 'dokumente' and exists (
    select 1 from public.spiel_dokumente d
     where d.pfad = storage.objects.name
       and public.ist_freigeschaltet()
       and (d.user_id = auth.uid() or public.mein_slug() = any (d.gespann) or public.ist_admin())));
create policy "Spieldokumente hochladen" on storage.objects for insert to authenticated
  with check (bucket_id = 'dokumente'
              and (storage.foldername(name))[1] = auth.uid()::text
              and public.ist_freigeschaltet());
create policy "Spieldokumente loeschen" on storage.objects for delete to authenticated
  using (bucket_id = 'dokumente'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.ist_admin()));


-- ======================================================================
-- v59: Anzeigenamen der Kollegen
-- ======================================================================
--
-- Gewuenscht: "Namen von Kollegen sollen in der App aenderbar sein
-- (Admin), aber weiterhin von der esrw webseite unter dem alten Namen
-- geholt werden."
--
-- esrw.de schreibt Namen so, wie sie dort eingetragen sind - mal mit
-- Zweitnamen, mal in einer Schreibweise, die niemand benutzt. Geaendert
-- wird deshalb nur, was angezeigt wird.
--
-- Der Slug bleibt, was er war. An ihm haengen Profile, Einsaetze,
-- Kommentare, Kalender-Abos und jeder Link - wuerde er dem neuen Namen
-- folgen, zerfiele all das. Aus demselben Grund ruehrt die Pipeline die
-- Zuordnung nicht an: sie erkennt die Person weiterhin an schluessel
-- und varianten, also an den Schreibweisen von esrw.de.
create table if not exists public.namen_alias (
  slug      text primary key,             -- die Person; aendert sich nie
  name      text not null,                -- was die App anzeigt
  von       text,                         -- wer es geaendert hat
  grund     text,
  geaendert timestamptz not null default now()
);
alter table public.namen_alias enable row level security;

drop policy if exists "Anzeigenamen lesen"  on public.namen_alias;
drop policy if exists "Anzeigenamen pflegen" on public.namen_alias;
-- Lesen alle Angemeldeten: der Name steht ohnehin in jeder Einteilung.
-- Die Pipeline liest mit dem Service-Schluessel und umgeht RLS.
create policy "Anzeigenamen lesen" on public.namen_alias for select to authenticated using (true);
-- Aendern nur der Betreiber - ein fremder Name ist nichts, was jeder
-- umschreiben darf.
create policy "Anzeigenamen pflegen" on public.namen_alias for all to authenticated
  using (public.ist_admin()) with check (public.ist_admin());

drop trigger if exists namen_alias_geaendert on public.namen_alias;
create trigger namen_alias_geaendert before update on public.namen_alias
  for each row execute function public.setze_geaendert();


-- ======================================================================
-- v60: Doppelte Spiele ohne Fehlalarm
-- ======================================================================
--
-- Die Pflege meldete am 18.11. 36 doppelte Spiele - fast alle normale
-- Doppelspieltage im Nachwuchs (Sa. abends, So. morgens gegen dieselbe
-- Mannschaft). Die App sah nur Begegnung und Abstand und hielt jedes
-- Paar fuer verdaechtig, sobald es aus dem Spielplan gefallen war.
--
-- gesehen_bis: bis wann esrw.de das Spiel zeigte. Wurde es NACH seinem
-- Spieltag noch gezeigt, hat es stattgefunden und ist kein Doppel. Der
-- Abgleich schreibt die Spalte, sobald es sie gibt (spalte_da() in
-- esrw_ical.py).
alter table public.spiele_archiv add column if not exists gesehen_bis date;

-- Was der Betreiber als "kein Doppel" bestaetigt hat. Ein Schluessel je
-- Gruppe (die Kennungen sortiert, mit | verbunden): kommt eine dritte
-- Ansetzung dazu, ist es eine neue Gruppe und wird wieder gezeigt.
create table if not exists public.doppelt_ok (
  schluessel text primary key,
  kennungen  text[] not null,
  von        text,
  geaendert  timestamptz not null default now()
);
alter table public.doppelt_ok enable row level security;

drop policy if exists "Kein Doppel lesen"   on public.doppelt_ok;
drop policy if exists "Kein Doppel pflegen" on public.doppelt_ok;
-- Nur der Betreiber: die Liste steuert, was in der Pflege steht, und
-- dort darf nur er zusammenfuehren.
create policy "Kein Doppel lesen" on public.doppelt_ok for select to authenticated
  using (public.ist_admin());
create policy "Kein Doppel pflegen" on public.doppelt_ok for all to authenticated
  using (public.ist_admin()) with check (public.ist_admin());


-- ======================================================================
-- v61: Mitfahrt zusagen
-- ======================================================================
--
-- Gewuenscht: eine angebotene Mitfahrt annehmen koennen. Bisher sah man
-- Angebote nur und musste anrufen; wer schon zugesagt hatte, wusste der
-- Anbieter danach nur aus dem Kopf.
--
-- plaetze: wie viele mitkoennen (nur bei "biete"). Leer heisst: nicht
-- angegeben - dann zaehlt die App nicht herunter.
alter table public.mitfahrten add column if not exists plaetze int;
alter table public.mitfahrten drop constraint if exists mitfahrten_plaetze_bereich;
alter table public.mitfahrten add constraint mitfahrten_plaetze_bereich
  check (plaetze is null or plaetze between 1 and 8);

-- Eine Zusage je Person und Eintrag. Am Angebot heisst sie "ich fahre
-- mit", am Gesuch "ich nehme dich mit". Faellt der Eintrag weg, fallen
-- die Zusagen mit.
create table if not exists public.mitfahrt_zusagen (
  id        uuid primary key default gen_random_uuid(),
  mitfahrt  uuid not null references public.mitfahrten (id) on delete cascade,
  user_id   uuid not null references auth.users (id) on delete cascade,
  slug      text not null,
  name      text not null,
  angelegt  timestamptz not null default now(),
  unique (mitfahrt, user_id)
);
create index if not exists mitfahrt_zusagen_mitfahrt on public.mitfahrt_zusagen (mitfahrt);
alter table public.mitfahrt_zusagen enable row level security;

drop policy if exists "Zusagen lesen"     on public.mitfahrt_zusagen;
drop policy if exists "Zusage geben"      on public.mitfahrt_zusagen;
drop policy if exists "Zusage zuruecknehmen" on public.mitfahrt_zusagen;
-- Lesen wie die Mitfahrten selbst: alle Freigeschalteten.
create policy "Zusagen lesen" on public.mitfahrt_zusagen for select to authenticated
  using (public.ist_freigeschaltet());
-- Zusagen nur fuer sich selbst und nicht am eigenen Eintrag.
create policy "Zusage geben" on public.mitfahrt_zusagen for insert to authenticated
  with check (auth.uid() = user_id and public.ist_freigeschaltet()
              and not exists (select 1 from public.mitfahrten m
                               where m.id = mitfahrt and m.user_id = auth.uid()));
-- Zuruecknehmen: wer zugesagt hat, oder wem der Eintrag gehoert (der
-- Anbieter traegt aus, wer doch anders faehrt), oder der Betreiber.
create policy "Zusage zuruecknehmen" on public.mitfahrt_zusagen for delete to authenticated
  using (auth.uid() = user_id or public.ist_admin()
         or exists (select 1 from public.mitfahrten m where m.id = mitfahrt and m.user_id = auth.uid()));


-- ======================================================================
-- v62: Vereinsanschriften gemeinsam pruefen
-- ======================================================================
--
-- Eine Anschrift, die ein Kollege vorgeschlagen hat, prueft bisher nur
-- der Betreiber. Wer sie aus eigener Erfahrung kennt (Rechnung kam an),
-- sagt jetzt "Stimmt". Die Zeile haelt die Anschrift fest, der sie
-- galt: aendert sie jemand, zaehlt die App die alte Stimme nicht mehr.
create table if not exists public.vereine_bestaetigungen (
  verein   text not null references public.vereine_adressen (verein) on delete cascade on update cascade,
  person   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name     text,
  strasse  text,
  plz_ort  text,
  am       timestamptz not null default now(),
  primary key (verein, person)
);
alter table public.vereine_bestaetigungen enable row level security;

drop policy if exists "Bestaetigungen lesen"        on public.vereine_bestaetigungen;
drop policy if exists "Bestaetigung geben"          on public.vereine_bestaetigungen;
drop policy if exists "Bestaetigung aendern"        on public.vereine_bestaetigungen;
drop policy if exists "Bestaetigung zuruecknehmen"  on public.vereine_bestaetigungen;
-- Lesen wie die Anschriften selbst: alle Freigeschalteten.
create policy "Bestaetigungen lesen" on public.vereine_bestaetigungen for select to authenticated
  using (public.ist_freigeschaltet());
-- Stimmen nur fuer sich selbst.
create policy "Bestaetigung geben" on public.vereine_bestaetigungen for insert to authenticated
  with check (auth.uid() = person and public.ist_freigeschaltet());
create policy "Bestaetigung aendern" on public.vereine_bestaetigungen for update to authenticated
  using (auth.uid() = person) with check (auth.uid() = person and public.ist_freigeschaltet());
create policy "Bestaetigung zuruecknehmen" on public.vereine_bestaetigungen for delete to authenticated
  using (auth.uid() = person or public.ist_admin());


-- ======================================================================
-- v63: Fremde Spiele im Archiv nur mit dem Recht "archiv"
-- ======================================================================
--
-- Gewuenscht: Statistik und Archiv anderer Schiedsrichter sieht nur der
-- Betreiber (und wem er "Alle Spiele sehen" gibt), alle anderen nur die
-- eigenen. Bis hierher war spiele_archiv fuer jeden Freigeschalteten
-- ganz lesbar (v23) - die App filterte nur, und wer die Abfrage selbst
-- stellte, bekam alles. Siehe auch den Hinweis bei v40 ("archiv braucht
-- keine eigene Regel") - der gilt damit nicht mehr.
--
-- Wer liest: die eigene Abrechnung (nur eigene Zeilen, nach slugs
-- gefiltert), "Archiv aller Kollegen" (nur mit dem Recht) und die
-- Pflege "Doppelte Spiele" (nur der Betreiber, darf_recht ist fuer ihn
-- immer wahr). Der Workflow schreibt und liest mit dem Service-
-- Schluessel und ist von RLS nicht betroffen.
drop policy if exists "Archiv lesen" on public.spiele_archiv;
create policy "Archiv lesen" on public.spiele_archiv for select to authenticated
  using (public.mein_slug() = any (slugs) or public.darf_recht('archiv'));


-- ======================================================================
-- v64: Statistik und Archiv je Person, Speicherstand
-- ======================================================================
--
-- Bis hierher stand die Statistik jedes Schiedsrichters in daten.json,
-- und archiv.json samt Saisondateien trug die Spiele aller Kollegen.
-- Beide Dateien kann jeder Freigeschaltete entschluesseln - die Sperre
-- aus Fassung 321 sass nur in der Oberflaeche.
--
-- 1. statistik_person: eine Zeile je Person, vom Workflow geschrieben
--    (Service-Schluessel, umgeht RLS). Lesen: die eigene, oder alle mit
--    dem Recht "archiv". Sobald der Workflow hier schreiben kann, nimmt
--    er die Statistik aus daten.json heraus (statistik_in_db).
create table if not exists public.statistik_person (
  slug   text primary key,
  daten  jsonb not null,
  stand  timestamptz not null default now()
);
alter table public.statistik_person enable row level security;
drop policy if exists "Statistik lesen" on public.statistik_person;
create policy "Statistik lesen" on public.statistik_person for select to authenticated
  using (public.mein_slug() = slug or public.darf_recht('archiv'));

-- 2. tresor_archiv: der zweite Schluessel, mit dem archiv.json und
--    docs/archiv/*.json liegen. Wer ihn nicht bekommt, liest seine
--    eigenen Spiele aus spiele_archiv (v63).
--
--    Einrichten (einmal, vom Betreiber):
--      python tresor.py --neu                      -> neuer Wert
--      GitHub -> Secrets -> ARCHIV_SCHLUESSEL      = dieser Wert
--      insert into public.tresor_archiv (id, schluessel) values (1, '<derselbe Wert>')
--        on conflict (id) do update set schluessel = excluded.schluessel;
--    Der naechste Lauf stellt die Archivdateien um. Bis dahin liegen sie
--    mit dem gewohnten Schluessel, und nichts aendert sich.
create table if not exists public.tresor_archiv (
  id          int primary key default 1,
  schluessel  text not null,
  constraint tresor_archiv_nur_eine_zeile check (id = 1)
);
alter table public.tresor_archiv enable row level security;
drop policy if exists "Archivschluessel lesen"  on public.tresor_archiv;
drop policy if exists "Archivschluessel pflegen" on public.tresor_archiv;
create policy "Archivschluessel lesen" on public.tresor_archiv for select to authenticated
  using (public.darf_recht('archiv'));
create policy "Archivschluessel pflegen" on public.tresor_archiv for all to authenticated
  using (public.ist_admin()) with check (public.ist_admin());

-- 3. speicher_stand(): wie voll der Free Plan ist (500 MB Datenbank,
--    1 GB Dateien). Bisher schaetzte die App aus Zeilenzahlen; hier steht
--    die echte Zahl. Fuer den Betreiber und den Workflow (der warnt ab
--    80 %), sonst niemanden.
create or replace function public.speicher_stand()
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.ist_admin() then
    raise exception 'nur fuer den Betreiber';
  end if;
  return json_build_object(
    'datenbank', pg_database_size(current_database()),
    'dateien', coalesce((select sum((metadata->>'size')::bigint) from storage.objects), 0),
    'dateien_anzahl', (select count(*) from storage.objects)
  );
end;
$$;
revoke all on function public.speicher_stand() from public;
grant execute on function public.speicher_stand() to authenticated, service_role;


-- ======================================================================
-- v65: Fehlerberichte aus der App, "Bin unterwegs" / "Bin da"
-- ======================================================================
--
-- 1. app_fehler: Tritt bei einem Mitglied ein Fehler in der App auf,
--    schreibt die App Meldung, Seite, Fassung und Geraet hierher. Bis
--    Fassung 322 erfuhr der Betreiber davon nur, wenn jemand Bescheid
--    sagte - "seit is not defined" lag so zwoelf Fassungen lang draussen.
--    Schreiben: jeder Angemeldete, nur als er selbst. Lesen und
--    Aufraeumen: nur der Betreiber. Die Laengen sind begrenzt, damit
--    niemand die Tabelle als Ablage missbraucht; die App schickt
--    hoechstens fuenf Meldungen je Sitzung.
create table if not exists public.app_fehler (
  id       bigserial primary key,
  zeit     timestamptz not null default now(),
  user_id  uuid default auth.uid() references auth.users (id) on delete set null,
  slug     text,
  fassung  text,
  seite    text,
  meldung  text not null,
  stapel   text,
  geraet   text,
  constraint app_fehler_laengen check (length(meldung) <= 300 and coalesce(length(stapel), 0) <= 2000
    and coalesce(length(geraet), 0) <= 200 and coalesce(length(seite), 0) <= 120
    and coalesce(length(fassung), 0) <= 20 and coalesce(length(slug), 0) <= 80)
);
create index if not exists app_fehler_zeit on public.app_fehler (zeit desc);
alter table public.app_fehler enable row level security;
drop policy if exists "Fehler melden"     on public.app_fehler;
drop policy if exists "Fehler lesen"      on public.app_fehler;
drop policy if exists "Fehler aufraeumen" on public.app_fehler;
create policy "Fehler melden" on public.app_fehler for insert to authenticated
  with check (user_id = auth.uid());
create policy "Fehler lesen" on public.app_fehler for select to authenticated
  using (public.ist_admin());
create policy "Fehler aufraeumen" on public.app_fehler for delete to authenticated
  using (public.ist_admin());

-- 2. spiel_status: am Spieltag ein Tipp "Bin unterwegs" oder "Bin da" -
--    kein Standort, nur dieser Stand. Sehen darf ihn das Gespann des
--    Spiels (gespann: die Slugs, wie sie die App beim Setzen mitgibt)
--    und der Betreiber. Der Workflow schickt dem Gespann einen Push und
--    setzt danach "gemeldet".
create table if not exists public.spiel_status (
  kennung   text not null,
  user_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slug      text not null,
  name      text,
  status    text not null check (status in ('unterwegs', 'da')),
  gespann   text[] not null default '{}',
  zeit      timestamptz not null default now(),
  gemeldet  boolean not null default false,
  primary key (kennung, user_id)
);
alter table public.spiel_status enable row level security;
drop policy if exists "Status lesen"     on public.spiel_status;
drop policy if exists "Status setzen"    on public.spiel_status;
drop policy if exists "Status aendern"   on public.spiel_status;
drop policy if exists "Status loeschen"  on public.spiel_status;
create policy "Status lesen" on public.spiel_status for select to authenticated
  using (public.ist_freigeschaltet() and (public.mein_slug() = any (gespann) or public.ist_admin()));
create policy "Status setzen" on public.spiel_status for insert to authenticated
  with check (user_id = auth.uid() and public.ist_freigeschaltet());
create policy "Status aendern" on public.spiel_status for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.ist_freigeschaltet());
create policy "Status loeschen" on public.spiel_status for delete to authenticated
  using (user_id = auth.uid() or public.ist_admin());


-- ======================================================================
-- v66: Hallen bewerten
-- ======================================================================
--
-- Nach dem Spiel ein bis fuenf Sterne fuer Kabine, Parken und Eis. Eine
-- Bewertung je Person und Halle - wer wieder dort war, aendert sie. Die
-- Hallenseite zeigt den Mittelwert. Lesen: alle Freigeschalteten (wie
-- die Hallen-Hinweise), schreiben nur fuer sich selbst.
create table if not exists public.hallen_bewertung (
  halle    text not null,
  user_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kabine   smallint check (kabine between 1 and 5),
  parken   smallint check (parken between 1 and 5),
  eis      smallint check (eis between 1 and 5),
  kennung  text,
  zeit     timestamptz not null default now(),
  primary key (halle, user_id)
);
alter table public.hallen_bewertung enable row level security;
drop policy if exists "Bewertungen lesen"     on public.hallen_bewertung;
drop policy if exists "Bewertung abgeben"     on public.hallen_bewertung;
drop policy if exists "Bewertung aendern"     on public.hallen_bewertung;
drop policy if exists "Bewertung loeschen"    on public.hallen_bewertung;
create policy "Bewertungen lesen" on public.hallen_bewertung for select to authenticated
  using (public.ist_freigeschaltet());
create policy "Bewertung abgeben" on public.hallen_bewertung for insert to authenticated
  with check (user_id = auth.uid() and public.ist_freigeschaltet());
create policy "Bewertung aendern" on public.hallen_bewertung for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.ist_freigeschaltet());
create policy "Bewertung loeschen" on public.hallen_bewertung for delete to authenticated
  using (user_id = auth.uid() or public.ist_admin());



-- ======================================================================
-- v67: Abzeichen ausstellen
-- ======================================================================
--
-- Jeder kann bis zu drei seiner Abzeichen neben dem Namen zeigen
-- (Profil -> Abzeichen). Die Abzeichen selbst rechnet die App aus der
-- eigenen Statistik; gespeichert wird nur, welche jemand zeigen will.
-- Lesen: alle Freigeschalteten (wie Bild und Rufname in "kontakte"),
-- schreiben nur fuer sich selbst. Mehr als drei verhindert die Tabelle,
-- nicht nur die App.
create table if not exists public.abzeichen_vitrine (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  slug        text not null,
  ausgestellt text[] not null default '{}' check (cardinality(ausgestellt) <= 3),
  geaendert   timestamptz not null default now()
);
alter table public.abzeichen_vitrine enable row level security;
drop policy if exists "Vitrinen lesen"     on public.abzeichen_vitrine;
drop policy if exists "Vitrine anlegen"    on public.abzeichen_vitrine;
drop policy if exists "Vitrine aendern"    on public.abzeichen_vitrine;
drop policy if exists "Vitrine loeschen"   on public.abzeichen_vitrine;
create policy "Vitrinen lesen" on public.abzeichen_vitrine for select to authenticated
  using (public.ist_freigeschaltet());
-- Der Slug muss der eigene sein - sonst koennte jemand Abzeichen unter
-- fremdem Namen ausstellen.
create policy "Vitrine anlegen" on public.abzeichen_vitrine for insert to authenticated
  with check (user_id = auth.uid() and public.ist_freigeschaltet()
              and slug = (select p.slug from public.profile p where p.id = auth.uid()));
create policy "Vitrine aendern" on public.abzeichen_vitrine for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.ist_freigeschaltet()
              and slug = (select p.slug from public.profile p where p.id = auth.uid()));
create policy "Vitrine loeschen" on public.abzeichen_vitrine for delete to authenticated
  using (user_id = auth.uid() or public.ist_admin());


-- ======================================================================
-- v68: Seltenheit der Abzeichen, Sammel-Haken zuruecknehmen
-- ======================================================================
--
-- 1) Wer die Abzeichen eingeschaltet hat, meldet seine verdienten. Damit
--    zeigt die App "haben 3 von 40" und einen Rahmen in Gold, Silber oder
--    Bronze. Lesen kann jeder nur seine eigene Zeile; die Zahlen je
--    Abzeichen kommen aus abzeichen_seltenheit() - nie, wer es hat.
create table if not exists public.abzeichen_verdient (
  user_id   uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  ids       text[] not null default '{}' check (cardinality(ids) <= 100),
  geaendert timestamptz not null default now()
);
alter table public.abzeichen_verdient enable row level security;
drop policy if exists "Eigene Abzeichen lesen"    on public.abzeichen_verdient;
drop policy if exists "Eigene Abzeichen melden"   on public.abzeichen_verdient;
drop policy if exists "Eigene Abzeichen aendern"  on public.abzeichen_verdient;
drop policy if exists "Eigene Abzeichen loeschen" on public.abzeichen_verdient;
create policy "Eigene Abzeichen lesen" on public.abzeichen_verdient for select to authenticated
  using (user_id = auth.uid());
create policy "Eigene Abzeichen melden" on public.abzeichen_verdient for insert to authenticated
  with check (user_id = auth.uid() and public.ist_freigeschaltet());
create policy "Eigene Abzeichen aendern" on public.abzeichen_verdient for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.ist_freigeschaltet());
create policy "Eigene Abzeichen loeschen" on public.abzeichen_verdient for delete to authenticated
  using (user_id = auth.uid());

create or replace function public.abzeichen_seltenheit()
returns table (id text, anzahl integer, gesamt integer)
language sql stable security definer set search_path = public as $$
  select x.id, count(*)::int,
         (select count(*)::int from public.abzeichen_verdient)
    from public.abzeichen_verdient v, unnest(v.ids) as x(id)
   where public.ist_freigeschaltet()
   group by x.id;
$$;
revoke all on function public.abzeichen_seltenheit() from public, anon;
grant execute on function public.abzeichen_seltenheit() to authenticated;

-- 2) "Alle abhaken" in der Abrechnung setzt bei allen Spielen dieselbe
--    Uhrzeit in einsaetze.bezahlt. Ging das daneben, nimmt dieser Befehl
--    es im SQL-Editor zurueck - fuer eine Person, ueber ihren Namen
--    (Slug, wie in der Adresse der App, z. B. 'mustermann-max'):
--
--      select public.abhaken_zuruecknehmen('mustermann-max');
--          -> der letzte Sammel-Haken (juengste Uhrzeit an mehr als
--             einem Spiel); Ergebnis = Zahl der zurueckgesetzten Spiele
--      select public.abhaken_zuruecknehmen('mustermann-max', '2026-12-01');
--          -> jeder Haken ab diesem Tag, auch einzeln gesetzte
--
--    Nur fuer den Betreiber: die App darf die Funktion nicht aufrufen.
create or replace function public.abhaken_zuruecknehmen(p_slug text, p_seit timestamptz default null)
returns integer language plpgsql set search_path = public as $$
declare
  uid  uuid;
  wann timestamptz;
  n    integer;
begin
  select p.id into uid from public.profile p where p.slug = p_slug;
  if uid is null then
    raise exception 'Kein Konto mit dem Namen %', p_slug;
  end if;
  if p_seit is null then
    select e.bezahlt into wann from public.einsaetze e
     where e.user_id = uid and e.bezahlt is not null
     group by e.bezahlt having count(*) > 1
     order by e.bezahlt desc limit 1;
    if wann is null then return 0; end if;
    update public.einsaetze set bezahlt = null where user_id = uid and bezahlt = wann;
  else
    update public.einsaetze set bezahlt = null where user_id = uid and bezahlt >= p_seit;
  end if;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.abhaken_zuruecknehmen(text, timestamptz) from public, anon, authenticated;


-- ======================================================================
-- v69: Speicher je Person
-- ======================================================================
--
-- Admin -> Speicher zeigte nur die Summe aller Dateien. Wer wissen will,
-- wohin das 1 GB des Free Plans geht, braucht die Verteilung: je Person
-- und Bucket die Zahl und Groesse der Dateien. Die Person steht im
-- ersten Ordner des Pfads (<user_id>/<kennung>/<datei>) - so legt die
-- App jede Datei ab. Nur fuer Admins; alle anderen bekommen eine leere
-- Liste. Dateinamen verlassen die Funktion nicht.
create or replace function public.speicher_je_person()
returns table (uid uuid, anzeige text, bucket text, anzahl integer, bytes bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.ist_admin() then
    return;
  end if;
  return query
    select p.id, p.name::text, o.bucket_id::text, count(*)::integer,
           coalesce(sum((o.metadata->>'size')::bigint), 0)::bigint
      from storage.objects o
      left join public.profile p on p.id::text = split_part(o.name, '/', 1)
     group by p.id, p.name, o.bucket_id;
end;
$$;
revoke all on function public.speicher_je_person() from public, anon;
grant execute on function public.speicher_je_person() to authenticated;


-- ======================================================================
-- v70: Markierte Spiele in der Spielmappe
-- ======================================================================
--
-- Ein Stern am Spiel ("da war was, nachsehen") und ein Filter dafuer.
-- Eine eigene Tabelle statt einer Spalte an spielnotizen: markiert
-- werden auch Spiele ohne Notiz. Nur fuer einen selbst sichtbar. Fehlt
-- die Tabelle, merkt sich die App die Sterne auf dem Geraet.
create table if not exists public.spiel_marken (
  user_id  uuid not null references auth.users (id) on delete cascade,
  kennung  text not null,
  beginn   timestamptz,
  paarung  text,
  angelegt timestamptz not null default now(),
  primary key (user_id, kennung)
);
alter table public.spiel_marken enable row level security;
drop policy if exists "eigene Marken lesen"    on public.spiel_marken;
drop policy if exists "eigene Marken anlegen"  on public.spiel_marken;
drop policy if exists "eigene Marken aendern"  on public.spiel_marken;
drop policy if exists "eigene Marken loeschen" on public.spiel_marken;
create policy "eigene Marken lesen"    on public.spiel_marken for select using (auth.uid() = user_id);
create policy "eigene Marken anlegen"  on public.spiel_marken for insert with check (auth.uid() = user_id);
create policy "eigene Marken aendern"  on public.spiel_marken for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "eigene Marken loeschen" on public.spiel_marken for delete using (auth.uid() = user_id);


-- ======================================================================
-- v71: Problem melden
-- ======================================================================
--
-- App-Fehler (v65) faengt die App selbst. Was sie nicht sieht - ein
-- falscher Betrag, ein Knopf, der nichts tut, ein abgeschnittener Text -
-- kam bisher per WhatsApp, ohne Fassung und Seite. Unter Mehr ->
-- "Problem melden" schreibt man jetzt einen Satz, haengt auf Wunsch ein
-- Bildschirmfoto an, Seite, Fassung und Geraet kommen von selbst dazu.
-- Schreiben: jeder Angemeldete, nur als er selbst. Lesen: die eigenen
-- Meldungen (mit Stand "erledigt") und der Betreiber alle. Abhaken und
-- Loeschen: nur der Betreiber. Laengen begrenzt wie bei app_fehler.
create table if not exists public.rueckmeldungen (
  id        bigserial primary key,
  zeit      timestamptz not null default now(),
  user_id   uuid default auth.uid() references auth.users (id) on delete set null,
  slug      text,
  fassung   text,
  seite     text,
  geraet    text,
  text      text not null,
  bild_pfad text,
  erledigt  timestamptz,
  constraint rueckmeldungen_laengen check (length(text) between 1 and 2000
    and coalesce(length(seite), 0) <= 120 and coalesce(length(fassung), 0) <= 20
    and coalesce(length(geraet), 0) <= 200 and coalesce(length(slug), 0) <= 80
    and coalesce(length(bild_pfad), 0) <= 200)
);
create index if not exists rueckmeldungen_zeit on public.rueckmeldungen (zeit desc);
alter table public.rueckmeldungen enable row level security;
drop policy if exists "Problem melden"         on public.rueckmeldungen;
drop policy if exists "Meldungen lesen"        on public.rueckmeldungen;
drop policy if exists "Meldungen abhaken"      on public.rueckmeldungen;
drop policy if exists "Meldungen aufraeumen"   on public.rueckmeldungen;
create policy "Problem melden" on public.rueckmeldungen for insert to authenticated
  with check (user_id = auth.uid() and erledigt is null);
create policy "Meldungen lesen" on public.rueckmeldungen for select to authenticated
  using (user_id = auth.uid() or public.ist_admin());
create policy "Meldungen abhaken" on public.rueckmeldungen for update to authenticated
  using (public.ist_admin()) with check (public.ist_admin());
create policy "Meldungen aufraeumen" on public.rueckmeldungen for delete to authenticated
  using (public.ist_admin());

-- Die Bildschirmfotos: eigener Ordner je Person (<user_id>/<zeit>.jpg),
-- lesen die Person selbst und der Betreiber. Hoechstens 5 MB, nur Bilder.
insert into storage.buckets (id, name, public) values ('rueckmeldungen', 'rueckmeldungen', false)
  on conflict (id) do nothing;
update storage.buckets
   set file_size_limit = 5242880,
       allowed_mime_types = array['image/jpeg','image/png','image/webp']
 where id = 'rueckmeldungen';

drop policy if exists "Meldebilder lesen"     on storage.objects;
drop policy if exists "Meldebilder hochladen" on storage.objects;
drop policy if exists "Meldebilder loeschen"  on storage.objects;
create policy "Meldebilder lesen" on storage.objects for select to authenticated
  using (bucket_id = 'rueckmeldungen'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.ist_admin()));
create policy "Meldebilder hochladen" on storage.objects for insert to authenticated
  with check (bucket_id = 'rueckmeldungen'
              and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Meldebilder loeschen" on storage.objects for delete to authenticated
  using (bucket_id = 'rueckmeldungen'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.ist_admin()));


-- ======================================================================
-- v72: Antwort auf gemeldete Probleme
-- ======================================================================
--
-- Bis Fassung 337 sah, wer ein Problem gemeldet hatte, nur "offen" oder
-- "erledigt". Jetzt schreibt der Betreiber eine kurze Antwort; der
-- Meldende liest sie unter "Deine Meldungen" (Lese-Regel aus v71: die
-- eigenen Zeilen), und der stuendliche Lauf schickt dazu einen Push.
-- Schreiben darf die Spalten nur der Betreiber - die Regel "Meldungen
-- abhaken" aus v71 gilt fuer die ganze Zeile.
alter table public.rueckmeldungen add column if not exists antwort    text;
alter table public.rueckmeldungen add column if not exists antwort_am timestamptz;
do $$ begin
  alter table public.rueckmeldungen add constraint rueckmeldungen_antwort_laenge
    check (coalesce(length(antwort), 0) <= 1000);
exception when duplicate_object then null;
end $$;


-- ======================================================================
-- v73: Saisons
-- ======================================================================
--
-- Die Saisongrenze ist der 1. Juli (saison_von() in esrw_ical.py,
-- saisonAus() in der App). Bisher merkte niemand den Wechsel: Gebuehren,
-- Spielzeiten, Antrittsstaerken und Abo standen einfach weiter auf der
-- alten Saison. Je Saison jetzt eine Zeile:
--   * der stuendliche Lauf traegt erstes und letztes Spiel ein, sobald er
--     eines der Saison sieht, und wann er sie eingefroren hat;
--   * der Betreiber setzt "vorbereitet", wenn er unter Admin ->
--     Saisonwechsel die Einstellungen uebernommen hat. Bis dahin steht der
--     Wechsel in "Was ansteht" und im Pflege-Push.
create or replace function public.saison_von(t timestamptz)
returns text language sql stable as $$
  select case when extract(month from t at time zone 'Europe/Berlin') >= 7
    then extract(year from t at time zone 'Europe/Berlin')::int || '/'
         || lpad(((extract(year from t at time zone 'Europe/Berlin')::int + 1) % 100)::text, 2, '0')
    else (extract(year from t at time zone 'Europe/Berlin')::int - 1) || '/'
         || lpad((extract(year from t at time zone 'Europe/Berlin')::int % 100)::text, 2, '0')
  end
$$;

create table if not exists public.saisons (
  saison          text primary key,         -- "2027/28"
  beginn          date not null,            -- 2027-07-01
  ende            date not null,            -- 2028-06-30
  erstes_spiel    timestamptz,              -- vom Lauf gesetzt
  letztes_spiel   timestamptz,
  spiele          int,
  eingefroren     timestamptz,              -- docs/archiv/<saison>.json geschrieben
  vorbereitet     timestamptz,              -- Betreiber hat uebernommen
  vorbereitet_von text,
  notiz           text,
  geaendert       timestamptz not null default now(),
  constraint saisons_form check (saison ~ '^[0-9]{4}/[0-9]{2}$'),
  constraint saisons_notiz check (coalesce(length(notiz), 0) <= 500)
);
alter table public.saisons enable row level security;
drop policy if exists "Saisons lesen"   on public.saisons;
drop policy if exists "Saisons pflegen" on public.saisons;
-- Lesen: Freigeschaltete (die App fragt, ob die Saison vorbereitet ist).
create policy "Saisons lesen" on public.saisons for select to authenticated
  using (public.ist_freigeschaltet());
-- Schreiben: nur der Betreiber; der Workflow schreibt mit service_role.
create policy "Saisons pflegen" on public.saisons for all to authenticated
  using (public.ist_admin()) with check (public.ist_admin());
-- Die laufende Saison gilt als vorbereitet: die App kam mitten in ihr
-- dazu, und alles steht schon auf 2026/27. Sonst meldete der erste Lauf
-- nach dem Einspielen "neue Saison 2026/27 erkannt".
insert into public.saisons (saison, beginn, ende, vorbereitet, vorbereitet_von)
values ('2026/27', '2026-07-01', '2027-06-30', now(), 'schema.sql v73')
on conflict (saison) do nothing;


-- ======================================================================
-- v74: Gebuehrensaetze je Saison
-- ======================================================================
--
-- Eine Abweichung galt bisher fuer jedes Spiel, egal aus welcher Saison.
-- Aenderte der ESRW zum 1. Juli einen Satz, haette ein nachgetragenes
-- Spiel der alten Saison den neuen bekommen - auf einer Rechnung an einen
-- Verein. Jetzt gehoert jede Zeile zu einer Saison, und ein Spiel wird
-- nach den Zeilen seiner Saison gerechnet (App: ordnungFuer(), Lauf:
-- gebuehren_fuer()). Die bisherigen Zeilen galten fuer 2026/27.
--
-- Eine neue Saison erbt nichts von selbst: unter Admin -> Saisonwechsel
-- uebernimmt der Betreiber die Saetze der alten. Dabei friert die App die
-- alte Saison ein (eine Zeile je Satz, von = "Saisonwechsel"), damit eine
-- spaetere Aenderung an gebuehren.json sie nicht mehr verschiebt.
alter table public.gebuehren_saetze add column if not exists saison text;
update public.gebuehren_saetze set saison = '2026/27' where saison is null;
alter table public.gebuehren_saetze alter column saison set default public.saison_von(now());
alter table public.gebuehren_saetze alter column saison set not null;
do $$ begin
  if exists (select 1 from pg_constraint
              where conrelid = 'public.gebuehren_saetze'::regclass and contype = 'p'
                and array_length(conkey, 1) = 1) then
    alter table public.gebuehren_saetze drop constraint gebuehren_saetze_pkey;
    alter table public.gebuehren_saetze add constraint gebuehren_saetze_pkey primary key (saison, pfad);
  end if;
end $$;
do $$ begin
  alter table public.gebuehren_saetze add constraint gebuehren_saetze_saison
    check (saison ~ '^[0-9]{4}/[0-9]{2}$');
exception when duplicate_object then null;
end $$;


-- ======================================================================
-- v75: Einsatzklassen und Spielzeiten je Saison
-- ======================================================================
--
-- einsatz_klassen hatte saison_a ("gilt 2026/27") und saison_b ("gilt
-- 2027/28") - im naechsten Jahr haette man die Bedeutung der Spalten
-- verschieben muessen. Jetzt traegt jede Zeile ihre Saison: saison_a gilt
-- in "saison", saison_b ist das, was die Bestimmungen fuer die Saison
-- danach schon ankuendigen. Beim Saisonwechsel wird saison_b zur neuen
-- saison_a (Admin -> Saisonwechsel).
--
-- Spielzeiten genauso: eine Zeile je Saison und Liga, die App zeigt je
-- Liga die neueste Saison bis zur laufenden.
alter table public.einsatz_klassen add column if not exists saison text;
update public.einsatz_klassen set saison = '2026/27' where saison is null;
alter table public.einsatz_klassen alter column saison set default public.saison_von(now());
alter table public.einsatz_klassen alter column saison set not null;
do $$ begin
  if exists (select 1 from pg_constraint
              where conrelid = 'public.einsatz_klassen'::regclass and contype = 'p'
                and array_length(conkey, 1) = 1) then
    alter table public.einsatz_klassen drop constraint einsatz_klassen_pkey;
    alter table public.einsatz_klassen add constraint einsatz_klassen_pkey primary key (saison, was);
  end if;
end $$;

alter table public.spielzeiten add column if not exists saison text;
update public.spielzeiten set saison = '2026/27' where saison is null;
alter table public.spielzeiten alter column saison set default public.saison_von(now());
alter table public.spielzeiten alter column saison set not null;
do $$ begin
  if exists (select 1 from pg_constraint
              where conrelid = 'public.spielzeiten'::regclass and contype = 'p'
                and array_length(conkey, 1) = 1) then
    alter table public.spielzeiten drop constraint spielzeiten_pkey;
    alter table public.spielzeiten add constraint spielzeiten_pkey primary key (saison, liga);
  end if;
end $$;


-- ======================================================================
-- v76: Vereine ohne Rechnung (Fassung 343)
-- ======================================================================
--
-- Turnier- und Auswahlteams bekommen keine Rechnung. Bis jetzt standen
-- sie nur in docs/vereine-vorschlag.json (keine_vereine) - was dort
-- fehlte, meldeten Pflegeseite und Pflege-Push fuer immer als Verein ohne
-- Anschrift. Jetzt laesst sich ein Verein in der App ignorieren
-- (Admin -> Vereinsanschriften). Lesen alle Freigeschalteten (die
-- Rechnungsvorschlaege brauchen es), pflegen wer Stammdaten darf.
create table if not exists public.vereine_ignoriert (
  verein       text primary key,
  angelegt     timestamptz not null default now(),
  angelegt_von uuid references auth.users(id) on delete set null
);
alter table public.vereine_ignoriert enable row level security;
drop policy if exists "Ignorierte lesen"   on public.vereine_ignoriert;
drop policy if exists "Ignorierte pflegen" on public.vereine_ignoriert;
create policy "Ignorierte lesen"   on public.vereine_ignoriert for select to authenticated
  using (public.ist_freigeschaltet());
create policy "Ignorierte pflegen" on public.vereine_ignoriert for all to authenticated
  using (public.obmann_darf('stammdaten')) with check (public.obmann_darf('stammdaten'));

-- ======================================================================
-- v77: Mitteilungsverlauf (Fassung 346)
-- ======================================================================
--
-- Was der Workflow jemandem geschickt hat, mit Titel und Text, 14 Tage
-- lang. Bisher wusste nur das Geraet selbst davon (IndexedDB im Service
-- Worker, die letzten zehn) - auf dem zweiten Handy stand nichts, und
-- push_gesendet kennt nur Schluessel, keinen Text: einen falschen
-- Pflege-Push konnte niemand mehr nachlesen. Schreiben tut nur der
-- Workflow (Service-Schluessel), lesen und loeschen nur man selbst.
create table if not exists public.push_verlauf (
  id        bigint generated always as identity primary key,
  user_id   uuid not null references auth.users (id) on delete cascade,
  titel     text not null,
  text      text,
  url       text,
  tag       text,
  gesendet  timestamptz not null default now()
);
create index if not exists push_verlauf_wer on public.push_verlauf (user_id, gesendet desc);
alter table public.push_verlauf enable row level security;
drop policy if exists "eigene Mitteilungen lesen"   on public.push_verlauf;
drop policy if exists "eigene Mitteilungen loeschen" on public.push_verlauf;
create policy "eigene Mitteilungen lesen"   on public.push_verlauf for select to authenticated
  using (auth.uid() = user_id);
create policy "eigene Mitteilungen loeschen" on public.push_verlauf for delete to authenticated
  using (auth.uid() = user_id);


-- ======================================================================
-- v78: Verlauf der Hallen-Zuordnungen (Fassung 347)
-- ======================================================================
--
-- vereine_extra kennt nur den letzten Stand. Wer "Soest" falsch
-- zugeordnet hatte, sah nicht, was vorher galt, und auch nicht, wer es
-- war. Den Verlauf schreibt ein Trigger - so zaehlt jede Stelle, die
-- zuordnet (Admin-Liste, freies Feld, Spielseite), und auch das
-- Loeschen. "von" ist der Name aus dem Profil des Angemeldeten, nicht
-- das Feld, das die App mitschickt. Lesen darf, wer Stammdaten pflegt;
-- schreiben nur der Trigger.
create table if not exists public.zuordnung_verlauf (
  id         bigint generated always as identity primary key,
  verein     text not null,
  halle_alt  text,
  halle_neu  text,
  von        text,
  am         timestamptz not null default now()
);
create index if not exists zuordnung_verlauf_am on public.zuordnung_verlauf (am desc);
alter table public.zuordnung_verlauf enable row level security;
drop policy if exists "Zuordnungsverlauf lesen" on public.zuordnung_verlauf;
create policy "Zuordnungsverlauf lesen" on public.zuordnung_verlauf for select to authenticated
  using (public.obmann_darf('stammdaten'));

create or replace function public.zuordnung_merken() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  wer text := (select coalesce(nullif(p.name, ''), p.slug) from public.profile p where p.id = auth.uid());
begin
  if tg_op = 'DELETE' then
    insert into public.zuordnung_verlauf (verein, halle_alt, halle_neu, von)
      values (old.verein, old.halle, null, coalesce(wer, old.von));
    return old;
  end if;
  if tg_op = 'UPDATE' and old.halle is not distinct from new.halle then
    return new;
  end if;
  insert into public.zuordnung_verlauf (verein, halle_alt, halle_neu, von)
    values (new.verein, case when tg_op = 'UPDATE' then old.halle end, new.halle, coalesce(wer, new.von));
  return new;
end $$;
revoke all on function public.zuordnung_merken() from public, anon, authenticated;
drop trigger if exists zuordnung_merken on public.vereine_extra;
create trigger zuordnung_merken after insert or update or delete on public.vereine_extra
  for each row execute function public.zuordnung_merken();


-- ======================================================================
-- v79: Wiederholtes Einspielen fasst keine Daten mehr an (Fassung 351)
-- ======================================================================
-- Diese Datei wird immer ganz eingespielt. Alles darin laeuft also bei
-- jedem Einspielen wieder - auch Abschnitte, die nur einmal gedacht
-- waren. Drei davon haben dabei Daten veraendert:
--
--   v18  "drop column if exists bezahlt" sollte die alte Ja/Nein-Spalte
--        wegraeumen. Seit v41 heisst die Haken-Spalte wieder "bezahlt"
--        (ein Zeitpunkt) - der Befehl loeschte sie bei jedem Einspielen
--        samt allen Haken, v41 legte sie gleich danach leer wieder an.
--        Das war "nach jedem neuen Schema ist nichts mehr abgehakt".
--        Jetzt nur noch, solange die Spalte Ja/Nein ist.
--   v40  gab jedem mit irgendeinem Recht das Recht "archiv" - auch dem,
--        dem der Betreiber es inzwischen bewusst genommen hatte.
--   v47  schrieb Kennungen mit Reststrich um und loeschte dabei Zeilen.
--
-- Regel ab hier: ein Datenbefehl in dieser Datei muss beim zweiten Lauf
-- ein Nullschritt sein. "update ... where x is null" ja; "drop column"
-- auf einen Namen, den spaeter wieder etwas anlegt, nie.

-- 1. Haken aus bezahlten Rechnungen zurueckholen. Steht an einer
--    Rechnung der Zahlungseingang, aber an KEINEM ihrer Spiele ein Haken,
--    hat v18 sie genommen - die App setzt beim Eingang alle zugleich
--    (zahlungSetzen). Ist auch nur eines abgehakt, war es Absicht, und
--    es bleibt, wie es ist. Beim zweiten Lauf ein Nullschritt.
update public.einsaetze e
   set bezahlt = (r.gezahlt_am::timestamp at time zone 'UTC')
  from public.rechnungen r
 where r.gezahlt_am is not null
   and r.user_id = e.user_id
   and e.kennung = any (r.kennungen)
   and e.bezahlt is null
   and not exists (select 1 from public.einsaetze x
                    where x.user_id = r.user_id and x.kennung = any (r.kennungen)
                      and x.bezahlt is not null);

-- Haken ohne Rechnung (bar auf die Hand, von Hand abgehakt) stehen nur in
-- einer Sicherung von VOR dem Einspielen. Zurueckholen, wenn sie als
-- Tabelle sicherung_einsaetze (Spalten id, bezahlt) eingespielt ist:
--
--   update public.einsaetze e set bezahlt = s.bezahlt
--     from sicherung_einsaetze s
--    where s.id = e.id and e.bezahlt is null and s.bezahlt is not null;
--
-- Die App holt ausserdem selbst zurueck, was ein Geraet noch im
-- Zwischenspeicher hat und seitdem niemand geaendert hat.

-- 2. Spiele zusammenfuehren. Die Fassung aus v56 verschmolz
--    "abgerechnet" (seit v18 keine Spalte mehr) und behandelte "belege"
--    als Array (ist jsonb) - jeder Aufruf brach mit "column does not
--    exist" ab, bevor irgendetwas umgehaengt war. Dazu die Tabellen, die
--    seit v56 an einer Kennung haengen.
create or replace function public.spiele_zusammenfuehren(p_alt text, p_neu text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  ergebnis jsonb := '{}'::jsonb;
  n int;
begin
  if not public.ist_admin() then
    raise exception 'Nur der Betreiber darf Spiele zusammenfuehren.';
  end if;
  if p_alt is null or p_neu is null or p_alt = p_neu then
    raise exception 'Alte und neue Kennung muessen verschieden und gesetzt sein.';
  end if;

  update public.einsaetze z set
      km            = coalesce(z.km, a.km),
      km_satz       = coalesce(z.km_satz, a.km_satz),
      verguetung    = coalesce(z.verguetung, a.verguetung),
      auslagen      = coalesce(z.auslagen, a.auslagen),
      verpflegung   = coalesce(z.verpflegung, a.verpflegung),
      bezahlt       = coalesce(z.bezahlt, a.bezahlt),
      ausgefallen   = z.ausgefallen or a.ausgefallen,
      uebergreifend = z.uebergreifend or a.uebergreifend,
      notiz         = coalesce(nullif(z.notiz, ''), a.notiz),
      belege        = case when jsonb_typeof(z.belege) = 'array' and jsonb_array_length(z.belege) > 0
                           then z.belege else a.belege end
    from public.einsaetze a
   where z.kennung = p_neu and a.kennung = p_alt and a.user_id = z.user_id;
  delete from public.einsaetze a where a.kennung = p_alt
    and exists (select 1 from public.einsaetze b where b.user_id = a.user_id and b.kennung = p_neu);
  update public.einsaetze set kennung = p_neu where kennung = p_alt;
  get diagnostics n = row_count; ergebnis := ergebnis || jsonb_build_object('einsaetze', n);

  update public.spielnotizen z set text = a.text || E'\n\n' || z.text
    from public.spielnotizen a
   where z.kennung = p_neu and a.kennung = p_alt and a.user_id = z.user_id
     and a.text is not null and a.text <> '' and a.text <> z.text;
  delete from public.spielnotizen a where a.kennung = p_alt
    and exists (select 1 from public.spielnotizen b where b.user_id = a.user_id and b.kennung = p_neu);
  update public.spielnotizen set kennung = p_neu where kennung = p_alt;
  get diagnostics n = row_count; ergebnis := ergebnis || jsonb_build_object('notizen', n);

  delete from public.gesuche a where a.kennung = p_alt
    and exists (select 1 from public.gesuche b where b.user_id = a.user_id and b.kennung = p_neu);
  update public.gesuche set kennung = p_neu where kennung = p_alt;
  get diagnostics n = row_count; ergebnis := ergebnis || jsonb_build_object('gesuche', n);

  delete from public.mitfahrten a where a.kennung = p_alt
    and exists (select 1 from public.mitfahrten b where b.user_id = a.user_id and b.kennung = p_neu);
  update public.mitfahrten set kennung = p_neu where kennung = p_alt;
  get diagnostics n = row_count; ergebnis := ergebnis || jsonb_build_object('mitfahrten', n);

  delete from public.spiel_meldungen a where a.kennung = p_alt
    and exists (select 1 from public.spiel_meldungen b where b.user_id = a.user_id and b.kennung = p_neu);
  update public.spiel_meldungen set kennung = p_neu where kennung = p_alt;

  -- Seit v56 dazugekommen: Status "unterwegs/da" (v65) und markierte
  -- Spiele (v70) je Person eindeutig, Dokumente (v58) und Bewertungen
  -- (v66) tragen die Kennung nur zum Nachsehen.
  delete from public.spiel_status a where a.kennung = p_alt
    and exists (select 1 from public.spiel_status b where b.user_id = a.user_id and b.kennung = p_neu);
  update public.spiel_status set kennung = p_neu where kennung = p_alt;
  delete from public.spiel_marken a where a.kennung = p_alt
    and exists (select 1 from public.spiel_marken b where b.user_id = a.user_id and b.kennung = p_neu);
  update public.spiel_marken set kennung = p_neu where kennung = p_alt;
  update public.spiel_dokumente set kennung = p_neu where kennung = p_alt;
  update public.hallen_bewertung set kennung = p_neu where kennung = p_alt;

  update public.spielkommentare set kennung = p_neu where kennung = p_alt;
  get diagnostics n = row_count; ergebnis := ergebnis || jsonb_build_object('kommentare', n);

  update public.rechnungen
     set kennungen = array_replace(kennungen, p_alt, p_neu)
   where kennungen @> array[p_alt];
  get diagnostics n = row_count; ergebnis := ergebnis || jsonb_build_object('rechnungen', n);

  update public.push_gesendet set schluessel = replace(schluessel, p_alt, p_neu)
   where schluessel like '%' || p_alt;

  delete from public.spiel_korrekturen where kennung = p_alt
    and exists (select 1 from public.spiel_korrekturen b where b.kennung = p_neu);
  update public.spiel_korrekturen set kennung = p_neu where kennung = p_alt;

  delete from public.spiele_archiv where kennung = p_alt;

  insert into public.spiel_zusammen (alt, neu, von)
       values (p_alt, p_neu, coalesce((select name from public.profile where id = auth.uid()), 'Betreiber'))
  on conflict (alt) do update set neu = excluded.neu, geaendert = now();
  update public.spiel_zusammen set neu = p_neu where neu = p_alt;

  return ergebnis;
end $$;
revoke all on function public.spiele_zusammenfuehren(text, text) from public;
grant execute on function public.spiele_zusammenfuehren(text, text) to authenticated;


-- ======================================================================
-- v80: Schema-Waechter (Fassung 352) - keine Aenderung an der Datenbank
-- ======================================================================
-- Dieser Abschnitt aendert nichts; er haelt fest, wer seit v79 aufpasst.
-- sicherung_probe.py spielt sonntags die neueste Sicherung in eine
-- Wegwerf-Postgres ein und danach diese Datei noch ZWEIMAL darueber:
--
--   1. Mal  so wie der Betreiber beim naechsten Einspielen - was sich
--           dabei aendert, steht nur im Protokoll (eine Reparatur wie in
--           v79 darf das einmal).
--   2. Mal  muss ein Nullschritt sein. Aendert sich eine Tabelle (Zeilen,
--           Inhalt oder Spalten), sucht die Probe die Anweisung, die es
--           war, und legt ein Issue an. Ebenso fuer Anweisungen, die beim
--           Wiederholen scheitern.
--
-- Ein Fall fuer ihn waere v50 gewesen: "on conflict do update set aktiv
-- = true, geaendert = now()" schaltete das Design bei jedem Einspielen
-- wieder an (seit Fassung 352 "do nothing").


-- ======================================================================
-- v81: Schema-Stand und Probe der Sicherung im Adminbereich (Fassung 353)
-- ======================================================================
-- Welcher Abschnitt dieser Datei zuletzt eingespielt wurde, wusste bisher
-- nur, wer es getan hat. Die App erwartet einen Stand (SCHEMA_SOLL in
-- docs/mitglieder.js); lag die Datenbank dahinter, blieben einzelne Teile
-- still leer - rechnungen.gezahlt_am vor v54 zum Beispiel. Jetzt steht der
-- Stand hier, und der Adminbereich sagt "Datenbank auf vN, App erwartet vM".
--
-- JEDER KUENFTIGE ABSCHNITT ENDET MIT  select public.schema_stand_setzen(N);
-- und SCHEMA_SOLL zaehlt mit (test_esrw.py prueft beides). Die Funktion
-- setzt nur hoeher, nie zurueck: ein zweites Einspielen aendert nichts
-- (Schema-Waechter, v80).
create table if not exists public.schema_stand (
  id           int primary key default 1 check (id = 1),
  fassung      int not null,
  eingespielt  timestamptz not null default now()
);
alter table public.schema_stand enable row level security;
-- Nur eine Zahl und ein Datum. Lesen duerfen alle Angemeldeten: auch ein
-- Kollege soll erfahren, dass eine Funktion auf die Datenbank wartet.
drop policy if exists "Schema-Stand lesen" on public.schema_stand;
create policy "Schema-Stand lesen" on public.schema_stand for select
  to authenticated using (true);

-- Seit Fassung 354 gibt sie einen Satz zurueck. Mit "returns void" stand
-- nach dem Einspielen nur "NULL" im SQL-Editor, und man wusste nicht, ob
-- es geklappt hatte. Den Rueckgabetyp aendert "create or replace" nicht,
-- deshalb vorher drop - an der Funktion haengt nichts.
drop function if exists public.schema_stand_setzen(int);
create function public.schema_stand_setzen(n int) returns text
language sql security definer set search_path = public as $$
  insert into public.schema_stand (id, fassung) values (1, n)
  on conflict (id) do update set fassung = excluded.fassung, eingespielt = now()
    where public.schema_stand.fassung < excluded.fassung;
  select 'Fertig: Datenbank auf v' || fassung || ' (seit '
    || to_char(eingespielt at time zone 'Europe/Berlin', 'DD.MM.YYYY, HH24:MI') || ' Uhr)'
  from public.schema_stand where id = 1;
$$;
-- Nur der SQL-Editor (Eigentuemer) setzt den Stand, niemand aus der App.
revoke all on function public.schema_stand_setzen(int) from public, anon, authenticated;

-- Ergebnis der woechentlichen Probe (sicherung_probe.py): gruen oder rot
-- und was gescheitert ist. Bisher stand das nur in GitHub Actions und,
-- wenn rot, in einem Issue - das niemand schloss, wenn es wieder gruen
-- war. Schreiben tut nur der Workflow (service_role, umgeht RLS); lesen
-- nur der Betreiber, denn in den Befunden stehen Tabellen und Anweisungen.
create table if not exists public.probe_lauf (
  id          bigserial primary key,
  zeitpunkt   timestamptz not null default now(),
  ok          boolean not null,
  sicherung   text,                          -- Datei der geprueften Sicherung
  tabellen    int not null default 0,
  zeilen      bigint not null default 0,
  befunde     jsonb not null default '[]'::jsonb
);
alter table public.probe_lauf enable row level security;
drop policy if exists "Probelauf lesen" on public.probe_lauf;
create policy "Probelauf lesen" on public.probe_lauf for select
  using (public.ist_admin());

select public.schema_stand_setzen(81);


-- ======================================================================
-- v82: "Gesehen" im Gespann, Push-Geraete je Konto
-- ======================================================================
--
-- 1. Nach einer Verlegung ruft einer im Gespann herum, ob alle die neue
--    Zeit kennen. Die App haelt jetzt fest, wem sie die Aenderung
--    gezeigt hat. "stand" ist der Stand genau der Aenderung, die zu sehen
--    war (aus protokoll.json), nicht die Uhrzeit des Ansehens: wird das
--    Spiel danach noch einmal verlegt, gilt der alte Vermerk nicht mehr.
--
--    Lesen darf nur, wer selbst im Gespann steht - auch der Betreiber
--    nicht, denn wann jemand in die App sieht, geht ihn nichts an. Der
--    Name steht nicht drin, den kennt die App aus dem Spiel. Schreiben
--    kann jeder nur fuer sich: user_id und slug muessen die eigenen sein.
--
--    In spiele_zusammenfuehren() fehlt die Tabelle mit Absicht: auch das
--    Protokoll haengt nicht um, und ohne Aenderung im Protokoll zeigt die
--    App keinen Vermerk. Der Workflow raeumt nach 30 Tagen auf.
create table if not exists public.spiel_gesehen (
  kennung     text not null,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slug        text not null,
  gespann     text[] not null default '{}',
  stand       timestamptz not null,
  gesehen_am  timestamptz not null default now(),
  primary key (kennung, user_id)
);
alter table public.spiel_gesehen enable row level security;
drop policy if exists "Gesehen lesen"    on public.spiel_gesehen;
drop policy if exists "Gesehen setzen"   on public.spiel_gesehen;
drop policy if exists "Gesehen aendern"  on public.spiel_gesehen;
drop policy if exists "Gesehen loeschen" on public.spiel_gesehen;
create policy "Gesehen lesen" on public.spiel_gesehen for select to authenticated
  using (public.ist_freigeschaltet() and (user_id = auth.uid() or public.mein_slug() = any (gespann)));
create policy "Gesehen setzen" on public.spiel_gesehen for insert to authenticated
  with check (user_id = auth.uid() and public.ist_freigeschaltet() and slug = public.mein_slug());
create policy "Gesehen aendern" on public.spiel_gesehen for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.ist_freigeschaltet() and slug = public.mein_slug());
create policy "Gesehen loeschen" on public.spiel_gesehen for delete to authenticated
  using (user_id = auth.uid());

-- 2. Admin -> "Wer fehlt noch?": wer im Plan steht und keine Nachricht
--    bekommt. push_abos kann jeder nur fuer sich lesen, und das bleibt
--    so - Endpunkt und Schluessel eines Geraets gehen niemanden etwas an.
--    Die Funktion gibt dem Betreiber nur die Zahl der Geraete je Konto.
create or replace function public.push_geraete_je_konto()
returns table (uid uuid, geraete integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.ist_admin() then
    return;
  end if;
  return query
    select a.user_id, count(*)::integer from public.push_abos a group by a.user_id;
end;
$$;
revoke all on function public.push_geraete_je_konto() from public, anon;
grant execute on function public.push_geraete_je_konto() to authenticated;

select public.schema_stand_setzen(82);


-- ======================================================================
-- v83: Portal - alle Spiele des Verbands, Kollegen geben sich frei
-- ======================================================================
--
-- Der Workflow "Spielplan holen" liest die Ligaseiten von ehv-nrw.de und
-- legt jedes Spiel hier ab. Kollegen melden je Spiel oder je Tag "Ich
-- kann" oder "Kann nicht", Obmaenner und Betreiber sehen die Antworten am
-- Spiel.
--
-- Startet abgeschaltet. Solange "portal" unter Admin -> Funktionen aus
-- ist, liest hier niemand etwas ausser dem Betreiber - auch ein Obmann
-- mit dem Recht "portal" nicht. Das steht in den beiden Funktionen unten
-- und nicht nur in der App.
insert into public.funktionen (schluessel, aktiv) values ('portal', false)
  on conflict (schluessel) do nothing;

create or replace function public.portal_an()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select aktiv from public.funktionen where schluessel = 'portal'), false);
$$;
-- Wer den Spielplan sieht und sich freigeben kann
create or replace function public.portal_sichtbar()
returns boolean language sql stable security definer set search_path = public as $$
  select public.ist_admin() or (public.portal_an() and public.ist_freigeschaltet());
$$;
-- Wer sieht, welche Kollegen sich gemeldet haben
create or replace function public.portal_fuehren()
returns boolean language sql stable security definer set search_path = public as $$
  select public.ist_admin() or (public.portal_an() and public.darf_recht('portal'));
$$;
revoke all on function public.portal_an() from public, anon;
revoke all on function public.portal_sichtbar() from public, anon;
revoke all on function public.portal_fuehren() from public, anon;
grant execute on function public.portal_an() to authenticated;
grant execute on function public.portal_sichtbar() to authenticated;
grant execute on function public.portal_fuehren() to authenticated;

comment on column public.profile.rechte is
  'Zusatzrechte: korrekturen, spiele, ankuendigungen, stammdaten, archiv, freischalten, funktionen, portal';

-- Wer "Funktionen schalten" darf, schaltet alles ausser dem Portal: damit
-- werden Freigaben und Spielplan fuer andere sichtbar, das entscheidet der
-- Betreiber selbst.
drop policy if exists "Admin schaltet" on public.funktionen;
drop policy if exists "Admin legt an"  on public.funktionen;
create policy "Admin schaltet" on public.funktionen for update to authenticated
  using (public.ist_admin() or (public.darf_recht('funktionen') and schluessel <> 'portal'))
  with check (public.ist_admin() or (public.darf_recht('funktionen') and schluessel <> 'portal'));
create policy "Admin legt an"  on public.funktionen for insert to authenticated
  with check (public.ist_admin() or (public.darf_recht('funktionen') and schluessel <> 'portal'));

-- Schreiben darf nur der Workflow (Service-Schluessel), deshalb gibt es
-- fuer insert, update und delete keine Regel.
-- Das (select ...) um die Funktionen laesst Postgres sie einmal je Abfrage
-- rechnen statt einmal je Zeile.
create table if not exists public.portal_spiele (
  id          text primary key,              -- Spielnummer des Verbands, bei Turnieren t-<liste>-<tag>-<heim>
  liste       text not null,                 -- Pfad der Ligaseite
  liga        text not null,                 -- Kurzname wie auf esrw.de
  liga_lang   text not null default '',
  art         text not null default 'spiel' check (art in ('spiel','turnier')),
  beginn      timestamptz,                   -- null: noch nicht angesetzt
  zeit_offen  boolean not null default false,
  heim        text not null,
  gast        text not null default '',
  teams       text not null default '',
  ort         text not null default '',
  abgesagt    boolean not null default false,
  weg         boolean not null default false, -- steht nicht mehr im Plan des Verbands
  gesehen     timestamptz not null default now()
);
create index if not exists portal_spiele_beginn on public.portal_spiele (beginn);
alter table public.portal_spiele enable row level security;
drop policy if exists "Portal Spiele lesen" on public.portal_spiele;
create policy "Portal Spiele lesen" on public.portal_spiele for select to authenticated
  using ((select public.portal_sichtbar()));

create table if not exists public.portal_lauf (
  id      int primary key default 1 check (id = 1),
  geholt  timestamptz not null default now(),
  spiele  int not null default 0,
  listen  int not null default 0,
  leer    text[] not null default '{}'       -- Listen, die ohne Spiele ankamen
);
alter table public.portal_lauf enable row level security;
drop policy if exists "Portal Lauf lesen" on public.portal_lauf;
create policy "Portal Lauf lesen" on public.portal_lauf for select to authenticated
  using ((select public.portal_sichtbar()));

-- Wann jemand Zeit hat, geht die anderen Kollegen nichts an: lesen darf
-- man nur die eigenen Zeilen, alle nur wer das Portal fuehrt. Zuruecknehmen
-- geht immer, auch wenn das Portal wieder abgeschaltet ist. Der Workflow
-- raeumt nach 30 Tagen auf.
create table if not exists public.portal_tage (
  user_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  datum     date not null,
  slug      text not null,
  status    text not null check (status in ('kann','nicht')),
  notiz     text not null default '' check (length(notiz) <= 200),
  geaendert timestamptz not null default now(),
  primary key (user_id, datum)
);
create index if not exists portal_tage_datum on public.portal_tage (datum);

create table if not exists public.portal_meldungen (
  user_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  spiel     text not null references public.portal_spiele (id) on delete cascade,
  slug      text not null,
  status    text not null check (status in ('kann','nicht')),
  notiz     text not null default '' check (length(notiz) <= 200),
  geaendert timestamptz not null default now(),
  primary key (user_id, spiel)
);
create index if not exists portal_meldungen_spiel on public.portal_meldungen (spiel);

alter table public.portal_tage enable row level security;
alter table public.portal_meldungen enable row level security;
drop policy if exists "Portal Tage lesen"    on public.portal_tage;
drop policy if exists "Portal Tage setzen"   on public.portal_tage;
drop policy if exists "Portal Tage aendern"  on public.portal_tage;
drop policy if exists "Portal Tage loeschen" on public.portal_tage;
create policy "Portal Tage lesen" on public.portal_tage for select to authenticated
  using (user_id = auth.uid() or (select public.portal_fuehren()));
create policy "Portal Tage setzen" on public.portal_tage for insert to authenticated
  with check (user_id = auth.uid() and slug = public.mein_slug() and public.portal_sichtbar());
create policy "Portal Tage aendern" on public.portal_tage for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and slug = public.mein_slug() and public.portal_sichtbar());
create policy "Portal Tage loeschen" on public.portal_tage for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists "Portal Meldungen lesen"    on public.portal_meldungen;
drop policy if exists "Portal Meldungen setzen"   on public.portal_meldungen;
drop policy if exists "Portal Meldungen aendern"  on public.portal_meldungen;
drop policy if exists "Portal Meldungen loeschen" on public.portal_meldungen;
create policy "Portal Meldungen lesen" on public.portal_meldungen for select to authenticated
  using (user_id = auth.uid() or (select public.portal_fuehren()));
create policy "Portal Meldungen setzen" on public.portal_meldungen for insert to authenticated
  with check (user_id = auth.uid() and slug = public.mein_slug() and public.portal_sichtbar());
create policy "Portal Meldungen aendern" on public.portal_meldungen for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and slug = public.mein_slug() and public.portal_sichtbar());
create policy "Portal Meldungen loeschen" on public.portal_meldungen for delete to authenticated
  using (user_id = auth.uid());

select public.schema_stand_setzen(83);

-- ======================================================================
-- v84: Portal - DEB-Spiele und was sich geaendert hat
-- ======================================================================
--
-- Der Spielplan kommt jetzt mehrmals am Tag von selbst, aus zwei Quellen:
-- "ehv" (ehv-nrw.de) und "deb" (deb-online.live). Jeder Lauf vergleicht
-- mit dem letzten Stand und legt ab, was neu, verlegt oder abgesagt ist.
--
-- Die DEB-Spiele haben einen eigenen Schalter: "portal_deb" unter Admin ->
-- Funktionen. Bis er an ist, sieht sie nur der Betreiber, auch wenn das
-- Portal selbst schon fuer alle offen ist.
insert into public.funktionen (schluessel, aktiv) values ('portal_deb', false)
  on conflict (schluessel) do nothing;

create or replace function public.portal_deb_sichtbar()
returns boolean language sql stable security definer set search_path = public as $$
  select public.ist_admin() or (public.portal_sichtbar()
    and coalesce((select aktiv from public.funktionen where schluessel = 'portal_deb'), false));
$$;
revoke all on function public.portal_deb_sichtbar() from public, anon;
grant execute on function public.portal_deb_sichtbar() to authenticated;

-- Wie in v83, jetzt fuer beide Schalter des Portals
drop policy if exists "Admin schaltet" on public.funktionen;
drop policy if exists "Admin legt an"  on public.funktionen;
create policy "Admin schaltet" on public.funktionen for update to authenticated
  using (public.ist_admin() or (public.darf_recht('funktionen') and schluessel not in ('portal','portal_deb')))
  with check (public.ist_admin() or (public.darf_recht('funktionen') and schluessel not in ('portal','portal_deb')));
create policy "Admin legt an"  on public.funktionen for insert to authenticated
  with check (public.ist_admin() or (public.darf_recht('funktionen') and schluessel not in ('portal','portal_deb')));

alter table public.portal_spiele add column if not exists quelle text not null default 'ehv'
  check (quelle in ('ehv','deb'));
-- Der DEB spielt in ganz Deutschland: region heisst, die Halle liegt bei uns
alter table public.portal_spiele add column if not exists region boolean not null default true;
create index if not exists portal_spiele_quelle on public.portal_spiele (quelle, beginn);
drop policy if exists "Portal Spiele lesen" on public.portal_spiele;
create policy "Portal Spiele lesen" on public.portal_spiele for select to authenticated
  using ((select public.portal_sichtbar()) and (quelle <> 'deb' or (select public.portal_deb_sichtbar())));

-- Zeile 1: EHV, Zeile 2: DEB
alter table public.portal_lauf drop constraint if exists portal_lauf_id_check;
alter table public.portal_lauf add constraint portal_lauf_id_check check (id in (1, 2));
drop policy if exists "Portal Lauf lesen" on public.portal_lauf;
create policy "Portal Lauf lesen" on public.portal_lauf for select to authenticated
  using ((select public.portal_sichtbar()) and (id <> 2 or (select public.portal_deb_sichtbar())));

-- Schreiben darf auch hier nur der Workflow. vorher_*: wie es bis dahin
-- im Plan stand; wie es jetzt ist, steht am Spiel.
create table if not exists public.portal_aenderungen (
  spiel          text not null references public.portal_spiele (id) on delete cascade,
  art            text not null check (art in ('neu','angesetzt','verlegt','halle','abgesagt','wieder','weg')),
  am             timestamptz not null,
  quelle         text not null check (quelle in ('ehv','deb')),
  vorher_beginn  timestamptz,
  vorher_offen   boolean not null default false,
  vorher_ort     text not null default '',
  primary key (spiel, art, am)
);
create index if not exists portal_aenderungen_am on public.portal_aenderungen (quelle, am);
alter table public.portal_aenderungen enable row level security;
drop policy if exists "Portal Aenderungen lesen" on public.portal_aenderungen;
create policy "Portal Aenderungen lesen" on public.portal_aenderungen for select to authenticated
  using ((select public.portal_sichtbar()) and (quelle <> 'deb' or (select public.portal_deb_sichtbar())));

-- Melden kann man sich nur fuer ein Spiel, das man auch sieht
drop policy if exists "Portal Meldungen setzen"   on public.portal_meldungen;
drop policy if exists "Portal Meldungen aendern"  on public.portal_meldungen;
create policy "Portal Meldungen setzen" on public.portal_meldungen for insert to authenticated
  with check (user_id = auth.uid() and slug = public.mein_slug() and public.portal_sichtbar()
    and exists (select 1 from public.portal_spiele s where s.id = portal_meldungen.spiel));
create policy "Portal Meldungen aendern" on public.portal_meldungen for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and slug = public.mein_slug() and public.portal_sichtbar()
    and exists (select 1 from public.portal_spiele s where s.id = portal_meldungen.spiel));

select public.schema_stand_setzen(84);

-- ======================================================================
-- v85: Portal - wer fuer welche Liga infrage kommt
-- ======================================================================
--
-- Der Obmann waehlt je Liga aus, welche Kollegen er dafuer einteilen
-- wuerde. Ist eine Liga begrenzt, tauchen am Spiel nur diese auf. Solange
-- sie es nicht ist, kommen alle infrage - sonst waere nach dem Einspielen
-- jedes Spiel leer.
--
-- liga ist der Name ohne Staffel, Gruppe und Runde ("U11 LL" statt "U11 LL
-- Blau"), so wie ligaKern() in docs/portal.js ihn bildet. Der Name einer
-- Person genuegt, ein Konto braucht sie nicht.
--
-- Das ist eine Auswahl, kein Schutz: die Antworten selbst sieht, wer das
-- Portal fuehrt, weiterhin alle (v83).
create table if not exists public.portal_ligen (
  liga       text primary key check (length(liga) between 1 and 80),
  quelle     text not null default 'ehv' check (quelle in ('ehv','deb')),
  begrenzt   boolean not null default false,
  geaendert  timestamptz not null default now()
);
create table if not exists public.portal_liga_sr (
  liga       text not null references public.portal_ligen (liga) on delete cascade,
  slug       text not null check (length(slug) between 1 and 120),
  geaendert  timestamptz not null default now(),
  primary key (liga, slug)
);
create index if not exists portal_liga_sr_slug on public.portal_liga_sr (slug);
alter table public.portal_ligen   enable row level security;
alter table public.portal_liga_sr enable row level security;

-- Welche Liga begrenzt ist, sieht jeder im Portal: sonst wuesste die App
-- nicht, welche Spiele sie jemandem nicht anbieten soll. Wer ausgewaehlt
-- ist, sieht nur, wer das Portal fuehrt - und jeder sich selbst.
drop policy if exists "Portal Ligen lesen"  on public.portal_ligen;
drop policy if exists "Portal Ligen fuehren" on public.portal_ligen;
create policy "Portal Ligen lesen" on public.portal_ligen for select to authenticated
  using ((select public.portal_sichtbar()));
create policy "Portal Ligen fuehren" on public.portal_ligen for all to authenticated
  using ((select public.portal_fuehren())) with check ((select public.portal_fuehren()));
drop policy if exists "Portal Auswahl lesen"  on public.portal_liga_sr;
drop policy if exists "Portal Auswahl fuehren" on public.portal_liga_sr;
create policy "Portal Auswahl lesen" on public.portal_liga_sr for select to authenticated
  using ((select public.portal_sichtbar()) and slug = (select public.mein_slug()));
create policy "Portal Auswahl fuehren" on public.portal_liga_sr for all to authenticated
  using ((select public.portal_fuehren())) with check ((select public.portal_fuehren()));

select public.schema_stand_setzen(85);

-- ======================================================================
-- v86: Portal - die Auswahl je Liga bleibt beim Obmann
-- ======================================================================
--
-- Kollegen sollen nicht sehen, fuer welche Ligen sie eingeteilt wuerden
-- (Vorgabe des Betreibers). v85 liess jeden die eigene Zeile und die Liste
-- der begrenzten Ligen lesen. Beides faellt weg: lesen und schreiben darf
-- nur noch, wer das Portal fuehrt ("... fuehren", for all).
drop policy if exists "Portal Ligen lesen"   on public.portal_ligen;
drop policy if exists "Portal Auswahl lesen" on public.portal_liga_sr;

select public.schema_stand_setzen(86);

-- ======================================================================
-- v87: Statistik anderer nur fuer Betreiber und Obmann
-- ======================================================================
--
-- Seit v64 las jeder mit dem Recht "archiv" (Alle Spiele sehen) auch die
-- Statistik aller Kollegen. Das soll nur noch der Betreiber und der Obmann
-- (Vorgabe des Betreibers). Das Kennzeichen "obmann" allein reicht nicht:
-- das gibt man sich bei der Anmeldung selbst. Es zaehlt nur zusammen mit
-- dem Recht, und das vergibt der Betreiber. Die App fragt dasselbe in
-- fremdeStatistik() (mitglieder.js).
create or replace function public.fremde_statistik()
returns boolean language sql stable security definer set search_path = public as $$
  select public.ist_admin() or (public.darf_recht('archiv')
    and coalesce((select obmann from public.profile where id = auth.uid()), false));
$$;
revoke all on function public.fremde_statistik() from public, anon;
grant execute on function public.fremde_statistik() to authenticated;

drop policy if exists "Statistik lesen" on public.statistik_person;
create policy "Statistik lesen" on public.statistik_person for select to authenticated
  using (slug = (select public.mein_slug()) or (select public.fremde_statistik()));

select public.schema_stand_setzen(87);

-- ======================================================================
-- v88: Portal - Verfuegbarkeit je Tag mit Bullyzeiten
-- ======================================================================
--
-- Kollegen tragen je Woche ein, an welchen Tagen sie koennen und von wann
-- bis wann das Bully liegen darf. Ohne Zeile ist der Tag geblockt. Leer
-- heisst offen: nur "von" ist "ab 19 Uhr", beides leer der ganze Tag.
--
-- Es sind Spalten an portal_tage und keine neue Tabelle, damit es eine
-- Antwort je Tag gibt und nicht zwei, die sich widersprechen. Wer lesen und
-- schreiben darf, steht unveraendert in v83: solange das Portal aus ist,
-- nur der Betreiber.
alter table public.portal_tage add column if not exists von time;
alter table public.portal_tage add column if not exists bis time;
alter table public.portal_tage drop constraint if exists portal_tage_fenster;
alter table public.portal_tage add constraint portal_tage_fenster check (von is null or bis is null or von <= bis);

select public.schema_stand_setzen(88);


-- ======================================================================
-- v89: Version je Geraet
-- ======================================================================
--
-- Der Adminbereich zeigt unter Push, welche Version der App auf welchem
-- Geraet laeuft - so sieht man, wer noch an einer alten haengt. Die App
-- traegt sie beim Start an ihrem eigenen Abo ein, hoechstens einmal am Tag
-- (Regel "eigene Push-Abos aendern" aus v1).
--
-- Lesen bleibt wie in v82: push_abos sieht jeder nur fuer sich. Der
-- Betreiber bekommt ueber push_versionen() Konto, Geraet und Version, nie
-- Endpunkt oder Schluessel.
alter table public.push_abos add column if not exists app_version text;
alter table public.push_abos add column if not exists zuletzt timestamptz;
alter table public.push_abos drop constraint if exists push_abos_app_version_laenge;
alter table public.push_abos add constraint push_abos_app_version_laenge check (app_version is null or length(app_version) <= 20);

create or replace function public.push_versionen()
returns table (uid uuid, geraet text, app_version text, zuletzt timestamptz, angelegt timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.ist_admin() then
    return;
  end if;
  return query
    select a.user_id, a.geraet, a.app_version, a.zuletzt, a.angelegt from public.push_abos a;
end;
$$;
revoke all on function public.push_versionen() from public, anon;
grant execute on function public.push_versionen() to authenticated;

select public.schema_stand_setzen(89);


-- ======================================================================
-- v90: Beta, Endstand und Spielbericht, Hallenhinweise mit Ablauf,
--      Erinnerung an alte Versionen
-- ======================================================================
--
-- Seit Version 1.20 kommt alles Neue erst als Beta: in der Tabelle
-- funktionen fehlt die Zeile (oder steht auf aus), dann sehen es nur
-- Admins. Gibt der Betreiber es frei, steht dort aktiv = true.
-- funktion_an() fragt das fuer die Zugriffsregeln: was noch in Beta ist,
-- liest ausser dem Betreiber niemand - auch nicht ueber die Schnittstelle.
create or replace function public.funktion_an(k text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select aktiv from public.funktionen where schluessel = k), false);
$$;
revoke all on function public.funktion_an(text) from public, anon;
grant execute on function public.funktion_an(text) to authenticated;

-- Endstand und Spielbericht der eigenen Spiele, abgelesen vom EHV
-- (spielbericht.py). kennung ist die Kennung aus der Registratur, an der
-- die App das Spiel findet. Schreiben darf nur der Workflow
-- (Service-Schluessel), deshalb keine Schreibregel.
create table if not exists public.spiel_berichte (
  id          text primary key,              -- Spielnummer des Verbands
  quelle      text not null default 'ehv' check (quelle in ('ehv','deb')),
  kennung     text,
  beginn      timestamptz not null,
  liga        text not null default '',
  heim        text not null default '',
  gast        text not null default '',
  tore_heim   integer,
  tore_gast   integer,
  zusatz      text not null default '',      -- OT, SO
  url         text not null default '',
  bericht     jsonb,
  bericht_am  timestamptz
);
create index if not exists spiel_berichte_kennung on public.spiel_berichte (kennung);
alter table public.spiel_berichte enable row level security;
drop policy if exists "Spielberichte lesen" on public.spiel_berichte;
create policy "Spielberichte lesen" on public.spiel_berichte for select to authenticated
  using ((select public.ist_freigeschaltet()) and ((select public.ist_admin()) or (select public.funktion_an('spielbericht'))));
grant select on public.spiel_berichte to authenticated;

-- Hallenhinweis mit Ablaufdatum ("Eingang ueber die Rueckseite, bis
-- Maerz"). Danach blendet die App ihn aus; geloescht wird nichts.
alter table public.hallen_notizen add column if not exists gilt_bis date;

-- Erinnerung an Geraete mit alter Version: der Betreiber legt einen Auftrag
-- an, der naechste Push-Lauf schickt allen Geraeten unter "mindest" (und
-- denen ohne Meldung) einmal "bitte neu oeffnen" und loescht den Auftrag.
create table if not exists public.push_neuladen (
  id        uuid primary key default gen_random_uuid(),
  von       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mindest   text not null check (length(mindest) <= 20),
  angelegt  timestamptz not null default now()
);
alter table public.push_neuladen enable row level security;
drop policy if exists "Admin erinnert" on public.push_neuladen;
drop policy if exists "Admin sieht Erinnerung" on public.push_neuladen;
create policy "Admin erinnert" on public.push_neuladen for insert to authenticated
  with check ((select public.ist_admin()) and von = auth.uid());
create policy "Admin sieht Erinnerung" on public.push_neuladen for select to authenticated
  using ((select public.ist_admin()));
grant select, insert on public.push_neuladen to authenticated;

select public.schema_stand_setzen(90);

-- v91: die Tabellen des EHV, so wie der Verband sie zeigt (Version 1.31,
-- spielbericht.py liest sie mit dem Spielplan). Bis dahin rechnete die
-- App sie aus den Ergebnissen nach - ohne Punktabzuege und Wertungen am
-- gruenen Tisch. Schreiben darf nur der Workflow, lesen wie die Berichte.
create table if not exists public.liga_tabellen (
  quelle  text not null default 'ehv' check (quelle in ('ehv','deb')),
  liga    text not null,
  team    text not null,
  gruppe  integer not null default 0,
  platz   integer not null,
  sp      integer not null default 0,
  s       integer not null default 0,
  n       integer not null default 0,
  s_ot    integer not null default 0,
  n_ot    integer not null default 0,
  tore    integer not null default 0,
  gegen   integer not null default 0,
  pkt     integer not null default 0,
  stand   timestamptz not null default now(),
  primary key (quelle, liga, team)
);
alter table public.liga_tabellen enable row level security;
drop policy if exists "Tabellen lesen" on public.liga_tabellen;
create policy "Tabellen lesen" on public.liga_tabellen for select to authenticated
  using ((select public.ist_freigeschaltet()) and ((select public.ist_admin()) or (select public.funktion_an('spielbericht'))));
grant select on public.liga_tabellen to authenticated;

select public.schema_stand_setzen(91);

-- v92: viele Saisons nebeneinander (Version 1.50). Bis dahin stand in
-- liga_tabellen nur die laufende Saison: im Herbst haette der erste Abruf
-- die Abschlusstabellen des Vorjahres ueberschrieben.
create or replace function public.saison_von(t timestamptz) returns text
language sql immutable set search_path = '' as $$
  select case when extract(month from l) >= 7
    then extract(year from l)::int::text || '/' || lpad(((extract(year from l)::int + 1) % 100)::text, 2, '0')
    else (extract(year from l)::int - 1)::text || '/' || lpad((extract(year from l)::int % 100)::text, 2, '0') end
  from (select t at time zone 'Europe/Berlin' as l) x
$$;

-- Der Standardwert meint "aus der Zeit vor v92", das war nur 2026/27. Er
-- bleibt stehen, damit sich auch eine aeltere Sicherung zurueckspielen
-- laesst; der Workflow schreibt die Saison immer selbst.
alter table public.liga_tabellen add column if not exists saison text not null default '2026/27';
do $$ begin
  if not exists (select 1 from information_schema.key_column_usage
                 where table_schema = 'public' and table_name = 'liga_tabellen'
                   and constraint_name = 'liga_tabellen_pkey' and column_name = 'saison') then
    alter table public.liga_tabellen drop constraint liga_tabellen_pkey;
    alter table public.liga_tabellen add constraint liga_tabellen_pkey primary key (quelle, saison, liga, team);
  end if;
end $$;

-- Die App laedt die Berichte je Saison
create index if not exists spiel_berichte_beginn on public.spiel_berichte (beginn);

-- Summen je Saison und Liga, damit der Vergleich ueber viele Jahre nicht
-- jeden alten Bericht laden muss. Geloescht wird hier nie etwas.
create table if not exists public.saison_zahlen (
  saison        text not null,
  quelle        text not null default 'ehv',
  liga          text not null default '',
  spiele        integer not null default 0,   -- mit Endstand
  tore          integer not null default 0,
  berichte      integer not null default 0,   -- mit Strafenliste
  strafen       integer not null default 0,
  minuten       integer not null default 0,
  lang          integer not null default 0,   -- Spiele mit einer Strafe von 5 Minuten oder mehr
  primary key (saison, quelle, liga)
);
alter table public.saison_zahlen enable row level security;
drop policy if exists "Saisonzahlen lesen" on public.saison_zahlen;
create policy "Saisonzahlen lesen" on public.saison_zahlen for select to authenticated
  using ((select public.ist_freigeschaltet()) and ((select public.ist_admin()) or (select public.funktion_an('spielbericht'))));
grant select on public.saison_zahlen to authenticated;

-- Rechnet die laufende und die vorige Saison neu, aeltere nur, wenn sie
-- noch fehlen. Ruft nur der Workflow auf.
create or replace function public.saison_zahlen_rechnen() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into public.saison_zahlen (saison, quelle, liga, spiele, tore, berichte, strafen, minuten, lang)
  select public.saison_von(b.beginn), b.quelle, b.liga, count(*), sum(b.tore_heim + b.tore_gast),
    count(*) filter (where jsonb_typeof(b.bericht -> 'strafen') = 'array'),
    coalesce(sum(s.anzahl), 0), coalesce(sum(s.minuten), 0), count(*) filter (where s.laengste >= 5)
  from public.spiel_berichte b
  cross join lateral (
    select count(*) as anzahl, sum(m.dauer) as minuten, max(m.dauer) as laengste
    from jsonb_array_elements(case when jsonb_typeof(b.bericht -> 'strafen') = 'array' then b.bericht -> 'strafen' else '[]'::jsonb end) e
    cross join lateral (select case when e.value ->> 'min' ~ '^[0-9]{1,4}$' then (e.value ->> 'min')::int else 0 end as dauer) m
  ) s
  where b.tore_heim is not null and b.tore_gast is not null
    and (public.saison_von(b.beginn) in (public.saison_von(now()), public.saison_von(now() - interval '1 year'))
      or not exists (select 1 from public.saison_zahlen a where a.saison = public.saison_von(b.beginn)))
  group by 1, 2, 3
  on conflict (saison, quelle, liga) do update set spiele = excluded.spiele, tore = excluded.tore,
    berichte = excluded.berichte, strafen = excluded.strafen, minuten = excluded.minuten, lang = excluded.lang;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.saison_zahlen_rechnen() from public, anon, authenticated;
grant execute on function public.saison_zahlen_rechnen() to service_role;

select public.schema_stand_setzen(92);


-- ======================================================================
-- v93: Umbenannte Ligen, Sicherung der Dateien, Saisonwechsel-Probe
-- ======================================================================
--
-- 1. liga_namen: heisst eine Liga beim Verband ploetzlich anders, begann
--    sie in der App als neue Liga. Der Betreiber legt hier fest, welcher
--    alte Name zu welchem neuen gehoert. Das ordnet nur die Anzeige: in
--    spiel_berichte und liga_tabellen bleibt jeder Name, wie er war, und
--    wer die Zeile wieder entfernt, hat den alten Zustand zurueck.
create table if not exists public.liga_namen (
  alt       text primary key check (length(alt) between 1 and 80),
  neu       text not null check (length(neu) between 1 and 80),
  angelegt  timestamptz not null default now(),
  constraint liga_namen_verschieden check (alt <> neu)
);
alter table public.liga_namen enable row level security;
drop policy if exists "Liganamen lesen"   on public.liga_namen;
drop policy if exists "Liganamen pflegen" on public.liga_namen;
create policy "Liganamen lesen" on public.liga_namen for select to authenticated
  using ((select public.ist_freigeschaltet()) and ((select public.ist_admin()) or (select public.funktion_an('liganamen'))));
create policy "Liganamen pflegen" on public.liga_namen for all to authenticated
  using ((select public.ist_admin())) with check ((select public.ist_admin()));
grant select, insert, update, delete on public.liga_namen to authenticated;

-- 2. datei_sicherung: je Lauf von dateien_sichern.py eine Zeile, nur
--    Zahlen. Dateinamen und Personen stehen hier nie.
create table if not exists public.datei_sicherung (
  id         bigserial primary key,
  zeitpunkt  timestamptz not null default now(),
  dateien    integer not null default 0,
  bytes      bigint not null default 0,
  fehler     text
);
alter table public.datei_sicherung enable row level security;
drop policy if exists "Dateisicherung lesen" on public.datei_sicherung;
create policy "Dateisicherung lesen" on public.datei_sicherung for select to authenticated
  using ((select public.ist_admin()));
grant select on public.datei_sicherung to authenticated;

-- 3. Was die Probe beim durchgespielten Saisonwechsel sah (saison_probe.py).
--    Leer heisst: dieser Lauf hat ihn nicht gespielt.
alter table public.probe_lauf add column if not exists saisonwechsel jsonb;

-- 4. konto_loeschen() nahm nur die Belege mit. Scans am Spiel und Fotos zu
--    Meldungen blieben im Speicher liegen: die Zeile zum Scan war weg, und
--    niemand kam mehr an die Datei. Das set_config braucht es, weil Supabase
--    ein Loeschen in storage.objects per SQL sonst abweist - dann scheiterte
--    das ganze Loeschen des Kontos.
create or replace function public.konto_loeschen()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'nicht angemeldet';
  end if;
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects
   where bucket_id in ('belege', 'dokumente', 'rueckmeldungen')
     and (storage.foldername(name))[1] = auth.uid()::text;
  update public.rueckmeldungen set bild_pfad = null where user_id = auth.uid() and bild_pfad is not null;
  delete from auth.users where id = auth.uid();
end;
$$;
revoke all on function public.konto_loeschen() from public;
grant execute on function public.konto_loeschen() to authenticated;

select public.schema_stand_setzen(93);


-- ======================================================================
-- v94: Papierkorb, umbenannte Vereine, gepruefte neue Namen
-- ======================================================================
--
-- 1. papierkorb: was jemand in der App loescht (Rechnung, Notiz, Beleg,
--    Scan, selbst eingetragenes Spiel), liegt hier 30 Tage und laesst sich
--    zurueckholen. Danach raeumt push_senden.py es samt Dateien weg. Nur
--    die eigene Person sieht etwas davon, auch der Betreiber nicht.
--    Geaendert wird eine Zeile nie, darum gibt es dafuer keine Regel.
create table if not exists public.papierkorb (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  art          text not null check (art in ('rechnung', 'notiz', 'beleg', 'dokument', 'spiel')),
  titel        text not null check (length(titel) between 1 and 200),
  zeile        jsonb not null,
  dateien      text[] not null default '{}',
  geloescht_am timestamptz not null default now()
);
create index if not exists papierkorb_user on public.papierkorb (user_id, geloescht_am desc);
create index if not exists papierkorb_alt on public.papierkorb (geloescht_am);
alter table public.papierkorb enable row level security;
drop policy if exists "eigener Papierkorb lesen"   on public.papierkorb;
drop policy if exists "eigener Papierkorb fuellen" on public.papierkorb;
drop policy if exists "eigener Papierkorb leeren"  on public.papierkorb;
create policy "eigener Papierkorb lesen" on public.papierkorb for select to authenticated
  using (user_id = (select auth.uid()));
create policy "eigener Papierkorb fuellen" on public.papierkorb for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "eigener Papierkorb leeren" on public.papierkorb for delete to authenticated
  using (user_id = (select auth.uid()));
grant select, insert, delete on public.papierkorb to authenticated;

-- 2. Scans im eigenen Ordner: die Lese-Regel fragte nur die Zeile in
--    spiel_dokumente. Ist die weg, sieht man die eigene Datei nicht mehr -
--    und zum Loeschen verlangt Supabase auch das Lesen. Entfernte Scans
--    blieben deshalb im Speicher liegen.
drop policy if exists "eigene Dokumente lesen" on storage.objects;
create policy "eigene Dokumente lesen" on storage.objects for select to authenticated
  using (bucket_id = 'dokumente' and (storage.foldername(name))[1] = auth.uid()::text);

-- 3. verein_namen: wie liga_namen (v93), fuer Vereine. Ordnet nur die
--    Anzeige der Vorgeschichte, in den Berichten bleibt jeder Name.
create table if not exists public.verein_namen (
  alt       text primary key check (length(alt) between 1 and 120),
  neu       text not null check (length(neu) between 1 and 120),
  angelegt  timestamptz not null default now(),
  constraint verein_namen_verschieden check (alt <> neu)
);
alter table public.verein_namen enable row level security;
drop policy if exists "Vereinsnamen lesen"   on public.verein_namen;
drop policy if exists "Vereinsnamen pflegen" on public.verein_namen;
create policy "Vereinsnamen lesen" on public.verein_namen for select to authenticated
  using ((select public.ist_freigeschaltet()) and ((select public.ist_admin()) or (select public.funktion_an('vereinnamen'))));
create policy "Vereinsnamen pflegen" on public.verein_namen for all to authenticated
  using ((select public.ist_admin())) with check ((select public.ist_admin()));
grant select, insert, update, delete on public.verein_namen to authenticated;

-- 4. namen_geprueft: der Betreiber hat gesehen, dass ein Name wirklich neu
--    ist und keine Umbenennung. Dann fragt "Was ansteht" nicht mehr danach.
create table if not exists public.namen_geprueft (
  art       text not null check (art in ('liga', 'verein')),
  name      text not null check (length(name) between 1 and 120),
  angelegt  timestamptz not null default now(),
  primary key (art, name)
);
alter table public.namen_geprueft enable row level security;
drop policy if exists "Gepruefte Namen" on public.namen_geprueft;
create policy "Gepruefte Namen" on public.namen_geprueft for all to authenticated
  using ((select public.ist_admin())) with check ((select public.ist_admin()));
grant select, insert, update, delete on public.namen_geprueft to authenticated;

select public.schema_stand_setzen(94);


-- ======================================================================
-- v95: Ohne Anmeldung nichts
-- ======================================================================
-- Vorgabe des Betreibers vom 15.12.2026. Nachgesehen mit dem oeffentlichen
-- Schluessel aus docs/supabase.json: personen_liste gab die Namen aller
-- Schiedsrichter heraus (fuer die Auswahl bei der Registrierung, v26), dazu
-- vereine_extra und funktionen; hallen_extra und die offiziellen
-- Hallenhinweise waeren gefolgt, sobald etwas darin steht.
--
-- Zwei Riegel: keine Regel nennt mehr anon, und anon verliert die Rechte an
-- allen Tabellen und Funktionen. Der zweite haelt auch, wenn eine spaetere
-- Regel zu weit geraet. tests/test_zugriff.py fragt jede Tabelle und jede
-- Funktion ohne Konto.

-- 1. Die Regeln
drop policy if exists "Funktionen lesen" on public.funktionen;
create policy "Funktionen lesen" on public.funktionen for select to authenticated using (true);
-- Die Namensliste braucht, wer sich angemeldet hat und noch auf die
-- Freischaltung wartet: daraus waehlt er seinen Namen.
drop policy if exists "Namen lesen" on public.personen_liste;
create policy "Namen lesen" on public.personen_liste for select to authenticated using (true);
drop policy if exists "Hallen lesen" on public.hallen_extra;
create policy "Hallen lesen" on public.hallen_extra for select to authenticated
  using ((select public.ist_freigeschaltet()));
drop policy if exists "Vereine lesen" on public.vereine_extra;
create policy "Vereine lesen" on public.vereine_extra for select to authenticated
  using ((select public.ist_freigeschaltet()));
drop policy if exists "offizielle Hinweise lesen" on public.hallen_notizen;
create policy "offizielle Hinweise lesen" on public.hallen_notizen for select to authenticated
  using (offiziell and (select public.ist_freigeschaltet()));
-- Anzeigenamen sind Namen von Kollegen: erst nach der Freischaltung
drop policy if exists "Anzeigenamen lesen" on public.namen_alias;
create policy "Anzeigenamen lesen" on public.namen_alias for select to authenticated
  using ((select public.ist_freigeschaltet()));

-- 2. Die Rechte. "public" heisst bei Funktionen jeder, auch anon. Bevor es
--    wegfaellt, bekommt authenticated ausdruecklich, was es bisher ueber
--    public durfte: die Zugriffsregeln selbst rufen diese Funktionen auf.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as was,
           has_function_privilege('authenticated', p.oid, 'execute') as mitglied,
           has_function_privilege('service_role', p.oid, 'execute') as dienst
      from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and p.prokind = 'f'
       and pg_get_userbyid(p.proowner) = current_user
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    if f.mitglied then execute format('grant execute on function %s to authenticated', f.was); end if;
    if f.dienst then execute format('grant execute on function %s to service_role', f.was); end if;
    execute format('revoke execute on function %s from public, anon', f.was);
  end loop;
end $$;

-- 3. Was spaeter dazukommt, gibt Supabase sonst von selbst an anon
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon;

select public.schema_stand_setzen(95);


-- ======================================================================
-- v96: Namensliste bei der Registrierung
-- ======================================================================
-- Die eine Ausnahme von v95, entschieden vom Betreiber am 15.12.2026: wer
-- ein Konto anlegt, sucht seinen Namen aus der Liste aus. Ohne Anmeldung
-- kommen nur Namen, zu denen es noch kein Konto gibt, und nur diese drei
-- Spalten. v95 nimmt anon beim Wiederholen alles, deshalb steht das dahinter.
drop policy if exists "freie Namen zur Registrierung" on public.personen_liste;
create policy "freie Namen zur Registrierung" on public.personen_liste for select to anon using (not vergeben);
grant select (slug, name, vergeben) on public.personen_liste to anon;

select public.schema_stand_setzen(96);


-- ======================================================================
-- v97: Einteilungen und Sicherungen im geschuetzten Speicher
-- ======================================================================
-- Bisher lagen sie verschluesselt im oeffentlichen Repository. Jetzt legt
-- der Workflow sie in zwei Ablagen, die nicht oeffentlich sind (ablage.py).
-- "daten": lesen darf, wer auch den Schluessel bekommt (tresor, v12); das
-- Archiv aller Kollegen nur mit dem Recht dazu (v64). gedaechtnis/ und die
-- ganze Ablage "sicherungen" nennt keine Regel - da kommt nur der Workflow
-- heran. Schreiben darf hier niemand ausser ihm.
insert into storage.buckets (id, name, public) values ('daten', 'daten', false), ('sicherungen', 'sicherungen', false)
  on conflict (id) do nothing;
update storage.buckets set public = false where id in ('daten', 'sicherungen') and public;

drop policy if exists "Einteilungen lesen" on storage.objects;
create policy "Einteilungen lesen" on storage.objects for select to authenticated
  using (bucket_id = 'daten' and name in ('daten.json.bin', 'protokoll.json.bin', 'stand.json')
         and (select public.ist_freigeschaltet()));
drop policy if exists "Archiv aller lesen" on storage.objects;
create policy "Archiv aller lesen" on storage.objects for select to authenticated
  using (bucket_id = 'daten' and (name = 'archiv.json.bin' or name like 'archiv/%')
         and (select public.darf_recht('archiv')));

select public.schema_stand_setzen(97);


-- ======================================================================
-- v98: Vor der Freischaltung ist nichts zu sehen
-- ======================================================================
-- Wer ein Konto anlegt, waehlt seinen Namen selbst aus. mein_slug() gab ihn
-- zurueck, auch wenn noch niemand geprueft hatte, ob er stimmt: spiele_archiv
-- (v63) und statistik_person (v64, v87) zeigten einem frischen Konto deshalb
-- schon Spiele und Zahlen dieses Namens. Die Bremse sitzt hier und nicht in
-- jeder Regel, damit auch die naechste Regel mit mein_slug() sie hat. Das Abo
-- (ist_freigeschaltet()) bleibt aussen vor: die eigenen Spiele liest weiter,
-- wer einmal freigeschaltet ist.
create or replace function public.mein_slug()
returns text language sql stable security definer set search_path = public as $$
  select slug from public.profile where id = auth.uid() and (freigeschaltet or admin);
$$;
revoke all on function public.mein_slug() from public, anon;
grant execute on function public.mein_slug() to authenticated;

-- Wer schon ein Konto hat, steht als "vergeben" in der Namensliste. Das sieht
-- erst, wer freigeschaltet ist; vorher nur freie Namen und den eigenen.
drop policy if exists "Namen lesen" on public.personen_liste;
create policy "Namen lesen" on public.personen_liste for select to authenticated
  using (not vergeben or (select public.ist_freigeschaltet())
         or slug = (select p.slug from public.profile p where p.id = auth.uid()));

-- Vorgaben des Verbands: nichts Persoenliches, aber auch nichts fuer Fremde
drop policy if exists "Antrittsstaerken lesen" on public.antrittsstaerken;
create policy "Antrittsstaerken lesen" on public.antrittsstaerken for select to authenticated using ((select public.ist_freigeschaltet()));
drop policy if exists "Einsatzklassen lesen" on public.einsatz_klassen;
create policy "Einsatzklassen lesen" on public.einsatz_klassen for select to authenticated using ((select public.ist_freigeschaltet()));
drop policy if exists "Spielzeiten lesen" on public.spielzeiten;
create policy "Spielzeiten lesen" on public.spielzeiten for select to authenticated using ((select public.ist_freigeschaltet()));

-- Die Zahlen ueber alle Kollegen (v56) gab die Funktion jedem Konto, der
-- Kommentar versprach "nur der Betreiber". Gefragt wird sie in der Pflege.
create or replace function public.spiel_anhang(p_kennung text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when public.darf_recht('spiele') or public.darf_recht('korrekturen') then jsonb_build_object(
    'einsaetze',  (select count(*) from public.einsaetze       where kennung = p_kennung),
    'bezahlt',    (select count(*) from public.einsaetze       where kennung = p_kennung and bezahlt is not null),
    'mit_betrag', (select count(*) from public.einsaetze       where kennung = p_kennung and verguetung is not null),
    'notizen',    (select count(*) from public.spielnotizen    where kennung = p_kennung),
    'mitfahrten', (select count(*) from public.mitfahrten      where kennung = p_kennung),
    'gesuche',    (select count(*) from public.gesuche         where kennung = p_kennung),
    'kommentare', (select count(*) from public.spielkommentare where kennung = p_kennung),
    'rechnungen', (select count(*) from public.rechnungen      where kennungen @> array[p_kennung])) end
$$;
revoke all on function public.spiel_anhang(text) from public, anon;
grant execute on function public.spiel_anhang(text) to authenticated;

select public.schema_stand_setzen(98);


-- ======================================================================
-- v99: Echter Absender, keine Admins ueber Einladungen
-- ======================================================================
-- 1. Wer "Konten freischalten" durfte, konnte eine Einladung mit admin = true
--    anlegen und sich mit dieser Adresse selbst zum Admin machen. Admins
--    laedt nur noch ein Admin ein.
drop policy if exists "Admin pflegt Einladungen" on public.einladungen;
create policy "Admin pflegt Einladungen" on public.einladungen for all to authenticated
  using (public.darf_recht('freischalten') and (not admin or public.ist_admin()))
  with check (public.darf_recht('freischalten') and (not admin or public.ist_admin()));

-- 2. Wer etwas schreibt, schickt Kennung und Namen selbst mit. Geprueft war
--    nur das Konto: ein Mitglied haette im Namen eines anderen schreiben oder
--    dessen Telefonnummer ueberdecken koennen. Jetzt setzt die Datenbank
--    beides aus dem Profil. Korrigiert statt abgelehnt, weil ein offline
--    geschriebener Eintrag noch den alten Anzeigenamen tragen darf. Der
--    Workflow und das Zurueckspielen haben kein auth.uid(), da bleibt alles.
create or replace function public.absender_setzen()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  p_slug text;
  p_name text;
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'UPDATE' and old.user_id is distinct from auth.uid() then
    -- Pflege an einem fremden Eintrag: er bleibt der Eintrag dieser Person
    new := jsonb_populate_record(new, (select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(old))
                                        where key in ('user_id', 'slug', 'name')));
    return new;
  end if;
  select x.slug, coalesce(x.name, x.slug) into p_slug, p_name from public.profile x where x.id = auth.uid();
  new := jsonb_populate_record(new, jsonb_build_object('slug', p_slug, 'name', p_name));
  return new;
end;
$$;
revoke all on function public.absender_setzen() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['gesuche', 'angebote', 'sperren', 'hallen_notizen', 'kontakte', 'mitfahrten', 'mitfahrt_zusagen',
                           'spielkommentare', 'spiel_dokumente', 'spiel_status', 'spiel_meldungen', 'termin_antworten',
                           'ankuendigungen', 'wohnorte'] loop
    execute format('drop trigger if exists absender_echt on public.%I', t);
    execute format('create trigger absender_echt before insert or update on public.%I for each row execute function public.absender_setzen()', t);
  end loop;
end $$;

-- 3. Den Wohnort teilte auch, wer noch nicht freigeschaltet war, unter dem
--    selbst gewaehlten Namen. Lesen und loeschen darf man den eigenen weiter.
drop policy if exists "eigener Wohnort" on public.wohnorte;
create policy "eigener Wohnort" on public.wohnorte for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id and public.ist_freigeschaltet());

select public.schema_stand_setzen(99);


-- ======================================================================
-- v100: Wer wartet, fuellt den Speicher nicht
-- ======================================================================
-- Registrieren darf sich jeder. Zu sehen gibt es bis zur Freischaltung
-- nichts, aber in den eigenen Bereich schreiben ging ohne Grenze: ein
-- Fremder haette Datenbank und Ablage volllaufen lassen koennen, und dann
-- steht die App fuer alle. Abrechnung, Spielmappe und Push gehen vor der
-- Freischaltung weiter wie versprochen, nur nicht beliebig oft.
create or replace function public.wartend_grenze()
returns trigger language plpgsql volatile security definer set search_path = public as $$
declare
  n integer;
begin
  -- Workflow und Zurueckspielen haben kein auth.uid()
  if auth.uid() is null or exists (select 1 from public.profile where id = auth.uid() and (freigeschaltet or admin)) then
    return new;
  end if;
  -- Im Profil steckt auch das Foto
  if length(to_jsonb(new)::text) > (case when tg_table_name = 'profile' then 400000 else 20000 end) then
    raise exception 'Das ist zu gross, solange dein Konto auf die Freischaltung wartet.';
  end if;
  if tg_op = 'INSERT' and tg_table_name <> 'profile' then
    execute format('select count(*) from public.%I where user_id = $1', tg_table_name) into n using auth.uid();
    if n >= 20 then
      raise exception 'Mehr geht erst nach der Freischaltung.';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.wartend_grenze() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['einsaetze', 'rechnungen', 'papierkorb', 'spiel_marken', 'spielnotizen', 'push_abos', 'push_test',
                           'app_fehler', 'rueckmeldungen', 'profile'] loop
    execute format('drop trigger if exists wartend_grenze on public.%I', t);
    execute format('create trigger wartend_grenze before insert or update on public.%I for each row execute function public.wartend_grenze()', t);
  end loop;
end $$;

-- Dasselbe fuer Dateien: zehn, bis jemand freigeschaltet ist
create or replace function public.datei_platz()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select freigeschaltet or admin from public.profile where id = auth.uid()), false)
    or (select count(*) from storage.objects where (storage.foldername(name))[1] = auth.uid()::text) < 10;
$$;
revoke all on function public.datei_platz() from public, anon;
grant execute on function public.datei_platz() to authenticated;

drop policy if exists "eigene Belege hochladen" on storage.objects;
create policy "eigene Belege hochladen" on storage.objects for insert to authenticated
  with check (bucket_id = 'belege' and (storage.foldername(name))[1] = auth.uid()::text and public.datei_platz());
drop policy if exists "Meldebilder hochladen" on storage.objects;
create policy "Meldebilder hochladen" on storage.objects for insert to authenticated
  with check (bucket_id = 'rueckmeldungen' and (storage.foldername(name))[1] = auth.uid()::text and public.datei_platz());

select public.schema_stand_setzen(100);


-- ======================================================================
-- v101: Nutzung zaehlen, ohne zu wissen, wer es war
-- ======================================================================
-- Der Betreiber will wissen, was gebraucht wird und was weg kann. Dafuer
-- reicht eine Summe je Woche: in wie vielen Besuchen kam eine Seite oder
-- eine Funktion vor, und wie oft. Kein Konto, kein Geraet, kein Tag, keine
-- Uhrzeit, deshalb gibt es hier auch nichts einer Person zuzuordnen und
-- keine Spalte user_id. "besuch" ist die Summe aller Besuche, der Massstab
-- fuer die Anteile.
create table if not exists public.nutzung (
  woche       date not null,                 -- Montag
  schluessel  text not null check (schluessel ~ '^[a-z_]{2,30}$'),
  besuche     integer not null default 0,
  aufrufe     integer not null default 0,
  primary key (woche, schluessel)
);
alter table public.nutzung enable row level security;
drop policy if exists "Nutzung lesen" on public.nutzung;
create policy "Nutzung lesen" on public.nutzung for select to authenticated using ((select public.ist_admin()));
-- Geschrieben wird nur ueber die Funktion darunter
revoke all on public.nutzung from anon, authenticated;
grant select on public.nutzung to authenticated;

-- p: { "plan": [besuche, aufrufe], … }. Gezaehlt wird erst, wenn der
-- Betreiber "nutzung" freigegeben hat, und nie fuer Admins: wer die App
-- pflegt, klickt sich durch alles. Das Portal sieht bisher nur der
-- Betreiber, es taucht auch hier nicht auf.
create or replace function public.nutzung_zaehlen(p jsonb)
returns void language plpgsql volatile security definer set search_path = public as $$
declare
  w date := date_trunc('week', now() at time zone 'Europe/Berlin')::date;
begin
  if not public.funktion_an('nutzung') or not public.ist_freigeschaltet() or public.ist_admin() then return; end if;
  if p is null or jsonb_typeof(p) <> 'object' or length(p::text) > 6000 then return; end if;
  insert into public.nutzung as n (woche, schluessel, besuche, aufrufe)
    select w, e.key,
           case when jsonb_typeof(e.value -> 0) = 'number' then least(greatest((e.value ->> 0)::numeric, 0), 5)::integer else 0 end,
           case when jsonb_typeof(e.value -> 1) = 'number' then least(greatest((e.value ->> 1)::numeric, 0), 200)::integer else 0 end
      from jsonb_each(p) e
     where e.key ~ '^[a-z_]{2,30}$' and e.key !~ '^portal' and jsonb_typeof(e.value) = 'array'
       -- Niemand fuellt die Tabelle mit erfundenen Namen
       and ((select count(*) from public.nutzung x where x.woche = w) < 100
            or exists (select 1 from public.nutzung x where x.woche = w and x.schluessel = e.key))
     order by e.key limit 80
  on conflict (woche, schluessel) do update
    set besuche = n.besuche + excluded.besuche, aufrufe = n.aufrufe + excluded.aufrufe;
end;
$$;
revoke all on function public.nutzung_zaehlen(jsonb) from public, anon;
grant execute on function public.nutzung_zaehlen(jsonb) to authenticated;

select public.schema_stand_setzen(101);


-- ======================================================================
-- v102: Kurzregeln (Beta "kurzregeln") und Stellen zum Klaeren
-- ======================================================================
-- Alle Regeln des IIHF-Regelbuchs in eigenen Worten. Der Text steht nicht
-- hier und nicht im Repository (das ist oeffentlich): der Betreiber spielt
-- ihn mit einer eigenen Datei im SQL-Editor ein. Lesen darf nur, wer
-- freigeschaltet ist, und solange die Funktion Beta ist nur ein Admin.
create table if not exists public.kurzregeln (
  nr         integer primary key check (nr between 1 and 999),
  abschnitt  text not null check (length(abschnitt) between 1 and 80),
  titel      text not null check (length(titel) between 1 and 120),
  seite      integer not null check (seite between 1 and 400),
  inhalt     jsonb not null,
  geaendert  timestamptz not null default now()
);
alter table public.kurzregeln enable row level security;
drop policy if exists "Kurzregeln lesen" on public.kurzregeln;
create policy "Kurzregeln lesen" on public.kurzregeln for select to authenticated
  using ((select public.ist_freigeschaltet()) and ((select public.ist_admin()) or (select public.funktion_an('kurzregeln'))));
revoke all on public.kurzregeln from anon, authenticated;
grant select on public.kurzregeln to authenticated;

-- Wo das Regelbuch sich selbst widerspricht. Das sehen nur Admins und
-- Obmaenner, auch nach der Freigabe (Vorgabe des Betreibers). Obmann heisst
-- wie bei der fremden Statistik: Kennzeichen und Recht "archiv".
create table if not exists public.kurzregeln_offen (
  nr      integer primary key references public.kurzregeln (nr) on delete cascade,
  punkte  jsonb not null default '[]'::jsonb
);
alter table public.kurzregeln_offen enable row level security;
drop policy if exists "Offene Stellen lesen" on public.kurzregeln_offen;
create policy "Offene Stellen lesen" on public.kurzregeln_offen for select to authenticated
  using ((select public.ist_freigeschaltet()) and (select public.fremde_statistik()));
revoke all on public.kurzregeln_offen from anon, authenticated;
grant select on public.kurzregeln_offen to authenticated;

select public.schema_stand_setzen(102);


-- ======================================================================
-- v103: Einladung und Name erst mit bestaetigter Adresse
-- ======================================================================
-- Bis v102 lief neues_konto() schon beim Registrieren. Wer die Adresse
-- eines Eingeladenen kannte, loeste so dessen Einladung ein (Admin,
-- Freischaltung) - anmelden konnte er sich zwar nicht, aber die Einladung
-- war verbraucht. Und jede unbestaetigte Registrierung belegte einen Namen
-- aus der Liste: mit erfundenen Adressen liessen sich alle Namen sperren.
-- Jetzt entsteht beim Registrieren nur das leere Profil; Name, Obmann und
-- Einladung kommen, sobald die Mail bestaetigt ist. Bestaetigt Supabase
-- gleich beim Anlegen, ist es dieselbe Stelle.
create or replace function public.neues_konto()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  e        public.einladungen%rowtype;
  m_slug   text;
  m_name   text;
  m_obmann boolean;
  w_slug   text;
  w_name   text;
begin
  insert into public.profile (id, email) values (new.id, new.email)
    on conflict (id) do nothing;
  if new.email_confirmed_at is null then
    return new;
  end if;

  select * into e from public.einladungen where lower(email) = lower(new.email);
  m_slug   := nullif(new.raw_user_meta_data ->> 'slug', '');
  m_name   := nullif(new.raw_user_meta_data ->> 'name', '');
  m_obmann := coalesce((new.raw_user_meta_data ->> 'obmann')::boolean, false);

  -- Einladung des Betreibers geht vor der eigenen Wahl
  w_slug := coalesce(e.slug, m_slug);
  w_name := coalesce(e.name, m_name);
  if w_slug is not null and exists (
       select 1 from public.profile x where x.slug = w_slug and x.id <> new.id) then
    w_slug := null; w_name := null;      -- schon vergeben: der Betreiber klaert das
  end if;

  update public.profile p
     set email          = new.email,
         slug           = coalesce(p.slug, w_slug),
         name           = coalesce(p.name, w_name),
         obmann         = p.obmann or m_obmann,
         freigeschaltet = p.freigeschaltet or coalesce(e.freischalten, false),
         admin          = p.admin or coalesce(e.admin, false)
   where p.id = new.id;

  if e.email is not null and e.eingeloest_am is null then
    update public.einladungen set eingeloest_am = now() where email = e.email;
  end if;
  return new;
end;
$$;
revoke all on function public.neues_konto() from public, anon, authenticated;

drop trigger if exists konto_angelegt on auth.users;
create trigger konto_angelegt after insert or update of email, email_confirmed_at on auth.users
  for each row execute function public.neues_konto();

select public.schema_stand_setzen(103);


-- ======================================================================
-- v104: keine Regel mehr fuer "public"
-- ======================================================================
-- 52 Regeln aus den ersten Abschnitten nennen keine Rolle und gelten damit
-- fuer "public", also auch fuer anon. Offen war dadurch nichts: anon hat
-- seit v95 an keiner Tabelle ein Recht, und die Bedingungen fragen
-- auth.uid(), das ohne Konto leer ist. Im Dashboard sieht es aber aus wie
-- eine offene Tuer, und es haengt an zwei Schutzschichten statt an drei.
-- Weil die alten Abschnitte die Regeln bei jedem Einspielen neu anlegen,
-- stellt dieser Abschnitt sie jedes Mal wieder um.
do $$
declare r record;
begin
  for r in
    select schemaname, tablename, policyname from pg_policies
     where roles = '{public}'
       and (schemaname = 'public'
            or (schemaname = 'storage' and tablename = 'objects'))
  loop
    execute format('alter policy %I on %I.%I to authenticated', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

select public.schema_stand_setzen(104);


-- ======================================================================
-- v105: Hallenhinweise pflegen
-- ======================================================================
-- 1. Eigene Hinweise lassen sich in der App loeschen und liegen danach wie
--    alles andere 30 Tage im Papierkorb. Dessen Art war eine feste Liste.
alter table public.papierkorb drop constraint if exists papierkorb_art_check;
alter table public.papierkorb add constraint papierkorb_art_check
  check (art in ('rechnung', 'notiz', 'beleg', 'dokument', 'spiel', 'hinweis'));

-- 2. "Offiziell" setzen und fremde Hinweise loeschen darf laut App, wer das
--    Recht "stammdaten" hat, und der Ausloeser hallennotiz_schutz sieht das
--    auch so. Die beiden Regeln aus v13 fragten aber weiter ist_admin():
--    ein Obmann tippte, die Datenbank aenderte null Zeilen, und die App
--    zeigte es trotzdem als erledigt an.
drop policy if exists "Admin markiert Hinweise"  on public.hallen_notizen;
drop policy if exists "Admin loescht Hinweise"   on public.hallen_notizen;
drop policy if exists "Pflege aendert Hinweise"  on public.hallen_notizen;
drop policy if exists "Pflege loescht Hinweise"  on public.hallen_notizen;
create policy "Pflege aendert Hinweise" on public.hallen_notizen for update to authenticated
  using (public.obmann_darf('stammdaten')) with check (public.obmann_darf('stammdaten'));
create policy "Pflege loescht Hinweise" on public.hallen_notizen for delete to authenticated
  using (public.obmann_darf('stammdaten'));

select public.schema_stand_setzen(105);


-- ======================================================================
-- v106: "Stimmt noch" an Hallenhinweisen (Beta "hinweis_stimmt")
-- ======================================================================
-- Ein Hinweis zum Parken von vor zwei Jahren sieht aus wie einer von
-- gestern. Mitglieder bestaetigen mit einem Tipp, dass er noch gilt.
-- Gespeichert wird nur Konto und Zeitpunkt, kein Name: angezeigt wird die
-- Zahl. Den Zeitpunkt setzt die Datenbank, nicht das Geraet.
create table if not exists public.hallen_bestaetigt (
  hinweis  uuid not null references public.hallen_notizen (id) on delete cascade,
  user_id  uuid not null references auth.users (id) on delete cascade,
  am       timestamptz not null default now(),
  primary key (hinweis, user_id)
);
create index if not exists hallen_bestaetigt_user on public.hallen_bestaetigt (user_id);
alter table public.hallen_bestaetigt enable row level security;
drop policy if exists "Bestaetigungen lesen"          on public.hallen_bestaetigt;
drop policy if exists "eigene Bestaetigung setzen"    on public.hallen_bestaetigt;
drop policy if exists "eigene Bestaetigung erneuern"  on public.hallen_bestaetigt;
drop policy if exists "eigene Bestaetigung loeschen"  on public.hallen_bestaetigt;
create policy "Bestaetigungen lesen" on public.hallen_bestaetigt for select to authenticated
  using ((select public.ist_freigeschaltet()) and ((select public.ist_admin()) or (select public.funktion_an('hinweis_stimmt'))
         or user_id = (select auth.uid())));
create policy "eigene Bestaetigung setzen" on public.hallen_bestaetigt for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.ist_freigeschaltet())
              and ((select public.ist_admin()) or (select public.funktion_an('hinweis_stimmt'))));
create policy "eigene Bestaetigung erneuern" on public.hallen_bestaetigt for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (select public.ist_freigeschaltet())
              and ((select public.ist_admin()) or (select public.funktion_an('hinweis_stimmt'))));
create policy "eigene Bestaetigung loeschen" on public.hallen_bestaetigt for delete to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.hallen_bestaetigt from anon, authenticated;
grant select, insert, update, delete on public.hallen_bestaetigt to authenticated;

create or replace function public.bestaetigt_am()
returns trigger language plpgsql set search_path = public as $$
begin
  -- Beim Zurueckspielen einer Sicherung gibt es kein auth.uid()
  if auth.uid() is not null then new.am := now(); end if;
  return new;
end;
$$;
revoke all on function public.bestaetigt_am() from public, anon, authenticated;
drop trigger if exists bestaetigt_am on public.hallen_bestaetigt;
create trigger bestaetigt_am before insert or update on public.hallen_bestaetigt
  for each row execute function public.bestaetigt_am();

-- Bestaetigt wurde der alte Wortlaut. Steht etwas anderes da, zaehlt das
-- nicht mehr. security definer, weil die Zeilen anderen gehoeren.
create or replace function public.bestaetigung_verfaellt()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.hallen_bestaetigt where hinweis = new.id;
  return null;
end;
$$;
revoke all on function public.bestaetigung_verfaellt() from public, anon, authenticated;
drop trigger if exists bestaetigung_verfaellt on public.hallen_notizen;
create trigger bestaetigung_verfaellt after update on public.hallen_notizen
  for each row when (old.text is distinct from new.text) execute function public.bestaetigung_verfaellt();

select public.schema_stand_setzen(106);


-- ======================================================================
-- v107: Abgleich der Hallen mit dem Verband
-- ======================================================================
-- Admin -> Hallen und Zuordnung vergleicht die Hallen der App mit dem
-- Spielplan des Verbands. Meint der Verband dieselbe Halle unter anderem
-- Namen, merkt "Stimmt so" sich das hier: name = Heimverein|Halle laut
-- Verband. Lesen und schreiben wie bisher nur Admins (Regel aus v94).
alter table public.namen_geprueft drop constraint if exists namen_geprueft_art_check;
alter table public.namen_geprueft add constraint namen_geprueft_art_check check (art in ('liga', 'verein', 'halle', 'zeit'));  -- 'zeit' seit v108, siehe dort

select public.schema_stand_setzen(107);


-- ======================================================================
-- v108: Abgleich der Zeiten mit dem Verband
-- ======================================================================
-- Wie v107, nur fuer Uhrzeiten und Absagen: "Stimmt so" merkt sich
-- name = Spiel-ID|Zeit laut Verband. Nennt der Verband danach wieder etwas
-- anderes, meldet es sich neu.
alter table public.namen_geprueft drop constraint if exists namen_geprueft_art_check;
alter table public.namen_geprueft add constraint namen_geprueft_art_check check (art in ('liga', 'verein', 'halle', 'zeit'));

select public.schema_stand_setzen(108);


-- ======================================================================
-- v109: einen eigenen Vorschlag zurueckziehen
-- ======================================================================
-- Loeschen durfte Meldungen bisher nur der Betreiber (v71). Wer eine andere
-- Halle oder Uhrzeit vorgeschlagen und sich vertan hat, nimmt seinen
-- Vorschlag jetzt selbst zurueck - nur den eigenen, und nur, solange ihn
-- niemand geprueft hat. Gemeldete Probleme bleiben davon unberuehrt.
drop policy if exists "Vorschlag zurueckziehen" on public.rueckmeldungen;
create policy "Vorschlag zurueckziehen" on public.rueckmeldungen for delete to authenticated
  using (user_id = auth.uid() and erledigt is null and antwort is null
         and geraet in ('Hallenhinweis', 'Zeithinweis'));

select public.schema_stand_setzen(109);
