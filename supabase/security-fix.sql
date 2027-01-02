-- إصلاح أمان: شيل صلاحيات زيادة عن اللزوم
-- شغّل الملف ده مرة واحدة بعد schema.sql (أو على قاعدة بيانات شغالة بالفعل).
-- السبب: anon كان معاه صلاحية TRUNCATE (مسح الجدول كله) على جداول مهمة، و RLS ما بيمنعش TRUNCATE.

revoke all on public.records from anon;
revoke all on public.team_members from anon;
revoke all on public.webhook_tokens from anon;

revoke truncate, references, trigger on public.records from authenticated;
revoke truncate, references, trigger on public.team_members from authenticated;
revoke truncate, references, trigger on public.webhook_tokens from authenticated;

-- الصلاحيات اللي محتاجها المستخدم المسجل بس (و RLS هو اللي بيحدد صفوفه)
grant select, insert, update, delete on public.records to authenticated;
grant select on public.team_members to authenticated;
grant select, insert, update, delete on public.webhook_tokens to authenticated;
