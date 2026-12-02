import json,re,glob,sys
ENT_DIR=sys.argv[1]; OUT=sys.argv[2]; MAP=sys.argv[3]
TABLES={'Book':'books','Connection':'connections','EmailPreference':'email_preferences','EmailTemplate':'email_templates',
'ExtensionRequest':'extension_requests','GroupInvitation':'group_invitations','GroupJoinRequest':'group_join_requests',
'GroupMembership':'group_memberships','GuestLoan':'guest_loans','LendingGroup':'lending_groups','LendingHistory':'lending_history',
'LendingRequest':'lending_requests','Library':'libraries','Notification':'notifications','NotificationQueue':'notification_queue',
'Review':'reviews','User':'users','Waitlist':'waitlist'}
USER_EXTRA={'email':'text','full_name':'text','role':"text not null default 'user'",'username':'text','bio':'text',
 'avatar_url':'text','locale':'text','friends_nudge_last_sent_at':'timestamptz','friends_reminder_sent_at':'timestamptz',
 'auth_user_id':'uuid unique references auth.users(id) on delete set null'}
def coltype(p):
    t=p.get('type'); f=p.get('format')
    if t=='string': return {'date-time':'timestamptz','date':'date'}.get(f,'text')
    if t=='number': return 'double precision'
    if t=='integer': return 'bigint'
    if t=='boolean': return 'boolean'
    return 'jsonb'
def lit(v):
    if isinstance(v,bool): return 'true' if v else 'false'
    if isinstance(v,(int,float)): return str(v)
    return "'"+str(v).replace("'","''")+"'"
def cond(c):
    if 'mode' in c and c['mode']=='all_authenticated': return 'auth.uid() is not null'
    if '$or' in c: return '('+' or '.join(cond(x) for x in c['$or'])+')'
    parts=[]
    for k,v in c.items():
        if k=='user_condition':
            if v.get('role')=='admin': parts.append('public.is_admin()')
            elif v.get('authenticated'): parts.append('auth.uid() is not null')
            else: raise Exception(v)
        else:
            col='created_by' if k=='created_by' else k.replace('data.','')
            if v=='{{user.email}}': parts.append(f'lower({col}) = public.auth_email()')
            elif isinstance(v,dict) and '$in' in v:
                sq=v['$in']['subquery']; assert sq['entity']=='Library'
                parts.append(f'{col} in (select id from public.libraries where lower(owner_email) = public.auth_email())')
            else: parts.append(f'{col} = {lit(v)}')
    return ' and '.join(parts)
sql=["-- Shelf schema, generated from base44/entities/*.jsonc",
"create extension if not exists pgcrypto;",
"""create or replace function public.auth_email() returns text language sql stable as $$ select lower(coalesce(auth.jwt()->>'email','')) $$;""",
"""create or replace function public.set_updated_date() returns trigger language plpgsql as $$ begin new.updated_date = now(); return new; end $$;"""]
policies=[]; mapping={}
for f in sorted(glob.glob(ENT_DIR+'/*.jsonc')):
    d=json.loads(re.sub(r'//.*','',open(f).read())); name=d['name']; t=TABLES[name]; mapping[name]=t
    cols=["id text primary key default replace(gen_random_uuid()::text,'-','')",
          "created_date timestamptz not null default now()","updated_date timestamptz not null default now()",
          "created_by text","created_by_id text"]
    props=dict(d['properties'])
    if name=='User':
        for k,v in USER_EXTRA.items(): cols.append(f'{k} {v}')
    req=set(d.get('required') or [])
    for k,p in props.items():
        if name=='User' and k in USER_EXTRA: continue
        c=f'"{k}" {coltype(p)}'
        if 'default' in p: c+=f' default {lit(p["default"]) if coltype(p)!="jsonb" else lit(json.dumps(p["default"]))+"::jsonb"}'
        pass  # required not enforced: legacy rows may be incomplete
        cols.append(c)
    cols.append("extra jsonb not null default '{}'::jsonb")
    sql.append(f"create table public.{t} (\n  "+",\n  ".join(cols)+"\n);")
    sql.append(f"create trigger {t}_updated before update on public.{t} for each row execute function public.set_updated_date();")
    sql.append(f"alter table public.{t} enable row level security;")
    for k in props:
        if k.endswith('_email') or k in ('email','library_id','book_id','group_id','token','slug','key') or k.endswith('_token'):
            sql.append(f"create index on public.{t} (lower({k}::text));" if k.endswith('email') or k=='email' else f"create index on public.{t} ({k});")
    rls=d.get('rls')
    if name=='User':
        rls={'read':{'$or':[{'data.email':'{{user.email}}'},{'user_condition':{'role':'admin'}}]},
             'update':{'$or':[{'data.email':'{{user.email}}'},{'user_condition':{'role':'admin'}}]}}
    for op,c in (rls or {}).items():
        e=cond(c); pg={'read':'select','create':'insert','update':'update','delete':'delete'}[op]
        clause=f'with check ({e})' if pg=='insert' else (f'using ({e}) with check ({e})' if pg=='update' else f'using ({e})')
        policies.append(f'create policy "{t}_{pg}" on public.{t} for {pg} to authenticated {clause};')
        if False:
            pub=' or '.join(p for p in re.findall(r"(status = 'available'|is_public = true)",e))
            policies.append(f'create policy "{t}_select_anon" on public.{t} for select to anon using ({pub});')
sql.append("create unique index users_email_key on public.users (lower(email));")
sql.append("""create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.users where lower(email) = public.auth_email() and role = 'admin') $$;""")
sql.append("""-- Link a Supabase auth account to its migrated profile by email, or create a profile for new sign-ups.
create or replace function public.handle_new_auth_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.users set auth_user_id = new.id where lower(email) = lower(new.email) and auth_user_id is null;
  if not found then
    insert into public.users (email, full_name, auth_user_id, created_by)
    values (lower(new.email), coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'), new.id, lower(new.email))
    on conflict do nothing;
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_auth_user();""")
sql+=policies
sql.append("-- users can never promote themselves")
sql.append("""create or replace function public.protect_user_role() returns trigger language plpgsql as $$
begin if new.role is distinct from old.role and not public.is_admin() and auth.role() = 'authenticated' then new.role = old.role; end if; return new; end $$;
create trigger users_protect_role before update on public.users for each row execute function public.protect_user_role();""")
open(OUT,'w').write('\n\n'.join(sql)+'\n')
json.dump(mapping,open(MAP,'w'),indent=2)
print(len(sql),'statements',len(policies),'policies')
