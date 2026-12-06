-- ============================================================================
-- مزامنة تبادلية للأبناء بين منظومة الكتب (books.records -> Kids_JSON)
-- ومنظومة النقابة في Supabase (core.family_members)
-- القواعد الصارمة:
--   1) يُزامَن الأبناء فقط (relation IN ('ابن','ابنة') في core، و rel = '' في الكتب).
--   2) الأقارب في الكتب (rel <> '') مُستبعَدون تماماً ولا يُرسَلون أبداً إلى core.family_members.
--   3) بقية أفراد الأسرة في core (زوج/زوجة/أب/أم/أخ/أخت...) لا يُسحبون إلى الكتب ولا يُمسّون.
--   4) حذف ابن من الكتب لا يحذفه من سجل أسرة النقابة (قد يكون تخرّج من الكتب الخارجية).
--   5) منع الحلقات عبر المتغير المؤقت books.family_sync = 'on' و books.core_sync = 'on'.
-- ============================================================================

-- 1) تحويل الصف الدراسي من صيغة core (edu_stage + edu_grade) إلى صيغة الكتب (مثل: 4 ابتدائي، 1 إعدادي، 3 ثانوي)
create or replace function books.norm_books_grade(p_stage text, p_grade text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  st text := trim(coalesce(p_stage, ''));
  gr text := trim(coalesce(p_grade, ''));
  num text := '';
  stg text := '';
begin
  if gr = '' then return ''; end if;
  -- لو مطابق بالفعل لصيغة الكتب
  if gr in ('تأسيس','كي جي 1','كي جي 2','1 ابتدائي','2 ابتدائي','3 ابتدائي','4 ابتدائي','5 ابتدائي','6 ابتدائي','1 إعدادي','2 إعدادي','3 إعدادي','1 ثانوي','2 ثانوي','3 ثانوي') then
    return gr;
  end if;
  -- تطبيع الأرقام العربية
  gr := translate(gr, '٠١٢٣٤٥٦٧٨٩', '0123456789');
  if gr ~* 'تأسيس' then return 'تأسيس'; end if;
  if gr ~* '(kg\s*1|كي\s*جي\s*1|أولى?\s*رياض|أول\s*رياض)' then return 'كي جي 1'; end if;
  if gr ~* '(kg\s*2|كي\s*جي\s*2|ثاني\s*رياض|تاني\s*رياض)' then return 'كي جي 2'; end if;

  -- استخراج رقم الصف
  if gr ~ '[1-6]' then num := substring(gr from '([1-6])');
  elsif gr ~ '(الأول|أول|أولى|اول|اولى)' then num := '1';
  elsif gr ~ '(الثاني|ثاني|ثانية|تانى|تاني|تانية)' then num := '2';
  elsif gr ~ '(الثالث|ثالث|ثالثة|تالت|تالتة)' then num := '3';
  elsif gr ~ '(الرابع|رابع|رابعة)' then num := '4';
  elsif gr ~ '(الخامس|خامس|خامسة)' then num := '5';
  elsif gr ~ '(السادس|سادس|سادسة)' then num := '6';
  end if;

  -- استخراج المرحلة
  if (gr || ' ' || st) ~ 'ابتدائ' then stg := 'ابتدائي';
  elsif (gr || ' ' || st) ~ 'إعداد|اعداد' then stg := 'إعدادي';
  elsif (gr || ' ' || st) ~ 'ثانو' then stg := 'ثانوي';
  end if;

  if num <> '' and stg <> '' then
    if stg = 'ابتدائي' and num in ('1','2','3','4','5','6') then return num || ' ابتدائي'; end if;
    if stg = 'إعدادي' and num in ('1','2','3') then return num || ' إعدادي'; end if;
    if stg = 'ثانوي' and num in ('1','2','3') then return num || ' ثانوي'; end if;
  end if;
  return '';
end $$;

-- 2) استنتاج المرحلة (edu_stage) لجدول core.family_members من صف الكتب
create or replace function books.stage_of_books_grade(p_grade text) returns text
language plpgsql immutable set search_path = '' as $$
declare g text := trim(coalesce(p_grade, ''));
begin
  if g ~ 'ابتدائ' then return 'ابتدائي'; end if;
  if g ~ 'إعداد|اعداد' then return 'إعدادي'; end if;
  if g ~ 'ثانو' then return 'ثانوي'; end if;
  if g in ('تأسيس','كي جي 1','كي جي 2') then return 'رياض الأطفال'; end if;
  return null;
