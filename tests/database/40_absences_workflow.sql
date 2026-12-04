-- =============================================================================
-- Testes da Migration 007 — fluxo de ausências e comprovantes no Storage.
-- Usa: gerente ativo ...0005; func1 30000000-...-0001 ↔ perfil ...0003;
--      func2 30000000-...-0002 ↔ perfil ...0004.
-- =============================================================================

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000005","role":"authenticated"}', false);
set role authenticated;

-- Criada já aprovada: revisão e notificação automáticas.
insert into public.absences (id, employee_id, absence_type, start_date, end_date, status, reviewed_by, reviewed_at)
values ('70000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
        'vacation', '2027-02-01', '2027-02-10', 'approved',
        '00000000-0000-4000-8000-000000000001', '2000-01-01');
select test.assert(
  (select reviewed_by = '00000000-0000-4000-8000-000000000005' and reviewed_at > '2026-01-01'
     from public.absences where id = '70000000-0000-4000-8000-000000000001'),
  'revisão registrada pelo banco, ignorando autor/data enviados pelo cliente');

-- Pendente: sem revisão e sem notificação.
insert into public.absences (id, employee_id, absence_type, start_date, end_date)
values ('70000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002',
        'medical_leave', '2027-03-01', '2027-03-01');
select test.assert(
  (select reviewed_at is null and reviewed_by is null from public.absences
    where id = '70000000-0000-4000-8000-000000000002'),
  'ausência pendente sem revisão');

-- Edição sem mudar status não altera a revisão.
update public.absences set reason = 'Ajuste', reviewed_at = '2000-01-01'
 where id = '70000000-0000-4000-8000-000000000001';
select test.assert(
  (select reviewed_at > '2026-01-01' from public.absences where id = '70000000-0000-4000-8000-000000000001'),
  'cliente não altera data de revisão sem mudar o status');

update public.absences set status = 'rejected' where id = '70000000-0000-4000-8000-000000000002';
update public.absences set status = 'cancelled' where id = '70000000-0000-4000-8000-000000000001';
select test.assert(
  (select reviewed_by = '00000000-0000-4000-8000-000000000005' from public.absences
    where id = '70000000-0000-4000-8000-000000000001'),
  'cancelamento preserva quem aprovou');

update public.absences set status = 'pending' where id = '70000000-0000-4000-8000-000000000002';
select test.assert(
  (select reviewed_at is null from public.absences where id = '70000000-0000-4000-8000-000000000002'),
  'voltar para pendente limpa a revisão');

select test.expect_error(
  $$update public.absences set document_path = '30000000-0000-4000-8000-000000000002/x/atestado.pdf'
     where id = '70000000-0000-4000-8000-000000000001'$$,
  '23514', 'comprovante precisa estar na pasta do próprio funcionário');
update public.absences set document_path = '30000000-0000-4000-8000-000000000001/70000000-0000-4000-8000-000000000001/atestado.pdf'
 where id = '70000000-0000-4000-8000-000000000001';

-- Storage: gestão envia comprovantes.
insert into storage.objects (bucket_id, name) values
  ('absence-documents', '30000000-0000-4000-8000-000000000001/70000000-0000-4000-8000-000000000001/atestado.pdf'),
  ('absence-documents', '30000000-0000-4000-8000-000000000002/70000000-0000-4000-8000-000000000002/atestado.pdf');
select test.assert(
  (select count(*) = 2 from storage.objects where bucket_id = 'absence-documents'),
  'gestão vê todos os comprovantes');
reset role;

select test.assert(
  (select not public and file_size_limit = 5242880 and 'application/pdf' = any (allowed_mime_types)
     from storage.buckets where id = 'absence-documents'),
  'bucket de comprovantes é privado, limitado a 5 MB e a PDF/imagens');

-- Funcionário 1
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated"}', false);
set role authenticated;
select test.assert(
  (select count(*) = 1 and bool_and(name like '30000000-0000-4000-8000-000000000001/%')
     from storage.objects where bucket_id = 'absence-documents'),
  'funcionário vê apenas os próprios comprovantes');
select test.expect_error(
  $$insert into storage.objects (bucket_id, name)
    values ('absence-documents', '30000000-0000-4000-8000-000000000001/x/falso.pdf')$$,
  '42501', 'funcionário não envia comprovantes');
select test.assert(
  test.affected_rows($$delete from storage.objects where bucket_id = 'absence-documents'$$) = 0,
  'funcionário não remove comprovantes');
select test.assert(
  (select count(*) = 2 from public.notifications where type = 'absence_updated'),
  'funcionário notificado na aprovação e no cancelamento');
select test.assert(
  (select string_agg(title || ': ' || body, ' | ' order by created_at)
          = 'Ausência aprovada: Férias de 01/02/2027 a 10/02/2027. | Ausência cancelada: Férias de 01/02/2027 a 10/02/2027.'
     from public.notifications where type = 'absence_updated'),
  'títulos das notificações de ausência');
reset role;

-- Funcionário 2
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000004","role":"authenticated"}', false);
set role authenticated;
select test.assert(
  (select count(*) = 1 and min(title) = 'Ausência recusada' and min(body) = 'Atestado em 01/03/2027.'
     from public.notifications
    where type = 'absence_updated' and data ->> 'absence_id' = '70000000-0000-4000-8000-000000000002'),
  'recusa notificada (pendente não notifica)');
reset role;

set role anon;
select test.assert(
  (select count(*) = 0 from storage.objects where bucket_id = 'absence-documents'),
  'anônimo não vê comprovantes');
reset role;

select set_config('request.jwt.claims', '', false);
