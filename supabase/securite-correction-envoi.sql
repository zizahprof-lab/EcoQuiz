-- ÉcoQuiz · Sécurité de l'envoi des réponses (décembre 2026)
-- 1. Le serveur ne renvoie plus les bonnes réponses ni les explications
--    quand l'élève valide : il confirme seulement l'enregistrement.
--    La note reste calculée et enregistrée côté serveur, comme avant.
-- 2. Les réponses sont rattachées aux questions dans l'ordre réel du quiz,
--    même si une question a été supprimée (numérotation avec un trou).
-- 3. L'ancienne fonction d'envoi du quiz 2BBE (submit_ecoquiz) n'est plus
--    appelable depuis le site. Les anciens résultats restent conservés.

create or replace function public.ecoquiz_student_submit(
  p_join_code text,
  p_learner_code text,
  p_answers jsonb,
  p_duration integer
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_quiz record;
  v_student record;
  v_q record;
  v_answer int;
  v_total int;
  v_points int := 0;
  v_count int := 0;
  v_attempt uuid;
begin
  select id, class_id into v_quiz
  from public.ecoquiz_quizzes
  where join_code = upper(trim(p_join_code)) and published = true and class_id is not null;
  if not found then raise exception 'Quiz fermé ou introuvable'; end if;

  select id into v_student
  from public.ecoquiz_learners
  where class_id = v_quiz.class_id and learner_code = upper(trim(p_learner_code));
  if not found then raise exception 'Code élève invalide pour cette classe'; end if;

  if p_answers is null or jsonb_typeof(p_answers) <> 'array' then raise exception 'Réponses invalides'; end if;
  if p_duration is null or p_duration < 0 or p_duration > 7200 then raise exception 'Durée invalide'; end if;

  select count(*) into v_total from public.ecoquiz_quiz_questions where quiz_id = v_quiz.id;
  if v_total < 1 or v_total > 50 or jsonb_array_length(p_answers) <> v_total then
    raise exception 'Nombre de réponses invalide';
  end if;

  -- Contrôle et calcul de la note, dans l'ordre réel des questions.
  for v_q in
    select id, options, correct_index
    from public.ecoquiz_quiz_questions
    where quiz_id = v_quiz.id
    order by item_order
  loop
    if jsonb_typeof(p_answers -> v_count) <> 'number' or (p_answers ->> v_count) !~ '^[0-9]+$' then
      raise exception 'Choix invalide';
    end if;
    v_answer := (p_answers ->> v_count)::integer;
    if v_answer < 0 or v_answer >= jsonb_array_length(v_q.options) then
      raise exception 'Réponse hors limites';
    end if;
    if v_answer = v_q.correct_index then v_points := v_points + 1; end if;
    v_count := v_count + 1;
  end loop;

  insert into public.ecoquiz_attempts(quiz_id, learner_id, score, max_score)
  values (v_quiz.id, v_student.id, v_points, v_total)
  returning id into v_attempt;

  -- Enregistrement de chaque réponse, rattachée par sa position réelle.
  v_count := 0;
  for v_q in
    select id, correct_index
    from public.ecoquiz_quiz_questions
    where quiz_id = v_quiz.id
    order by item_order
  loop
    v_answer := (p_answers ->> v_count)::integer;
    insert into public.ecoquiz_attempt_responses(attempt_id, question_id, answer_index, is_correct)
    values (v_attempt, v_q.id, v_answer, v_answer = v_q.correct_index);
    v_count := v_count + 1;
  end loop;

  -- Aucune correction renvoyée : la page élève n'affiche pas la note.
  return jsonb_build_object('saved', true);
end
$function$;

revoke execute on function public.submit_ecoquiz(text, text, jsonb, integer) from public, anon, authenticated;