end $$;

-- 3) دفع أبناء موظف من الكتب (Kids_JSON) إلى core.family_members — مع استبعاد الأقارب تماماً
create or replace function books.push_kids_to_core_for_emp(p_emp_id text, p_kids_json text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_person_id uuid;
  v_arr jsonb;
  k jsonb;
  v_name text;
  v_rel text;
  v_gender_code text;
  v_relation text;
  v_gender text;
  v_grade text;
  v_stage text;
  v_school text;
  v_track text;
  v_core_id uuid;
  v_bkey text;
  v_existing_id uuid;
  n int := 0;
begin
  if coalesce(trim(p_emp_id), '') = '' or coalesce(trim(p_kids_json), '') = '' then return 0; end if;
  select id into v_person_id from core.persons where job_id = trim(p_emp_id) limit 1;
  if v_person_id is null then return 0; end if; -- غير مسجل في core (مثل زائر/تعهيد)

  begin
    v_arr := (p_kids_json::jsonb)->'kids';
  exception when others then return 0;
  end;
  if v_arr is null or jsonb_typeof(v_arr) <> 'array' then return 0; end if;

  for k in select value from jsonb_array_elements(v_arr) loop
    v_rel := trim(coalesce(k->>'rel', ''));
    if v_rel <> '' then continue; end if; -- استبعاد الأقارب تماماً من core.family_members

    v_name := trim(coalesce(k->>'name', ''));
    if length(v_name) < 2 then continue; end if; -- قيد core.family_members: الاسم >= حرفين

    v_gender_code := case when coalesce(k->>'gender', '') = 'g' then 'g' else 'b' end;
    v_relation := case when v_gender_code = 'g' then 'ابنة' else 'ابن' end;
    v_gender := case when v_gender_code = 'g' then 'أنثى' else 'ذكر' end;
    v_grade := nullif(trim(coalesce(k->>'grade', '')), '');
    v_stage := books.stage_of_books_grade(v_grade);
    v_school := nullif(trim(coalesce(k->>'type', '')), '');
    v_track := nullif(trim(coalesce(k->>'track', '')), '');
    v_bkey := 'emp:' || trim(p_emp_id) || ':' || lower(v_name);

    v_core_id := null;
    if coalesce(k->>'coreId', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      v_core_id := (k->>'coreId')::uuid;
    end if;

    -- البحث عن سجل مطابق: أولاً بـ coreId، ثم بـ (person_id, full_name, relation)، ثم بـ books_key
    v_existing_id := null;
    if v_core_id is not null then
      select id into v_existing_id from core.family_members
      where id = v_core_id and person_id = v_person_id and relation in ('ابن','ابنة') limit 1;
    end if;
    if v_existing_id is null then
      select id into v_existing_id from core.family_members
      where person_id = v_person_id and trim(full_name) = v_name and relation = v_relation limit 1;
    end if;
    if v_existing_id is null then
      select id into v_existing_id from core.family_members
      where person_id = v_person_id and books_key = v_bkey and relation in ('ابن','ابنة') limit 1;
    end if;

    if v_existing_id is not null then
      update core.family_members set
        full_name = v_name,
        relation = v_relation,
        gender = v_gender,
        edu_stage = coalesce(v_stage, edu_stage),
        edu_grade = coalesce(v_grade, edu_grade),
        school_type = coalesce(v_school, school_type),
        edu_track = coalesce(v_track, edu_track),
        books_key = v_bkey,
        active = true
      where id = v_existing_id
        and (
          full_name is distinct from v_name
          or relation is distinct from v_relation
          or gender is distinct from v_gender
          or edu_stage is distinct from coalesce(v_stage, edu_stage)
          or edu_grade is distinct from coalesce(v_grade, edu_grade)
          or school_type is distinct from coalesce(v_school, school_type)
          or edu_track is distinct from coalesce(v_track, edu_track)
          or books_key is distinct from v_bkey
          or active is not true
        );
      if found then n := n + 1; end if;
    else
      insert into core.family_members (
        person_id, full_name, relation, gender, edu_stage, edu_grade, school_type, edu_track, books_key, active
      ) values (
        v_person_id, v_name, v_relation, v_gender, v_stage, v_grade, v_school, v_track, v_bkey, true
      )
      on conflict (person_id, full_name, relation) do update set
        gender = excluded.gender,
        edu_stage = coalesce(excluded.edu_stage, core.family_members.edu_stage),
        edu_grade = coalesce(excluded.edu_grade, core.family_members.edu_grade),
        school_type = coalesce(excluded.school_type, core.family_members.school_type),
        edu_track = coalesce(excluded.edu_track, core.family_members.edu_track),
        books_key = excluded.books_key,
        active = true;
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function books.push_kids_to_core_for_emp(text, text) from public, anon, authenticated;

-- 4) سحب أبناء موظف من core.family_members (ابن/ابنة فقط) إلى الكتب (Kids_JSON) مع الحفاظ التام على الأقارب
create or replace function books.pull_family_from_core_for_emp(p_emp_id text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_person_id uuid;
  v_rec books.records%rowtype;
  v_old_json text;
  v_old_obj jsonb;
  v_old_kids jsonb := '[]'::jsonb;
  v_year int;
  v_relatives jsonb := '[]'::jsonb;
  v_unnamed jsonb := '[]'::jsonb;
  v_own_old jsonb := '[]'::jsonb;
  v_merged jsonb := '[]'::jsonb;
  fm record;
  k jsonb;
  v_match jsonb;
  v_grade text;
  v_type text;
  v_track text;
  v_gender text;
  v_new_json text;
  v_cnt int := 0;
begin
  if coalesce(trim(p_emp_id), '') = '' then return 0; end if;
  select id into v_person_id from core.persons where job_id = trim(p_emp_id) limit 1;
  if v_person_id is null then return 0; end if;

  select * into v_rec from books.records where tbl = '03_Employees' and data->>'Emp_ID' = trim(p_emp_id) limit 1;
  if v_rec.id is null then return 0; end if;

  v_old_json := coalesce(v_rec.data->>'Kids_JSON', '');
  v_year := case when extract(month from (now() at time zone 'Africa/Cairo')) >= 7
                 then extract(year from (now() at time zone 'Africa/Cairo'))::int
                 else extract(year from (now() at time zone 'Africa/Cairo'))::int - 1 end;

  if v_old_json <> '' then
    begin
      v_old_obj := v_old_json::jsonb;
      if jsonb_typeof(v_old_obj->'kids') = 'array' then v_old_kids := v_old_obj->'kids'; end if;
      if (v_old_obj->>'y') ~ '^[0-9]{4}$' then v_year := (v_old_obj->>'y')::int; end if;
    exception when others then v_old_kids := '[]'::jsonb;
    end;
  end if;

  for k in select value from jsonb_array_elements(v_old_kids) loop
    if trim(coalesce(k->>'rel', '')) <> '' then
      v_relatives := v_relatives || jsonb_build_array(k);
    elsif length(trim(coalesce(k->>'name', ''))) < 2 then
      v_unnamed := v_unnamed || jsonb_build_array(k);
    else
      v_own_old := v_own_old || jsonb_build_array(k);
    end if;
  end loop;

  for fm in
    select id, trim(full_name) as full_name, relation, gender, edu_stage, edu_grade, school_type, edu_track
    from core.family_members
    where person_id = v_person_id and active = true and relation in ('ابن','ابنة')
    order by created_at asc, id asc
  loop
    -- مطابقة سجل سابق للابن في الكتب للاحتفاظ بالصف/النوع/الشعبة إن لم تكن مكتملة في core
    select elem into v_match
    from jsonb_array_elements(v_own_old) elem
    where (elem->>'coreId' = fm.id::text) or (lower(trim(coalesce(elem->>'name',''))) = lower(fm.full_name))
    limit 1;

    v_grade := nullif(books.norm_books_grade(fm.edu_stage, fm.edu_grade), '');
    if v_grade is null and v_match is not null then v_grade := nullif(trim(coalesce(v_match->>'grade', '')), ''); end if;
    v_type := nullif(trim(coalesce(fm.school_type, '')), '');
    if v_type is not null and v_type not in ('حكومي','لغات','أزهر') then v_type := null; end if;
    if v_type is null and v_match is not null then v_type := nullif(trim(coalesce(v_match->>'type', '')), ''); end if;
    v_track := nullif(trim(coalesce(fm.edu_track, '')), '');
    if v_track is null and v_match is not null then v_track := nullif(trim(coalesce(v_match->>'track', '')), ''); end if;
    v_gender := case when fm.relation = 'ابنة' or fm.gender = 'أنثى' then 'g' else 'b' end;

    v_merged := v_merged || jsonb_build_array(jsonb_build_object(
      'coreId', fm.id::text,
      'name', left(regexp_replace(fm.full_name, '[|<>—]', ' ', 'g'), 30),
      'gender', v_gender,
      'grade', coalesce(v_grade, ''),
      'type', coalesce(v_type, ''),
      'track', coalesce(left(v_track, 40), ''),
      'rel', ''
    ));
    v_cnt := v_cnt + 1;
  end loop;

  -- إن لم يكن للعضو أبناء مسجلون في core بعد، نحافظ على أبنائه الحاليين في الكتب كما هم
  if v_cnt = 0 then
    v_merged := v_own_old;
  end if;

  v_merged := v_merged || v_unnamed || v_relatives;
  v_new_json := jsonb_build_object('y', v_year, 'kids', v_merged)::text;

  if v_new_json is distinct from v_old_json then
    update books.records
    set data = jsonb_set(data, '{Kids_JSON}', to_jsonb(v_new_json), true)
    where tbl = '03_Employees' and id = v_rec.id;
    return 1;
  end if;
  return 0;
end $$;
revoke all on function books.pull_family_from_core_for_emp(text) from public, anon, authenticated;

-- 5) مُشغّل الكتب ← النقابة: عند حفظ أبناء في الكتب يُحدَّث core.family_members فوراً (بلا أقارب)
create or replace function books.trg_push_kids_to_core() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.tbl <> '03_Employees' then return new; end if;
  if coalesce(current_setting('books.family_sync', true), '') = 'on'
     or coalesce(current_setting('books.core_sync', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'UPDATE' and coalesce(old.data->>'Kids_JSON', '') = coalesce(new.data->>'Kids_JSON', '') then
    return new;
  end if;
  perform set_config('books.family_sync', 'on', true);
  perform books.push_kids_to_core_for_emp(new.data->>'Emp_ID', new.data->>'Kids_JSON');
  perform set_config('books.family_sync', 'off', true);
  return new;
end $$;

drop trigger if exists push_books_kids_to_core on books.records;
create trigger push_books_kids_to_core
after insert or update on books.records
for each row execute function books.trg_push_kids_to_core();

-- 6) مُشغّل النقابة ← الكتب: عند إضافة/تعديل ابن أو ابنة في core.family_members يُحدَّث حسابه في الكتب فوراً
create or replace function core.trg_sync_family_to_books() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_pid uuid;
  v_job text;
begin
  if coalesce(current_setting('books.family_sync', true), '') = 'on'
     or coalesce(current_setting('books.core_sync', true), '') = 'on' then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    if old.relation not in ('ابن','ابنة') then return old; end if;
    v_pid := old.person_id;
  else
    if new.relation not in ('ابن','ابنة') and (tg_op = 'INSERT' or old.relation not in ('ابن','ابنة')) then
      return new;
    end if;
    v_pid := new.person_id;
  end if;
  select job_id into v_job from core.persons where id = v_pid limit 1;
  if v_job is not null then
    perform set_config('books.family_sync', 'on', true);
    perform books.pull_family_from_core_for_emp(v_job);
    perform set_config('books.family_sync', 'off', true);
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists sync_core_family_to_books on core.family_members;
create trigger sync_core_family_to_books
after insert or update or delete on core.family_members
for each row execute function core.trg_sync_family_to_books();

-- 7) مزامنة شاملة تبادلية لمرة أولى (وعند الحاجة): تدفع أبناء الكتب لـ core ثم تسحب أبناء core للكتب
create or replace function books.sync_all_family_bidirectional()
returns table(pushed_to_core int, pulled_to_books int)
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_push int := 0;
  v_pull int := 0;
begin
  perform pg_advisory_xact_lock(7001);
  perform set_config('books.family_sync', 'on', true);
  for r in
    select data->>'Emp_ID' as emp_id, data->>'Kids_JSON' as kj
    from books.records
    where tbl = '03_Employees' and coalesce(data->>'Kids_JSON', '') not in ('', '[]')
  loop
    v_push := v_push + books.push_kids_to_core_for_emp(r.emp_id, r.kj);
  end loop;
  for r in
    select distinct p.job_id
    from core.family_members f
    join core.persons p on p.id = f.person_id
    where f.active = true and f.relation in ('ابن','ابنة') and p.job_id is not null
  loop
    v_pull := v_pull + books.pull_family_from_core_for_emp(r.job_id);
  end loop;
  perform set_config('books.family_sync', 'off', true);
  return query select v_push, v_pull;
end $$;
revoke all on function books.sync_all_family_bidirectional() from public, anon, authenticated;
