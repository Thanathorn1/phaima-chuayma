-- Mission link (crew without accounts): when the centre cancels the job, say so instead of "งานนี้จบแล้ว"
-- (Film, 27 Nov 2026), so the crew on the road knows to turn back. Patches the live mission_info text only.
do $$
declare d text := pg_get_functiondef('mission_info(text)'::regprocedure);
begin
  if position('ศูนย์ยกเลิกงานนี้แล้ว' in d) = 0 then
    d := replace(d, '''message'', ''งานนี้จบแล้ว''',
      '''message'', case when d.status = ''cancelled'' then ''ศูนย์ยกเลิกงานนี้แล้ว ไม่ต้องไปต่อ กลับฐานหรือรอคำสั่งจากหัวหน้าหน่วย'' else ''งานนี้จบแล้ว'' end');
    if position('ศูนย์ยกเลิกงานนี้แล้ว' in d) = 0 then raise exception 'mission_info: message not found'; end if;
    execute d;
  end if;
end $$;
